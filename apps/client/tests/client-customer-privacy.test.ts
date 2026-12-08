/**
 * TDD — client-customer-privacy
 * (feature_list.json : aucune donnée personnelle demandée ; seul un identifiant
 *  anonyme de device est conservé, avec une mention d'information.)
 *
 * Ce test décrit l'inventaire du stockage local AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DeviceStorage } from '../src/services/device.ts';
import { isAnonymousDeviceId, storageKeysUsed, storedKeys } from '../src/services/privacy.ts';

class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('les clés utilisées sont anonymes et préfixées', () => {
  const keys = storageKeysUsed();

  assert.ok(keys.length >= 4, 'device + langue + favoris + alertes');
  for (const key of keys) {
    assert.ok(key.startsWith('resto-qr:'), `clé préfixée : ${key}`);
    assert.ok(!/email|phone|name|address|birth/i.test(key), `aucune donnée personnelle : ${key}`);
  }

  assert.ok(keys.includes('resto-qr:device-id'));
  assert.ok(keys.includes('resto-qr:language'));
  assert.ok(keys.includes('resto-qr:favorites'));
});

test('seules les clés réellement présentes sont listées', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(storedKeys(storage), []);

  storage.setItem('resto-qr:language', 'fr');
  assert.deepEqual(storedKeys(storage), ['resto-qr:language']);
});

test('l’identifiant de device est un UUID anonyme', () => {
  assert.equal(isAnonymousDeviceId('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isAnonymousDeviceId('mon-nom'), false);
  assert.equal(isAnonymousDeviceId(''), false);
});
