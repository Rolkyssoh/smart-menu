/**
 * TDD — client-menu-browsing
 * (feature_list.json : parcours du menu par catégories + recherche, avec les
 *  données d'affichage du plat : photo, prix, courte description.)
 *
 * Ce test décrit le comportement attendu AVANT l'implémentation du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Category, Dish, Menu, RealtimeEvent } from '@resto-qr/types';

import {
  categoryIconKey,
  filterMenu,
  isMenuUpdated,
  sortedCategories,
} from '../src/services/menu.ts';

const category = (id: string, position: number, fr: string): Category => ({
  id,
  restaurantId: 'resto_1',
  name: { fr },
  position,
});

const dish = (
  id: string,
  categoryId: string,
  fr: string,
  description: string,
  price: number
): Dish => ({
  id,
  restaurantId: 'resto_1',
  categoryId,
  name: { fr, en: fr },
  description: { fr: description, en: description },
  price,
  allergens: [],
  ingredients: [],
  available: true,
  photoUrl: `/images/${id}.jpg`,
});

// Catégories volontairement dans le désordre.
const menu: Menu = {
  restaurantId: 'resto_1',
  categories: [category('cat_desserts', 3, 'Desserts'), category('cat_entrees', 1, 'Entrées')],
  dishes: [
    dish('dish_salade', 'cat_entrees', 'Salade Marocaine', 'Salade fraîche aux olives', 45),
    dish('dish_orange', 'cat_desserts', 'Orange à la cannelle', 'Oranges fraîches', 25),
    dish('dish_briouates', 'cat_entrees', 'Briouates au fromage', 'Feuilles de brick', 32),
  ],
};

test('catégories triées par position, sans muter la source', () => {
  const sourceOrder = menu.categories.map((c) => c.id);

  const sorted = sortedCategories(menu.categories);

  assert.deepEqual(
    sorted.map((c) => c.id),
    ['cat_entrees', 'cat_desserts']
  );
  assert.deepEqual(
    menu.categories.map((c) => c.id),
    sourceOrder,
    'le tableau source ne doit pas être modifié'
  );
});

test('parcours par catégorie : ne garde que les plats de la catégorie', () => {
  const visible = filterMenu(menu, { categoryId: 'cat_entrees', query: '' });

  assert.deepEqual(
    visible.map((d) => d.id),
    ['dish_salade', 'dish_briouates']
  );
});

test('catégorie « toutes » (null) : renvoie tout le menu', () => {
  assert.equal(filterMenu(menu, { categoryId: null, query: '' }).length, menu.dishes.length);
});

test('recherche insensible à la casse et aux espaces, sur le nom', () => {
  const visible = filterMenu(menu, { categoryId: null, query: '  SALADE  ' });

  assert.deepEqual(
    visible.map((d) => d.id),
    ['dish_salade']
  );
});

test('recherche sur la courte description', () => {
  const visible = filterMenu(menu, { categoryId: null, query: 'brick' });

  assert.deepEqual(
    visible.map((d) => d.id),
    ['dish_briouates']
  );
});

test('catégorie + recherche sont combinées', () => {
  assert.deepEqual(filterMenu(menu, { categoryId: 'cat_entrees', query: 'orange' }), []);
});

test('les plats affichés conservent photo, prix et description', () => {
  const [first] = filterMenu(menu, { categoryId: 'cat_entrees', query: '' });

  assert.equal(first?.photoUrl, '/images/dish_salade.jpg');
  assert.equal(first?.price, 45);
  assert.equal(first?.description.fr, 'Salade fraîche aux olives');
});

test('les catégories de base gardent leur icône par id (menu de démo)', () => {
  assert.equal(categoryIconKey({ id: 'cat_entrees', name: { fr: 'Entrées' } }), 'cat_entrees');
  assert.equal(categoryIconKey({ id: 'cat_boissons', name: { fr: 'Boissons' } }), 'cat_boissons');
});

test('une catégorie de base créée avec un id généré retrouve son icône par son libellé FR', () => {
  // Cas d'un restaurant créé depuis l'admin : les catégories de base ont un id `category_…`.
  assert.equal(
    categoryIconKey({ id: 'category_abc123', name: { fr: 'Desserts' } }),
    'cat_desserts'
  );
  assert.equal(
    categoryIconKey({ id: 'category_abc123', name: { fr: '  Boissons  ' } }),
    'cat_boissons'
  );
});

test('une catégorie personnalisée n’a pas d’icône de base', () => {
  assert.equal(categoryIconKey({ id: 'category_xyz', name: { fr: 'Spécialités' } }), null);
});

test('un événement menu_updated déclenche le rechargement du menu', () => {
  const menuEvent: RealtimeEvent = { type: 'menu_updated', restaurantId: 'resto_1' };

  assert.equal(isMenuUpdated(menuEvent), true);
});

test('les événements de commande ou d’alerte ne rechargent pas le menu', () => {
  const orderEvent = { type: 'order_updated', order: { id: 'order_1' } } as RealtimeEvent;
  const alertEvent = { type: 'alert_created', alert: { id: 'alert_1' } } as RealtimeEvent;

  assert.equal(isMenuUpdated(orderEvent), false);
  assert.equal(isMenuUpdated(alertEvent), false);
});

test('un plat indisponible reste listé (grisé et non cliquable), il n’est pas masqué', () => {
  const unavailable = { ...dish('dish_the', 'cat_entrees', 'Thé à la menthe', 'Thé frais', 15), available: false };
  const withUnavailable: Menu = { ...menu, dishes: [...menu.dishes, unavailable] };

  const visible = filterMenu(withUnavailable, { categoryId: null, query: '' });

  assert.ok(
    visible.some((item) => item.id === 'dish_the'),
    'le plat indisponible figure dans la liste'
  );
});
