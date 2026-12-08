/**
 * TDD — client-bill-request
 * (feature_list.json : demande d'addition — toute la table, son convive, ou
 *  une partie des convives.)
 *
 * Ce test décrit la logique d'addition AVANT extraction du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BILL_SCOPES, billScopeLabelKey, canRequestBill } from '../src/services/bill.ts';

test('portées d’addition (MVP) : toute la table ou son convive', () => {
  assert.deepEqual([...BILL_SCOPES], ['table', 'guest']);
});

test('addition demandable seulement si des commandes sont facturables', () => {
  assert.equal(canRequestBill({ orderCount: 0, total: 0 }), false, 'session vide');
  assert.equal(canRequestBill({ orderCount: 1, total: 0 }), false, 'montant nul');
  assert.equal(canRequestBill({ orderCount: 2, total: 170 }), true);
});

test('libellé i18n de la portée d’addition', () => {
  assert.equal(billScopeLabelKey('table'), 'client.wholeTable');
  assert.equal(billScopeLabelKey('guest'), 'client.partialOnly');
  assert.equal(billScopeLabelKey('guests'), 'client.partialOnly');
});
