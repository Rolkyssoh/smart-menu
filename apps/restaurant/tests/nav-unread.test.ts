/**
 * Points rouges de la barre basse du terminal : règles de correspondance
 * événement → onglet et chemin → onglet.
 *
 * Le rendu (point rouge, effacement à l'ouverture) n'est pas exercé ici : les règles
 * pures le sont, et `useNavUnread` ne fait que les appliquer.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Order, RealtimeEvent } from '@resto-qr/types';

import { hasPendingAlerts, tabForEvent, tabForPath } from '../src/services/nav-unread.ts';

const order = { id: 'order_1', restaurantId: 'resto_1' } as Order;

const events: Array<[string, RealtimeEvent, string | null]> = [
  ['commande créée', { type: 'order_created', order }, 'orders'],
  ['commande mise à jour', { type: 'order_updated', order }, 'orders'],
  [
    'alerte client',
    {
      type: 'alert_created',
      alert: { id: 'alert_1', restaurantId: 'resto_1', type: 'call_waiter', handled: false },
    } as RealtimeEvent,
    'alerts',
  ],
  ['menu modifié', { type: 'menu_updated', restaurantId: 'resto_1' }, 'menu'],
];

for (const [label, event, expected] of events) {
  test(`l’événement « ${label} » vise l’onglet ${expected}`, () => {
    assert.equal(tabForEvent(event), expected);
  });
}

test('chaque onglet du terminal est reconnu par son chemin', () => {
  assert.equal(tabForPath('/orders'), 'orders');
  assert.equal(tabForPath('/alerts'), 'alerts');
  assert.equal(tabForPath('/menu'), 'menu');
  assert.equal(tabForPath('/manage'), 'manage');
  assert.equal(tabForPath('/stats'), 'stats');
});

test('un chemin hors onglet ne vise aucun onglet', () => {
  assert.equal(tabForPath('/'), null);
  assert.equal(tabForPath('/inconnu'), null);
});

test('des alertes non traitées laissent le point « Alertes » visible à la connexion', () => {
  assert.equal(hasPendingAlerts([]), false, 'aucune alerte');
  assert.equal(hasPendingAlerts([{ handled: true }]), false, 'toutes traitées');
  assert.equal(
    hasPendingAlerts([{ handled: true }, { handled: false }]),
    true,
    'une alerte en attente suffit'
  );
});
