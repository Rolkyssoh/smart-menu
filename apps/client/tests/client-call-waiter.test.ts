/**
 * TDD — client-call-waiter
 * (feature_list.json : le client appelle un serveur ; le terminal est alerté.
 *  Ici : libellés d'alerte et anti-spam entre deux appels.)
 *
 * Ce test décrit la logique AVANT extraction du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DeviceStorage } from '../src/services/device.ts';
import {
  ALERT_COOLDOWN_MS,
  alertCooldownRemaining,
  alertTypeLabelKey,
  canSendAlert,
  persistLastAlertAt,
  readLastAlertAt,
} from '../src/services/alerts.ts';

class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('libellés i18n des alertes', () => {
  assert.equal(alertTypeLabelKey('call_waiter'), 'client.callWaiter');
  assert.equal(alertTypeLabelKey('bill_request'), 'client.askBill');
  assert.equal(alertTypeLabelKey('payment_request'), 'client.jePaie');
});

test('premier appel : autorisé', () => {
  assert.equal(canSendAlert(null, Date.now()), true);
});

test('anti-spam : refusé pendant le délai, autorisé après', () => {
  const now = Date.parse('2026-11-12T12:00:00.000Z');
  const recent = new Date(now - 5_000).toISOString();
  const expired = new Date(now - ALERT_COOLDOWN_MS - 1).toISOString();

  assert.equal(canSendAlert(recent, now), false);
  assert.equal(canSendAlert(expired, now), true);
});

test('date invalide : on autorise (dégradation)', () => {
  assert.equal(canSendAlert('pas une date', Date.now()), true);
});

test('temps restant avant un nouvel appel', () => {
  const now = Date.parse('2026-11-12T12:00:00.000Z');

  assert.equal(alertCooldownRemaining(null, now), 0);
  assert.equal(
    alertCooldownRemaining(new Date(now - 10_000).toISOString(), now),
    ALERT_COOLDOWN_MS - 10_000
  );
  assert.equal(
    alertCooldownRemaining(new Date(now - ALERT_COOLDOWN_MS).toISOString(), now),
    0,
    'délai écoulé → disponible'
  );
});

test('le dernier appel est mémorisé par type d’alerte', () => {
  const storage = new MemoryStorage();
  assert.equal(readLastAlertAt(storage, 'call_waiter'), null);

  persistLastAlertAt(storage, 'call_waiter', '2026-11-12T12:00:00.000Z');

  assert.equal(readLastAlertAt(storage, 'call_waiter'), '2026-11-12T12:00:00.000Z');
  assert.equal(readLastAlertAt(storage, 'bill_request'), null, 'indépendant par type');
});
