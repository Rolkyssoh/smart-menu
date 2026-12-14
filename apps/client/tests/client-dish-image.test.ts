/**
 * Image d'un plat selon le contexte : une photo ajoutée par le gérant doit s'afficher
 * partout (menu, fiche, panier), y compris pour un plat qui a une vignette de démo.
 *
 * Règles pures, testées in-process (le rendu React n'est pas exercé ici).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dishImageSource } from '../src/services/dish-image.ts';

const thumbnails = { dish_couscous: '/images/thumb-couscous.jpg' };

test('la photo du plat est prioritaire, même si une vignette de démo existe', () => {
  assert.deepEqual(
    dishImageSource(
      { id: 'dish_couscous', photoUrl: '/api/uploads/dishes/0123456789abcdef.webp' },
      thumbnails
    ),
    { kind: 'photo', src: '/api/uploads/dishes/0123456789abcdef.webp' }
  );
});

test('sans photo, une vignette de démo remplace le dégradé', () => {
  assert.deepEqual(dishImageSource({ id: 'dish_couscous' }, thumbnails), {
    kind: 'thumbnail',
    src: '/images/thumb-couscous.jpg',
  });
});

test('sans photo ni vignette : dégradé + pictogramme', () => {
  assert.deepEqual(dishImageSource({ id: 'dish_the' }, thumbnails), { kind: 'placeholder' });
});

test('une photo vide ne masque pas la vignette de démo', () => {
  assert.equal(dishImageSource({ id: 'dish_couscous', photoUrl: '   ' }, thumbnails).kind, 'thumbnail');
});

test('le panier affiche la photo d’un plat ajouté qui n’a pas de vignette de démo', () => {
  // Cas du bug signalé : plat du menu serveur avec photo, ajouté au panier.
  const source = dishImageSource(
    { id: 'dish_tajine', photoUrl: '/api/uploads/dishes/tajine.webp' },
    thumbnails
  );

  assert.deepEqual(source, { kind: 'photo', src: '/api/uploads/dishes/tajine.webp' });
});
