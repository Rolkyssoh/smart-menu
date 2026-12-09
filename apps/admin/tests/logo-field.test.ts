/**
 * Champ logo : après sélection d'un fichier, le champ doit afficher le nom du fichier
 * (et non la longue data URL) et passer en lecture seule.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { logoFieldState } from '../src/components/logo-field.ts';

const file = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const fallback = 'Image chargée depuis un fichier';

test('un fichier sélectionné affiche son nom et verrouille le champ', () => {
  assert.deepEqual(logoFieldState(file, 'logo-dar-zitoun.png', fallback), {
    loadedFromFile: true,
    readOnly: true,
    displayedValue: 'logo-dar-zitoun.png',
  });
});

test('une image chargée sans nom connu affiche le libellé générique', () => {
  assert.deepEqual(logoFieldState(file, '', fallback), {
    loadedFromFile: true,
    readOnly: true,
    displayedValue: fallback,
  });
});

test('une URL reste éditable et affichée telle quelle', () => {
  assert.deepEqual(logoFieldState('https://cdn.test/logo.png', 'ignored.png', fallback), {
    loadedFromFile: false,
    readOnly: false,
    displayedValue: 'https://cdn.test/logo.png',
  });
});

test('un champ vide ne montre rien et reste éditable', () => {
  assert.deepEqual(logoFieldState('', '', fallback), {
    loadedFromFile: false,
    readOnly: false,
    displayedValue: '',
  });
});
