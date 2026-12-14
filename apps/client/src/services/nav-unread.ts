/**
 * Points rouges de la barre basse du client : quel onglet signaler pour un événement
 * temps réel, et sur quels écrans l'information est déjà visible.
 *
 * Règles pures (testées sans DOM) ; l'état « non vu » et l'effacement à l'ouverture de
 * l'onglet vivent dans `store.tsx`.
 */
import type { RealtimeEvent } from '@resto-qr/types';

/** Onglets de la barre basse du client (voir `components/Layout.tsx`). */
export type ClientTab = 'menu' | 'cart' | 'orders' | 'more';

/**
 * Onglet à signaler pour un événement :
 *  - `order_created` / `order_updated` de **la commande en cours** (`currentOrderId`) →
 *    « Commandes » (le reste : commande d'un autre convive, ou aucune commande → rien) ;
 *  - `menu_updated` → « Menu » (le restaurant a changé le menu) ;
 *  - une alerte n'est jamais poussée à un invité → rien.
 */
export function clientTabForEvent(
  event: RealtimeEvent,
  currentOrderId: string | null
): ClientTab | null {
  if (event.type === 'order_created' || event.type === 'order_updated') {
    if (!currentOrderId || event.order.id !== currentOrderId) return null;
    return 'orders';
  }
  if (event.type === 'menu_updated') return 'menu';
  return null;
}

/**
 * L'écran courant est-il l'onglet « Commandes » ou le suivi de la commande
 * (`/order/:id`, `/order/:id/payment`, `/order/:id/confirmation`) ?
 */
export function isClientOrderView(pathname: string, restaurantRef: string): boolean {
  const base = `/r/${encodeURIComponent(restaurantRef)}`;
  return pathname === `${base}/orders` || pathname.startsWith(`${base}/order/`);
}

/** L'écran courant est-il le menu du restaurant (liste) ou la fiche d'un plat ? */
export function isClientMenuView(pathname: string, restaurantRef: string): boolean {
  const base = `/r/${encodeURIComponent(restaurantRef)}`;
  return (
    pathname === base || pathname === `${base}/` || pathname.startsWith(`${base}/dish/`)
  );
}
