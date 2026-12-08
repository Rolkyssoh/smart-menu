/**
 * TDD — client-session-management
 * (feature_list.json : session liée à la table, expirée après inactivité ou
 *  clôturée par le personnel.)
 *
 * Ce test décrit les gardes de session AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from '@resto-qr/types';

import { canUseSession, isSessionClosed } from '../src/services/session.ts';

const session = (over: Partial<Session> = {}): Session => ({
  id: 'session_1',
  restaurantId: 'resto_1',
  tableId: 'table_8',
  tableNumber: 8,
  guests: [{ id: 'guest_1', name: 'Convive 1' }],
  createdAt: '2026-11-12T12:00:00.000Z',
  expiresAt: '2026-11-12T16:00:00.000Z',
  ...over,
});

const NOW = Date.parse('2026-11-12T12:30:00.000Z');

test('session clôturée par le personnel', () => {
  assert.equal(isSessionClosed(session()), false, 'session ouverte');
  assert.equal(isSessionClosed(session({ closedAt: '2026-11-12T12:10:00.000Z' })), true);
});

test('session utilisable : ni clôturée, ni expirée', () => {
  assert.equal(canUseSession(session(), NOW), true);
  assert.equal(
    canUseSession(session({ closedAt: '2026-11-12T12:10:00.000Z' }), NOW),
    false,
    'clôturée'
  );
  assert.equal(
    canUseSession(session({ expiresAt: '2026-11-12T12:00:00.000Z' }), NOW),
    false,
    'expirée'
  );
});
