/**
 * Menu — CRUD gérant (catégories, plats, ingrédients), preuve in-process.
 *
 * Vérifie les règles que le HTTP ne fait que traduire : saisie validée, entités
 * rattachées au bon restaurant, suppression protégée, cohérence du catalogue
 * d'ingrédients avec les plats.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '../src/core/index.ts';
import { makeApi } from './fixtures.ts';

async function expectApiError(
  promise: Promise<unknown>,
  status: number,
  pattern?: RegExp
): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `on attend une ApiError, reçu : ${String(error)}`);
    assert.equal(error.status, status, `statut attendu ${status}`);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

const tajineLine = {
  dishId: 'dish_tajine',
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
};

// ---------------------------------------------------------------------------
// Catégories
// ---------------------------------------------------------------------------

test('créer une catégorie l’ajoute en fin de menu (position automatique)', async () => {
  const { api } = makeApi();

  const category = await api.createCategory('resto_1', { name: { fr: 'Spécialités' } });
  assert.equal(category.restaurantId, 'resto_1');
  assert.equal(category.position, 5, 'après les 4 catégories de base (1 à 4)');

  const menu = await api.getMenu('resto_1');
  assert.deepEqual(
    menu.categories.map((item) => item.id),
    ['cat_entrees', 'cat_plats', 'cat_boissons', 'cat_desserts', category.id]
  );
});

test('renommer une catégorie et changer sa position', async () => {
  const { api } = makeApi();

  const updated = await api.updateCategory('resto_1', 'cat_entrees', {
    name: { fr: 'Entrées fraîches' },
    position: 5,
  });

  assert.equal(updated.name.fr, 'Entrées fraîches');
  assert.equal(updated.position, 5);
  const menu = await api.getMenu('resto_1');
  assert.equal(menu.categories.find((item) => item.id === 'cat_entrees')?.name.fr, 'Entrées fraîches');
});

test('supprimer une catégorie vide', async () => {
  const { api } = makeApi();
  const created = await api.createCategory('resto_1', { name: { fr: 'Desserts' } });

  await api.deleteCategory('resto_1', created.id);

  const menu = await api.getMenu('resto_1');
  assert.equal(menu.categories.some((item) => item.id === created.id), false);
});

test('refuser de supprimer une catégorie qui contient des plats (409)', async () => {
  const { api } = makeApi();

  await expectApiError(api.deleteCategory('resto_1', 'cat_plats'), 409, /Catégorie non vide/);
  const menu = await api.getMenu('resto_1');
  assert.ok(menu.categories.some((item) => item.id === 'cat_plats'), 'la catégorie est conservée');
});

test('refuser un nom de catégorie vide (400)', async () => {
  const { api } = makeApi();
  await expectApiError(api.createCategory('resto_1', { name: { fr: '   ' } }), 400, /obligatoire/);
});

// ---------------------------------------------------------------------------
// Plats
// ---------------------------------------------------------------------------

test('créer un plat avec des ingrédients du catalogue', async () => {
  const { api } = makeApi();

  const dish = await api.createDish('resto_1', {
    categoryId: 'cat_entrees',
    name: { fr: 'Briouates au miel' },
    description: { fr: 'Feuilletés croustillants.' },
    price: 30,
    ingredientIds: ['ing_amandes', 'ing_citron'],
    allergens: ['nuts', 'gluten', 'nuts'],
  });

  assert.equal(dish.restaurantId, 'resto_1');
  assert.deepEqual(
    dish.ingredients.map((ingredient) => ingredient.id),
    ['ing_amandes', 'ing_citron'],
    'les ingrédients sont résolus depuis le catalogue, dans l’ordre demandé'
  );
  assert.deepEqual(dish.allergens, ['nuts', 'gluten'], 'allergènes dédupliqués');
  assert.equal(dish.available, true, 'disponible par défaut');

  const menu = await api.getMenu('resto_1');
  assert.ok(menu.dishes.some((item) => item.id === dish.id));
});

test('refuser un plat dont la catégorie ou un ingrédient n’existe pas (400)', async () => {
  const { api } = makeApi();
  const base = {
    categoryId: 'cat_plats',
    name: { fr: 'Plat test' },
    description: { fr: '' },
    price: 20,
  };

  await expectApiError(api.createDish('resto_1', { ...base, categoryId: 'cat_autre' }), 400, /Catégorie inconnue/);
  await expectApiError(
    api.createDish('resto_1', { ...base, ingredientIds: ['ing_inconnu'] }),
    400,
    /Ingrédient inconnu/
  );
});

test('refuser un nom vide, un prix négatif ou un allergène inconnu (400)', async () => {
  const { api } = makeApi();
  const base = {
    categoryId: 'cat_plats',
    name: { fr: 'Plat test' },
    description: { fr: '' },
    price: 20,
  };

  await expectApiError(api.createDish('resto_1', { ...base, name: { fr: '  ' } }), 400, /obligatoire/);
  await expectApiError(api.createDish('resto_1', { ...base, price: -1 }), 400, /prix/i);
  await expectApiError(
    api.createDish('resto_1', { ...base, allergens: ['chocolat'] as never }),
    400,
    /allergène inconnu/i
  );
});

test('modifier un plat : prix, catégorie et ingrédients remplacés', async () => {
  const { api } = makeApi();

  const updated = await api.updateDish('resto_1', 'dish_tajine', {
    price: 92.5,
    categoryId: 'cat_entrees',
    ingredientIds: ['ing_olives'],
    available: false,
  });

  assert.equal(updated.id, 'dish_tajine');
  assert.equal(updated.price, 92.5);
  assert.equal(updated.categoryId, 'cat_entrees');
  assert.deepEqual(updated.ingredients.map((ingredient) => ingredient.id), ['ing_olives']);
  assert.equal(updated.available, false);

  const menu = await api.getMenu('resto_1');
  const stored = menu.dishes.find((item) => item.id === 'dish_tajine');
  assert.equal(stored?.price, 92.5, 'le menu relu porte la modification');
});

test('refuser une modification de plat sans champ ou sur un plat inconnu', async () => {
  const { api } = makeApi();

  await expectApiError(api.updateDish('resto_1', 'dish_tajine', {}), 400, /Aucune modification/);
  await expectApiError(api.updateDish('resto_1', 'dish_inconnu', { price: 10 }), 404, /Plat inconnu/);
});

test('supprimer un plat qui n’a jamais été commandé', async () => {
  const { api } = makeApi();

  await api.deleteDish('resto_1', 'dish_the');

  const menu = await api.getMenu('resto_1');
  assert.equal(menu.dishes.some((item) => item.id === 'dish_the'), false);
});

test('refuser de supprimer un plat présent dans une commande (409)', async () => {
  const { api } = makeApi();
  const session = await api.createSession('resto_1', 'table_1');
  await api.placeOrder({ sessionId: session.id, lines: [tajineLine] });

  await expectApiError(api.deleteDish('resto_1', 'dish_tajine'), 409, /figure dans des commandes/);
  const menu = await api.getMenu('resto_1');
  assert.ok(menu.dishes.some((item) => item.id === 'dish_tajine'), 'le plat est conservé');
});

// ---------------------------------------------------------------------------
// Ingrédients
// ---------------------------------------------------------------------------

test('le catalogue d’ingrédients contient ceux des plats de démonstration', async () => {
  const { api } = makeApi();

  const ingredients = await api.listIngredients('resto_1');
  assert.deepEqual(
    ingredients.map((ingredient) => ingredient.id).sort(),
    ['ing_amandes', 'ing_citron', 'ing_olives']
  );
});

test('créer un ingrédient avec ses options et son allergène', async () => {
  const { api } = makeApi();

  const created = await api.createIngredient('resto_1', {
    name: { fr: 'Harissa' },
    price: 2,
    removable: false,
    optional: true,
    allergen: 'mustard',
  });

  assert.equal(created.price, 2);
  assert.equal(created.removable, false);
  assert.equal(created.optional, true);
  assert.equal(created.allergen, 'mustard');
  assert.equal(created.available, true);

  const ingredients = await api.listIngredients('resto_1');
  assert.ok(ingredients.some((ingredient) => ingredient.id === created.id));
});

test('mettre à jour un ingrédient se reflète dans les plats qui le portent', async () => {
  const { api } = makeApi();

  const updated = await api.updateIngredient('resto_1', 'ing_amandes', {
    price: 6,
    name: { fr: 'Amandes grillées' },
  });

  assert.equal(updated.price, 6);
  const menu = await api.getMenu('resto_1');
  const tajine = menu.dishes.find((item) => item.id === 'dish_tajine');
  const amandes = tajine?.ingredients.find((ingredient) => ingredient.id === 'ing_amandes');

  assert.equal(amandes?.price, 6, 'le plat relu voit le nouveau prix');
  assert.equal(amandes?.name.fr, 'Amandes grillées');
});

test('supprimer un ingrédient le retire du catalogue et des plats', async () => {
  const { api } = makeApi();

  await api.deleteIngredient('resto_1', 'ing_olives');

  const ingredients = await api.listIngredients('resto_1');
  assert.equal(ingredients.some((ingredient) => ingredient.id === 'ing_olives'), false);

  const menu = await api.getMenu('resto_1');
  const tajine = menu.dishes.find((item) => item.id === 'dish_tajine');
  assert.equal(tajine?.ingredients.some((ingredient) => ingredient.id === 'ing_olives'), false);
});

test('refuser une modification ou suppression d’ingrédient inconnu (404)', async () => {
  const { api } = makeApi();

  await expectApiError(api.updateIngredient('resto_1', 'ing_inconnu', { price: 1 }), 404, /Ingrédient inconnu/);
  await expectApiError(api.deleteIngredient('resto_1', 'ing_inconnu'), 404, /Ingrédient inconnu/);
});

// ---------------------------------------------------------------------------
// Isolation multi-tenant
// ---------------------------------------------------------------------------

test('un autre restaurant ne peut pas écrire dans le menu de resto_1 (404)', async () => {
  const { api } = makeApi();

  await expectApiError(api.createCategory('resto_2', { name: { fr: 'X' } }), 404, /Restaurant inconnu/);
  await expectApiError(api.createDish('resto_2', {
    categoryId: 'cat_plats',
    name: { fr: 'X' },
    description: { fr: '' },
    price: 10,
  }), 404, /Restaurant inconnu/);
  await expectApiError(api.createIngredient('resto_2', { name: { fr: 'X' } }), 404, /Restaurant inconnu/);
  await expectApiError(api.deleteDish('resto_2', 'dish_tajine'), 404, /Restaurant inconnu/);
});

test('la résolution par slug fonctionne aussi pour les écritures du menu', async () => {
  const { api } = makeApi();

  const category = await api.createCategory('dar-zitoun', { name: { fr: 'Desserts' } });
  assert.equal(category.restaurantId, 'resto_1', 'la catégorie est rattachée à l’id réel');

  const menu = await api.getMenu('dar-zitoun');
  assert.ok(menu.categories.some((item) => item.id === category.id));
});
