/**
 * Points rouges de la barre basse du terminal : quel onglet est concerné par un
 * événement temps réel, et quel onglet correspond à un chemin.
 *
 * Règles pures (testées sans DOM) ; l'état « non vu » et l'effacement à l'ouverture de
 * l'onglet vivent dans `components/useNavUnread.ts`.
 */
import type { RealtimeEvent } from '@resto-qr/types';

/** Onglets de la barre basse du terminal (voir `components/Layout.tsx`). */
export type RestaurantTab = 'orders' | 'alerts' | 'menu' | 'manage' | 'stats';

/**
 * Onglet à signaler pour un événement :
 *  - commande créée ou mise à jour → « Commandes » ;
 *  - nouvelle alerte client (serveur, addition) → « Alertes » ;
 *  - menu modifié (autre terminal ou gérant) → « Menu ».
 * Les autres onglets (Gérer, Statistiques) n'ont pas d'événement temps réel.
 */
export function tabForEvent(event: RealtimeEvent): RestaurantTab | null {
  switch (event.type) {
    case 'order_created':
    case 'order_updated':
      return 'orders';
    case 'alert_created':
      return 'alerts';
    case 'menu_updated':
      return 'menu';
    default:
      return null;
  }
}

/** Onglet dont le chemin courant fait partie (`/orders`, `/alerts`, `/menu`…), sinon `null`. */
export function tabForPath(pathname: string): RestaurantTab | null {
  const first = pathname.split('/').filter(Boolean)[0];
  switch (first) {
    case 'orders':
    case 'alerts':
    case 'menu':
    case 'manage':
    case 'stats':
      return first;
    default:
      return null;
  }
}
