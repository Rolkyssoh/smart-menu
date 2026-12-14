/**
 * Continuité de la session de table et de la commande en cours (client PWA).
 *
 * Sans elle, un rechargement de page (ou l'ouverture d'un autre onglet) crée une
 * **nouvelle** session : le canal temps réel du client change de credential et
 * n'écoute plus les commandes déjà passées (le serveur cloisonne les commandes par
 * session) ; la commande en cours n'est plus en mémoire, donc le point rouge
 * « Commandes » ne peut pas réagir à ses changements de statut.
 *
 * On mémorise donc, par restaurant :
 *  - l'id de la session de table ouverte (réutilisée si elle est encore utilisable et
 *    correspond au même restaurant et à la même table) ;
 *  - l'id de la commande en cours, pour la retrouver au chargement.
 */
import type { Session } from '@resto-qr/types';
import { canUseSession } from '@resto-qr/domain';

export interface SessionScope {
  /** Id réel du restaurant (profil public), pas le slug. */
  restaurantId: string;
  /** Table du QR (`?table=`), `undefined` pour le QR unique du restaurant. */
  tableId?: string;
}

/**
 * Peut-on reprendre une session déjà ouverte ?
 * Oui si elle appartient au **même restaurant**, à la **même table** (ou aux deux sans
 * table) et qu'elle n'est ni clôturée ni expirée.
 */
export function canReuseSession(session: Session, scope: SessionScope, now: number): boolean {
  if (session.restaurantId !== scope.restaurantId) return false;
  if ((session.tableId ?? undefined) !== (scope.tableId ?? undefined)) return false;
  return canUseSession(session, now);
}

const SESSION_KEY = 'resto-qr.session.';
const ORDER_KEY = 'resto-qr.current-order.';

function key(prefix: string, restaurantRef: string): string {
  return `${prefix}${restaurantRef}`;
}

function safeRead(storage: Storage, keyToRead: string): string | null {
  try {
    const value = storage.getItem(keyToRead)?.trim();
    return value ? value : null;
  } catch {
    return null;
  }
}

function safeWrite(storage: Storage, keyToWrite: string, value: string | null): void {
  try {
    if (value) storage.setItem(keyToWrite, value);
    else storage.removeItem(keyToWrite);
  } catch {
    // stockage indisponible (navigation privée) : on repartira d'une session neuve
  }
}

export function readStoredSession(storage: Storage, restaurantRef: string): string | null {
  return safeRead(storage, key(SESSION_KEY, restaurantRef));
}

export function persistStoredSession(
  storage: Storage,
  restaurantRef: string,
  sessionId: string
): void {
  safeWrite(storage, key(SESSION_KEY, restaurantRef), sessionId);
}

export function clearStoredSession(storage: Storage, restaurantRef: string): void {
  safeWrite(storage, key(SESSION_KEY, restaurantRef), null);
}

export function readCurrentOrderId(storage: Storage, restaurantRef: string): string | null {
  return safeRead(storage, key(ORDER_KEY, restaurantRef));
}

export function persistCurrentOrderId(
  storage: Storage,
  restaurantRef: string,
  orderId: string | null
): void {
  safeWrite(storage, key(ORDER_KEY, restaurantRef), orderId);
}
