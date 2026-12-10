/**
 * TDD — client-qr-code-access
 * (feature_list.json : le client scanne le QR code et accède au menu — le QR
 *  encode le restaurant et, si la gestion de table est active, la table.)
 *
 * Ce test décrit le décodage du QR AVANT l'implémentation du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_QR_BASE, buildQrUrl, parseQrTarget, restaurantAccessUrl } from '../src/services/qr.ts';

test('URL complète : restaurant + table', () => {
  assert.deepEqual(parseQrTarget('https://app.resto-qr.ma/?resto=resto_1&table=table_8'), {
    restaurantId: 'resto_1',
    tableId: 'table_8',
  });
});

test('mode sans table : QR unique du restaurant', () => {
  const target = parseQrTarget('https://app.resto-qr.ma/?resto=resto_1');

  assert.deepEqual(target, { restaurantId: 'resto_1' });
  assert.equal(target?.tableId, undefined);
});

test('paramètres seuls, sans base URL', () => {
  assert.deepEqual(parseQrTarget('resto=resto_1&table=table_3'), {
    restaurantId: 'resto_1',
    tableId: 'table_3',
  });
});

test('entrées invalides → null', () => {
  assert.equal(parseQrTarget(''), null, 'vide');
  assert.equal(parseQrTarget('https://app.resto-qr.ma/'), null, 'pas de paramètres');
  assert.equal(parseQrTarget('?table=table_3'), null, 'restaurant manquant');
  assert.equal(parseQrTarget('?resto='), null, 'restaurant vide');
});

test('construction puis relecture : aller-retour', () => {
  const url = buildQrUrl({ restaurantId: 'resto_1', tableId: 'table_8' });

  assert.deepEqual(parseQrTarget(url), { restaurantId: 'resto_1', tableId: 'table_8' });
  assert.ok(url.includes('resto=resto_1'));
  assert.ok(url.includes('table=table_8'));
});

test('construction sans table', () => {
  const url = buildQrUrl({ restaurantId: 'resto_1' });

  assert.deepEqual(parseQrTarget(url), { restaurantId: 'resto_1' });
  assert.ok(!url.includes('table='), 'aucun paramètre table');
});

test('les valeurs sont nettoyées (espaces encodés)', () => {
  assert.deepEqual(parseQrTarget('?resto=%20resto_1%20&table=%20table_8%20'), {
    restaurantId: 'resto_1',
    tableId: 'table_8',
  });
});

test("l'URL d'accès d'un restaurant est affichée sans table (gérant et admin)", () => {
  const url = restaurantAccessUrl('resto_1');

  assert.equal(url, `${DEFAULT_QR_BASE}?resto=resto_1`);
  assert.ok(!url.includes('table='), 'aucune table dans l’URL d’accès du restaurant');
  assert.deepEqual(parseQrTarget(url), { restaurantId: 'resto_1' });
});
