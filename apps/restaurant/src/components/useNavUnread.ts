/**
 * Points rouges de la barre basse du terminal : chaque événement temps réel marque son
 * onglet comme « non vu » (sauf si l'utilisateur est déjà sur cet onglet) ; ouvrir
 * l'onglet efface le point.
 *
 * Deux sources :
 *  - le **temps réel** (commande, alerte, menu) ;
 *  - l'**état à la connexion** : s'il reste des alertes non traitées, le point « Alertes »
 *    est visible dès l'arrivée de l'utilisateur (et re-vérifié à chaque changement
 *    d'onglet, pour refléter les alertes traitées depuis un autre terminal).
 *
 * `useNavUnread` maintient l'état et s'abonne au canal temps réel ; `BottomNav` affiche
 * le point. Les pages concernées (`Orders`, `Alerts`, `MenuAdmin`) continuent de se
 * rafraîchir elles-mêmes sur les mêmes événements.
 */
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, realtime } from '../api';
import { useAuth } from '../store';
import { hasPendingAlerts, tabForEvent, tabForPath, type RestaurantTab } from '../services/nav-unread';

export function useNavUnread(): ReadonlySet<RestaurantTab> {
  const { restaurantId } = useAuth();
  const location = useLocation();
  const currentTab = tabForPath(location.pathname);
  const [unread, setUnread] = useState<ReadonlySet<RestaurantTab>>(() => new Set());

  // État à la connexion / au changement d'onglet : alertes non traitées → point « Alertes ».
  // Sur l'onglet Alertes, le point est effacé (on les consulte) ; on ne le repose pas.
  useEffect(() => {
    if (!restaurantId || currentTab === 'alerts') return;
    let active = true;
    void api
      .listAlerts(restaurantId)
      .then((alerts) => {
        if (!active) return;
        const pending = hasPendingAlerts(alerts);
        setUnread((current) => {
          if (pending === current.has('alerts')) return current;
          const next = new Set(current);
          if (pending) next.add('alerts');
          else next.delete('alerts');
          return next;
        });
      })
      .catch(() => {
        // liste indisponible (hors ligne…) : le temps réel prendra le relais
      });
    return () => {
      active = false;
    };
  }, [restaurantId, currentTab]);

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
