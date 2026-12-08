/**
 * TDD — client-order-tracking
 * (feature_list.json : suivi en temps réel — reçue, en préparation, prête, servie.)
 *
 * Ce test décrit la chronologie calculée à partir du statut AVANT extraction
 * du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrderStatus, OrderStatusChange } from '@resto-qr/types';

import {
  ORDER_FLOW,
  isTerminalOrder,
  orderProgress,
  orderTimeline,
} from '../src/services/order.ts';

const states = (status: OrderStatus): string[] =>
  orderTimeline(status).map((step) => step.state);

test('4 étapes de suivi, dans l’ordre du cycle de vie', () => {
  assert.deepEqual([...ORDER_FLOW], ['received', 'in_preparation', 'ready', 'served']);
});

test('reçue : « reçue » validée, « en préparation » en cours', () => {
  assert.deepEqual(states('received'), ['done', 'current', 'todo', 'todo']);
});

test('en préparation / prête : l’étape suivante devient courante', () => {
  assert.deepEqual(states('in_preparation'), ['done', 'done', 'current', 'todo']);
  assert.deepEqual(states('ready'), ['done', 'done', 'done', 'current']);
});

test('servie : toutes les étapes sont validées', () => {
  assert.deepEqual(states('served'), ['done', 'done', 'done', 'done']);
});

test('orderProgress compte les étapes validées', () => {
  assert.equal(orderProgress('received'), 1);
  assert.equal(orderProgress('in_preparation'), 2);
  assert.equal(orderProgress('ready'), 3);
  assert.equal(orderProgress('served'), 4);
  assert.equal(orderProgress('draft'), 0);
});

test('annulée / refusée : statut terminal, aucune étape en cours', () => {
  assert.equal(isTerminalOrder('cancelled'), true);
  assert.equal(isTerminalOrder('refused'), true);
  assert.equal(isTerminalOrder('ready'), false);

  assert.deepEqual(states('cancelled'), ['todo', 'todo', 'todo', 'todo']);
  assert.deepEqual(states('refused'), ['todo', 'todo', 'todo', 'todo']);
});

test('les horodatages viennent de l’historique de la commande', () => {
  const history: OrderStatusChange[] = [
    { status: 'received', at: '2026-11-12T12:00:00.000Z' },
    { status: 'in_preparation', at: '2026-11-12T12:05:00.000Z' },
  ];

  const timeline = orderTimeline('in_preparation', history);

  assert.equal(timeline[0]?.at, '2026-11-12T12:00:00.000Z');
  assert.equal(timeline[1]?.at, '2026-11-12T12:05:00.000Z');
  assert.equal(timeline[2]?.at, undefined, 'étape à venir : pas d’horodatage');
});

test('chaque étape expose sa clé de traduction et son index', () => {
  const timeline = orderTimeline('received');

  assert.deepEqual(
    timeline.map((step) => step.labelKey),
    ['client.stepReceived', 'client.stepPreparing', 'client.stepReady', 'client.stepServed']
  );
  assert.deepEqual(
    timeline.map((step) => step.index),
    [0, 1, 2, 3]
  );
});
