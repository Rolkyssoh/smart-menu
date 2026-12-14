/**
 * Décision « cet événement temps réel concerne-t-il la commande suivie ? ».
 *
 * Règle pure, testable in-process : la page de suivi rafraîchit la commande quand un
 * événement la concerne, et ignore le reste (les alertes sont destinées au personnel).
 */
import type { RealtimeEvent } from '@resto-qr/types';

export function isOrderEvent(event: RealtimeEvent, orderId: string): boolean {
  if (event.type === 'alert_created' || event.type === 'menu_updated') return false;
  return event.order.id === orderId;
}
