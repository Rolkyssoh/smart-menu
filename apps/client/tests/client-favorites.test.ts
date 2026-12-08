/**
 * TDD — client-favorites
 * (feature_list.json : ajout/retrait d'un plat en favori, favoris retrouvés
 *  à chaque visite, rattachés au device.)
 *
 * Ce test décrit la logique des favoris AVANT extraction du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DeviceStorage } from '../src/services/device.ts';
import {
  FAVORITES_STORAGE_KEY,
  hasFavorite,
  parseFavorites,
  persistFavorites,
  readFavorites,
  serializeFavorites,
  toggleFavorite,
} from '../src/services/favorites.ts';

class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('ajout puis retrait d’un favori, sans muter l’ensemble source', () => {
  const initial = new Set<string>();

  const added = toggleFavorite(initial, 'dish_tajine');
  assert.equal(hasFavorite(added, 'dish_tajine'), true);
  assert.equal(initial.size, 0, 'l’ensemble source ne doit pas être modifié');

  const removed = toggleFavorite(added, 'dish_tajine');
  assert.equal(hasFavorite(removed, 'dish_tajine'), false);
  assert.equal(added.size, 1, 'l’ensemble intermédiaire ne doit pas être modifié');
});

test('sérialisation puis relecture : mêmes favoris', () => {
  const favorites = new Set(['dish_tajine', 'dish_salade']);

  const restored = parseFavorites(serializeFavorites(favorites));

  assert.deepEqual([...restored].sort(), ['dish_salade', 'dish_tajine']);
});

test('données invalides ignorées (stockage corrompu)', () => {
  assert.equal(parseFavorites(null).size, 0, 'aucune valeur');
  assert.equal(parseFavorites('pas du json').size, 0, 'JSON invalide');
  assert.equal(parseFavorites('{"a": 1}').size, 0, 'pas un tableau');

  assert.deepEqual(
    [...parseFavorites('["a", 1, "b"]')].sort(),
    ['a', 'b'],
    'les entrées non textuelles sont ignorées'
  );
});

test('lecture du stockage local : vide si absent, rempli si présent', () => {
  const storage = new MemoryStorage();
  assert.equal(readFavorites(storage).size, 0);

  storage.setItem(FAVORITES_STORAGE_KEY, '["dish_tajine"]');
  assert.equal(hasFavorite(readFavorites(storage), 'dish_tajine'), true);
});

test('persistance : les favoris sont relus à la visite suivante', () => {
  const storage = new MemoryStorage();

  persistFavorites(storage, new Set(['dish_orange']));

  assert.equal(storage.getItem(FAVORITES_STORAGE_KEY), '["dish_orange"]');
  assert.equal(hasFavorite(readFavorites(storage), 'dish_orange'), true);
});
