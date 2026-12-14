/**
 * Formulaire de plat : sélection des ingrédients (dont l'ingrédient créé sur place).
 *
 * Règles pures, testées in-process : le rendu React et le formulaire d'ingrédient
 * partagé ne s'exécutent pas ici.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { selectIngredient, toggleIngredient } from '../src/services/menu-form.ts';

test('un ingrédient créé depuis le formulaire de plat est ajouté à la sélection', () => {
  assert.deepEqual(selectIngredient(['ing_olives'], 'ing_menthe'), ['ing_olives', 'ing_menthe']);
  assert.deepEqual(selectIngredient([], 'ing_menthe'), ['ing_menthe']);
});

test('un ingrédient déjà sélectionné n’est pas ajouté deux fois', () => {
  assert.deepEqual(selectIngredient(['ing_olives', 'ing_menthe'], 'ing_menthe'), [
    'ing_olives',
    'ing_menthe',
  ]);
});

test('la sélection existante est conservée dans son ordre et jamais mutée', () => {
  const source = ['ing_olives', 'ing_amandes'];
  const next = selectIngredient(source, 'ing_menthe');

  assert.deepEqual(next, ['ing_olives', 'ing_amandes', 'ing_menthe']);
  assert.deepEqual(source, ['ing_olives', 'ing_amandes'], 'le tableau source est intact');
  assert.notEqual(next, source);
});

test('cocher puis décocher un ingrédient', () => {
  const checked = toggleIngredient(['ing_olives'], 'ing_menthe');
  assert.deepEqual(checked, ['ing_olives', 'ing_menthe']);

  const unchecked = toggleIngredient(checked, 'ing_olives');
  assert.deepEqual(unchecked, ['ing_menthe']);
  assert.deepEqual(checked, ['ing_olives', 'ing_menthe'], 'la source est intacte');
});
