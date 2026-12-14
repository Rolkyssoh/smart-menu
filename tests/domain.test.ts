/**
 * tests/domain.test.ts — preuve des règles métier partagées (`packages/domain`).
 *
 * Ces règles sont la source de vérité comportementale : le mock
 * (`packages/api-client`), l'app client (`apps/client/src/services/pricing.ts`,
 * simple adaptateur) et le futur serveur (`apps/api`) les consomment — aucun ne
 * les recopie. Un échec ici = une règle métier cassée, pas un problème de types.
 *
 * Exécution : `pnpm test:domain` (ou `pnpm check`), in-process, sans dépendance.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Dish, Guest, Order, OrderStatus } from '@resto-qr/types';
import {
  BASE_CATEGORIES,
  ORDER_FLOW,
  TAX_RATE,
  addedSurcharge,
  canUseSession,
  computeUnitPrice,
  initialValidation,
  isBillableStatus,
  isTerminalStatus,
  lineTotal,
  nextGuestName,
  nextStatus,
  removedDeduction,
  round2,
  selectBillableOrders,
  sessionState,
  sumLineTotals,
  sumOrderTotals,
  totalsFromLines,
  totalsFromSubtotal,
} from '../packages/domain/src/index.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const dish: Dish = {
  id: 'dish_test',
  restaurantId: 'resto_1',
  categoryId: 'cat_plats',
  name: { fr: 'Plat test' },
  description: { fr: 'Plat de test' },
  price: 85,
  allergens: [],
  ingredients: [
    {
      id: 'ing_olives',
      name: { fr: 'Olives' },
      price: 0,
      removable: true,
      optional: false,
      available: true,
    },
    {
      id: 'ing_amandes',
      name: { fr: 'Amandes' },
      price: 5,
      removable: false,
      optional: true,
      available: true,
    },
    {
      id: 'ing_citron',
      name: { fr: 'Citron confit' },
      price: 5,
      removable: true,
      optional: true,
      available: true,
    },
  ],
  available: true,
};

/** Référentiel « plat courant » : résolution par identifiant ou par libellé FR. */
const lookup = (ref: string) =>
  dish.ingredients.find((ingredient) => ingredient.id === ref || ingredient.name.fr === ref);

const orderOf = (
  id: string,
  sessionId: string,
  status: OrderStatus,
  total: number,
  guestId?: string
): Order => ({
  id,
  number: 1,
  restaurantId: 'resto_1',
  sessionId,
  guestId,
  status,
  lines: [],
  total,
  createdAt: '2026-11-06T10:00:00.000Z',
  updatedAt: '2026-11-06T10:00:00.000Z',
  history: [],
});

// ---------------------------------------------------------------------------
// Prix : suppléments, retraits (RG6), totaux
// ---------------------------------------------------------------------------

test('prix de base : plat sans personnalisation', () => {
  assert.equal(computeUnitPrice(85, {}, lookup), 85);
});

test('un ingrédient ajouté facture son supplément × quantité', () => {
  assert.equal(addedSurcharge([{ ingredientId: 'ing_amandes', quantity: 2 }], lookup), 10);
  assert.equal(
    computeUnitPrice(85, { added: [{ ingredientId: 'ing_amandes', quantity: 2 }] }, lookup),
    95
  );
});

test('RG6 : retirer un ingrédient payant réduit le prix', () => {
  assert.equal(removedDeduction(['Citron confit'], lookup), 5);
  assert.equal(computeUnitPrice(85, { removed: ['Citron confit'] }, lookup), 80);
});

test('retirer un ingrédient gratuit ne change pas le prix', () => {
  assert.equal(computeUnitPrice(85, { removed: ['Olives'] }, lookup), 85);
});

test('ajout et retrait combinés : seul le net est facturé', () => {
  const unitPrice = computeUnitPrice(
    85,
    { added: [{ ingredientId: 'ing_amandes', quantity: 1 }], removed: ['Citron confit'] },
    lookup
  );
  assert.equal(unitPrice, 85, '85 + 5 (amandes) − 5 (citron)');
});

test('une référence inconnue est ignorée (pas de prix inventé)', () => {
  assert.equal(
    computeUnitPrice(85, { added: [{ ingredientId: 'ing_inconnu', quantity: 3 }], removed: ['Rien'] }, lookup),
    85
  );
});

test('la quantité multiplie le prix de ligne', () => {
  assert.equal(lineTotal(90, 2), 180);
  assert.equal(sumLineTotals([{ lineTotal: 180 }, { lineTotal: 15 }]), 195);
});

test('totaux : taxes 10 % appliquées au sous-total', () => {
  assert.equal(TAX_RATE, 0.1);
  assert.deepEqual(totalsFromSubtotal(180), { subtotal: 180, tax: 18, total: 198 });
  assert.deepEqual(totalsFromLines([{ lineTotal: 85 }, { lineTotal: 15 }]), {
    subtotal: 100,
    tax: 10,
    total: 110,
  });
});

test('arrondi au centime : pas de flottants dans les montants', () => {
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.deepEqual(totalsFromSubtotal(33.33), { subtotal: 33.33, tax: 3.33, total: 36.66 });
});

// ---------------------------------------------------------------------------
// Cycle de vie de la commande
// ---------------------------------------------------------------------------

test('le flux de préparation a 4 étapes, dans l’ordre du cahier des charges', () => {
  assert.deepEqual(ORDER_FLOW, ['received', 'in_preparation', 'ready', 'served']);
});

test('l’étape suivante est la suivante du flux, sinon null', () => {
  assert.equal(nextStatus('received'), 'in_preparation');
  assert.equal(nextStatus('in_preparation'), 'ready');
  assert.equal(nextStatus('ready'), 'served');
  assert.equal(nextStatus('served'), null, 'dernière étape');
  assert.equal(nextStatus('cancelled'), null, 'hors flux');
  assert.equal(nextStatus('refused'), null, 'hors flux');
});

test('annulée et refusée sont terminales ; les autres non', () => {
  assert.equal(isTerminalStatus('cancelled'), true);
  assert.equal(isTerminalStatus('refused'), true);
  assert.equal(isTerminalStatus('received'), false);
  assert.equal(isTerminalStatus('ready'), false);
});

test('seules les commandes non annulées/refusées sont facturables', () => {
  assert.equal(isBillableStatus('cancelled'), false);
  assert.equal(isBillableStatus('refused'), false);
  assert.equal(isBillableStatus('served'), true);
});

test('la première commande d’une session attend la validation du personnel', () => {
  assert.equal(initialValidation(true), 'pending');
  assert.equal(initialValidation(false), undefined);
});

// ---------------------------------------------------------------------------
// Addition par portée
// ---------------------------------------------------------------------------

test('addition : commandes facturables de la session, annulées exclues', () => {
  const orders = [
    orderOf('o1', 's1', 'received', 85, 'g1'),
    orderOf('o2', 's1', 'served', 15, 'g2'),
    orderOf('o3', 's1', 'cancelled', 95, 'g1'),
    orderOf('o4', 's2', 'received', 200, 'g1'),
  ];

  const table = selectBillableOrders(orders, 's1', 'table');
  assert.deepEqual(
    table.map((order) => order.id),
    ['o1', 'o2'],
    'ni la commande annulée, ni celle d’une autre session'
  );
  assert.equal(sumOrderTotals(table), 100);
});

test('addition par convive : seulement ses commandes', () => {
  const orders = [
    orderOf('o1', 's1', 'received', 85, 'g1'),
    orderOf('o2', 's1', 'ready', 15, 'g2'),
  ];

  const guestBill = selectBillableOrders(orders, 's1', 'guest', 'g1');
  assert.deepEqual(
    guestBill.map((order) => order.id),
    ['o1']
  );
  assert.equal(sumOrderTotals(guestBill), 85);
});

test('addition sans guestId : la portée « guest » ne filtre rien', () => {
  const orders = [orderOf('o1', 's1', 'received', 85, 'g1')];
  assert.equal(selectBillableOrders(orders, 's1', 'guest').length, 1);
});

// ---------------------------------------------------------------------------
// Convives
// ---------------------------------------------------------------------------

test('nom du prochain convive : « Convive N+1 »', () => {
  assert.equal(nextGuestName([]), 'Convive 1');
  assert.equal(nextGuestName([{ id: 'g1', name: 'Convive 1' }]), 'Convive 2');
  assert.equal(
    nextGuestName([
      { id: 'g1', name: 'Convive 1' },
      { id: 'g2', name: 'Convive 3' },
    ]),
    'Convive 4',
    'on repart du plus grand numéro'
  );
  const autres: Guest[] = [{ id: 'g1', name: 'Yassine' }];
  assert.equal(nextGuestName(autres), 'Convive 1', 'un nom libre ne compte pas');
});

// ---------------------------------------------------------------------------
// Sessions de table
// ---------------------------------------------------------------------------

test('état d’une session : ouverte, clôturée ou expirée', () => {
  const now = Date.parse('2026-12-08T12:00:00.000Z');
  const future = new Date(now + 60_000).toISOString();
  const past = new Date(now - 60_000).toISOString();

  assert.equal(sessionState({ expiresAt: future }, now), 'open');
  assert.equal(sessionState({ expiresAt: past }, now), 'expired');
  assert.equal(
    sessionState({ expiresAt: future, closedAt: past }, now),
    'closed',
    'la clôture l’emporte sur l’expiration'
  );
  assert.equal(
    sessionState({ expiresAt: 'pas une date' }, now),
    'expired',
    'une date invalide est traitée comme expirée'
  );
});

test('une session utilisable n’est ni clôturée ni expirée', () => {
  const now = Date.parse('2026-12-08T12:00:00.000Z');
  const future = new Date(now + 1000).toISOString();

  assert.equal(canUseSession({ expiresAt: future }, now), true);
  assert.equal(
    canUseSession({ expiresAt: new Date(now).toISOString() }, now),
    false,
    'expire à l’instant exact'
  );
  assert.equal(
    canUseSession({ expiresAt: future, closedAt: new Date(now).toISOString() }, now),
    false
  );
});

test('les 4 catégories de base d’un menu : entrées, plats, boissons, desserts', () => {
  assert.deepEqual(
    BASE_CATEGORIES.map((category) => category.key),
    ['entrees', 'plats', 'boissons', 'desserts']
  );
  assert.deepEqual(
    BASE_CATEGORIES.map((category) => category.position),
    [1, 2, 3, 4]
  );
  assert.deepEqual(
    BASE_CATEGORIES.map((category) => category.name.fr),
    ['Entrées', 'Plats', 'Boissons', 'Desserts']
  );
  assert.ok(
    BASE_CATEGORIES.every((category) => category.name.en && category.name.ar && category.name.es),
    'les libellés sont traduits dans les 4 langues de l’app'
  );
});
