/**
 * TDD — client-returning-device-recognition
 * (feature_list.json : aux visites suivantes, l'app lit l'identifiant stocké,
 *  l'API retrouve le device et aucun nouveau device n'est créé.)
 *
 * Ce test décrit la reconnaissance du device AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEVICE_ID_STORAGE_KEY,
  type DeviceRegistryClient,
  type DeviceStorage,
  resolveDeviceIdentity,
} from '../src/services/device.ts';

class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

class FakeRegistry implements DeviceRegistryClient {
  readonly devices = new Map<string, { id: string }>();
  getDeviceCalls = 0;
  readonly registerCalls: { id: string; type: 'client' }[] = [];

  async getDevice(deviceId: string) {
    this.getDeviceCalls += 1;
    return this.devices.get(deviceId);
  }

  async registerDevice(payload: { id: string; type: 'client' }) {
    this.registerCalls.push(payload);
    this.devices.set(payload.id, { id: payload.id });
    return this.devices.get(payload.id);
  }
}

const FIXED_ID = '11111111-1111-4111-8111-111111111111';

test('première visite : identifiant créé puis enregistré, device non connu', async () => {
  const storage = new MemoryStorage();
  const registry = new FakeRegistry();

  const resolved = await resolveDeviceIdentity(storage, registry, () => FIXED_ID);

  assert.equal(resolved.deviceId, FIXED_ID);
  assert.equal(resolved.isReturning, false, 'première visite');
  assert.equal(storage.getItem(DEVICE_ID_STORAGE_KEY), FIXED_ID);
  assert.deepEqual(registry.registerCalls, [{ id: FIXED_ID, type: 'client' }]);
});

test('visite suivante : device retrouvé en base, aucun nouvel identifiant', async () => {
  const storage = new MemoryStorage();
  storage.setItem(DEVICE_ID_STORAGE_KEY, FIXED_ID);
  const registry = new FakeRegistry();
  registry.devices.set(FIXED_ID, { id: FIXED_ID });

  const resolved = await resolveDeviceIdentity(storage, registry, () => 'jamais-appelé');

  assert.equal(resolved.deviceId, FIXED_ID);
  assert.equal(resolved.isReturning, true, 'le device est déjà connu');
  assert.equal(registry.getDeviceCalls, 1);
  assert.deepEqual(registry.registerCalls, [{ id: FIXED_ID, type: 'client' }], 'lastSeenAt mis à jour');
});

test('identifiant local inconnu de l’API (stockage restauré) : réenregistré', async () => {
  const storage = new MemoryStorage();
  storage.setItem(DEVICE_ID_STORAGE_KEY, FIXED_ID);
  const registry = new FakeRegistry();

  const resolved = await resolveDeviceIdentity(storage, registry, () => 'jamais-appelé');

  assert.equal(resolved.deviceId, FIXED_ID);
  assert.equal(resolved.isReturning, false, 'inconnu côté serveur');
  assert.deepEqual(registry.registerCalls, [{ id: FIXED_ID, type: 'client' }]);
});
