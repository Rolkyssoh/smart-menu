/**
 * URL du canal temps réel : credential du personnel vs session de table.
 *
 * Régression corrigée : le WebSocket du personnel lisait le jeton dans `localStorage`
 * alors que `HttpApiClient.login` l'écrit dans `sessionStorage` → toutes les connexions
 * du terminal partaient sans `?token=` et étaient fermées en 4401 (aucun événement reçu).
 *
 * Le helper testé vit dans `packages/api-client/src/realtime-url.ts` (fonction pure,
 * sans `window`) ; `http.ts` se contente de lui passer le stockage du navigateur.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { realtimeUrlFor } from '../../../packages/api-client/src/realtime-url.ts';

const staffPage = { locationHref: 'http://localhost:5174/orders', protocol: 'http:' };

test('le personnel passe son jeton en query (pas d’en-tête Authorization en WebSocket)', () => {
  const url = new URL(realtimeUrlFor({ ...staffPage, token: 'jeton-123' }));

  assert.equal(url.protocol, 'ws:');
  assert.equal(url.host, 'localhost:5174');
  assert.equal(url.pathname, '/ws');
  assert.equal(url.searchParams.get('token'), 'jeton-123');
  assert.equal(url.searchParams.get('session'), null);
});

test('le client QR passe sa session, sans jamais le jeton du personnel', () => {
  const url = new URL(
    realtimeUrlFor({
      locationHref: 'http://localhost:5173/r/dar-zitoun',
      protocol: 'http:',
      token: 'jeton-staff',
      sessionId: 'session_1',
    })
  );

  assert.equal(url.searchParams.get('session'), 'session_1');
  assert.equal(url.searchParams.get('token'), null, 'le client reste un invité');
});

test('en HTTPS, le canal passe en wss sur la même origine', () => {
  const url = new URL(
    realtimeUrlFor({
      locationHref: 'https://app.resto-qr.ma/r/dar-zitoun',
      protocol: 'https:',
      sessionId: 'session_1',
    })
  );

  assert.equal(url.protocol, 'wss:');
  assert.equal(url.host, 'app.resto-qr.ma');
  assert.equal(url.pathname, '/ws');
});

test('sans credential, l’URL reste /ws (le serveur refusera en 4401)', () => {
  const url = new URL(realtimeUrlFor(staffPage));

  assert.equal(url.pathname, '/ws');
  assert.equal(url.search, '');
});
