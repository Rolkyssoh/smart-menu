/**
 * Textes de l'écran de suivi de commande (client) : le titre et le message affiché sous
 * le titre suivent le **statut** de la commande.
 *
 *  - titre « Commande reçue ! » jusqu'à « servie », puis « Terminé ! » ;
 *  - message : attente de validation → « Commande validée » (préparation) →
 *    « Vous serez bientôt servis » (prête) → « Bon appétit ! » (servie, mis en avant) ;
 *  - refusée / annulée → message d'échec.
 *
 * Règles pures, testées sans DOM.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Order, OrderStatus, ValidationStatus } from '@resto-qr/types';

import { orderFeedback, orderTitleKey } from '../src/services/order.ts';

const order = (
  status: OrderStatus,
  validation?: ValidationStatus
): Pick<Order, 'status' | 'validation'> => ({ status, validation });

test('le titre reste « Commande reçue ! » jusqu’à « servie », puis devient « Terminé ! »', () => {
  assert.equal(orderTitleKey('received'), 'client.orderReceivedTitle');
  assert.equal(orderTitleKey('in_preparation'), 'client.orderReceivedTitle');
  assert.equal(orderTitleKey('ready'), 'client.orderReceivedTitle');
  assert.equal(orderTitleKey('served'), 'client.orderFinishedTitle');
});

test('commande reçue : attente de validation, validée, ou en attente de préparation', () => {
  assert.deepEqual(orderFeedback(order('received', 'pending')), {
    labelKey: 'client.validationPending',
    tone: 'waiting',
  });
  assert.deepEqual(orderFeedback(order('received', 'approved')), {
    labelKey: 'client.validationApproved',
    tone: 'success',
  });
  assert.deepEqual(orderFeedback(order('received')), {
    labelKey: 'client.orderWaiting',
    tone: 'waiting',
  });
});

test('en préparation : « Commande validée », même si la validation est restée en attente', () => {
  assert.deepEqual(orderFeedback(order('in_preparation', 'pending')), {
    labelKey: 'client.validationApproved',
    tone: 'success',
  });
  assert.deepEqual(orderFeedback(order('in_preparation')), {
    labelKey: 'client.validationApproved',
    tone: 'success',
  });
});

test('prête : « Vous serez bientôt servis »', () => {
  assert.deepEqual(orderFeedback(order('ready')), {
    labelKey: 'client.orderAlmostServed',
    tone: 'ready',
  });
});

test('servie : « Bon appétit ! » mis en avant (ton `served`)', () => {
  assert.deepEqual(orderFeedback(order('served')), {
    labelKey: 'client.bonAppetit',
    tone: 'served',
  });
});

test('refusée / annulée : message d’échec ; brouillon : aucun message', () => {
  assert.deepEqual(orderFeedback(order('refused', 'refused')), {
    labelKey: 'client.validationRefused',
    tone: 'error',
  });
  assert.deepEqual(orderFeedback(order('cancelled')), {
    labelKey: 'client.orderCancelled',
    tone: 'error',
  });
  assert.equal(orderFeedback(order('draft')), null);
});
