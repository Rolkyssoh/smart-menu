/**
 * QR d'accès : le contenu encodé est l'URL publique canonique (`/r/<slug>`).
 *
 * Le rendu SVG est vérifié (balise `<svg>`, non vide) ; le contenu exact est testé via
 * `qrAccessUrl` — c'est lui qui garantit qu'un QR scanné ouvre le bon restaurant.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { qrAccessUrl, qrClientBase, renderQrSvg } from '../src/http/qr.ts';

const initialClientUrl = process.env.CLIENT_URL;

afterEach(() => {
  if (initialClientUrl === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = initialClientUrl;
});

test('le QR encode l’URL canonique /r/<slug>', () => {
  process.env.CLIENT_URL = 'https://app.resto-qr.ma/';

  assert.equal(qrAccessUrl('dar-zitoun'), 'https://app.resto-qr.ma/r/dar-zitoun');
  assert.equal(
    qrAccessUrl('dar-zitoun', 'table_8'),
    'https://app.resto-qr.ma/r/dar-zitoun?table=table_8'
  );
});

test('la base du QR suit CLIENT_URL, sinon le domaine de production', () => {
  delete process.env.CLIENT_URL;
  assert.equal(qrClientBase(), 'https://app.resto-qr.ma/');

  process.env.CLIENT_URL = 'http://localhost:5173/';
  assert.equal(qrAccessUrl('dar-zitoun'), 'http://localhost:5173/r/dar-zitoun');
});

test('le rendu est un SVG imprimable', async () => {
  const svg = await renderQrSvg('dar-zitoun', 'table_1');

  assert.match(svg, /<svg[\s>]/, 'balise SVG');
  assert.ok(svg.length > 500, 'le QR contient des modules');
});
