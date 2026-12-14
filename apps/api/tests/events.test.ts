/**
 * Émission des événements temps réel par la façade du serveur.
 *
 * Le bus est testé **in-process** : c'est ici que se prouve le contrat
 * `RealtimeEvent` (`order_created`, `order_updated`, `alert_created`). Le transport
 * WebSocket ne fait que diffuser ce que la façade publie.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RealtimeEvent } from '@resto-qr/types';
import {
  createApiCore,
  createEventBus,
  createMemoryStore,
  type ApiCore,
} from '../src/core/index.ts';
import { createDemoStoreInput } from '../src/seed.ts';

interface Harness {
  api: ApiCore;
  events: RealtimeEvent[];
  stop: () => void;
}

/** Serveur mémoire dont tous les événements sont collectés. */
function harness(): Harness {
  const bus = createEventBus();
  const events: RealtimeEvent[] = [];
  const stop = bus.subscribe((event) => events.push(event));
  const api = createApiCore(createMemoryStore(createDemoStoreInput()), bus);
  return { api, events, stop };
}

const line = {
  dishId: 'dish_tajine',
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
};

/** Ouvre une session de table et passe la première commande. */
async function placeFirstOrder(api: ApiCore) {
  const session = await api.createSession('resto_1', 'table_1');
  const order = await api.placeOrder({ sessionId: session.id, lines: [line] });
  return { session, order };
}

test('une commande publiée apparaît en order_created', async () => {
  const { api, events } = harness();
  const { order } = await placeFirstOrder(api);

  assert.equal(events.length, 1);
  const event = events[0];
  assert.ok(event);
  assert.equal(event.type, 'order_created');
  if (event.type !== 'order_created') return;
  assert.equal(event.order.id, order.id);
  assert.equal(event.order.status, 'received');
});

test('les lectures ne publient aucun événement', async () => {
  const { api, events } = harness();

  await api.getMenu('resto_1');
  const { order } = await placeFirstOrder(api);
  events.length = 0;

  await api.getOrder(order.id);
  await api.listOrders('resto_1');
  await api.listAlerts('resto_1');

  assert.deepEqual(events, [], 'aucun événement pour une lecture');
});

test('le personnel fait avancer la commande : order_updated', async () => {
  const { api, events } = harness();
  const { order } = await placeFirstOrder(api);
  events.length = 0;

  await api.updateOrderStatus('resto_1', order.id, { status: 'ready' });

  assert.equal(events.length, 1);
  const event = events[0];
  assert.ok(event);
  assert.equal(event.type, 'order_updated');
  if (event.type !== 'order_updated') return;
  assert.equal(event.order.status, 'ready');
  assert.equal(event.order.history.at(-1)?.by, 'personnel');
});

test('annuler et refuser publient aussi order_updated', async () => {
  const { api, events } = harness();
  const { order } = await placeFirstOrder(api);
  events.length = 0;

  await api.cancelOrder(order.id);
  await api.refuseOrder(order.id, 'Rupture de stock');

  assert.deepEqual(
    events.map((event) => event.type),
    ['order_updated', 'order_updated']
  );
  const last = events[1];
  if (last?.type === 'order_updated') {
    assert.equal(last.order.status, 'refused');
    assert.equal(last.order.history.at(-1)?.reason, 'Rupture de stock');
  }
});

test('une demande de paiement publie alert_created', async () => {
  const { api, events } = harness();
  const { order } = await placeFirstOrder(api);
  events.length = 0;

  await api.requestPayment(order.id, 'table', 'card');

  assert.equal(events.length, 1);
  const event = events[0];
  assert.ok(event);
  assert.equal(event.type, 'alert_created');
  if (event.type !== 'alert_created') return;
  assert.equal(event.alert.type, 'payment_request');
  assert.equal(event.alert.mode, 'card');
  assert.equal(event.alert.handled, false);
});

test('un appel serveur publie alert_created', async () => {
  const { api, events } = harness();
  events.length = 0;

  const alert = await api.createAlert({
    restaurantId: 'resto_1',
    type: 'call_waiter',
    tableNumber: 8,
  });

  assert.equal(events.length, 1);
  const event = events[0];
  assert.ok(event);
  if (event.type !== 'alert_created') {
    assert.fail(`événement inattendu : ${event.type}`);
  }
  assert.equal(event.alert.id, alert.id);
});

test("l'événement publié est une copie : la commande peut encore évoluer", async () => {
  const { api, events } = harness();
  const { order } = await placeFirstOrder(api);

  const captured = events[0];
  assert.ok(captured?.type === 'order_created');

  await api.updateOrderStatus('resto_1', order.id, { status: 'ready' });

  assert.equal(captured.order.status, 'received', "l'événement émis ne bouge plus");
  assert.equal(order.status, 'ready', 'la commande, elle, a évolué');
});

test('se désabonner arrête les notifications', async () => {
  const { api, events, stop } = harness();
  stop();

  await placeFirstOrder(api);

  assert.deepEqual(events, []);
});

// ---------------------------------------------------------------------------
// Menu : chaque écriture publie menu_updated (restaurantId réel)
// ---------------------------------------------------------------------------

test('créer, renommer puis supprimer une catégorie publient menu_updated', async () => {
  const { api, events } = harness();
  events.length = 0;

  const category = await api.createCategory('resto_1', { name: { fr: 'Spécialités' } });
  await api.updateCategory('resto_1', category.id, { name: { fr: 'Menus' } });
  await api.deleteCategory('resto_1', category.id);

  assert.deepEqual(
    events.map((event) => event.type),
    ['menu_updated', 'menu_updated', 'menu_updated']
  );
  for (const event of events) {
    assert.equal(event.type, 'menu_updated');
    if (event.type === 'menu_updated') assert.equal(event.restaurantId, 'resto_1');
  }
});

test('disponibilité, plats et ingrédients publient tous menu_updated', async () => {
  const { api, events } = harness();
  events.length = 0;

  await api.setDishAvailability('resto_1', 'dish_tajine', false);
  const ingredient = await api.createIngredient('resto_1', { name: { fr: 'Harissa' }, price: 2 });
  const dish = await api.createDish('resto_1', {
    categoryId: 'cat_plats',
    name: { fr: 'Plat de test' },
    description: { fr: '' },
    price: 10,
    ingredientIds: [ingredient.id],
  });
  await api.updateDish('resto_1', dish.id, { price: 12 });
  await api.deleteDish('resto_1', dish.id);
  await api.updateIngredient('resto_1', ingredient.id, { price: 3 });
  await api.deleteIngredient('resto_1', ingredient.id);

  assert.equal(events.length, 7);
  assert.ok(
    events.every((event) => event.type === 'menu_updated' && event.restaurantId === 'resto_1')
  );
});

test('menu_updated porte l’identifiant réel même si l’appelant passe le slug', async () => {
  const { api, events } = harness();
  events.length = 0;

  await api.createCategory('dar-zitoun', { name: { fr: 'Spécialités' } });

  const event = events[0];
  assert.equal(event?.type, 'menu_updated');
  if (event?.type === 'menu_updated') assert.equal(event.restaurantId, 'resto_1');
});

test('une écriture refusée ne publie aucun menu_updated', async () => {
  const { api, events } = harness();
  events.length = 0;

  await assert.rejects(
    api.createDish('resto_1', {
      categoryId: 'cat_inconnue',
      name: { fr: 'X' },
      description: { fr: '' },
      price: 10,
    })
  );
  await assert.rejects(api.deleteCategory('resto_1', 'cat_plats'));

  assert.deepEqual(events, [], 'rien n’est publié si la mutation échoue');
});
