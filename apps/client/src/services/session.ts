/**
 * Validité de la session de table — feature `client-reorder-during-meal`.
 *
 * La règle « une session utilisable n'est ni clôturée ni expirée » est
 * implémentée **une seule fois** dans `@resto-qr/domain` (partagée avec le mock
 * et le serveur). Ce module expose les helpers d'affichage du client.
 */
import type { Session } from '@resto-qr/types';
import { canUseSession as canUseSessionRule } from '@resto-qr/domain';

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

/** Session utilisable : ni clôturée par le personnel, ni expirée (règle du domaine). */
export function canUseSession(
  session: Pick<Session, 'expiresAt' | 'closedAt'>,
  now: number
): boolean {
  return canUseSessionRule(session, now);
}
