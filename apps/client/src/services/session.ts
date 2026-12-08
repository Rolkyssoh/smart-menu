/**
 * Validité de la session de table — feature `client-reorder-during-meal`.
 *
 * La session reste valide tant que son expiration est dans le futur : le client
 * peut alors passer une nouvelle commande (boissons, dessert) sans se réauthentifier.
 */
import type { Session } from '@resto-qr/types';

/** Session encore valide (expiration dans le futur). Une date invalide = expirée. */
export function isSessionActive(session: Pick<Session, 'expiresAt'>, now: number): boolean {
  const expiresAt = Date.parse(session.expiresAt);
  if (Number.isNaN(expiresAt)) return false;
  return expiresAt > now;
}

/** Millisecondes restantes avant expiration (0 si expirée). */
export function sessionRemainingMs(session: Pick<Session, 'expiresAt'>, now: number): number {
  const expiresAt = Date.parse(session.expiresAt);
  if (Number.isNaN(expiresAt)) return 0;
  return Math.max(0, expiresAt - now);
}

/** Session clôturée par le personnel (table libérée). */
export function isSessionClosed(session: Pick<Session, 'closedAt'>): boolean {
  return Boolean(session.closedAt);
}

/** Session utilisable : ni clôturée par le personnel, ni expirée. */
export function canUseSession(
  session: Pick<Session, 'expiresAt' | 'closedAt'>,
  now: number
): boolean {
  return !isSessionClosed(session) && isSessionActive(session, now);
}
