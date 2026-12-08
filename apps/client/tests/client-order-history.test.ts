/**
 * TDD — client-order-history
 * (feature_list.json : historique des commandes passées, rattaché au device ;
 *  recommander un plat déjà commandé.)
 *
 * Ce test décrit la reconstruction du panier AVANT implémentation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Dish, Order } from '@resto-qr/types';

import { cartFromOrder } from '../src/services/cart.ts';

const dish = (id: string, fr: string, price: number): Dish => ({
  id,
  restaurantId: 'resto_1',
  categoryId: 'cat_plats',
  name: { fr },
  description: { fr: '' },
  price,
  allergens: [],
  ingredients: [],
  available: true,
});

const tajine = dish('dish_tajine', 'Tajine Poulet', 85);
const orange = dish('dish_orange', 'Orange à la cannelle', 25);

const order = (): Pick<Order, 'lines'> => ({
  lines: [
    {
      id: 'line_1',
      dishId: 'dish_tajine',
      dishName: 'Tajine Poulet',
      quantity: 2,
      removedIngredients: ['Citron confit'],
      addedIngredients: [{ ingredientId: 'ing_amandes', name: 'Amandes', quantity: 1, surcharge: 5 }],
      note: 'bien cuit',
      unitPrice: 90,
      lineTotal: 180,
    },
    {
      id: 'line_2',
      dishId: 'dish_orange',
      dishName: 'Orange à la cannelle',
      quantity: 1,
      removedIngredients: [],
      addedIngredients: [],
      unitPrice: 25,
      lineTotal: 25,
    },
    {
      id: 'line_3',
      dishId: 'dish_retire',
      dishName: 'Plat retiré du menu',
      quantity: 1,
      removedIngredients: [],
      addedIngredients: [],
      unitPrice: 10,
      lineTotal: 10,
    },
  ],
});

test('reconstruit le panier depuis les lignes de la commande', () => {
  const cart = cartFromOrder(order(), [tajine, orange]);

  assert.equal(cart.length, 2, 'le plat retiré du menu est ignoré');
  assert.equal(cart[0]?.dish.id, 'dish_tajine');
  assert.equal(cart[0]?.quantity, 2);
  assert.deepEqual(cart[0]?.removedIngredients, ['Citron confit']);
  assert.deepEqual(cart[0]?.addedIngredients, [{ ingredientId: 'ing_amandes', quantity: 1 }]);
  assert.equal(cart[0]?.note, 'bien cuit');
  assert.equal(cart[1]?.dish.id, 'dish_orange');
});

test('commande vide → panier vide', () => {
  assert.deepEqual(cartFromOrder({ lines: [] }, [tajine]), []);
});

test('aucun plat du menu → panier vide', () => {
  assert.deepEqual(cartFromOrder(order(), []), []);
});
