/**
 * Credential du WebSocket côté navigateur — test de non-régression du bug
 * « le terminal ne reçoit jamais rien » :
 *
 * `HttpApiClient.login` écrit le jeton du personnel dans **`sessionStorage`** ; le
 * WebSocket le lisait dans `localStorage` → toutes les connexions du terminal partaient
 * sans `?token=` et étaient fermées en 4401 en boucle (aucune alerte, aucune commande,
 * aucun point rouge).
 *
 * On instancie le **vrai** `WebSocketRealtimeClient` avec un faux `window` et un faux
 * `WebSocket` qui enregistre l'URL tentée : aucun serveur, aucun réseau.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WebSocketRealtimeClient } from '../../../packages/api-client/src/http.ts';

const TOKEN_KEY = 'resto-qr.access-token';

/** Stockage mémoire minimal (même surface que `localStorage`). */
class MemStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

/** Faux WebSocket : retient l'URL demandée et sait se fermer. */
class FakeSocket {
  static urls: string[] = [];
  url: string;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readyState = 1;

  constructor(url: string) {
    this.url = url;
    FakeSocket.urls.push(url);
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

interface BrowserGlobals {
  window?: unknown;
  WebSocket?: unknown;
}

/** Installe un faux navigateur (origine 5174, le terminal) et le faux WebSocket. */
function installBrowser(options: { sessionToken?: string; localToken?: string }) {
  const sessionStorage = new MemStorage();
  const localStorage = new MemStorage();
  if (options.sessionToken) sessionStorage.setItem(TOKEN_KEY, options.sessionToken);
  if (options.localToken) localStorage.setItem(TOKEN_KEY, options.localToken);

  const globals = globalThis as unknown as BrowserGlobals;
  const previous = { window: globals.window, WebSocket: globals.WebSocket };
  globals.window = {
    location: new URL('http://localhost:5174/orders'),
    sessionStorage,
    localStorage,
  };
  globals.WebSocket = FakeSocket;

  return {
    restore() {
      globals.window = previous.window;
      globals.WebSocket = previous.WebSocket;
    },
  };
}

test('personnel : le jeton de sessionStorage est envoyé (jamais celui de localStorage)', () => {
  const browser = installBrowser({ sessionToken: 'jeton-session', localToken: 'jeton-fantome' });
  FakeSocket.urls = [];
  const realtime = new WebSocketRealtimeClient();
  const unsubscribe = realtime.subscribe(() => {});

  try {
    assert.equal(FakeSocket.urls.length, 1, 'une connexion est tentée');
    const url = new URL(FakeSocket.urls[0] as string);
    assert.equal(url.pathname, '/ws');
    assert.equal(url.searchParams.get('token'), 'jeton-session');
    assert.equal(url.searchParams.get('session'), null);
  } finally {
    unsubscribe();
    browser.restore();
  }
});

test('client QR : session uniquement, même si un jeton du personnel traîne sur l’origine', () => {
  const browser = installBrowser({ sessionToken: 'jeton-session' });
  FakeSocket.urls = [];
  let sessionId: string | null = null;
  const realtime = new WebSocketRealtimeClient(() => sessionId);
  let unsubscribe = realtime.subscribe(() => {});

  try {
    // Avant que la session soit connue : aucune credential, et surtout pas le jeton.
    assert.equal(FakeSocket.urls[0], 'ws://localhost:5174/ws');
    unsubscribe();

    // La session vient d'être créée → la connexion suivante porte la session.
    sessionId = 'session_1';
    unsubscribe = realtime.subscribe(() => {});
    const url = new URL(FakeSocket.urls[1] as string);
    assert.equal(url.searchParams.get('session'), 'session_1');
    assert.equal(url.searchParams.get('token'), null, 'le client reste un invité');
  } finally {
    unsubscribe();
    browser.restore();
  }
});
