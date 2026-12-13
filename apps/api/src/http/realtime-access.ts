/**
 * Qui a le droit de recevoir quel événement temps réel.
 *
 * Règle pure, séparée du transport WebSocket pour être testée in-process. Deux
 * populations se connectent au canal :
 *
 *  - **personnel** (jeton de session) : `platform_admin` reçoit tout, les autres
 *    uniquement les événements de leur restaurant ;
 *  - **invité** (client QR, sans compte) : sa *session de table* est sa credential ;
 *    il ne reçoit que les événements des commandes de cette session.
 *
 * Sans cette règle, un terminal ou un client pourrait recevoir les commandes d'un
 * autre restaurant — c'est l'isolation multi-tenant appliquée au temps réel.
 */
import type { RealtimeEvent, User } from '@resto-qr/types';

/** Restaurant concerné (la commande ou l'alerte porte l'identifiant). */
export function eventRestaurantId(event: RealtimeEvent): string {
  return event.type === 'alert_created' ? event.alert.restaurantId : event.order.restaurantId;
}

/** Identité connectée au canal temps réel. */
export type RealtimeSubscriber =
  | { kind: 'staff'; user: Pick<User, 'role' | 'restaurantId'> }
  | { kind: 'guest'; sessionId: string };

export function canReceive(event: RealtimeEvent, subscriber: RealtimeSubscriber): boolean {
  if (subscriber.kind === 'guest') {
    // Les alertes sont destinées au personnel ; l'invité ne suit que ses commandes.
    if (event.type === 'alert_created') return false;
    return event.order.sessionId === subscriber.sessionId;
  }

  if (subscriber.user.role === 'platform_admin') return true;
  return subscriber.user.restaurantId === eventRestaurantId(event);
}
