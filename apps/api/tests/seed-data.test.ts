/**
 * Preuve du mapping de seed (`apps/api/prisma/seed-data.ts`).
 *
 * Le seeder lui-même a besoin d'une base pour tourner ; la **transformation** qui
 * décide de ce qui sera inséré, elle, est pure et vérifiable ici. Ce qu'on protège :
 * le menu seedé est exactement celui des tests du cœur, et les liens
 * plat ↔ ingrédient sont cohérents (une faute de frappe casserait l'insertion SQL
 * chez le développeur, pas ici).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildSeedRows } from '../prisma/seed-data.ts';

const rows = buildSeedRows();

test('le seed contient le restaurant de démonstration avec ses réglages', () => {
  assert.equal(rows.restaurant.id, 'resto_1');
  assert.equal(rows.restaurant.slug, 'dar-zitoun');
  assert.equal(rows.restaurant.currency, 'MAD');
  assert.equal(typeof rows.restaurant.alertDelaySeconds, 'number');
  assert.equal(typeof rows.restaurant.cancellationRules, 'string');
});

test('le menu seedé est celui des tests du cœur (prix compris)', () => {
  assert.deepEqual(
    rows.dishes.map((dish) => [dish.id, dish.price]),
    [
      ['dish_tajine', 85],
      ['dish_couscous', 95],
      ['dish_the', 15],
    ]
  );
  assert.equal(rows.categories.length, 2);
});

test('les identifiants sont uniques (aucun doublon à insérer)', () => {
  const ids = [
    ...rows.categories.map((row) => row.id),
    ...rows.ingredients.map((row) => row.id),
    ...rows.dishes.map((row) => row.id),
    ...rows.tables.map((row) => row.id),
    ...rows.users.map((row) => row.id),
  ];
  assert.equal(new Set(ids).size, ids.length);
});

test('chaque plat référence une catégorie existante', () => {
  const categoryIds = new Set(rows.categories.map((category) => category.id));
  for (const dish of rows.dishes) {
    assert.ok(
      categoryIds.has(dish.categoryId),
      `catégorie inconnue pour ${dish.id} : ${dish.categoryId}`
    );
  }
});

test('chaque lien plat↔ingrédient pointe vers des lignes existantes', () => {
  const dishIds = new Set(rows.dishes.map((dish) => dish.id));
  const ingredientIds = new Set(rows.ingredients.map((ingredient) => ingredient.id));

  for (const link of rows.dishIngredients) {
    assert.ok(dishIds.has(link.dishId), `plat inconnu : ${link.dishId}`);
    assert.ok(ingredientIds.has(link.ingredientId), `ingrédient inconnu : ${link.ingredientId}`);
  }
});

test('le catalogue d’ingrédients est dédupliqué et ordonné par plat', () => {
  assert.deepEqual(
    rows.ingredients.map((ingredient) => ingredient.id),
    ['ing_olives', 'ing_amandes', 'ing_citron']
  );

  const tajine = rows.dishIngredients
    .filter((link) => link.dishId === 'dish_tajine')
    .sort((a, b) => a.position - b.position);
  assert.deepEqual(
    tajine.map((link) => [link.ingredientId, link.position]),
    [
      ['ing_olives', 0],
      ['ing_amandes', 1],
      ['ing_citron', 2],
    ]
  );
});

test('les montants restent des nombres (le contrat n’expose pas de Decimal)', () => {
  for (const dish of rows.dishes) {
    assert.equal(typeof dish.price, 'number');
  }
  for (const ingredient of rows.ingredients) {
    assert.equal(typeof ingredient.price, 'number');
  }
});

test('l’équipe de démonstration couvre les rôles du personnel', () => {
  assert.deepEqual(
    rows.users.map((user) => user.role),
    ['manager', 'server', 'kitchen']
  );
  for (const user of rows.users) {
    assert.equal(user.restaurantId, rows.restaurant.id);
  }
});
