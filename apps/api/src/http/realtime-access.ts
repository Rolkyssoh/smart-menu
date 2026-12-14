/**
 * Qui a le droit de recevoir quel événement temps réel.
 *
 * Règle pure, séparée du transport WebSocket pour être testée in-process. Deux
 * populations se connectent au canal :
 *
 *  - **personnel** (jeton de session) : `platform_admin` reçoit tout, les autres
 *    uniquement les événements de leur restaurant ;
 *  - **invité** (client QR, sans compte) : sa *session de table* est sa credential ;
 *    il reçoit les événements des commandes de cette session **et** les changements
 *    de menu de son restaurant (le menu est public pour ce restaurant).
 *
 * Sans cette règle, un terminal ou un client pourrait recevoir les commandes d'un
 * autre restaurant — c'est l'isolation multi-tenant appliquée au temps réel.
 */
import type { RealtimeEvent, User } from '@resto-qr/types';

/** Restaurant concerné (commande, alerte ou menu : chaque événement le porte). */
export function eventRestaurantId(event: RealtimeEvent): string {
  if (event.type === 'alert_created') return event.alert.restaurantId;
  if (event.type === 'menu_updated') return event.restaurantId;
  return event.order.restaurantId;
}

/** Identité connectée au canal temps réel. */
export type RealtimeSubscriber =
  | { kind: 'staff'; user: Pick<User, 'role' | 'restaurantId'> }
  | { kind: 'guest'; sessionId: string; restaurantId: string };

export function canReceive(event: RealtimeEvent, subscriber: RealtimeSubscriber): boolean {
  if (subscriber.kind === 'guest') {
    // Les alertes sont destinées au personnel ; l'invité ne les reçoit jamais.
    if (event.type === 'alert_created') return false;
    // Le menu du restaurant est public : un changement le concerne directement.
    if (event.type === 'menu_updated') return event.restaurantId === subscriber.restaurantId;
    // Les commandes, elles, restent cloisonnées à la session de table.
    return event.order.sessionId === subscriber.sessionId;
  }

  if (subscriber.user.role === 'platform_admin') return true;
  return subscriber.user.restaurantId === eventRestaurantId(event);
}
