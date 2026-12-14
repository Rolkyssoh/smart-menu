/**
 * tests/smoke.test.ts — preuve de comportement de la façade mock (node:test, in-process).
 *
 * Objectif : un échec ici = une règle métier cassée, pas un simple problème de types.
 * On teste le mock parce que c'est lui qui alimente les 3 apps tant que le back-end
 * n'existe pas (cf. packages/api-client/src/index.ts).
 *
 * Exécution : `pnpm check` (ou `node tests/smoke.test.ts`).
 * Node ≥ 22.6 : le TypeScript est exécuté directement (type stripping natif).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getMockApiClient, getMockRealtimeClient } from '../packages/api-client/src/mock.ts';

const api = getMockApiClient();
const RESTAURANT = 'resto_1';

test('le menu de démonstration est lisible et ordonné', async () => {
  const menu = await api.getMenu(RESTAURANT);
  assert.equal(menu.categories.length, 4, '4 catégories attendues');
  assert.ok(menu.dishes.length >= 8, 'le menu doit contenir les plats de démo');
  const positions = menu.categories.map((c) => c.position);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'catégories triées par position');
  for (const dish of menu.dishes) {
    assert.ok(dish.name.fr, `plat ${dish.id} : le libellé FR est obligatoire`);
    assert.ok(dish.price > 0, `plat ${dish.id} : prix strictement positif`);
  }
});

test('une session de table porte le bon numéro', async () => {
  const session = await api.createSession(RESTAURANT, 'table_8');
  assert.equal(session.tableNumber, 8);
  assert.equal(session.guests.length, 1);
  assert.ok(new Date(session.expiresAt) > new Date(session.createdAt), 'la session expire après sa création');
});

test('commande : surcharge des ajouts, total = somme des lignes, statut « reçue »', async () => {
  const session = await api.createSession(RESTAURANT, 'table_3');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      {
        dishId: 'dish_tajine_poulet', // 85 MAD
        quantity: 2,
        removedIngredients: ['Olives'], // 0 MAD
        addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }], // 5 MAD
      },
    ],
  });

  assert.equal(order.status, 'received');
  assert.equal(order.lines.length, 1);

  const line = order.lines[0];
  assert.equal(line.unitPrice, 90, '85 + amandes (5) = 90');
  assert.equal(line.lineTotal, 180, '90 × 2');
  assert.equal(line.addedIngredients[0]?.surcharge, 5, 'la surcharge est facturée');
  assert.equal(order.total, 180);
  assert.equal(
    order.total,
    order.lines.reduce((sum, l) => sum + l.lineTotal, 0),
    'total = somme des lignes'
  );
  assert.equal(order.history.at(-1)?.status, 'received');
});

test('RG6 : retirer un ingrédient payant réduit le prix', async () => {
  const session = await api.createSession(RESTAURANT, 'table_4');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      {
        dishId: 'dish_tajine_poulet', // 85 MAD, contient « Citron confit » (5 MAD)
        quantity: 1,
        removedIngredients: ['Citron confit'],
        addedIngredients: [],
      },
    ],
  });
  assert.equal(order.lines[0]?.unitPrice, 80, '85 - 5 (citron confit retiré)');
  assert.equal(order.total, 80);
});

test('les entrées invalides sont refusées avec un message actionnable', async () => {
  await assert.rejects(
    api.placeOrder({ sessionId: 'session_inconnue', lines: [] }),
    /Session introuvable/
  );
  const session = await api.createSession(RESTAURANT, 'table_5');
  await assert.rejects(
    api.placeOrder({
      sessionId: session.id,
      lines: [{ dishId: 'dish_inconnu', quantity: 1, removedIngredients: [], addedIngredients: [] }],
    }),
    /Plat inconnu/
  );
});

test('le personnel fait avancer une commande et l’historique le prouve', async () => {
  const session = await api.createSession(RESTAURANT, 'table_6');
  const created = await api.placeOrder({
    sessionId: session.id,
    lines: [{ dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });

  const ready = await api.updateOrderStatus(RESTAURANT, created.id, { status: 'ready' });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.history.at(-1)?.status, 'ready');
  assert.equal(ready.history.at(-1)?.by, 'personnel');

  const cancelled = await api.cancelOrder(created.id);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.history.at(-1)?.status, 'cancelled');
});

test('la disponibilité d’un plat se propage au menu', async () => {
  await api.setDishAvailability(RESTAURANT, 'dish_couscous', false);
  const unavailable = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === 'dish_couscous');
  assert.equal(unavailable?.available, false);

  await api.setDishAvailability(RESTAURANT, 'dish_couscous', true);
  const available = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === 'dish_couscous');
  assert.equal(available?.available, true);
});

test('demande de paiement : demande « envoyée » + alerte côté restaurant', async () => {
  const session = await api.createSession(RESTAURANT, 'table_7');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [{ dishId: 'dish_zalouk', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });

  const request = await api.requestPayment(order.id, 'table', 'card');
  assert.equal(request.status, 'sent');
  assert.equal(request.mode, 'card');
  assert.equal(request.tableNumber, 7);

  const alerts = await api.listAlerts(RESTAURANT);
  const matching = alerts.filter((a) => a.type === 'payment_request' && a.tableNumber === 7);
  assert.ok(matching.length >= 1, 'une alerte paiement est créée pour la table');
  assert.equal(matching[0]?.handled, false);
});

test('le temps réel diffuse les commandes créées', async () => {
  const realtime = getMockRealtimeClient();
  const received: string[] = [];
  const unsubscribe = realtime.subscribe((event) => {
    if (event.type === 'order_created') received.push(event.order.id);
  });

  const session = await api.createSession(RESTAURANT, 'table_1');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [{ dishId: 'dish_orange', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });

  unsubscribe();
  assert.deepEqual(received, [order.id], 'un événement order_created par commande');
});

test('appel serveur : une alerte est créée et visible côté restaurant', async () => {
  const session = await api.createSession(RESTAURANT, 'table_8');

  const alert = await api.createAlert({
    restaurantId: RESTAURANT,
    type: 'call_waiter',
    tableNumber: session.tableNumber,
  });

  assert.equal(alert.type, 'call_waiter');
  assert.equal(alert.tableNumber, session.tableNumber);
  assert.equal(alert.restaurantId, RESTAURANT);
  assert.equal(alert.handled, false);

  const alerts = await api.listAlerts(RESTAURANT);
  assert.ok(
    alerts.some((a) => a.id === alert.id),
    'l’alerte est visible dans la liste du restaurant'
  );
});

test('addition : total des commandes de la session, par portée', async () => {
  const session = await api.createSession(RESTAURANT, 'table_2');
  const guestId = session.guests[0]?.id;

  const first = await api.placeOrder({
    sessionId: session.id,
    guestId,
    lines: [{ dishId: 'dish_tajine_poulet', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  const second = await api.placeOrder({
    sessionId: session.id,
    guestId,
    lines: [{ dishId: 'dish_the_menthe', quantity: 2, removedIngredients: [], addedIngredients: [] }],
  });

  const bill = await api.getBill(session.id, 'table');
  assert.equal(bill.scope, 'table');
  assert.equal(bill.tableNumber, 2);
  assert.equal(bill.orderCount, 2);
  assert.equal(bill.total, first.total + second.total, 'addition = somme des commandes');

  const guestBill = await api.getBill(session.id, 'guest', guestId);
  assert.equal(guestBill.orderCount, 2, 'le convive porte ses deux commandes');
  assert.equal(guestBill.total, bill.total);
});

test('device client : enregistré, retrouvé, réenregistré sans doublon', async () => {
  const deviceId = '11111111-1111-4111-8111-111111111111';

  const created = await api.registerDevice({ id: deviceId, type: 'client', platform: 'mobile' });
  assert.equal(created.id, deviceId);
  assert.equal(created.type, 'client');
  assert.equal(created.userId, undefined, 'device client : aucun utilisateur lié');

  const fetched = await api.getDevice(deviceId);
  assert.equal(fetched?.id, deviceId, 'le device est retrouvé par son identifiant');

  const again = await api.registerDevice({ id: deviceId, type: 'client', platform: 'desktop' });
  assert.equal(again.createdAt, created.createdAt, 'pas de doublon : même device');
  assert.equal(again.platform, 'desktop', 'les informations sont mises à jour');

  assert.equal(await api.getDevice('device_inconnu'), undefined);
});

test('favoris : ajout idempotent, liste et retrait par device', async () => {
  const deviceId = 'device_test_favoris';

  assert.deepEqual(await api.listFavorites(deviceId), []);

  await api.addFavorite(deviceId, 'dish_tajine_poulet');
  await api.addFavorite(deviceId, 'dish_tajine_poulet');

  const favorites = await api.listFavorites(deviceId);
  assert.equal(favorites.length, 1, 'pas de doublon');
  assert.equal(favorites[0]?.dishId, 'dish_tajine_poulet');
  assert.equal(favorites[0]?.deviceId, deviceId);

  await api.removeFavorite(deviceId, 'dish_tajine_poulet');
  assert.deepEqual(await api.listFavorites(deviceId), []);
});

test('historique : commandes rattachées au device', async () => {
  const deviceId = 'device_test_historique';
  const session = await api.createSession(RESTAURANT, 'table_4');

  const order = await api.placeOrder({
    sessionId: session.id,
    deviceId,
    lines: [{ dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });

  const history = await api.listOrdersByDevice(deviceId);

  assert.ok(
    history.some((o) => o.id === order.id),
    'la commande apparaît dans l’historique du device'
  );
  assert.equal(history[0]?.deviceId, deviceId);
  assert.equal(order.deviceId, deviceId);
});

test('convives : ajout, retrait, et au moins un convive restant', async () => {
  const session = await api.createSession(RESTAURANT, 'table_5');
  assert.equal(session.guests.length, 1);

  const added = await api.addGuest(session.id);
  assert.equal(added.name, 'Convive 2');

  const afterAdd = await api.getSession(session.id);
  assert.equal(afterAdd?.guests.length, 2);
  assert.deepEqual(
    afterAdd?.guests.map((g) => g.name),
    ['Convive 1', 'Convive 2']
  );

  await api.removeGuest(session.id, added.id);
  const afterRemove = await api.getSession(session.id);
  assert.equal(afterRemove?.guests.length, 1);

  const lastGuest = afterRemove?.guests[0];
  assert.ok(lastGuest);
  await assert.rejects(
    api.removeGuest(session.id, lastGuest.id),
    /dernier convive/,
    'impossible de retirer le dernier convive'
  );
});

test('1re commande : soumise à validation, suivantes acceptées directement', async () => {
  const session = await api.createSession(RESTAURANT, 'table_6');

  const first = await api.placeOrder({
    sessionId: session.id,
    lines: [{ dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  assert.equal(first.validation, 'pending', 'la 1re commande attend la validation du personnel');

  const second = await api.placeOrder({
    sessionId: session.id,
    lines: [{ dishId: 'dish_orange', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  assert.equal(second.validation, undefined, 'les commandes suivantes sont acceptées directement');

  const approved = await api.approveOrder(first.id);
  assert.equal(approved.validation, 'approved');
  assert.equal(approved.status, 'received', 'la validation ne change pas le statut de préparation');

  const otherSession = await api.createSession(RESTAURANT, 'table_7');
  const third = await api.placeOrder({
    sessionId: otherSession.id,
    lines: [{ dishId: 'dish_orange', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  assert.equal(third.validation, 'pending');

  const refused = await api.refuseOrder(third.id, 'Rupture de stock');
  assert.equal(refused.validation, 'refused');
  assert.equal(refused.status, 'refused', 'une validation refusée refuse la commande');
});

test('ligne indisponible : le personnel la signale, le client la retire', async () => {
  const session = await api.createSession(RESTAURANT, 'table_3');
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      { dishId: 'dish_tajine_poulet', quantity: 1, removedIngredients: [], addedIngredients: [] },
      { dishId: 'dish_orange', quantity: 1, removedIngredients: [], addedIngredients: [] },
    ],
  });

  assert.equal(order.lines.length, 2);
  const lineId = order.lines[1]?.id;
  assert.ok(lineId);

  const marked = await api.markLineUnavailable(RESTAURANT, order.id, lineId);
  assert.equal(marked.lines[1]?.unavailable, true, 'la ligne est signalée');
  const totalBefore = marked.total;

  const cleared = await api.cancelUnavailableLine(order.id, lineId);
  assert.equal(cleared.lines.length, 1, 'la ligne a été retirée');
  assert.equal(cleared.lines.some((line) => line.id === lineId), false);
  assert.equal(
    cleared.total,
    cleared.lines.reduce((sum, line) => sum + line.lineTotal, 0),
    'le total est recalculé'
  );
  assert.ok(cleared.total < totalBefore, 'total diminué');
});

test('session : clôture par le personnel, commande refusée ensuite', async () => {
  const session = await api.createSession(RESTAURANT, 'table_8');
  assert.equal(session.closedAt, undefined, 'session ouverte');

  const closed = await api.closeSession(session.id);
  assert.ok(closed.closedAt, 'la clôture est horodatée');

  const fetched = await api.getSession(session.id);
  assert.ok(fetched?.closedAt);

  await assert.rejects(
    api.placeOrder({
      sessionId: session.id,
      lines: [
        { dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] },
      ],
    }),
    /Session clôturée/,
    'impossible de commander sur une table clôturée'
  );
});

test('mode sans table : session et commande sans numéro de table', async () => {
  const session = await api.createSession(RESTAURANT);
  assert.equal(session.tableId, undefined, 'aucune table rattachée');
  assert.equal(session.tableNumber, undefined);

  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      { dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] },
    ],
  });

  assert.equal(order.tableNumber, undefined, 'commande sans table');
  assert.ok(order.number > 0, 'la commande reste identifiée par son numéro');
});

test('mode sans table : alerte identifiée par numéro de commande', async () => {
  const session = await api.createSession(RESTAURANT);
  const order = await api.placeOrder({
    sessionId: session.id,
    lines: [
      { dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] },
    ],
  });

  const alert = await api.createAlert({
    restaurantId: RESTAURANT,
    type: 'call_waiter',
    orderNumber: order.number,
  });

  assert.equal(alert.orderNumber, order.number);
  assert.equal(alert.tableNumber, undefined, 'aucune table en mode sans table');

  const alerts = await api.listAlerts(RESTAURANT);
  assert.ok(
    alerts.some((a) => a.id === alert.id),
    'l’alerte est visible côté restaurant'
  );
});

// ---------------------------------------------------------------------------
// Alignement mock ↔ serveur (`apps/api/src/core`) : mêmes gardes
// ---------------------------------------------------------------------------

test('session expirée : la commande est refusée', async () => {
  const session = await api.createSession(RESTAURANT, 'table_1');
  // Le mock renvoie l'objet vivant du store : on le vieillit pour simuler une
  // session expirée (aucune horloge injectable dans la façade).
  session.expiresAt = new Date(Date.now() - 1000).toISOString();

  await assert.rejects(
    api.placeOrder({
      sessionId: session.id,
      lines: [{ dishId: 'dish_the_menthe', quantity: 1, removedIngredients: [], addedIngredients: [] }],
    }),
    /Session expirée/
  );
});

test('table inconnue : l’ouverture de session est refusée', async () => {
  await assert.rejects(api.createSession(RESTAURANT, 'table_inconnue'), /Table inconnue/);
});

test('plat indisponible : la commande est refusée', async () => {
  await api.setDishAvailability(RESTAURANT, 'dish_orange', false);
  try {
    const session = await api.createSession(RESTAURANT, 'table_2');
    await assert.rejects(
      api.placeOrder({
        sessionId: session.id,
        lines: [{ dishId: 'dish_orange', quantity: 1, removedIngredients: [], addedIngredients: [] }],
      }),
      /Plat indisponible/
    );
  } finally {
    await api.setDishAvailability(RESTAURANT, 'dish_orange', true);
  }
});

test('clôturer une session libère la table', async () => {
  const session = await api.createSession(RESTAURANT, 'table_1');
  const occupied = (await api.listTables(RESTAURANT)).find((table) => table.number === 1);
  assert.equal(occupied?.status, 'occupied');

  await api.closeSession(session.id);

  const freed = (await api.listTables(RESTAURANT)).find((table) => table.number === 1);
  assert.equal(freed?.status, 'free', 'la table est libérée à la clôture');
});


test('le profil public du restaurant diffuse le logo enregistré', async () => {
  const initial = await api.getRestaurantProfile(RESTAURANT);
  assert.equal('settings' in initial, false, 'les réglages internes ne sont pas publics');

  try {
    await api.updateRestaurant(RESTAURANT, { logoUrl: 'https://cdn.test/logo.png' });
    const profile = await api.getRestaurantProfile(RESTAURANT);
    assert.equal(profile.logoUrl, 'https://cdn.test/logo.png');
    assert.equal(profile.id, RESTAURANT);
  } finally {
    await api.updateRestaurant(RESTAURANT, { logoUrl: null });
  }

  const restored = await api.getRestaurantProfile(RESTAURANT);
  assert.equal(restored.logoUrl, undefined, 'retirer le logo revient au repli');
});

// ---------------------------------------------------------------------------
// CRUD menu : catégories, plats, ingrédients (aligné sur le serveur)
// ---------------------------------------------------------------------------

test('catégories : création en fin de menu, édition, suppression', async () => {
  const before = await api.getMenu(RESTAURANT);
  const maxPosition = Math.max(...before.categories.map((c) => c.position));

  const created = await api.createCategory(RESTAURANT, { name: { fr: '  Tables d’hôte  ' } });
  try {
    assert.match(created.id, /^category_/);
    assert.equal(created.restaurantId, RESTAURANT);
    assert.equal(created.name.fr, 'Tables d’hôte', 'le libellé FR est nettoyé');
    assert.equal(created.position, maxPosition + 1, 'sans position : ajoutée en fin de menu');

    const updated = await api.updateCategory(RESTAURANT, created.id, {
      name: { fr: 'Menus dégustation', en: 'Tasting menus' },
      position: 0,
    });
    assert.equal(updated.name.fr, 'Menus dégustation');
    assert.equal(updated.name.en, 'Tasting menus');
    assert.equal(updated.position, 0);

    const menu = await api.getMenu(RESTAURANT);
    const found = menu.categories.find((c) => c.id === created.id);
    assert.ok(found, 'la catégorie éditée est dans le menu');
    assert.equal(found.name.fr, 'Menus dégustation');
    assert.equal(menu.categories[0]?.id, created.id, 'le menu est trié par position');
  } finally {
    await api.deleteCategory(RESTAURANT, created.id);
  }

  const after = await api.getMenu(RESTAURANT);
  assert.equal(after.categories.some((c) => c.id === created.id), false, 'catégorie supprimée');
});

test('catégories : nom FR obligatoire et cibles inconnues refusées', async () => {
  await assert.rejects(
    api.createCategory(RESTAURANT, { name: { fr: '   ' } }),
    /nom de la catégorie est obligatoire/
  );
  await assert.rejects(
    api.updateCategory(RESTAURANT, 'cat_inconnue', { position: 1 }),
    /Catégorie inconnue/
  );
  await assert.rejects(api.deleteCategory(RESTAURANT, 'cat_inconnue'), /Catégorie inconnue/);
  await assert.rejects(
    api.createCategory('resto_inconnu', { name: { fr: 'Catégorie' } }),
    /Restaurant inconnu/
  );
});

test('catégorie non vide : suppression refusée tant qu’un plat y est rattaché', async () => {
  await assert.rejects(api.deleteCategory(RESTAURANT, 'cat_plats'), /Catégorie non vide/);
  assert.ok(
    (await api.getMenu(RESTAURANT)).categories.some((c) => c.id === 'cat_plats'),
    'la catégorie non vide est conservée'
  );

  const category = await api.createCategory(RESTAURANT, { name: { fr: 'Catégorie éphémère' } });
  let dishId: string | undefined;
  try {
    const dish = await api.createDish(RESTAURANT, {
      categoryId: category.id,
      name: { fr: 'Plat éphémère' },
      description: { fr: '' },
      price: 0,
    });
    dishId = dish.id;

    await assert.rejects(api.deleteCategory(RESTAURANT, category.id), /Catégorie non vide/);

    await api.deleteDish(RESTAURANT, dish.id);
    dishId = undefined;
    await api.deleteCategory(RESTAURANT, category.id);
    assert.equal(
      (await api.getMenu(RESTAURANT)).categories.some((c) => c.id === category.id),
      false,
      'la catégorie vide est supprimée'
    );
  } finally {
    if (dishId) await api.deleteDish(RESTAURANT, dishId).catch(() => undefined);
    await api.deleteCategory(RESTAURANT, category.id).catch(() => undefined);
  }
});

test('plats : création avec ingrédients et valeurs par défaut', async () => {
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_plats',
    name: { fr: '  Tajine de test  ', en: 'Test tagine' },
    description: { fr: 'Un plat de test.' },
    price: 70,
    ingredientIds: ['ing_oignon', 'ing_ail'],
  });
  try {
    assert.match(dish.id, /^dish_/);
    assert.equal(dish.restaurantId, RESTAURANT);
    assert.equal(dish.categoryId, 'cat_plats');
    assert.equal(dish.name.fr, 'Tajine de test', 'le libellé FR est nettoyé');
    assert.equal(dish.name.en, 'Test tagine');
    assert.equal(dish.description.fr, 'Un plat de test.');
    assert.equal(dish.price, 70);
    assert.equal(dish.available, true, 'disponible par défaut');
    assert.deepEqual(dish.allergens, [], 'aucun allergène par défaut');
    assert.equal(dish.photoUrl, undefined);
    assert.deepEqual(dish.ingredients.map((i) => i.id), ['ing_oignon', 'ing_ail']);

    const inMenu = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === dish.id);
    assert.ok(inMenu, 'le plat créé est visible au menu');
    assert.deepEqual(inMenu.ingredients.map((i) => i.name.fr), ['Oignon', 'Ail']);
  } finally {
    await api.deleteDish(RESTAURANT, dish.id);
  }
});

test('plats : allergènes, photo et disponibilité fournis sont conservés', async () => {
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_desserts',
    name: { fr: 'Dessert de test' },
    description: { fr: 'Sucré.' },
    price: 0,
    photoUrl: '/images/dessert-test.jpg',
    allergens: ['gluten', 'nuts'],
    available: false,
  });
  try {
    assert.equal(dish.photoUrl, '/images/dessert-test.jpg');
    assert.deepEqual(dish.allergens, ['gluten', 'nuts']);
    assert.equal(dish.available, false);
    assert.equal(dish.price, 0, 'un prix nul est accepté');
    assert.deepEqual(dish.ingredients, [], 'aucun ingrédient fourni');
  } finally {
    await api.deleteDish(RESTAURANT, dish.id);
  }
});

test('plats : catégorie, nom, prix et ingrédients sont validés', async () => {
  const base = {
    categoryId: 'cat_plats',
    name: { fr: 'Plat valide' },
    description: { fr: '' },
    price: 10,
  };

  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, categoryId: 'cat_inconnue' }),
    /Catégorie inconnue/
  );
  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, name: { fr: '   ' } }),
    /nom du plat est obligatoire/
  );
  await assert.rejects(api.createDish(RESTAURANT, { ...base, price: -1 }), /prix du plat/);
  await assert.rejects(api.createDish(RESTAURANT, { ...base, price: Number.NaN }), /prix du plat/);
  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, price: Number.POSITIVE_INFINITY }),
    /prix du plat/
  );
  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, ingredientIds: ['ing_inconnu'] }),
    /Ingrédient inconnu/
  );

  const menu = await api.getMenu(RESTAURANT);
  assert.equal(
    menu.dishes.filter((d) => d.name.fr === 'Plat valide').length,
    0,
    'aucun plat créé par erreur'
  );
});

test('plats : mise à jour partielle, ingrédients remplacés, photo effacée', async () => {
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_entrees',
    name: { fr: 'Entrée de test' },
    description: { fr: 'Avant.' },
    price: 20,
    photoUrl: '/images/avant.jpg',
    ingredientIds: ['ing_oignon'],
  });
  try {
    const updated = await api.updateDish(RESTAURANT, dish.id, {
      price: 25,
      available: false,
      photoUrl: null,
      allergens: ['eggs'],
      description: { fr: 'Après.' },
      ingredientIds: ['ing_tomate', 'ing_fromage'],
    });
    assert.equal(updated.id, dish.id);
    assert.equal(updated.price, 25);
    assert.equal(updated.available, false);
    assert.equal(updated.photoUrl, undefined, 'photoUrl null efface la photo');
    assert.deepEqual(updated.allergens, ['eggs']);
    assert.equal(updated.description.fr, 'Après.');
    assert.equal(updated.name.fr, 'Entrée de test', 'champ non fourni inchangé');
    assert.deepEqual(
      updated.ingredients.map((i) => i.id),
      ['ing_tomate', 'ing_fromage'],
      'ingredientIds remplace la liste'
    );

    const withPhoto = await api.updateDish(RESTAURANT, dish.id, {
      photoUrl: '/images/apres.jpg',
    });
    assert.equal(withPhoto.photoUrl, '/images/apres.jpg');
    const cleared = await api.updateDish(RESTAURANT, dish.id, { photoUrl: null });
    assert.equal(cleared.photoUrl, undefined);

    const moved = await api.updateDish(RESTAURANT, dish.id, { categoryId: 'cat_desserts' });
    assert.equal(moved.categoryId, 'cat_desserts');
    const inMenu = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === dish.id);
    assert.equal(inMenu?.categoryId, 'cat_desserts');

    // Aucune mise à jour partielle si le payload est invalide.
    await assert.rejects(
      api.updateDish(RESTAURANT, dish.id, { price: 99, ingredientIds: ['ing_inconnu'] }),
      /Ingrédient inconnu/
    );
    assert.equal(
      (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === dish.id)?.price,
      25,
      'le prix reste inchangé après un payload invalide'
    );

    await assert.rejects(api.updateDish(RESTAURANT, 'dish_inconnu', { price: 1 }), /Plat inconnu/);
    await assert.rejects(
      api.updateDish(RESTAURANT, dish.id, { categoryId: 'cat_inconnue' }),
      /Catégorie inconnue/
    );
    await assert.rejects(api.updateDish(RESTAURANT, dish.id, { price: -5 }), /prix du plat/);
  } finally {
    await api.deleteDish(RESTAURANT, dish.id);
  }
});

test('plat supprimé : retiré du menu et des favoris', async () => {
  const deviceId = 'device_test_suppression_plat';
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_boissons',
    name: { fr: 'Boisson de test' },
    description: { fr: '' },
    price: 10,
  });
  await api.addFavorite(deviceId, dish.id);
  assert.deepEqual(
    (await api.listFavorites(deviceId)).map((f) => f.dishId),
    [dish.id]
  );

  await api.deleteDish(RESTAURANT, dish.id);

  assert.equal(
    (await api.getMenu(RESTAURANT)).dishes.some((d) => d.id === dish.id),
    false,
    'le plat supprimé n’est plus au menu'
  );
  assert.deepEqual(
    await api.listFavorites(deviceId),
    [],
    'les favoris qui référençaient le plat sont retirés'
  );
  await assert.rejects(api.deleteDish(RESTAURANT, dish.id), /Plat inconnu/);
});

test('ingrédients : listIngredients, création et valeurs par défaut', async () => {
  const initial = await api.listIngredients(RESTAURANT);
  assert.ok(initial.length >= 10, 'le catalogue de démonstration est exposé');
  assert.ok(initial.some((i) => i.id === 'ing_oignon'));
  assert.ok(
    initial.every((i) => i.name.fr),
    'chaque ingrédient porte un libellé FR'
  );

  // La liste est une copie : muter le résultat ne touche pas le catalogue.
  const first = initial[0];
  assert.ok(first);
  first.name.fr = 'Libellé altéré';
  assert.notEqual(
    (await api.listIngredients(RESTAURANT))[0]?.name.fr,
    'Libellé altéré',
    'le catalogue n’est pas exposé mutable'
  );

  const created = await api.createIngredient(RESTAURANT, { name: { fr: '  Piment  ' } });
  const complete = await api.createIngredient(RESTAURANT, {
    name: { fr: 'Moutarde' },
    price: 2,
    removable: false,
    optional: true,
    allergen: 'mustard',
    available: false,
  });
  try {
    assert.match(created.id, /^ingredient_/);
    assert.equal(created.name.fr, 'Piment', 'le libellé FR est nettoyé');
    assert.equal(created.price, 0, 'prix 0 par défaut');
    assert.equal(created.removable, true);
    assert.equal(created.optional, false);
    assert.equal(created.available, true);
    assert.equal(created.allergen, undefined);

    assert.equal(complete.price, 2);
    assert.equal(complete.removable, false);
    assert.equal(complete.optional, true);
    assert.equal(complete.available, false);
    assert.equal(complete.allergen, 'mustard');

    const catalogue = await api.listIngredients(RESTAURANT);
    assert.ok(catalogue.some((i) => i.id === created.id));
    assert.ok(catalogue.some((i) => i.id === complete.id));
  } finally {
    await api.deleteIngredient(RESTAURANT, created.id).catch(() => undefined);
    await api.deleteIngredient(RESTAURANT, complete.id).catch(() => undefined);
  }
});

test('ingrédient mis à jour : le changement se reflète dans les plats', async () => {
  const ingredient = await api.createIngredient(RESTAURANT, {
    name: { fr: 'Épice de test' },
    price: 3,
    allergen: 'celery',
  });
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_plats',
    name: { fr: 'Plat à épice' },
    description: { fr: 'Test.' },
    price: 50,
    ingredientIds: [ingredient.id],
  });
  try {
    const updated = await api.updateIngredient(RESTAURANT, ingredient.id, {
      name: { fr: 'Épice précieuse', en: 'Precious spice' },
      price: 7,
      available: false,
      removable: false,
      optional: true,
      allergen: null,
    });
    assert.equal(updated.name.fr, 'Épice précieuse');
    assert.equal(updated.price, 7);
    assert.equal(updated.available, false);
    assert.equal(updated.removable, false);
    assert.equal(updated.optional, true);
    assert.equal(updated.allergen, undefined, 'allergen null efface l’allergène');

    const inDish = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === dish.id)
      ?.ingredients[0];
    assert.ok(inDish, 'le plat expose toujours son ingrédient');
    assert.equal(inDish.name.fr, 'Épice précieuse');
    assert.equal(inDish.price, 7);
    assert.equal(inDish.available, false);
    assert.equal(inDish.allergen, undefined);

    const inCatalogue = (await api.listIngredients(RESTAURANT)).find(
      (i) => i.id === ingredient.id
    );
    assert.equal(inCatalogue?.price, 7);

    await assert.rejects(
      api.updateIngredient(RESTAURANT, ingredient.id, { price: -1 }),
      /prix de l’ingrédient/
    );
    await assert.rejects(
      api.updateIngredient(RESTAURANT, 'ing_inconnu', { price: 1 }),
      /Ingrédient inconnu/
    );
  } finally {
    await api.deleteDish(RESTAURANT, dish.id).catch(() => undefined);
    await api.deleteIngredient(RESTAURANT, ingredient.id).catch(() => undefined);
  }
});

test('ingrédient supprimé : retiré du catalogue et des plats', async () => {
  const ingredient = await api.createIngredient(RESTAURANT, {
    name: { fr: 'Ingrédient éphémère' },
    price: 2,
  });
  const dish = await api.createDish(RESTAURANT, {
    categoryId: 'cat_entrees',
    name: { fr: 'Plat avec éphémère' },
    description: { fr: '' },
    price: 30,
    ingredientIds: ['ing_oignon', ingredient.id],
  });
  try {
    assert.deepEqual(
      dish.ingredients.map((i) => i.id),
      ['ing_oignon', ingredient.id]
    );

    await api.deleteIngredient(RESTAURANT, ingredient.id);

    const inMenu = (await api.getMenu(RESTAURANT)).dishes.find((d) => d.id === dish.id);
    assert.ok(inMenu, 'le plat reste au menu');
    assert.deepEqual(
      inMenu.ingredients.map((i) => i.id),
      ['ing_oignon'],
      'seul l’ingrédient supprimé est retiré du plat'
    );
    assert.equal(
      (await api.listIngredients(RESTAURANT)).some((i) => i.id === ingredient.id),
      false,
      'l’ingrédient n’est plus au catalogue'
    );

    await assert.rejects(api.deleteIngredient(RESTAURANT, ingredient.id), /Ingrédient inconnu/);
    await assert.rejects(
      api.createDish(RESTAURANT, {
        categoryId: 'cat_entrees',
        name: { fr: 'Plat orphelin' },
        description: { fr: '' },
        price: 10,
        ingredientIds: [ingredient.id],
      }),
      /Ingrédient inconnu/,
      'un ingrédient supprimé ne peut plus être rattaché'
    );
  } finally {
    await api.deleteDish(RESTAURANT, dish.id).catch(() => undefined);
  }
});

test('ingrédients : nom FR obligatoire et prix validé', async () => {
  await assert.rejects(
    api.createIngredient(RESTAURANT, { name: { fr: '   ' } }),
    /nom de l’ingrédient est obligatoire/
  );
  await assert.rejects(
    api.createIngredient(RESTAURANT, { name: { fr: 'Sucre' }, price: -1 }),
    /prix de l’ingrédient/
  );
  await assert.rejects(
    api.createIngredient(RESTAURANT, { name: { fr: 'Sucre' }, price: Number.NaN }),
    /prix de l’ingrédient/
  );
  await assert.rejects(
    api.createIngredient('resto_inconnu', { name: { fr: 'Sucre' } }),
    /Restaurant inconnu/
  );
  await assert.rejects(api.deleteIngredient(RESTAURANT, 'ing_inconnu'), /Ingrédient inconnu/);
  await assert.rejects(api.listIngredients('resto_inconnu'), /Restaurant inconnu/);
});

test('validations alignées serveur : position, payload vide, allergènes, photo, doublons', async () => {
  const category = await api.createCategory(RESTAURANT, {
    name: { fr: 'Catégorie de validation' },
  });
  try {
    await assert.rejects(
      api.updateCategory(RESTAURANT, category.id, {}),
      /Aucune modification fournie/
    );
    await assert.rejects(
      api.createCategory(RESTAURANT, { name: { fr: 'X' }, position: -1 }),
      /position doit être un entier positif/
    );
    await assert.rejects(
      api.createCategory(RESTAURANT, { name: { fr: 'X' }, position: 1.5 }),
      /position doit être un entier positif/
    );
    await assert.rejects(
      api.createCategory(RESTAURANT, { name: { fr: 'X' }, position: Number.NaN }),
      /position doit être un entier positif/
    );

    // Payload partiellement invalide : aucune modification appliquée.
    await assert.rejects(
      api.updateCategory(RESTAURANT, category.id, { name: { fr: '  ' }, position: 1 }),
      /nom de la catégorie est obligatoire/
    );
    const unchanged = (await api.getMenu(RESTAURANT)).categories.find(
      (c) => c.id === category.id
    );
    assert.equal(unchanged?.name.fr, 'Catégorie de validation');
    assert.equal(unchanged?.position, category.position, 'la position n’a pas bougé');
  } finally {
    await api.deleteCategory(RESTAURANT, category.id).catch(() => undefined);
  }

  await assert.rejects(api.updateDish(RESTAURANT, 'dish_zalouk', {}), /Aucune modification fournie/);
  await assert.rejects(
    api.updateIngredient(RESTAURANT, 'ing_oignon', {}),
    /Aucune modification fournie/
  );

  const base = {
    categoryId: 'cat_plats',
    name: { fr: 'Plat de validation' },
    description: { fr: '' },
    price: 10,
  };
  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, allergens: ['chocolat'] as never }),
    /allergène inconnu/
  );
  await assert.rejects(
    api.createDish(RESTAURANT, { ...base, photoUrl: 'photo.jpg' }),
    /La photo doit être/
  );
  await assert.rejects(
    api.createIngredient(RESTAURANT, {
      name: { fr: 'Ingrédient invalide' },
      allergen: 'chocolat' as never,
    }),
    /allergène inconnu/
  );

  const dish = await api.createDish(RESTAURANT, {
    ...base,
    ingredientIds: ['ing_oignon', 'ing_oignon', 'ing_ail'],
    allergens: ['gluten', 'gluten', 'nuts'],
    photoUrl: '  /images/valide.jpg  ',
  });
  try {
    assert.deepEqual(
      dish.ingredients.map((i) => i.id),
      ['ing_oignon', 'ing_ail'],
      'les ingrédients en double sont dédoublonnés'
    );
    assert.deepEqual(dish.allergens, ['gluten', 'nuts'], 'les allergènes sont dédoublonnés');
    assert.equal(dish.photoUrl, '/images/valide.jpg', 'la photo est nettoyée');
  } finally {
    await api.deleteDish(RESTAURANT, dish.id);
  }
});

test('plat commandé : la suppression est refusée (garde-fou serveur)', async () => {
  const deviceId = 'device_test_plat_commande';
  await api.addFavorite(deviceId, 'dish_tajine_poulet');

  const session = await api.createSession(RESTAURANT, 'table_2');
  await api.placeOrder({
    sessionId: session.id,
    lines: [
      {
        dishId: 'dish_tajine_poulet',
        quantity: 1,
        removedIngredients: [],
        addedIngredients: [],
      },
    ],
  });

  await assert.rejects(
    api.deleteDish(RESTAURANT, 'dish_tajine_poulet'),
    /figure dans des commandes/
  );
  assert.ok(
    (await api.getMenu(RESTAURANT)).dishes.some((d) => d.id === 'dish_tajine_poulet'),
    'le plat commandé est conservé au menu'
  );
  assert.deepEqual(
    (await api.listFavorites(deviceId)).map((f) => f.dishId),
    ['dish_tajine_poulet'],
    'les favoris sont conservés quand la suppression est refusée'
  );

  await api.removeFavorite(deviceId, 'dish_tajine_poulet');
});
