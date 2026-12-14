/**
 * Continuité de la session de table et de la commande en cours côté client :
 * règles pures (réutilisation d'une session) + stockage par restaurant.
 *
 * But concret : après un rechargement de page, le client garde la **même session**
 * (donc le même credential temps réel et les événements des commandes déjà passées) et
 * retrouve sa **commande en cours** (point rouge « Commandes » sur changement de statut).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from '@resto-qr/types';

import {
  canReuseSession,
  clearStoredSession,
  persistCurrentOrderId,
  persistStoredSession,
  readCurrentOrderId,
  readStoredSession,
} from '../src/services/session-continuity.ts';

const NOW = Date.parse('2026-12-14T15:00:00.000Z');

const session = (over: Partial<Session> = {}): Session => ({
  id: 'session_1',
  restaurantId: 'resto_1',
  tableId: 'table_8',
  tableNumber: 8,
  guests: [{ id: 'guest_1', name: 'Convive 1' }],
  createdAt: '2026-12-14T14:00:00.000Z',
  expiresAt: '2026-12-14T18:00:00.000Z',
  ...over,
});

test('une session du même restaurant et de la même table est reprise', () => {
  assert.equal(canReuseSession(session(), { restaurantId: 'resto_1', tableId: 'table_8' }, NOW), true);
});

test('une session d’une autre table (ou sans table) n’est pas reprise', () => {
  assert.equal(
    canReuseSession(session(), { restaurantId: 'resto_1', tableId: 'table_1' }, NOW),
    false
  );
  assert.equal(canReuseSession(session(), { restaurantId: 'resto_1' }, NOW), false);
  assert.equal(
    canReuseSession(session({ tableId: undefined, tableNumber: undefined }), { restaurantId: 'resto_1' }, NOW),
    true,
    'mode sans table : même restaurant, aucune table des deux côtés'
  );
});

test('une session d’un autre restaurant n’est pas reprise', () => {
  assert.equal(
    canReuseSession(session(), { restaurantId: 'resto_2', tableId: 'table_8' }, NOW),
    false
  );
});

test('une session clôturée ou expirée n’est pas reprise', () => {
  assert.equal(
    canReuseSession(
      session({ closedAt: '2026-12-14T14:30:00.000Z' }),
      { restaurantId: 'resto_1', tableId: 'table_8' },
      NOW
    ),
    false
  );
  assert.equal(
    canReuseSession(
      session({ expiresAt: '2026-12-14T14:00:00.000Z' }),
      { restaurantId: 'resto_1', tableId: 'table_8' },
      NOW
    ),
    false
  );
});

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

test('la session mémorisée est propre à chaque restaurant', () => {
  const storage = new MemStorage();
  persistStoredSession(storage, 'dar-zitoun', 'session_a');

  assert.equal(readStoredSession(storage, 'dar-zitoun'), 'session_a');
  assert.equal(readStoredSession(storage, 'autre-resto'), null);

  persistStoredSession(storage, 'autre-resto', 'session_b');
  assert.equal(readStoredSession(storage, 'autre-resto'), 'session_b');

  clearStoredSession(storage, 'dar-zitoun');
  assert.equal(readStoredSession(storage, 'dar-zitoun'), null);
  assert.equal(readStoredSession(storage, 'autre-resto'), 'session_b');
});

test('la commande en cours mémorisée se lit, se remplace et s’efface', () => {
  const storage = new MemStorage();
  persistCurrentOrderId(storage, 'dar-zitoun', 'order_1');
  assert.equal(readCurrentOrderId(storage, 'dar-zitoun'), 'order_1');

  persistCurrentOrderId(storage, 'dar-zitoun', 'order_2');
  assert.equal(readCurrentOrderId(storage, 'dar-zitoun'), 'order_2');

  persistCurrentOrderId(storage, 'dar-zitoun', null);
  assert.equal(readCurrentOrderId(storage, 'dar-zitoun'), null);
});

test('un stockage défaillant ne fait pas planter le client', () => {
  const broken = {
    get length(): number {
      return 0;
    },
    clear() {},
    getItem(): string | null {
      throw new Error('stockage indisponible');
    },
    key(): string | null {
      return null;
    },
    removeItem() {
      throw new Error('stockage indisponible');
    },
    setItem() {
      throw new Error('stockage indisponible');
    },
  } as Storage;

  assert.equal(readStoredSession(broken, 'dar-zitoun'), null);
  assert.equal(readCurrentOrderId(broken, 'dar-zitoun'), null);
  assert.doesNotThrow(() => persistStoredSession(broken, 'dar-zitoun', 'session_a'));
  assert.doesNotThrow(() => persistCurrentOrderId(broken, 'dar-zitoun', 'order_1'));
});
