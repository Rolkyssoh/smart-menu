/**
 * TDD — client-qr-code-access
 * (feature_list.json : le client scanne le QR code et accède au menu — le QR
 *  encode le restaurant et, si la gestion de table est active, la table.)
 *
 * Format **canonique** : `https://app.resto-qr.ma/r/<slug>?table=<tableId>`.
 * Le format historique `?resto=<id>` reste relu (QR déjà imprimés).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_QR_BASE, buildQrUrl, parseQrTarget, restaurantAccessUrl } from '../src/services/qr.ts';

test('URL canonique : /r/<slug> + table', () => {
  assert.deepEqual(parseQrTarget('https://app.resto-qr.ma/r/dar-zitoun?table=table_8'), {
    restaurant: 'dar-zitoun',
    tableId: 'table_8',
  });
});

test('mode sans table : QR unique du restaurant', () => {
  const target = parseQrTarget('https://app.resto-qr.ma/r/dar-zitoun');

  assert.deepEqual(target, { restaurant: 'dar-zitoun' });
  assert.equal(target?.tableId, undefined);
});

test('format historique ?resto=<id> toujours relu', () => {
  assert.deepEqual(parseQrTarget('https://app.resto-qr.ma/?resto=resto_1&table=table_8'), {
    restaurant: 'resto_1',
    tableId: 'table_8',
  });
  assert.deepEqual(parseQrTarget('?resto=resto_1'), { restaurant: 'resto_1' });
});

test('chemin seul et paramètres seuls', () => {
  assert.deepEqual(parseQrTarget('/r/dar-zitoun?table=table_3'), {
    restaurant: 'dar-zitoun',
    tableId: 'table_3',
  });
  assert.deepEqual(parseQrTarget('resto=resto_1&table=table_3'), {
    restaurant: 'resto_1',
    tableId: 'table_3',
  });
});

test('entrées invalides → null', () => {
  assert.equal(parseQrTarget(''), null, 'vide');
  assert.equal(parseQrTarget('https://app.resto-qr.ma/'), null, 'pas de paramètres');
  assert.equal(parseQrTarget('?table=table_3'), null, 'restaurant manquant');
  assert.equal(parseQrTarget('?resto='), null, 'restaurant vide');
  assert.equal(parseQrTarget('/r/'), null, 'slug vide');
});

test('construction puis relecture : aller-retour', () => {
  const url = buildQrUrl({ restaurant: 'dar-zitoun', tableId: 'table_8' });

  assert.equal(url, `${DEFAULT_QR_BASE}r/dar-zitoun?table=table_8`);
  assert.deepEqual(parseQrTarget(url), { restaurant: 'dar-zitoun', tableId: 'table_8' });
});

test('construction sans table', () => {
  const url = buildQrUrl({ restaurant: 'dar-zitoun' });

  assert.equal(url, `${DEFAULT_QR_BASE}r/dar-zitoun`);
  assert.ok(!url.includes('table='), 'aucun paramètre table');
});

test('les valeurs sont nettoyées (espaces encodés)', () => {
  assert.deepEqual(parseQrTarget('?resto=%20resto_1%20&table=%20table_8%20'), {
    restaurant: 'resto_1',
    tableId: 'table_8',
  });
});

test("l'URL d'accès d'un restaurant est affichée sans table (gérant et admin)", () => {
  const url = restaurantAccessUrl('dar-zitoun');

  assert.equal(url, `${DEFAULT_QR_BASE}r/dar-zitoun`);
  assert.ok(!url.includes('table='), 'aucune table dans l’URL d’accès du restaurant');
  assert.deepEqual(parseQrTarget(url), { restaurant: 'dar-zitoun' });
});
