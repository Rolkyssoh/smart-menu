/**
 * Suivi de commande en direct côté client : credential de session de table et
 * filtrage des événements reçus sur le canal temps réel.
 *
 * Règles pures, testées in-process : pas de socket, pas de React.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RealtimeEvent } from '@resto-qr/types';
import { isOrderEvent } from '../src/services/order-events.ts';
import { getRealtimeSession, setRealtimeSession } from '../src/services/realtime-session.ts';

const orderEvent = (orderId: string): RealtimeEvent =>
  ({ type: 'order_updated', order: { id: orderId } }) as RealtimeEvent;

const alertEvent = (): RealtimeEvent =>
  ({ type: 'alert_created', alert: { id: 'alert_1' } }) as RealtimeEvent;

test('un événement de commande est reconnu pour la bonne commande seulement', () => {
  assert.equal(isOrderEvent(orderEvent('order_1'), 'order_1'), true);
  assert.equal(isOrderEvent(orderEvent('order_2'), 'order_1'), false);
});

test('une alerte ne déclenche pas le rafraîchissement du suivi de commande', () => {
  assert.equal(isOrderEvent(alertEvent(), 'order_1'), false);
});

test('la session de table sert de credential au canal temps réel', () => {
  setRealtimeSession('session_1');
  assert.equal(getRealtimeSession(), 'session_1');

  setRealtimeSession(null);
  assert.equal(getRealtimeSession(), null, 'la session peut être réinitialisée');
});
