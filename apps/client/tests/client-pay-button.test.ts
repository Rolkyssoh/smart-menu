/**
 * TDD — client-pay-button
 * (feature_list.json : bouton « Je paie » — espèces/carte, ce que le client
 *  règle, demande envoyée au restaurant.)
 *
 * Ce test décrit la logique de sélection de paiement AVANT extraction du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OrderStatus } from '@resto-qr/types';

import {
  DEFAULT_PAYMENT_SELECTION,
  PAYMENT_MODES,
  PAYMENT_SCOPES,
  PAYMENT_STATUS_FLOW,
  isPayable,
  isPaymentComplete,
  paymentStatusLabelKey,
  paymentStatusStep,
  scopeLabelKey,
} from '../src/services/payment.ts';

test('modes de paiement : espèces et carte', () => {
  assert.deepEqual([...PAYMENT_MODES], ['cash', 'card']);
});

test('portées proposées (MVP) : toute la table ou son propre convive', () => {
  assert.deepEqual([...PAYMENT_SCOPES], ['table', 'guest']);
});

test('sélection par défaut : espèces + toute la table', () => {
  assert.deepEqual(DEFAULT_PAYMENT_SELECTION, { mode: 'cash', scope: 'table' });
});

test('le paiement n’est possible que pour une commande validée', () => {
  const payable: OrderStatus[] = ['received', 'in_preparation', 'ready', 'served'];
  for (const status of payable) {
    assert.equal(isPayable({ status }), true, `${status} doit être payable`);
  }

  const notPayable: OrderStatus[] = ['draft', 'cancelled', 'refused'];
  for (const status of notPayable) {
    assert.equal(isPayable({ status }), false, `${status} ne doit pas être payable`);
  }
});

test('libellé i18n de la portée de paiement', () => {
  assert.equal(scopeLabelKey('table'), 'client.wholeTable');
  assert.equal(scopeLabelKey('guest'), 'client.partialOnly');
  assert.equal(scopeLabelKey('guests'), 'client.partialOnly');
});

test('cycle de vie de la demande : envoyée → serveur en route → payé', () => {
  assert.deepEqual([...PAYMENT_STATUS_FLOW], ['sent', 'waiter_on_the_way', 'paid']);
  assert.equal(paymentStatusStep('sent'), 0);
  assert.equal(paymentStatusStep('waiter_on_the_way'), 1);
  assert.equal(paymentStatusStep('paid'), 2);
});

test('libellés i18n des états de paiement', () => {
  assert.equal(paymentStatusLabelKey('sent'), 'client.paymentStatusSent');
  assert.equal(paymentStatusLabelKey('waiter_on_the_way'), 'client.paymentStatusWaiter');
  assert.equal(paymentStatusLabelKey('paid'), 'client.paymentStatusPaid');
});

test('paiement terminé uniquement à l’état « payé »', () => {
  assert.equal(isPaymentComplete('paid'), true);
  assert.equal(isPaymentComplete('sent'), false);
  assert.equal(isPaymentComplete('waiter_on_the_way'), false);
});
