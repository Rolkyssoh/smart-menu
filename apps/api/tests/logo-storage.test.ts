/**
 * Stockage des logos : décodage de la data URL et nommage content-addressed.
 *
 * L'écriture disque est couverte de bout en bout par `http.test.ts` (création → URL
 * courte servie). Ici on teste ce qui décide : type accepté, poids, nom de fichier.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '../src/core/index.ts';
import { LOGO_DATA_URL_MAX_LENGTH } from '../src/core/logo.ts';
import { decodeLogoDataUrl, logoFileName } from '../src/http/logo-storage.ts';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('décode une data URL PNG et en déduit l’extension', () => {
  const decoded = decodeLogoDataUrl(TINY_PNG);

  assert.equal(decoded.mime, 'image/png');
  assert.equal(decoded.extension, 'png');
  assert.ok(decoded.bytes.length > 0, 'les octets sont réellement décodés');
});

test('accepte WebP, JPEG et SVG', () => {
  const cases: [string, string][] = [
    ['image/webp', 'webp'],
    ['image/jpeg', 'jpg'],
    ['image/svg+xml', 'svg'],
  ];

  for (const [mime, extension] of cases) {
    assert.equal(decodeLogoDataUrl(`data:${mime};base64,AAAA`).extension, extension);
  }
});

test('refuse un type non supporté ou une data URL malformée (400)', () => {
  for (const invalid of ['data:text/html;base64,AAAA', 'data:image/bmp;base64,AAAA', 'logo.png']) {
    assert.throws(
      () => decodeLogoDataUrl(invalid),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 400);
        assert.equal(error.code, 'logo_invalid');
        return true;
      }
    );
  }
});

test('refuse une image au-dessus de la limite (413 logo_too_large)', () => {
  const oversized = `data:image/png;base64,${'A'.repeat(LOGO_DATA_URL_MAX_LENGTH)}`;

  assert.throws(
    () => decodeLogoDataUrl(oversized),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 413);
      assert.equal(error.code, 'logo_too_large');
      return true;
    }
  );
});

test('le nom de fichier est content-addressed', () => {
  const name = logoFileName(TINY_PNG, 'png');

  assert.match(name, /^[0-9a-f]{16}\.png$/);
  assert.equal(logoFileName(TINY_PNG, 'png'), name, 'déterministe : même image, même fichier');
  assert.notEqual(logoFileName(`${TINY_PNG}x`, 'png'), name, 'contenu différent, nom différent');
});
