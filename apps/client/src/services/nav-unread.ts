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
 * Le client est-il sur l'écran de **suivi** de sa commande (`/order/:id`, ou la suite
 * immédiate : paiement, confirmation) ? Là, le statut est déjà affiché en direct → pas
 * de point rouge.
 *
 * La liste « Commandes » (`/orders`) n'est **pas** l'écran de suivi : un changement de
 * statut pendant qu'on la consulte marque quand même l'onglet « Commandes » ; ouvrir la
 * liste consomme le point (voir `isClientOrdersList`).
 */
export function isClientOrderView(pathname: string, restaurantRef: string): boolean {
  const base = `/r/${encodeURIComponent(restaurantRef)}`;
  return pathname.startsWith(`${base}/order/`);
}

/** L'écran est-il l'onglet « Commandes » (la liste) ? L'ouvrir efface le point. */
export function isClientOrdersList(pathname: string, restaurantRef: string): boolean {
  const base = `/r/${encodeURIComponent(restaurantRef)}`;
  return pathname === `${base}/orders`;
}

/** L'écran courant est-il le menu du restaurant (liste) ou la fiche d'un plat ? */
export function isClientMenuView(pathname: string, restaurantRef: string): boolean {
  const base = `/r/${encodeURIComponent(restaurantRef)}`;
  return (
    pathname === base || pathname === `${base}/` || pathname.startsWith(`${base}/dish/`)
  );
}
