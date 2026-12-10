/**
 * Appareils anonymes, favoris et historique par appareil (`apps/api/src/core/devices.ts`).
 *
 * Ces routes permettent à la PWA client de retrouver, à chaque visite, les favoris et
 * les commandes de l'appareil identifié par un UUID local.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '../src/core/index.ts';
import { makeApi } from './fixtures.ts';

const isApiError = (status: number) => (error: unknown) =>
  error instanceof ApiError && error.status === status;

test('un appareil est enregistré puis reconnu, sans perdre sa date de création', async () => {
  const { api } = makeApi();
  const first = await api.registerDevice({ id: 'device_abc', type: 'client', platform: 'ios' });
  const again = await api.registerDevice({ id: 'device_abc', type: 'client' });

  assert.equal(first.id, 'device_abc');
  assert.equal(again.createdAt, first.createdAt, 'la création est conservée');
  assert.ok(again.lastSeenAt >= first.lastSeenAt, 'la dernière visite est actualisée');
  assert.equal((await api.getDevice('device_abc'))?.platform, undefined, 'la plateforme suit la dernière visite');
});

test("un appareil sans identifiant ou d'un type inconnu est refusé (400)", async () => {
  const { api } = makeApi();
  await assert.rejects(api.registerDevice({ id: '   ', type: 'client' }), isApiError(400));
  await assert.rejects(
    api.registerDevice({ id: 'device_x', type: 'tablet' as never }),
    isApiError(400)
  );
});

test('les favoris sont idempotents et supprimables', async () => {
  const { api } = makeApi();
  await api.registerDevice({ id: 'device_fav', type: 'client' });

  const favorite = await api.addFavorite('device_fav', 'dish_tajine');
  const duplicate = await api.addFavorite('device_fav', 'dish_tajine');
  assert.equal(duplicate.createdAt, favorite.createdAt, 'aucun doublon');

  await api.addFavorite('device_fav', 'dish_couscous');
  assert.equal((await api.listFavorites('device_fav')).length, 2);

  await api.removeFavorite('device_fav', 'dish_tajine');
  const remaining = await api.listFavorites('device_fav');
  assert.deepEqual(remaining.map((item) => item.dishId), ['dish_couscous']);
});

test("l'historique par appareil ne contient que les commandes de cet appareil", async () => {
  const { api } = makeApi();
  await api.registerDevice({ id: 'device_history', type: 'client' });
  await api.registerDevice({ id: 'device_other', type: 'client' });

  const session = await api.createSession('resto_1', 'table_1');
  await api.placeOrder({
    sessionId: session.id,
    guestId: session.guests[0]?.id,
    deviceId: 'device_history',
    lines: [{ dishId: 'dish_tajine', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  await api.placeOrder({
    sessionId: session.id,
    guestId: session.guests[0]?.id,
    lines: [{ dishId: 'dish_couscous', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });

  const history = await api.listOrdersByDevice('device_history');
  assert.equal(history.length, 1, 'seule la commande de cet appareil est listée');
  assert.equal(history[0]?.deviceId, 'device_history');
  assert.deepEqual(await api.listOrdersByDevice('device_other'), []);
});

test("l'historique d'un appareil inconnu est refusé (404)", async () => {
  const { api } = makeApi();
  await assert.rejects(api.listOrdersByDevice('device_inconnu'), isApiError(404));
});
