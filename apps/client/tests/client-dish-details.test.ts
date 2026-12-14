/**
 * TDD — client-dish-details
 * (feature_list.json : fiche plat — description complète, ingrédients
 *  retirables / optionnels, allergènes signalés.)
 *
 * Ce test décrit le comportement attendu AVANT l'implémentation du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Allergen, Dish, Ingredient } from '@resto-qr/types';

import {
  dishAllergens,
  dishInteraction,
  isGlutenFree,
  optionalIngredients,
  removableIngredients,
} from '../src/services/dish.ts';

const ingredient = (
  id: string,
  fr: string,
  price: number,
  removable: boolean,
  optional: boolean
): Ingredient => ({
  id,
  name: { fr },
  price,
  removable,
  optional,
  available: true,
});

const buildDish = (allergens: Allergen[], ingredients: Ingredient[]): Dish => ({
  id: 'dish_tajine',
  restaurantId: 'resto_1',
  categoryId: 'cat_plats',
  name: { fr: 'Tajine Poulet' },
  description: { fr: 'Poulet aux citrons confits et olives.' },
  price: 85,
  allergens,
  ingredients,
  available: true,
});

const olives = ingredient('ing_olives', 'Olives', 0, true, false);
const fromage = ingredient('ing_fromage', 'Fromage', 8, true, true);
const amandes = ingredient('ing_amandes', 'Amandes', 5, false, true);

const dish = buildDish(['gluten', 'nuts'], [olives, fromage, amandes]);

test('ingrédients retirables : uniquement ceux marqués removable, dans l’ordre du plat', () => {
  assert.deepEqual(
    removableIngredients(dish).map((i) => i.id),
    ['ing_olives', 'ing_fromage']
  );
});

test('ingrédients optionnels : uniquement ceux marqués optional, avec leur supplément', () => {
  const optional = optionalIngredients(dish);

  assert.deepEqual(
    optional.map((i) => i.id),
    ['ing_fromage', 'ing_amandes']
  );
  assert.equal(optional.find((i) => i.id === 'ing_amandes')?.price, 5, 'supplément conservé');
});

test('un ingrédient à la fois retirable et optionnel apparaît dans les deux listes', () => {
  assert.ok(removableIngredients(dish).some((i) => i.id === 'ing_fromage'));
  assert.ok(optionalIngredients(dish).some((i) => i.id === 'ing_fromage'));
});

test('« Sans gluten » est faux dès que le gluten figure dans les allergènes', () => {
  assert.equal(isGlutenFree(dish), false);
  assert.equal(isGlutenFree(buildDish(['nuts'], [olives])), true);
  assert.equal(isGlutenFree(buildDish([], [])), true);
});

test('allergènes dédupliqués et triés (pictogrammes de la fiche plat)', () => {
  const duplicated = buildDish(['nuts', 'gluten', 'nuts'], []);

  assert.deepEqual(dishAllergens(duplicated), ['gluten', 'nuts']);
  assert.deepEqual(dishAllergens(buildDish([], [])), [], 'aucun allergène → liste vide');
});

test('un plat disponible est ouvrable, commandable et personnalisable', () => {
  assert.deepEqual(dishInteraction({ available: true }), {
    openable: true,
    orderable: true,
    customizable: true,
  });
});

test('un plat indisponible ne s’ouvre pas, ne se commande pas et ne se personnalise pas', () => {
  assert.deepEqual(dishInteraction({ available: false }), {
    openable: false,
    orderable: false,
    customizable: false,
  });
});
