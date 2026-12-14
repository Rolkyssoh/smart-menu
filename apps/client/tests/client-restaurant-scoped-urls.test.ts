/**
 * URLs du client : une adresse = un seul restaurant.
 *
 * - chaque écran d'un restaurant est sous `/r/<slug>` (jamais `/` ni `/cart` tout court) ;
 * - la table du QR (`?table=`) est reportée dans les liens ;
 * - l'URL d'accès affichée par l'admin/le terminal (`restaurantAccessUrl`) tombe sur la
 *   même route `/r/<slug>` que le client ;
 * - un QR historique `?resto=<id>&table=<id>` est redirigé vers `/r/<ref>?table=<id>`.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { restaurantPath } from '../src/services/paths.ts';
import { parseQrTarget, restaurantAccessUrl } from '../src/services/qr.ts';

test('chaque écran du client est sous /r/<slug>', () => {
  assert.equal(restaurantPath('dar-zitoun', '/'), '/r/dar-zitoun');
  assert.equal(restaurantPath('dar-zitoun', '/cart'), '/r/dar-zitoun/cart');
  assert.equal(restaurantPath('dar-zitoun', '/orders'), '/r/dar-zitoun/orders');
  assert.equal(restaurantPath('dar-zitoun', '/more'), '/r/dar-zitoun/more');
  assert.equal(restaurantPath('dar-zitoun', '/dish/dish_1'), '/r/dar-zitoun/dish/dish_1');
  assert.equal(
    restaurantPath('dar-zitoun', '/order/order_1/payment'),
    '/r/dar-zitoun/order/order_1/payment'
  );
  assert.equal(
    restaurantPath('dar-zitoun', '/order/order_1/confirmation'),
    '/r/dar-zitoun/order/order_1/confirmation'
  );
});

test('deux restaurants ont deux adresses distinctes', () => {
  assert.notEqual(restaurantPath('dar-zitoun'), restaurantPath('autre-restaurant'));
});

test('le chemin est normalisé (sans double slash) et le slug encodé', () => {
  assert.equal(restaurantPath('dar-zitoun', 'cart'), '/r/dar-zitoun/cart');
  assert.equal(restaurantPath('dar-zitoun', 'cart/'), '/r/dar-zitoun/cart');
  assert.equal(restaurantPath('a b', '/'), '/r/a%20b');
});

test('la table du QR est reportée dans chaque lien', () => {
  assert.equal(restaurantPath('dar-zitoun', '/', 'table_8'), '/r/dar-zitoun?table=table_8');
  assert.equal(
    restaurantPath('dar-zitoun', '/cart', 'table_8'),
    '/r/dar-zitoun/cart?table=table_8'
  );
  assert.equal(
    restaurantPath('dar-zitoun', '/dish/dish_1', 'table_8'),
    '/r/dar-zitoun/dish/dish_1?table=table_8'
  );
});

test('l’URL d’accès affichée par l’admin/le terminal correspond à la route du client', () => {
  const url = restaurantAccessUrl('dar-zitoun', 'https://app.resto-qr.ma/');
  const parsed = new URL(url);

  assert.equal(parsed.pathname, restaurantPath('dar-zitoun'), '/r/dar-zitoun');
});

test('un QR historique ?resto= est redirigé vers la route /r/<ref> avec sa table', () => {
  const target = parseQrTarget('?resto=resto_1&table=table_8');

  assert.ok(target, 'le QR historique est relu');
  assert.equal(
    restaurantPath(target.restaurant, '/', target.tableId),
    '/r/resto_1?table=table_8'
  );
});

test('un QR canonique /r/<slug>?table=<id> garde le restaurant et la table', () => {
  const target = parseQrTarget('https://app.resto-qr.ma/r/dar-zitoun?table=table_8');

  assert.deepEqual(target, { restaurant: 'dar-zitoun', tableId: 'table_8' });
  assert.equal(
    restaurantPath(target.restaurant, '/', target.tableId),
    '/r/dar-zitoun?table=table_8'
  );
});
