/**
 * Gestion des convives — feature `client-diners-management`.
 *
 * Le client ajoute des convives (« Convive 1 », « Convive 2 »…) pour séparer
 * les commandes d'une même table. Les fonctions sont pures et testables sans DOM.
 */
import type { Guest } from '@resto-qr/types';

/** Nom du prochain convive : « Convive N+1 » (N = plus grand numéro présent). */
export function nextGuestName(guests: readonly Pick<Guest, 'name'>[]): string {
  const max = guests.reduce((acc, guest) => {
    const match = /^Convive (\d+)$/.exec(guest.name);
    return Math.max(acc, match ? Number(match[1]) : 0);
  }, 0);
  return `Convive ${max + 1}`;
}

/** Convive courant : celui demandé s'il existe, sinon le premier. */
export function currentGuest(
  guests: readonly Guest[],
  guestId?: string | null
): Guest | undefined {
  return guests.find((guest) => guest.id === guestId) ?? guests[0];
}

/** Au moins un convive doit rester dans la session. */
export function canRemoveGuest(guests: readonly Guest[]): boolean {
  return guests.length > 1;
}
