/**
 * Cœur serveur — preuve de comportement (`apps/api/src/core`).
 *
 * Ces cas tournent **in-process**, sans HTTP ni base de données : ils vérifient
 * que le serveur applique exactement les règles partagées de `@resto-qr/domain`
 * (prix, RG6, validation de la 1re commande, addition par portée).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { PlaceOrderPayload } from '@resto-qr/types';
import { ApiError } from '../src/core/index.ts';
import { makeApi } from './fixtures.ts';

/** Vérifie qu'une promesse rejette avec une erreur HTTP du statut attendu. */
async function expectApiError(
  promise: Promise<unknown>,
  status: number,
  pattern?: RegExp
): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `on attend une ApiError, reçu : ${String(error)}`);
    assert.equal(error.status, status, `statut attendu ${status}`);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

type LinePayload = PlaceOrderPayload['lines'][number];

const tajine = (over: Partial<LinePayload> = {}): LinePayload => ({
  dishId: 'dish_tajine',
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
  ...over,
});

// ---------------------------------------------------------------------------
// Menu & salle
// ---------------------------------------------------------------------------

test('le menu de démo porte les 4 catégories de base, triées par position', async () => {
  const { api } = makeApi();
  const menu = await api.getMenu('resto_1');

  assert.deepEqual(
    menu.categories.map((category) => category.id),
    ['cat_entrees', 'cat_plats', 'cat_boissons', 'cat_desserts']
  );
  assert.deepEqual(
    menu.categories.map((category) => category.name.fr),
    ['Entrées', 'Plats', 'Boissons', 'Desserts']
  );
  assert.equal(menu.dishes.length, 3);
});

test('un restaurant inconnu est refusé (404, isolation multi-tenant)', async () => {
  const { api } = makeApi();
  await expectApiError(api.getMenu('resto_2'), 404, /Restaurant inconnu/);
});

test('le profil public expose le logo enregistré, sans les réglages internes', async () => {
  const { api, store } = makeApi();
  store.restaurant.logoUrl = 'https://cdn.test/logo-dar-zitoun.png';

  const profile = await api.getRestaurantProfile('resto_1');
  assert.equal(profile.id, 'resto_1');
  assert.equal(profile.name, store.restaurant.name);
  assert.equal(profile.logoUrl, 'https://cdn.test/logo-dar-zitoun.png');
  assert.equal('settings' in profile, false, 'les réglages ne sont pas publics');
  assert.equal('address' in profile, false, 'l’adresse ne fait pas partie du profil');

  await expectApiError(api.getRestaurantProfile('resto_2'), 404, /Restaurant inconnu/);
});

test('un plat rendu indisponible n’est plus commandable (409)', async () => {
  const { api } = makeApi();
  await api.setDishAvailability('resto_1', 'dish_tajine', false);

  const menu = await api.getMenu('resto_1');
  assert.equal(menu.dishes.find((dish) => dish.id === 'dish_tajine')?.available, false);

  const session = await api.createSession('resto_1', 'table_1');
  await expectApiError(
    api.placeOrder({ sessionId: session.id, lines: [tajine()] }),
    409,
    /Plat indisponible/
  );
});

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

test('une session de table porte son numéro, ses convives et occupe la table', async () => {
  const { api, store } = makeApi();
  const session = await api.createSession('resto_1', 'table_8');

  assert.equal(session.tableNumber, 8);
  assert.equal(session.guests.length, 1);
  assert.ok(Date.parse(session.expiresAt) > Date.parse(session.createdAt));
  assert.equal(store.tables.find((table) => table.id === 'table_8')?.status, 'occupied');
});

test('mode sans table : la session n’a ni table ni numéro', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1');

  assert.equal(session.tableId, undefined);
  assert.equal(session.tableNumber, undefined);
});

test('une table inconnue est refusée (404)', async () => {
  const { api } = makeApi();
  await expectApiError(api.createSession('resto_1', 'table_99'), 404, /Table inconnue/);
});

test('convives : « Convive N+1 », retrait, et au moins un convive restant', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  const second = await api.addGuest(session.id);
  assert.equal(second.name, 'Convive 2');

  await api.removeGuest(session.id, second.id);
  const updated = await api.getSession(session.id);
  assert.equal(updated?.guests.length, 1);

  const last = updated?.guests[0];
  assert.ok(last);
  await expectApiError(api.removeGuest(session.id, last.id), 409, /dernier convive/);
});

// ---------------------------------------------------------------------------
// Commandes : prix recalculé côté serveur
// ---------------------------------------------------------------------------

test('commande : le serveur recalcule le prix (85 + 5 amandes = 90 × 2 = 180)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      tajine({ quantity: 2, addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }] }),
    ],
  });

  assert.equal(order.status, 'received');
  assert.equal(order.lines.length, 1);

  const line = order.lines[0];
  assert.ok(line);
  assert.equal(line.unitPrice, 90, '85 + 5 (amandes)');
  assert.equal(line.lineTotal, 180, '90 × 2');
  assert.equal(line.addedIngredients[0]?.surcharge, 5);
  assert.equal(order.total, 180);
  assert.equal(order.history.at(-1)?.status, 'received');
  assert.equal(order.history.at(-1)?.by, 'client');
});

test('RG6 : retirer un ingrédient payant réduit le prix (85 → 80)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [tajine({ removedIngredients: ['Citron confit'] })],
  });

  assert.equal(order.lines[0]?.unitPrice, 80);
  assert.equal(order.total, 80);
});

test('un plat inconnu et une session inconnue sont refusés', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  await expectApiError(
    api.placeOrder({ sessionId: session.id, lines: [tajine({ dishId: 'dish_inconnu' })] }),
    404,
    /Plat inconnu/
  );
  await expectApiError(
    api.placeOrder({ sessionId: 'session_inconnue', lines: [tajine()] }),
    404,
    /Session introuvable/
  );
});

test('session clôturée : la commande est refusée (409)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  await api.closeSession(session.id);

  await expectApiError(
    api.placeOrder({ sessionId: session.id, lines: [tajine()] }),
    409,
    /Session clôturée/
  );
});

// ---------------------------------------------------------------------------
// Validation de la 1re commande
// ---------------------------------------------------------------------------

test('1re commande : validation en attente ; les suivantes passent directement', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  const first = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });
  assert.equal(first.validation, 'pending');

  const second = await api.placeOrder({
    sessionId: session.id,
    lines: [tajine({ dishId: 'dish_the', quantity: 2 })],
  });
  assert.equal(second.validation, undefined);
});

test('validation : approuver ne change pas le statut, refuser refuse la commande', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const first = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });

  const approved = await api.approveOrder(first.id);
  assert.equal(approved.validation, 'approved');
  assert.equal(approved.status, 'received', 'la validation ne change pas la préparation');

  const other = await api.createSession('resto_1', 'table_8');
  const pending = await api.placeOrder({ sessionId: other.id, lines: [tajine()] });
  const refused = await api.refuseOrder(pending.id, 'Rupture de stock');

  assert.equal(refused.validation, 'refused');
  assert.equal(refused.status, 'refused');
  assert.equal(refused.history.at(-1)?.reason, 'Rupture de stock');
  assert.equal(refused.history.at(-1)?.by, 'personnel');
});

// ---------------------------------------------------------------------------
// Préparation & lignes indisponibles
// ---------------------------------------------------------------------------

test('le personnel fait avancer une commande et l’historique le prouve', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const order = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });

  const ready = await api.updateOrderStatus('resto_1', order.id, { status: 'ready' });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.history.at(-1)?.status, 'ready');
  assert.equal(ready.history.at(-1)?.by, 'personnel');
});

test('ligne indisponible : signalée puis retirée, total recalculé', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [tajine(), tajine({ dishId: 'dish_couscous', quantity: 1 })],
  });
  assert.equal(order.total, 180, '85 + 95');

  const lineId = order.lines[1]?.id;
  assert.ok(lineId);

  const marked = await api.markLineUnavailable('resto_1', order.id, lineId);
  assert.equal(marked.lines[1]?.unavailable, true);

  const cleared = await api.cancelUnavailableLine(order.id, lineId);
  assert.equal(cleared.lines.length, 1);
  assert.equal(cleared.total, 85, 'total recalculé sans la ligne retirée');

  await expectApiError(
    api.cancelUnavailableLine(cleared.id, lineId),
    404,
    /Ligne introuvable/
  );
});

test('retirer une ligne qui n’est pas signalée est refusé (409)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const order = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });

  const lineId = order.lines[0]?.id;
  assert.ok(lineId);
  await expectApiError(api.cancelUnavailableLine(order.id, lineId), 409, /pas signalée/);
});

// ---------------------------------------------------------------------------
// Addition & paiement
// ---------------------------------------------------------------------------

test('addition : commandes facturables de la session, par portée (table / convive)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const firstGuest = session.guests[0];
  assert.ok(firstGuest);
  const secondGuest = await api.addGuest(session.id);

  const first = await api.placeOrder({
    sessionId: session.id,
    guestId: firstGuest.id,
    lines: [tajine()],
  });
  const second = await api.placeOrder({
    sessionId: session.id,
    guestId: secondGuest.id,
    lines: [tajine({ dishId: 'dish_the', quantity: 2 })],
  });
  await api.cancelOrder(second.id);

  const tableBill = await api.getBill(session.id, 'table');
  assert.equal(tableBill.scope, 'table');
  assert.equal(tableBill.tableNumber, 1);
  assert.equal(tableBill.orderCount, 1, 'la commande annulée n’est pas facturée');
  assert.equal(tableBill.total, first.total);

  const guestBill = await api.getBill(session.id, 'guest', firstGuest.id);
  assert.equal(guestBill.orderCount, 1);
  assert.equal(guestBill.total, 85);
});

test('demande de paiement : PaymentRequest « sent » + alerte côté restaurant', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  const order = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });

  const request = await api.requestPayment(order.id, 'table', 'card');
  assert.equal(request.status, 'sent');
  assert.equal(request.mode, 'card');
  assert.equal(request.tableNumber, 1);

  const alerts = await api.listAlerts('resto_1');
  const payment = alerts.find((alert) => alert.type === 'payment_request');
  assert.ok(payment);
  assert.equal(payment.handled, false);
  assert.equal(payment.tableNumber, 1);
});

test('mode sans table : l’alerte de paiement est identifiée par le numéro de commande', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1');
  const order = await api.placeOrder({ sessionId: session.id, lines: [tajine()] });

  await api.requestPayment(order.id, 'table', 'cash');

  const alerts = await api.listAlerts('resto_1');
  const payment = alerts.find((alert) => alert.type === 'payment_request');
  assert.ok(payment);
  assert.equal(payment.tableNumber, undefined);
  assert.equal(payment.orderNumber, order.number);
});

// ---------------------------------------------------------------------------
// Alertes
// ---------------------------------------------------------------------------

test('appel serveur : alerte créée et traitable ; sans identifiant c’est refusé (400)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_8');

  const alert = await api.createAlert({
    restaurantId: 'resto_1',
    type: 'call_waiter',
    tableNumber: session.tableNumber,
  });
  assert.equal(alert.handled, false);
  assert.equal(alert.tableNumber, 8);

  await api.handleAlert(alert.id);
  const alerts = await api.listAlerts('resto_1');
  assert.equal(alerts.find((candidate) => candidate.id === alert.id)?.handled, true);

  await expectApiError(
    api.createAlert({ restaurantId: 'resto_1', type: 'call_waiter' }),
    400,
    /sans identifiant/
  );
  await expectApiError(api.handleAlert('alert_inconnue'), 404, /Alerte introuvable/);
});

// ---------------------------------------------------------------------------
// Validité de la session (règle partagée avec le mock)
// ---------------------------------------------------------------------------

test('session expirée : la commande est refusée (409)', async () => {
  const { api, store } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');

  const live = store.sessions.find((candidate) => candidate.id === session.id);
  assert.ok(live);
  live.expiresAt = new Date(Date.now() - 1000).toISOString();

  await expectApiError(
    api.placeOrder({ sessionId: session.id, lines: [tajine()] }),
    409,
    /Session expirée/
  );
});

test('clôturer une session libère la table', async () => {
  const { api, store } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  assert.equal(store.tables.find((table) => table.id === 'table_1')?.status, 'occupied');

  await api.closeSession(session.id);
  assert.equal(store.tables.find((table) => table.id === 'table_1')?.status, 'free');
});

