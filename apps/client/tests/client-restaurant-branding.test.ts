/**
 * Logo du restaurant côté client : le profil public de l'API fournit le logo
 * enregistré par l'admin ; un échec (API coupée, restaurant inconnu) ne bloque
 * jamais l'affichage — l'en-tête retombe sur l'emblème par défaut.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RestaurantProfile } from '@resto-qr/types';
import { loadRestaurantProfile } from '../src/services/branding.ts';

const profile = (logoUrl?: string): RestaurantProfile => ({
  id: 'resto_1',
  name: 'Dar Zitoun',
  slug: 'dar-zitoun',
  currency: 'MAD',
  logoUrl,
});

test("le profil de l'API est utilisé quand elle répond", async () => {
  const result = await loadRestaurantProfile(async () => profile('https://cdn.test/logo.png'));

  assert.equal(result?.logoUrl, 'https://cdn.test/logo.png');
  assert.equal(result?.name, 'Dar Zitoun');
});

test("un échec de l'API ne propage pas : repli sur l'emblème (null)", async () => {
  const result = await loadRestaurantProfile(async () => {
    throw new Error('API hors ligne');
  });

  assert.equal(result, null, "l'en-tête doit pouvoir retomber sur l'emblème");
});

test('un profil sans logo reste valide (repli visuel côté en-tête)', async () => {
  const result = await loadRestaurantProfile(async () => profile());

  assert.equal(result?.logoUrl, undefined);
  assert.equal(result?.name, 'Dar Zitoun');
});
