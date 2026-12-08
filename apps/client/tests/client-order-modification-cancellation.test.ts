/**
 * TDD — client-order-modification-cancellation
 * (feature_list.json : le client modifie ou annule sa commande tant qu'elle est
 *  au statut « Reçue » ; ensuite, seule une annulation par le personnel est possible.)
 *
 * Ce test décrit les gardes AVANT l'implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrderStatus } from '@resto-qr/types';

import { canCancelOrder, canModifyOrder } from '../src/services/order.ts';

const NOT_RECEIVED: OrderStatus[] = [
  'draft',
  'in_preparation',
  'ready',
  'served',
  'cancelled',
  'refused',
];

test('modifiable uniquement au statut « reçue »', () => {
  assert.equal(canModifyOrder('received'), true);

  for (const status of NOT_RECEIVED) {
    assert.equal(canModifyOrder(status), false, `${status} ne doit pas être modifiable`);
  }
});

test('annulable par le client uniquement au statut « reçue »', () => {
  assert.equal(canCancelOrder('received'), true);

  for (const status of NOT_RECEIVED) {
    assert.equal(canCancelOrder(status), false, `${status} : seule l’annulation par le personnel`);
  }
});
