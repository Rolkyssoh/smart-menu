/**
 * Points rouges de la barre basse du client : règles événement → onglet et écrans où
 * l'information est déjà visible.
 *
 * Cas demandé : la commande en cours change de statut alors que le client n'est pas sur
 * le suivi (ni sur la liste des commandes) → point rouge sur « Commandes ». Sur le suivi
 * ou la liste, rien n'est marqué (l'écran est à jour). Le rendu n'est pas exercé ici.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Order, RealtimeEvent } from '@resto-qr/types';

import {
  clientTabForEvent,
  isClientMenuView,
  isClientOrderView,
  isClientOrdersList,
} from '../src/services/nav-unread.ts';

const order = (id: string): Order => ({ id, restaurantId: 'resto_1' }) as Order;
const orderEvent = (type: 'order_created' | 'order_updated', id: string): RealtimeEvent =>
  ({ type, order: order(id) }) as RealtimeEvent;

test('un changement de statut de la commande en cours vise « Commandes »', () => {
  assert.equal(clientTabForEvent(orderEvent('order_updated', 'order_1'), 'order_1'), 'orders');
});

test('une commande créée pour la commande en cours vise aussi « Commandes »', () => {
  assert.equal(clientTabForEvent(orderEvent('order_created', 'order_1'), 'order_1'), 'orders');
});

test('une autre commande (autre convive) ne vise pas « Commandes »', () => {
  assert.equal(clientTabForEvent(orderEvent('order_updated', 'order_2'), 'order_1'), null);
  assert.equal(clientTabForEvent(orderEvent('order_updated', 'order_2'), null), null);
});

test('le menu modifié par le restaurant vise « Menu »', () => {
  const event: RealtimeEvent = { type: 'menu_updated', restaurantId: 'resto_1' };

  assert.equal(clientTabForEvent(event, null), 'menu');
});

test('une alerte (jamais poussée à un invité) ne vise aucun onglet', () => {
  const event = {
    type: 'alert_created',
    alert: { id: 'alert_1', restaurantId: 'resto_1', type: 'call_waiter', handled: false },
  } as unknown as RealtimeEvent;

  assert.equal(clientTabForEvent(event, 'order_1'), null);
});

test('l’écran de suivi (et paiement/confirmation) est un écran de commande déjà à jour', () => {
  assert.equal(isClientOrderView('/r/dar-zitoun/order/order_1', 'dar-zitoun'), true);
  assert.equal(isClientOrderView('/r/dar-zitoun/order/order_1/payment', 'dar-zitoun'), true);
  assert.equal(isClientOrderView('/r/dar-zitoun/order/order_1/confirmation', 'dar-zitoun'), true);
});

test('la liste « Commandes » n’est pas l’écran de suivi : un changement de statut y marque le point', () => {
  const onList = '/r/dar-zitoun/orders';

  assert.equal(isClientOrderView(onList, 'dar-zitoun'), false, 'pas l’écran de suivi');
  assert.equal(isClientOrdersList(onList, 'dar-zitoun'), true);
  assert.equal(
    clientTabForEvent(orderEvent('order_updated', 'order_1'), 'order_1'),
    'orders',
    'le point est marqué pour « Commandes »'
  );
});

test('ouvrir la liste « Commandes » consomme le point ; le suivi aussi', () => {
  assert.equal(isClientOrdersList('/r/dar-zitoun/orders', 'dar-zitoun'), true);
  assert.equal(isClientOrdersList('/r/dar-zitoun/order/order_1', 'dar-zitoun'), false);
  assert.equal(isClientOrdersList('/r/dar-zitoun/cart', 'dar-zitoun'), false);
  assert.equal(isClientOrdersList('/r/autre/orders', 'dar-zitoun'), false);
});

test('les autres écrans du client ne sont pas des écrans de suivi', () => {
  assert.equal(isClientOrderView('/r/dar-zitoun', 'dar-zitoun'), false);
  assert.equal(isClientOrderView('/r/dar-zitoun/cart', 'dar-zitoun'), false);
  assert.equal(isClientOrderView('/r/dar-zitoun/more', 'dar-zitoun'), false);
  assert.equal(isClientOrderView('/r/autre/order/order_1', 'dar-zitoun'), false);
});

test('le menu et la fiche plat sont des écrans « Menu »', () => {
  assert.equal(isClientMenuView('/r/dar-zitoun', 'dar-zitoun'), true);
  assert.equal(isClientMenuView('/r/dar-zitoun/', 'dar-zitoun'), true);
  assert.equal(isClientMenuView('/r/dar-zitoun/dish/dish_1', 'dar-zitoun'), true);
});

test('le panier et les commandes ne sont pas des écrans « Menu »', () => {
  assert.equal(isClientMenuView('/r/dar-zitoun/cart', 'dar-zitoun'), false);
  assert.equal(isClientMenuView('/r/dar-zitoun/orders', 'dar-zitoun'), false);
  assert.equal(isClientMenuView('/r/autre', 'dar-zitoun'), false);
});
