/**
 * TDD — client-weak-network-resilience
 * (feature_list.json : le menu reste consultable pendant une coupure brève et
 *  l'interface se resynchronise au retour de la connexion.)
 *
 * Ce test décrit les helpers réseau AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canRetry, isOffline, retryDelayMs } from '../src/services/network.ts';

test('détection hors ligne', () => {
  assert.equal(isOffline(true), false, 'en ligne');
  assert.equal(isOffline(false), true, 'hors ligne');
});

test('délai de réessai : backoff exponentiel plafonné', () => {
  assert.equal(retryDelayMs(0), 1000);
  assert.equal(retryDelayMs(1), 2000);
  assert.equal(retryDelayMs(2), 4000);
  assert.equal(retryDelayMs(3), 8000);
  assert.equal(retryDelayMs(10), 15_000, 'plafonné à 15 s');
  assert.equal(retryDelayMs(-1), 1000, 'tentative négative ramenée à 0');
});

test('nombre de tentatives limité', () => {
  assert.equal(canRetry(0), true);
  assert.equal(canRetry(2), true);
  assert.equal(canRetry(3), false, '3 tentatives par défaut');
  assert.equal(canRetry(3, 5), true, 'limite personnalisable');
});
