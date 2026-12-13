/**
 * Règle d'accès au canal temps réel : qui reçoit quel événement.
 *
 * C'est l'isolation multi-tenant appliquée au WebSocket : ni un terminal ni un client
 * ne doivent recevoir les commandes d'un autre restaurant / d'une autre table. Règle
 * pure, donc testable sans socket.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RealtimeEvent } from '@resto-qr/types';
import { canReceive, eventRestaurantId } from '../src/http/realtime-access.ts';

const orderEvent = (restaurantId: string, sessionId?: string): RealtimeEvent =>
  ({ type: 'order_created', order: { id: 'order_1', restaurantId, sessionId } }) as RealtimeEvent;

const alertEvent = (restaurantId: string): RealtimeEvent =>
  ({
    type: 'alert_created',
    alert: { id: 'alert_1', restaurantId, type: 'call_waiter', handled: false },
  }) as RealtimeEvent;

const manager = { kind: 'staff' as const, user: { role: 'manager' as const, restaurantId: 'resto_1' } };
const admin = {
  kind: 'staff' as const,
  user: { role: 'platform_admin' as const, restaurantId: undefined },
};
const guest = (sessionId: string) => ({ kind: 'guest' as const, sessionId });

test('le restaurant concerné est lu sur l’événement', () => {
  assert.equal(eventRestaurantId(orderEvent('resto_1')), 'resto_1');
  assert.equal(eventRestaurantId(alertEvent('resto_2')), 'resto_2');
});

test('le personnel reçoit les événements de son restaurant', () => {
  assert.equal(canReceive(orderEvent('resto_1'), manager), true);
  assert.equal(canReceive(alertEvent('resto_1'), manager), true);
});

test('le personnel ne reçoit pas les événements d’un autre restaurant', () => {
  assert.equal(canReceive(orderEvent('resto_2'), manager), false);
  assert.equal(canReceive(alertEvent('resto_2'), manager), false);
});

test('le super-admin plateforme reçoit tous les restaurants', () => {
  assert.equal(canReceive(orderEvent('resto_1'), admin), true);
  assert.equal(canReceive(alertEvent('resto_99'), admin), true);
});

test('un invité reçoit les événements de sa session de table', () => {
  assert.equal(canReceive(orderEvent('resto_1', 'session_1'), guest('session_1')), true);
});

test('un invité ne reçoit pas les commandes d’une autre table', () => {
  assert.equal(canReceive(orderEvent('resto_1', 'session_2'), guest('session_1')), false);
  assert.equal(canReceive(orderEvent('resto_1'), guest('session_1')), false, 'sans session');
});

test('un invité ne reçoit jamais les alertes du personnel', () => {
  assert.equal(canReceive(alertEvent('resto_1'), guest('session_1')), false);
});
