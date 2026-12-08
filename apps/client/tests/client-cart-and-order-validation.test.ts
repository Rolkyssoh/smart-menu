/**
 * TDD — client-cart-and-order-validation
 * (feature_list.json : récapitulatif du panier, modification/suppression de
 *  lignes, fusion des lignes identiques, validation de commande.)
 *
 * Ce test décrit les opérations du panier AVANT leur extraction en service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Dish } from '@resto-qr/types';

import type { CartItem } from '../src/services/pricing.ts';
import {
  addOrMergeItem,
  canPlaceOrder,
  decrementLine,
  incrementLine,
  removeLine,
} from '../src/services/cart.ts';

const dish: Dish = {
  id: 'dish_tajine',
  restaurantId: 'resto_1',
  categoryId: 'cat_plats',
  name: { fr: 'Tajine Poulet' },
  description: { fr: 'Poulet aux citrons confits.' },
  price: 85,
  allergens: [],
  ingredients: [],
  available: true,
};

const item = (over: Partial<CartItem> = {}): CartItem => ({
  dish,
  quantity: 1,
  removedIngredients: [],
  addedIngredients: [],
  ...over,
});

test('ajout sur panier vide : crée la ligne', () => {
  const next = addOrMergeItem([], item());

  assert.equal(next.length, 1);
  assert.equal(next[0]?.quantity, 1);
});

test('même plat + même personnalisation : incrémente au lieu d’ajouter une ligne', () => {
  let cart: CartItem[] = [];
  cart = addOrMergeItem(cart, item());
  cart = addOrMergeItem(cart, item());

  assert.equal(cart.length, 1, 'pas de doublon');
  assert.equal(cart[0]?.quantity, 2);
});

test('même plat mais personnalisation différente : ligne séparée', () => {
  let cart: CartItem[] = [];
  cart = addOrMergeItem(cart, item());
  cart = addOrMergeItem(cart, item({ note: 'bien cuit' }));
  cart = addOrMergeItem(cart, item({ removedIngredients: ['Olives'] }));

  assert.equal(cart.length, 3);
});

test('fusion : la quantité apportée s’ajoute', () => {
  const merged = addOrMergeItem([item({ quantity: 1 })], item({ quantity: 2 }));

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.quantity, 3);
});

test('incrément d’une ligne : +1 sur la bonne ligne, sans muter l’entrée', () => {
  const cart: CartItem[] = [item({ quantity: 1 }), item({ note: 'x' })];
  const next = incrementLine(cart, 0);

  assert.equal(next[0]?.quantity, 2);
  assert.equal(next[1]?.quantity, 1);
  assert.equal(cart[0]?.quantity, 1, 'panier source non modifié');
});

test('décrément au-dessus de 1 : quantité − 1', () => {
  const next = decrementLine([item({ quantity: 3 })], 0);

  assert.equal(next.length, 1);
  assert.equal(next[0]?.quantity, 2);
});

test('décrément à quantité 1 : supprime la ligne du panier', () => {
  const next = decrementLine([item({ quantity: 1 })], 0);

  assert.deepEqual(next, [], 'le plat est retiré du panier');
});

test('suppression explicite d’une ligne', () => {
  const cart: CartItem[] = [item(), item({ note: 'x' })];
  const next = removeLine(cart, 0);

  assert.equal(next.length, 1);
  assert.equal(next[0]?.note, 'x');
  assert.equal(cart.length, 2, 'panier source non modifié');
});

test('index invalide : le panier est renvoyé tel quel (pas de crash)', () => {
  const cart: CartItem[] = [item()];

  assert.deepEqual(incrementLine(cart, 5), cart);
  assert.deepEqual(decrementLine(cart, 5), cart);
  assert.deepEqual(removeLine(cart, 5), cart);
});

test('validation possible seulement si le panier n’est pas vide', () => {
  assert.equal(canPlaceOrder([]), false);
  assert.equal(canPlaceOrder([item()]), true);
});
