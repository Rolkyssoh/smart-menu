/**
 * TDD — client-diners-management
 * (feature_list.json : ajout de convives pour séparer les commandes d'une table.)
 *
 * Ce test décrit la logique des convives AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Guest } from '@resto-qr/types';

import { canRemoveGuest, currentGuest, nextGuestName } from '../src/services/diners.ts';

const guest = (id: string, name: string): Guest => ({ id, name });

test('nom du prochain convive (« Convive N+1 »)', () => {
  assert.equal(nextGuestName([]), 'Convive 1');
  assert.equal(nextGuestName([guest('g1', 'Convive 1')]), 'Convive 2');
  assert.equal(
    nextGuestName([guest('g1', 'Convive 1'), guest('g2', 'Convive 3')]),
    'Convive 4',
    'on repart du plus grand numéro'
  );
  assert.equal(nextGuestName([guest('g1', 'Autre')]), 'Convive 1');
});

test('convive courant : celui demandé, sinon le premier', () => {
  const guests = [guest('g1', 'Convive 1'), guest('g2', 'Convive 2')];

  assert.equal(currentGuest(guests, 'g2')?.id, 'g2');
  assert.equal(currentGuest(guests, 'inconnu')?.id, 'g1', 'repli sur le premier');
  assert.equal(currentGuest(guests)?.id, 'g1');
  assert.equal(currentGuest([], 'g1'), undefined);
});

test('au moins un convive doit rester', () => {
  assert.equal(canRemoveGuest([]), false);
  assert.equal(canRemoveGuest([guest('g1', 'Convive 1')]), false);
  assert.equal(canRemoveGuest([guest('g1', 'Convive 1'), guest('g2', 'Convive 2')]), true);
});
