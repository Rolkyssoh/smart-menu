/**
 * Garde-fou du logo côté serveur : types acceptés, taille plafonnée.
 *
 * Le formulaire admin recompresse l'image avant l'envoi ; ce garde-fou est la seconde
 * barrière, côté serveur, pour qu'aucune image de plusieurs mégaoctets n'entre en base.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '../src/core/index.ts';
import {
  LOGO_DATA_URL_MAX_LENGTH,
  assertLogoPayload,
  isValidLogoUrl,
  logoKilobytes,
} from '../src/core/logo.ts';

const tinyPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('un logo absent ou vide est accepté', () => {
  assert.doesNotThrow(() => assertLogoPayload(undefined));
  assert.doesNotThrow(() => assertLogoPayload(null));
  assert.doesNotThrow(() => assertLogoPayload('   '));
});

test('une URL distante, une URL servie par l’API et une petite data URL sont acceptées', () => {
  assert.doesNotThrow(() => assertLogoPayload('https://cdn.example.com/logo.webp'));
  assert.doesNotThrow(() => assertLogoPayload('/api/uploads/logos/0123456789abcdef.webp'));
  assert.doesNotThrow(() => assertLogoPayload(tinyPng));
  assert.equal(isValidLogoUrl(tinyPng), true);
});

test('un data URL trop lourd est refusé en 413 logo_too_large', () => {
  const oversized = `data:image/png;base64,${'A'.repeat(LOGO_DATA_URL_MAX_LENGTH)}`;

  assert.throws(
    () => assertLogoPayload(oversized),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 413);
      assert.equal(error.code, 'logo_too_large');
      assert.match(error.message, /compressée avant l’envoi|compressée avant/);
      return true;
    }
  );
  assert.ok(logoKilobytes(oversized) > LOGO_DATA_URL_MAX_LENGTH / 1024);
});

test('un logo qui n’est ni une URL ni une image est refusé en 400', () => {
  for (const invalid of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'logo.png']) {
    assert.throws(
      () => assertLogoPayload(invalid),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 400);
        assert.equal(error.code, 'logo_invalid');
        return true;
      }
    );
  }
});
