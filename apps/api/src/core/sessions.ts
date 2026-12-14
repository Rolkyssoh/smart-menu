/**
 * Sessions de table — le « QR code » ouvre une session à laquelle se rattachent
 * les convives et les commandes. Une session clôturée par le personnel n'accepte
 * plus de commande (règle portée par `ordering.ts`).
 */
import type { Guest, Session } from '@resto-qr/types';
import { nextGuestName, sessionState } from '@resto-qr/domain';
import { conflict, notFound } from './errors.ts';
import { newId, nowIso } from './ids.ts';
import { requireRestaurant } from './menu.ts';
import type { Store } from './store.ts';

/** Durée de vie d'une session de table (même valeur que la façade mock). */
export const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

export async function requireSession(store: Store, sessionId: string): Promise<Session> {
  const session = await store.findSession(sessionId);
  if (!session) throw notFound('Session introuvable');
  return session;
}

/** Session utilisable : ni clôturée, ni expirée (règle du domaine). */
export async function requireOpenSession(store: Store, sessionId: string): Promise<Session> {
  const session = await requireSession(store, sessionId);
  const state = sessionState(session, Date.now());
  if (state === 'closed') throw conflict('Session clôturée');
  if (state === 'expired') throw conflict('Session expirée');
  return session;
}

/**
 * Ouvre une session. Sans `tableId`, la session n'est rattachée à aucune table
 * (QR unique du restaurant) — les alertes seront identifiées par numéro de commande.
 */
export async function createSession(
  store: Store,
  restaurantRef: string,
  tableId?: string
): Promise<Session> {
  // `restaurantRef` peut être le slug public (`/r/<slug>`) : la session retient l'id réel.
  const restaurant = await requireRestaurant(store, restaurantRef);

  const table = tableId ? await store.findTable(tableId) : undefined;
  if (tableId && !table) throw notFound(`Table inconnue : ${tableId}`);

  const createdAt = nowIso();
  const session: Session = {
    id: newId('session'),
    restaurantId: restaurant.id,
    tableId: table?.id,
    tableNumber: table?.number,
    guests: [{ id: newId('guest'), name: 'Convive 1' }],
    createdAt,
    expiresAt: new Date(Date.parse(createdAt) + SESSION_TTL_MS).toISOString(),
  };

  await store.createSession(session);
  if (table) await store.setTableStatus(table.id, 'occupied');
  return session;
}

export async function getSession(store: Store, sessionId: string): Promise<Session | undefined> {
  return store.findSession(sessionId);
}

/** Ajoute un convive (« Convive N+1 ») à la session. */
export async function addGuest(store: Store, sessionId: string): Promise<Guest> {
  const session = await requireSession(store, sessionId);
  const guest: Guest = { id: newId('guest'), name: nextGuestName(session.guests) };

  await store.addGuest(session.id, guest);
  return guest;
}

/** Retire un convive ; il doit toujours en rester au moins un. */
export async function removeGuest(
  store: Store,
  sessionId: string,
  guestId: string
): Promise<void> {
  const session = await requireSession(store, sessionId);
  if (session.guests.length <= 1) {
    throw conflict('Impossible de retirer le dernier convive');
  }
  await store.removeGuest(session.id, guestId);
}

/** Clôture la session (personnel) : la table est libérée, plus aucune commande. */
export async function closeSession(store: Store, sessionId: string): Promise<Session> {
  const session = await requireSession(store, sessionId);

  session.closedAt = nowIso();
  await store.saveSession(session);

  if (session.tableId) await store.setTableStatus(session.tableId, 'free');
  return session;
}
