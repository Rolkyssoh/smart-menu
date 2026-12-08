/**
 * TDD — client-unavailable-item-handling
 * (feature_list.json : le personnel signale un élément manquant ; le client est
 *  informé et peut retirer la ligne concernée.)
 *
 * Ce test décrit la logique des lignes indisponibles AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Order, OrderLine } from '@resto-qr/types';

import {
  hasUnavailableLines,
  totalWithoutLine,
  unavailableLines,
} from '../src/services/unavailable.ts';

const line = (id: string, lineTotal: number, unavailable = false): OrderLine => ({
  id,
  dishId: `dish_${id}`,
  dishName: `Plat ${id}`,
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
  unitPrice: lineTotal,
  lineTotal,
  unavailable,
});

const order = (): Pick<Order, 'lines'> => ({
  lines: [line('a', 85), line('b', 25, true), line('c', 30)],
});

test('lignes signalées indisponibles', () => {
  assert.deepEqual(
    unavailableLines(order()).map((l) => l.id),
    ['b']
  );
});

test('aucune ligne indisponible quand rien n’est signalé', () => {
  assert.deepEqual(unavailableLines({ lines: [line('a', 85)] }), []);
  assert.equal(hasUnavailableLines({ lines: [line('a', 85)] }), false);
  assert.equal(hasUnavailableLines(order()), true);
});

test('total recalculé sans la ligne retirée', () => {
  assert.equal(totalWithoutLine(order(), 'b'), 115, '85 + 30');
  assert.equal(totalWithoutLine(order(), 'inconnue'), 140, 'ligne inconnue → total inchangé');
});
