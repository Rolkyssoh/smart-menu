/**
 * TDD — client-reorder-during-meal
 * (feature_list.json : le client passe une nouvelle commande sur la même
 *  session, sans se réauthentifier.)
 *
 * Ce test décrit la validité de la session AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from '@resto-qr/types';

import { isSessionActive, sessionRemainingMs } from '../src/services/session.ts';

const session = (expiresAt: string): Session => ({
  id: 'session_1',
  restaurantId: 'resto_1',
  tableId: 'table_8',
  tableNumber: 8,
  guests: [{ id: 'guest_1', name: 'Convive 1' }],
  createdAt: '2026-11-12T12:00:00.000Z',
  expiresAt,
});

const NOW = Date.parse('2026-11-12T12:30:00.000Z');

test('session active tant que l’expiration est dans le futur', () => {
  assert.equal(isSessionActive(session('2026-11-12T13:00:00.000Z'), NOW), true);
  assert.equal(isSessionActive(session('2026-11-12T12:00:00.000Z'), NOW), false, 'expirée à l’instant');
  assert.equal(isSessionActive(session('2026-11-12T11:00:00.000Z'), NOW), false, 'expirée');
});

test('temps restant avant expiration', () => {
  assert.equal(
    sessionRemainingMs(session('2026-11-12T13:00:00.000Z'), NOW),
    30 * 60 * 1000
  );
  assert.equal(sessionRemainingMs(session('2026-11-12T12:00:00.000Z'), NOW), 0);
});

test('date d’expiration invalide → session considérée expirée', () => {
  assert.equal(isSessionActive(session('pas une date'), NOW), false);
  assert.equal(sessionRemainingMs(session('pas une date'), NOW), 0);
});
