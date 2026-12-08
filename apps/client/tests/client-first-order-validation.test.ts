/**
 * TDD — client-first-order-validation
 * (feature_list.json : la 1re commande d'une session est soumise à validation ;
 *  le client voit l'état de la validation.)
 *
 * Ce test décrit les indicateurs de validation AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isAwaitingValidation,
  isValidationRefused,
  validationLabelKey,
} from '../src/services/validation.ts';

test('libellés i18n des états de validation', () => {
  assert.equal(validationLabelKey('pending'), 'client.validationPending');
  assert.equal(validationLabelKey('approved'), 'client.validationApproved');
  assert.equal(validationLabelKey('refused'), 'client.validationRefused');
});

test('une commande est « en attente » seulement au statut pending', () => {
  assert.equal(isAwaitingValidation({ validation: 'pending' }), true);
  assert.equal(isAwaitingValidation({ validation: 'approved' }), false);
  assert.equal(isAwaitingValidation({ validation: 'refused' }), false);
  assert.equal(isAwaitingValidation({}), false, 'sans validation (commandes suivantes)');
});

test('une commande est « refusée » seulement au statut refused', () => {
  assert.equal(isValidationRefused({ validation: 'refused' }), true);
  assert.equal(isValidationRefused({ validation: 'pending' }), false);
  assert.equal(isValidationRefused({}), false);
});
