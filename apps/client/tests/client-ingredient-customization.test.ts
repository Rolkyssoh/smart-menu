/**
 * TDD — client-ingredient-customization
 * (feature_list.json / RG6 : retrait d'un ingrédient payant → réduction
 *  équivalente ; ajout d'un ingrédient optionnel → supplément ; quantité.)
 *
 * Ce test décrit le calcul de prix attendu AVANT l'extraction du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Dish, Ingredient } from '@resto-qr/types';

import {
  TAX_RATE,
  cartTotals,
  itemLineTotal,
  itemUnitPrice,
  orderTotals,
  type CartItem,
} from '../src/services/pricing.ts';

const ingredient = (
  id: string,
  fr: string,
  price: number,
  removable: boolean,
  optional: boolean
): Ingredient => ({ id, name: { fr }, price, removable, optional, available: true });

const citron = ingredient('ing_citron', 'Citron confit', 5, true, false);
const olives = ingredient('ing_olives', 'Olives', 0, true, false);
const amandes = ingredient('ing_amandes', 'Amandes', 5, false, true);

const tajine: Dish = {
  id: 'dish_tajine',
  restaurantId: 'resto_1',
  categoryId: 'cat_plats',
  name: { fr: 'Tajine Poulet' },
  description: { fr: 'Poulet aux citrons confits.' },
  price: 85,
  allergens: [],
  ingredients: [citron, olives, amandes],
  available: true,
};

const jus: Dish = {
  id: 'dish_jus',
  restaurantId: 'resto_1',
  categoryId: 'cat_boissons',
  name: { fr: 'Jus d’orange pressé' },
  description: { fr: 'Pressé à la minute.' },
  price: 20,
  allergens: [],
  ingredients: [],
  available: true,
};

const line = (over: Partial<CartItem> = {}): CartItem => ({
  dish: tajine,
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
  ...over,
});

test('prix de base : plat sans personnalisation', () => {
  assert.equal(itemUnitPrice(line()), 85);
  assert.equal(itemLineTotal(line()), 85);
});

test('RG6 : retirer un ingrédient payant réduit le prix', () => {
  assert.equal(itemUnitPrice(line({ removedIngredients: ['Citron confit'] })), 80);
});

test('retirer un ingrédient gratuit ne change pas le prix', () => {
  assert.equal(itemUnitPrice(line({ removedIngredients: ['Olives'] })), 85);
});

test('ajouter un ingrédient optionnel facture son supplément (× quantité)', () => {
  const one = line({ addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }] });
  assert.equal(itemUnitPrice(one), 90);

  const two = line({ addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 2 }] });
  assert.equal(itemUnitPrice(two), 95);
});

test('ajout et retrait combinés : le net est facturé', () => {
  const item = line({
    removedIngredients: ['Citron confit'],
    addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }],
  });
  assert.equal(itemUnitPrice(item), 85, '85 - 5 (citron) + 5 (amandes)');
});

test('la quantité multiplie le prix de ligne', () => {
  const item = line({
    quantity: 3,
    addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }],
  });
  assert.equal(itemUnitPrice(item), 90);
  assert.equal(itemLineTotal(item), 270);
});

test('totaux du panier : sous-total, taxes 10 % et total', () => {
  const cart: CartItem[] = [
    line({ quantity: 2, addedIngredients: [{ ingredientId: 'ing_amandes', quantity: 1 }] }), // 90 × 2 = 180
    { dish: jus, quantity: 1, removedIngredients: [], addedIngredients: [] }, // 20
  ];

  assert.equal(TAX_RATE, 0.1);
  assert.deepEqual(cartTotals(cart), { subtotal: 200, tax: 20, total: 220 });
});

test('totaux calculables depuis les lignes d’une commande', () => {
  assert.deepEqual(orderTotals({ lines: [{ lineTotal: 180 }, { lineTotal: 20 }] }), {
    subtotal: 200,
    tax: 20,
    total: 220,
  });
});
