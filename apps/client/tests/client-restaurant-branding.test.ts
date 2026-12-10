/**
 * Logo du restaurant côté client : l'API réelle fournit le logo enregistré, le mock
 * sert de repli quand l'API n'est pas joignable.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RestaurantProfile } from '@resto-qr/types';
import { firstAvailableProfile } from '../src/services/branding.ts';

const profile = (logoUrl?: string): RestaurantProfile => ({
  id: 'resto_1',
  name: 'Dar Zitoun',
  slug: 'dar-zitoun',
  currency: 'MAD',
  logoUrl,
});

test("le logo de l'API réelle est utilisé quand elle répond", async () => {
  let mockCalls = 0;
  const result = await firstAvailableProfile([
    async () => profile('https://cdn.test/logo.png'),
    async () => {
      mockCalls += 1;
      return profile();
    },
  ]);
  assert.equal(result?.logoUrl, 'https://cdn.test/logo.png');
  assert.equal(mockCalls, 0, 'le mock ne doit pas être interrogé si l’API répond');
});

test("le mock sert de repli quand l'API est injoignable", async () => {
  const result = await firstAvailableProfile([
    async () => {
      throw new Error('API hors ligne');
    },
    async () => profile('data:image/png;base64,AAAA'),
  ]);
  assert.equal(result?.logoUrl, 'data:image/png;base64,AAAA');
});

test('aucune source disponible laisse la PWA sans profil (emblème par défaut)', async () => {
  const result = await firstAvailableProfile([
    async () => {
      throw new Error('API hors ligne');
    },
    async () => {
      throw new Error('mock indisponible');
    },
  ]);
  assert.equal(result, null);
});

test('un profil sans logo reste valide (repli visuel côté en-tête)', async () => {
  const result = await firstAvailableProfile([async () => profile()]);
  assert.equal(result?.logoUrl, undefined);
  assert.equal(result?.name, 'Dar Zitoun');
});
