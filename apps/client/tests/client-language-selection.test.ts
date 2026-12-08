/**
 * TDD — client-language-selection
 * (feature_list.json : détection de la langue du navigateur, changement à tout
 *  moment, mémorisation pour les visites suivantes.)
 *
 * Ce test décrit la résolution de langue AVANT l'implémentation du service.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LanguageCode } from '@resto-qr/types';

import type { DeviceStorage } from '../src/services/device.ts';
import {
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  detectLanguage,
  normalizeLanguage,
  persistLanguage,
  readStoredLanguage,
  resolveInitialLanguage,
} from '../src/services/language.ts';

class MemoryStorage implements DeviceStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('normalise les étiquettes navigateur (sous-étiquette principale)', () => {
  assert.equal(normalizeLanguage('fr'), 'fr');
  assert.equal(normalizeLanguage('en-US'), 'en');
  assert.equal(normalizeLanguage('AR-ma'), 'ar');
  assert.equal(normalizeLanguage('es'), 'es');
  assert.equal(normalizeLanguage('de'), null, 'langue non supportée');
});

test('les 4 langues de l’app sont supportées', () => {
  assert.deepEqual([...SUPPORTED_LANGUAGES].sort(), ['ar', 'en', 'es', 'fr']);
});

test('détection : première langue supportée du navigateur', () => {
  assert.equal(detectLanguage(['en-US', 'fr']), 'en');
  assert.equal(detectLanguage(['de', 'fr']), 'fr', 'ignore les langues non supportées');
});

test('détection : repli sur le français', () => {
  assert.equal(detectLanguage([]), 'fr');
  assert.equal(detectLanguage(['de', 'it']), 'fr');
});

test('lecture de la langue mémorisée, avec validation', () => {
  const storage = new MemoryStorage();

  assert.equal(readStoredLanguage(storage), null, 'aucune valeur stockée');
  storage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  assert.equal(readStoredLanguage(storage), 'en');
  storage.setItem(LANGUAGE_STORAGE_KEY, 'de');
  assert.equal(readStoredLanguage(storage), null, 'valeur invalide ignorée');
});

test('la langue mémorisée prime sur celle du navigateur', () => {
  const storage = new MemoryStorage();
  storage.setItem(LANGUAGE_STORAGE_KEY, 'ar');

  assert.equal(resolveInitialLanguage(storage, ['en-US']), 'ar');
});

test('sans langue mémorisée : on détecte celle du navigateur', () => {
  assert.equal(resolveInitialLanguage(new MemoryStorage(), ['en-US']), 'en');
  assert.equal(resolveInitialLanguage(new MemoryStorage(), []), 'fr');
});

test('persistance : la langue choisie est mémorisée et relue', () => {
  const storage = new MemoryStorage();

  persistLanguage(storage, 'es');

  assert.equal(storage.getItem(LANGUAGE_STORAGE_KEY), 'es');
  assert.equal(readStoredLanguage(storage), 'es' as LanguageCode);
});
