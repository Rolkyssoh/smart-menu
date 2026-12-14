/**
 * Points rouges de la barre basse du terminal : chaque événement temps réel marque son
 * onglet comme « non vu » (sauf si l'utilisateur est déjà sur cet onglet) ; ouvrir
 * l'onglet efface le point.
 *
 * `useNavUnread` maintient l'état et s'abonne au canal temps réel ; `BottomNav` affiche
 * le point. Les pages concernées (`Orders`, `Alerts`, `MenuAdmin`) continuent de se
 * rafraîchir elles-mêmes sur les mêmes événements.
 */
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { realtime } from '../api';
import { tabForEvent, tabForPath, type RestaurantTab } from '../services/nav-unread';

export function useNavUnread(): ReadonlySet<RestaurantTab> {
  const location = useLocation();
  const currentTab = tabForPath(location.pathname);
  const [unread, setUnread] = useState<ReadonlySet<RestaurantTab>>(() => new Set());

  // Un événement arrivé alors qu'on est sur un autre onglet laisse un point rouge.
  useEffect(() => {
    return realtime.subscribe((event) => {
      const tab = tabForEvent(event);
      if (!tab || tab === currentTab) return;
      setUnread((current) => {
        if (current.has(tab)) return current;
        const next = new Set(current);
        next.add(tab);
        return next;
      });
    });
  }, [currentTab]);

  // Ouvrir l'onglet (ou y revenir) efface son point.
  useEffect(() => {
    if (!currentTab) return;
    setUnread((current) => {
      if (!current.has(currentTab)) return current;
      const next = new Set(current);
      next.delete(currentTab);
      return next;
    });
  }, [currentTab]);

  return unread;
}
