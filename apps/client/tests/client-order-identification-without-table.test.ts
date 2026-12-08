/**
 * TDD — client-order-identification-without-table
 * (feature_list.json : en mode sans table, commandes/alertes/paiements sont
 *  identifiés par un numéro de commande.)
 *
 * Ce test décrit le choix de l'identifiant d'alerte AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { alertTarget } from '../src/services/alerts.ts';

test('la table prime quand elle existe', () => {
  assert.deepEqual(alertTarget(8, 101), { tableNumber: 8 });
});

test('mode sans table : le numéro de commande est utilisé', () => {
  assert.deepEqual(alertTarget(undefined, 101), { orderNumber: 101 });
  assert.deepEqual(alertTarget(null, 101), { orderNumber: 101 });
});

test('aucun identifiant disponible → null', () => {
  assert.equal(alertTarget(undefined, undefined), null);
  assert.equal(alertTarget(null, null), null);
});
