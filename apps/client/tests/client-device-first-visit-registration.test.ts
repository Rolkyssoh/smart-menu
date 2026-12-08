/**
 * TDD — client-device-first-visit-registration
 * (feature_list.json : identifiant de device généré à la première visite,
 *  stocké dans le stockage local, relu ensuite sans être recréé.)
 *
 * Ce test décrit le comportement attendu AVANT l'implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEVICE_ID_STORAGE_KEY,
  getOrCreateDeviceId,
  type DeviceStorage,
} from '../src/services/device.ts';

/** Faux stockage local en mémoire (aucun DOM requis). */
class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FIXED_ID = '11111111-1111-4111-8111-111111111111';

test('première visite : génère un identifiant, le stocke et signale isNew', () => {
  const storage = new MemoryStorage();

  const result = getOrCreateDeviceId(storage, () => FIXED_ID);

  assert.equal(result.isNew, true, 'la première visite crée le device');
  assert.equal(result.deviceId, FIXED_ID);
  assert.equal(
    storage.getItem(DEVICE_ID_STORAGE_KEY),
    FIXED_ID,
    "l'identifiant est persisté dans le stockage local"
  );
});

test('visite suivante : relit l’identifiant stocké sans le régénérer', () => {
  const storage = new MemoryStorage();
  storage.setItem(DEVICE_ID_STORAGE_KEY, FIXED_ID);
  let generated = 0;

  const result = getOrCreateDeviceId(storage, () => {
    generated += 1;
    return 'autre-id';
  });

  assert.equal(result.isNew, false, 'un device existant n’est pas recréé');
  assert.equal(result.deviceId, FIXED_ID);
  assert.equal(generated, 0, 'le générateur ne doit pas être appelé');
  assert.equal(storage.getItem(DEVICE_ID_STORAGE_KEY), FIXED_ID, 'la valeur stockée reste inchangée');
});

test('sans générateur injecté, l’identifiant est un UUID v4 valide', () => {
  const first = getOrCreateDeviceId(new MemoryStorage());
  const second = getOrCreateDeviceId(new MemoryStorage());

  assert.match(first.deviceId, UUID_V4, 'UUID v4 attendu');
  assert.match(second.deviceId, UUID_V4, 'UUID v4 attendu');
  assert.notEqual(first.deviceId, second.deviceId, 'deux devices distincts → deux identifiants');
});

test('identifiant stocké vide ou corrompu : régénère à la place', () => {
  for (const corrupted of ['', '   ']) {
    const storage = new MemoryStorage();
    storage.setItem(DEVICE_ID_STORAGE_KEY, corrupted);

    const result = getOrCreateDeviceId(storage, () => FIXED_ID);

    assert.equal(result.isNew, true, `valeur « ${corrupted} » inutilisable → nouveau device`);
    assert.equal(result.deviceId, FIXED_ID);
    assert.equal(storage.getItem(DEVICE_ID_STORAGE_KEY), FIXED_ID, 'le stockage est réparé');
  }
});
