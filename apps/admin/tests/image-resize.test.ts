/**
 * Compression du logo : règles pures testables in-process.
 *
 * `compressImageFile` dépend du canvas (navigateur) et n'est donc pas exécutable ici ;
 * ce qui décide de la taille finale — le calcul de dimensions et le formatage du poids —
 * l'est, et c'est ce qui compte pour la promesse « même qualité, poids réduit ».
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LOGO_DATA_URL_MAX_LENGTH, LOGO_MAX_DIMENSION, LOGO_QUALITY } from '@resto-qr/validation';
import { fitWithin, formatBytes } from '../src/services/image-resize.ts';

test('une grande image est réduite en conservant son ratio', () => {
  assert.deepEqual(fitWithin(3000, 2000, 512), { width: 512, height: 341 });
  assert.deepEqual(fitWithin(2000, 3000, 512), { width: 341, height: 512 });
});

test('une image déjà petite n’est jamais agrandie', () => {
  assert.deepEqual(fitWithin(80, 40, 512), { width: 80, height: 40 });
  assert.deepEqual(fitWithin(512, 512, 512), { width: 512, height: 512 });
});

test('les dimensions restent des entiers positifs', () => {
  const { width, height } = fitWithin(1000, 1, 512);
  assert.ok(Number.isInteger(width) && width > 0);
  assert.ok(Number.isInteger(height) && height >= 1);
  assert.deepEqual(fitWithin(0, 0, 512), { width: 0, height: 0 }, 'entrée invalide');
});

test('le poids affiché est lisible', () => {
  assert.equal(formatBytes(900), '900 o');
  assert.equal(formatBytes(24 * 1024), '24 Ko');
  assert.equal(formatBytes(1.5 * 1024 * 1024), '1,5 Mo');
});

test('les limites de compression restent saines', () => {
  assert.ok(LOGO_MAX_DIMENSION <= 512, 'au-delà de 512 px, le gain de poids disparaît');
  assert.ok(LOGO_QUALITY > 0.7 && LOGO_QUALITY <= 1);
  assert.ok(
    LOGO_DATA_URL_MAX_LENGTH <= 200_000,
    'une image compressée doit tenir bien en dessous de 150 Kio'
  );
});
