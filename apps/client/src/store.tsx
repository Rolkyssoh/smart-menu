import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AlertType,
  Bill,
  BillScope,
  Guest,
  Order,
  PaymentRequest,
  RestaurantProfile,
  Session,
} from '@resto-qr/types';
import { useLocation } from 'react-router-dom';
import { api, realtime } from './api';
import {
  clientTabForEvent,
  isClientMenuView,
  isClientOrderView,
  isClientOrdersList,
  type ClientTab,
} from './services/nav-unread';
import { loadRestaurantProfile } from './services/branding';
import { setRealtimeSession } from './services/realtime-session';
import {
  canReuseSession,
  persistCurrentOrderId,
  persistStoredSession,
  readCurrentOrderId,
  readStoredSession,
} from './services/session-continuity';
import { getOrCreateDeviceId, resolveDeviceIdentity } from './services/device';
import { alertTarget } from './services/alerts';
import { canRequestBill } from './services/bill';
import { canRetry, retryDelayMs } from './services/network';
import { isSessionActive, isSessionClosed } from './services/session';
import { addOrMergeItem, cartFromOrder, decrementLine, incrementLine, removeLine } from './services/cart';
import {
  hasFavorite,
  persistFavorites,
  readFavorites,
  toggleFavorite as toggleInFavoriteSet,
} from './services/favorites';
import type { CartItem } from './services/pricing';

// Calcul de prix déplacé dans un service pur, testé par
// `client-ingredient-customization` ; on ré-exporte pour ne pas casser les imports.
export type { CartItem, Totals } from './services/pricing';
export {
  TAX_RATE,
  cartTotals,
  itemLineTotal,
  itemUnitPrice,
  orderTotals,
} from './services/pricing';

interface AppState {
  /** Référence publique du restaurant, lue dans l'URL (`/r/:slug`) — pour l'API et les liens. */
  restaurantRef: string;
  /** Table du QR (`?table=`), reportée dans les liens pour la conserver. */
  tableId?: string;
  /** Profil public du restaurant (nom, logo) affiché dans l'en-tête. */
  restaurantProfile: RestaurantProfile | null;
  session: Session | null;
  tableNumber: number | null;
  deviceId: string | null;
  /** `true` si l'appareil a déjà été vu lors d'une visite précédente. */
  isReturningDevice: boolean;
  /** Convives de la table (session). */
  guests: Guest[];
  /** Convive actif pour les commandes. */
  activeGuestId: string | null;
  selectGuest: (guestId: string) => void;
  addGuest: () => Promise<Guest>;
  removeGuest: (guestId: string) => Promise<void>;
  cart: CartItem[];
  order: Order | null;
  /** Onglets de la barre basse portant une activité non vue (point rouge). */
  unreadTabs: ReadonlySet<ClientTab>;
  startSession: () => Promise<void>;
  addToCart: (item: CartItem) => void;
  updateCartItem: (index: number, item: CartItem) => void;
  changeQuantity: (index: number, delta: number) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  placeOrder: () => Promise<Order>;
  trackOrder: (orderId: string) => Promise<void>;
  requestPayment: (
    orderId: string,
    scope: 'table' | 'guest' | 'guests',
    mode: 'cash' | 'card'
  ) => Promise<PaymentRequest>;
  /** Dernière demande de paiement (statut affiché au client). */
  paymentRequest: PaymentRequest | null;
  /** Appel serveur / demande d'addition : crée une alerte côté restaurant. */
  callWaiter: (type: AlertType) => Promise<void>;
  /** Demande l'addition et crée l'alerte correspondante. */
  requestBill: (scope?: BillScope) => Promise<Bill>;
  /** Annule la commande en cours (client, tant qu'elle est « reçue »). */
  cancelOrder: () => Promise<Order>;
  /** Retire une ligne signalée indisponible par le personnel. */
  cancelUnavailableLine: (lineId: string) => Promise<Order>;
  /** Historique des commandes passées par ce device. */
  history: Order[];
  loadHistory: () => Promise<void>;
  /** Recharge les lignes d'une commande passée dans le panier (retourne le nombre ajouté). */
  reorderFromOrder: (order: Order) => Promise<number>;
  /** Resynchronise l'état au retour de la connexion (avec backoff). */
  resync: () => Promise<void>;
  /** Plats mis en favori (partagé entre le menu et la fiche plat). */
  favorites: Set<string>;
  isFavorite: (dishId: string) => boolean;
  toggleFavorite: (dishId: string) => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({
  children,
  restaurantRef,
  tableId,
}: {
  children: ReactNode;
  /** Référence publique du restaurant, lue dans l'URL (`/r/:slug`). */
  restaurantRef: string;
  /** Table du QR (`?table=`), si le lien en porte une. */
  tableId?: string;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<Order[]>([]);
  const [paymentRequest, setPaymentRequest] = useState<PaymentRequest | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      return readFavorites(window.localStorage);
    } catch {
      return new Set();
    }
  });
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isReturningDevice, setIsReturningDevice] = useState(false);
  const [activeGuestId, setActiveGuestId] = useState<string | null>(null);
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile | null>(null);
  const [unreadTabs, setUnreadTabs] = useState<ReadonlySet<ClientTab>>(() => new Set());
  const location = useLocation();
  const sessionStarted = useRef(false);

  // Identité visuelle du restaurant (logo enregistré par l'admin), lue sur l'API.
  // Un échec laisse l'emblème par défaut, sans bloquer le chargement.
  useEffect(() => {
    let active = true;
    void loadRestaurantProfile(() => api.getRestaurantProfile(restaurantRef)).then((profile) => {
      if (active) setRestaurantProfile(profile);
    });
    return () => {
      active = false;
    };
  }, [restaurantRef]);

  const startSession = useCallback(async () => {
    // Reprend la session de table déjà ouverte pour ce restaurant et cette table
    // (rechargement, autre onglet) : même convive, même addition, et surtout le même
    // credential temps réel — les commandes déjà passées restent suivies en direct.
    let reused: Session | null = null;
    const storedId = readStoredSession(window.localStorage, restaurantRef);
    if (storedId) {
      try {
        const [existing, profile] = await Promise.all([
          api.getSession(storedId),
          api.getRestaurantProfile(restaurantRef),
        ]);
        if (
          existing &&
          canReuseSession(existing, { restaurantId: profile.id, tableId }, Date.now())
        ) {
          reused = existing;
        }
      } catch {
        // session disparue ou API momentanément indisponible : on en ouvre une nouvelle
      }
    }

    const s = reused ?? (await api.createSession(restaurantRef, tableId));
    if (!reused) {
      persistStoredSession(window.localStorage, restaurantRef, s.id);
      // Nouvelle session : une éventuelle commande de l'ancienne n'est plus suivie.
      persistCurrentOrderId(window.localStorage, restaurantRef, null);
    }
    setSession(s);
    // Credential du canal temps réel : le client QR est anonyme, sa session l'identifie.
    setRealtimeSession(s.id);
    setActiveGuestId(s.guests[0]?.id ?? null);

    // Commande en cours : retrouvée après un rechargement (suivi en direct + point rouge
    // « Commandes »). Seule une commande de CETTE session est « en cours ».
    if (reused) {
      const storedOrderId = readCurrentOrderId(window.localStorage, restaurantRef);
      if (storedOrderId) {
        try {
          const restored = await api.getOrder(storedOrderId);
          if (restored && restored.sessionId === s.id) setOrder(restored);
          else persistCurrentOrderId(window.localStorage, restaurantRef, null);
        } catch {
          persistCurrentOrderId(window.localStorage, restaurantRef, null);
        }
      }
    }
  }, [restaurantRef, tableId]);

  const selectGuest = useCallback((guestId: string) => setActiveGuestId(guestId), []);

  const addGuest = useCallback(async (): Promise<Guest> => {
    if (!session) throw new Error('Session absente');
    const guest = await api.addGuest(session.id);
    setSession((current) =>
      current ? { ...current, guests: [...current.guests, guest] } : current
    );
    setActiveGuestId(guest.id);
    return guest;
  }, [session]);

  const removeGuest = useCallback(
    async (guestId: string) => {
      if (!session) throw new Error('Session absente');
      await api.removeGuest(session.id, guestId);
      setSession((current) =>
        current
          ? { ...current, guests: current.guests.filter((guest) => guest.id !== guestId) }
          : current
      );
      setActiveGuestId((current) => (current === guestId ? null : current));
    },
    [session]
  );

  // Session de démonstration créée automatiquement à l'ouverture (le QR code
  // réel la créerait côté serveur). On évite le double appel de StrictMode.
  useEffect(() => {
    if (sessionStarted.current) return;
    sessionStarted.current = true;
    void startSession().catch(() => {
      sessionStarted.current = false;
    });
  }, [startSession]);

  // Identité anonyme du device : générée à la première visite puis relue
  // (client-device-first-visit-registration / client-returning-device-recognition).
  // L'API est interrogée pour savoir si le device est déjà connu ; en cas d'échec
  // (hors ligne, stockage indisponible) on dégrade sans bloquer l'app.
  useEffect(() => {
    void (async () => {
      try {
        const resolved = await resolveDeviceIdentity(window.localStorage, api);
        setDeviceId(resolved.deviceId);
        setIsReturningDevice(resolved.isReturning);
        return;
      } catch {
        // API indisponible : on garde au moins l'identifiant local.
      }

      try {
        setDeviceId(getOrCreateDeviceId(window.localStorage).deviceId);
      } catch {
        // stockage indisponible : dégradation silencieuse
      }
    })();
  }, []);

  // Favoris : mémorisés pour les visites suivantes (client-favorites).
  useEffect(() => {
    try {
      persistFavorites(window.localStorage, favorites);
    } catch {
      // stockage indisponible : favoris conservés pour la session
    }
  }, [favorites]);

  // Favoris rattachés au device : on récupère ceux du serveur à la reconnaissance.
  useEffect(() => {
    if (!deviceId) return;
    void api
      .listFavorites(deviceId)
      .then((serverFavorites) => {
        if (serverFavorites.length === 0) return;
        setFavorites((current) => {
          const next = new Set(current);
          for (const favorite of serverFavorites) next.add(favorite.dishId);
          return next;
        });
      })
      .catch(() => {
        // hors ligne : les favoris locaux restent utilisables
      });
  }, [deviceId]);

  const addToCart = useCallback((item: CartItem) => {
    // Plat déjà présent avec la même personnalisation → la quantité est incrémentée.
    setCart((c) => addOrMergeItem(c, item));
  }, []);

  const updateCartItem = useCallback((index: number, item: CartItem) => {
    setCart((c) => c.map((it, i) => (i === index ? item : it)));
  }, []);

  const changeQuantity = useCallback((index: number, delta: number) => {
    // Décrémenter à 1 supprime la ligne (cf. client-cart-and-order-validation).
    setCart((c) => (delta > 0 ? incrementLine(c, index) : decrementLine(c, index)));
  }, []);

  const removeFromCart = useCallback((index: number) => {
    setCart((c) => removeLine(c, index));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const isFavorite = useCallback((dishId: string) => hasFavorite(favorites, dishId), [favorites]);
  const toggleFavorite = useCallback(
    (dishId: string) => {
      const adding = !favorites.has(dishId);
      setFavorites((current) => toggleInFavoriteSet(current, dishId));

      // Synchronisation serveur (rattachée au device), sans bloquer l'UI.
      if (deviceId) {
        const operation = adding
          ? api.addFavorite(deviceId, dishId)
          : api.removeFavorite(deviceId, dishId);
        void operation.catch(() => {
          // hors ligne : le favori reste enregistré localement
        });
      }
    },
    [favorites, deviceId]
  );

  const placeOrder = useCallback(async (): Promise<Order> => {
    if (!session) throw new Error('Session absente');
    if (isSessionClosed(session)) throw new Error('Session clôturée');
    if (!isSessionActive(session, Date.now())) throw new Error('Session expirée');
    const o = await api.placeOrder({
      sessionId: session.id,
      guestId: activeGuestId ?? session.guests[0]?.id,
      deviceId: deviceId ?? undefined,
      lines: cart.map((it) => ({
        dishId: it.dish.id,
        quantity: it.quantity,
        removedIngredients: it.removedIngredients,
        addedIngredients: it.addedIngredients,
        note: it.note,
      })),
    });
    setOrder(o);
    // Commande en cours mémorisée : retrouvée après un rechargement.
    persistCurrentOrderId(window.localStorage, restaurantRef, o.id);
    clearCart();
    return o;
  }, [session, cart, clearCart, deviceId, activeGuestId, restaurantRef]);

  const trackOrder = useCallback(async (orderId: string) => {
    const o = await api.getOrder(orderId);
    if (!o) return;
    setOrder(o);
    // Seule la commande de la session en cours devient « la commande en cours » du client.
    if (session && o.sessionId === session.id) {
      persistCurrentOrderId(window.localStorage, restaurantRef, o.id);
    }
  }, [session, restaurantRef]);

  const requestPayment = useCallback(
    async (
      orderId: string,
      scope: 'table' | 'guest' | 'guests',
      mode: 'cash' | 'card'
    ): Promise<PaymentRequest> => {
      const request = await api.requestPayment(orderId, scope, mode);
      setPaymentRequest(request);
      return request;
    },
    []
  );

  const callWaiter = useCallback(
    async (type: AlertType) => {
      if (!session) throw new Error('Session absente');
      const target = alertTarget(session.tableNumber, order?.number);
      if (!target) throw new Error('Aucun identifiant pour cette alerte');
      await api.createAlert({ restaurantId: restaurantRef, type, ...target });
    },
    [session, order, restaurantRef]
  );

  const requestBill = useCallback(
    async (scope: BillScope = 'table'): Promise<Bill> => {
      if (!session) throw new Error('Session absente');

      const bill = await api.getBill(session.id, scope, session.guests[0]?.id);
      if (!canRequestBill(bill)) throw new Error('Aucune commande à régler');

      // En mode sans table, l'addition est identifiée par le numéro de commande.
      const target = alertTarget(session.tableNumber, order?.number);
      if (!target) throw new Error('Aucun identifiant pour cette alerte');

      await api.createAlert({ restaurantId: restaurantRef, type: 'bill_request', ...target });
      return bill;
    },
    [session, order, restaurantRef]
  );

  const cancelOrder = useCallback(async (): Promise<Order> => {
    if (!order) throw new Error('Commande absente');
    const cancelled = await api.cancelOrder(order.id);
    setOrder(cancelled);
    return cancelled;
  }, [order]);

  const cancelUnavailableLine = useCallback(
    async (lineId: string): Promise<Order> => {
      if (!order) throw new Error('Commande absente');
      const updated = await api.cancelUnavailableLine(order.id, lineId);
      setOrder(updated);
      return updated;
    },
    [order]
  );

  const loadHistory = useCallback(async () => {
    if (!deviceId) return;
    try {
      setHistory(await api.listOrdersByDevice(deviceId));
    } catch {
      // hors ligne : historique indisponible
    }
  }, [deviceId]);

  const reorderFromOrder = useCallback(async (source: Order): Promise<number> => {
    const menu = await api.getMenu(restaurantRef);
    const items = cartFromOrder(source, menu.dishes);
    if (items.length === 0) return 0;

    setCart((current) => items.reduce((cart, item) => addOrMergeItem(cart, item), current));
    return items.length;
  }, [restaurantRef]);

  // Au retour de la connexion : historique + statut de la commande en cours,
  // avec un backoff exponentiel plafonné (client-weak-network-resilience).
  const resync = useCallback(async () => {
    for (let attempt = 0; canRetry(attempt); attempt += 1) {
      try {
        await loadHistory();
        if (order) await trackOrder(order.id);
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt)));
      }
    }
  }, [loadHistory, order, trackOrder]);

  // Points rouges de la barre basse : la commande en cours change (création, statut…) ou
  // le restaurant modifie le menu. Seul l'écran de **suivi** de la commande (ou le menu /
  // la fiche plat) est considéré comme déjà à jour ; la liste « Commandes » reçoit le
  // point quand un statut change pendant qu'on la consulte. Ouvrir l'onglet efface son
  // point. Le point est visible sur les écrans qui affichent la barre basse.
  const currentOrderId = order?.id ?? null;
  useEffect(() => {
    return realtime.subscribe((event) => {
      // Commande de notre session mais « commande en cours » inconnue (rechargement sans
      // commande mémorisée, autre onglet…) : on l'adopte pour pouvoir signaler ses
      // changements de statut. Sans cela, le point ne saurait pas quelle commande suivre.
      let trackedOrderId = currentOrderId;
      if (
        !trackedOrderId &&
        session &&
        (event.type === 'order_created' || event.type === 'order_updated') &&
        event.order.sessionId === session.id
      ) {
        trackedOrderId = event.order.id;
        setOrder(event.order);
        persistCurrentOrderId(window.localStorage, restaurantRef, event.order.id);
      }

      const tab = clientTabForEvent(event, trackedOrderId);
      if (!tab) return;
      if (tab === 'orders' && isClientOrderView(location.pathname, restaurantRef)) return;
      if (tab === 'menu' && isClientMenuView(location.pathname, restaurantRef)) return;
      setUnreadTabs((current) => {
        if (current.has(tab)) return current;
        const next = new Set(current);
        next.add(tab);
        return next;
      });
    });
  }, [currentOrderId, location.pathname, restaurantRef, session]);

  useEffect(() => {
    const seen: ClientTab[] = [];
    // Le suivi (statut affiché en direct) et la liste « Commandes » (ouverte = vue) consomment
    // le point ; une fiche plat / le menu consomment celui du menu.
    if (
      isClientOrderView(location.pathname, restaurantRef) ||
      isClientOrdersList(location.pathname, restaurantRef)
    ) {
      seen.push('orders');
    }
    if (isClientMenuView(location.pathname, restaurantRef)) seen.push('menu');
    if (seen.length === 0) return;
    setUnreadTabs((current) => {
      if (!seen.some((tab) => current.has(tab))) return current;
      const next = new Set(current);
      for (const tab of seen) next.delete(tab);
      return next;
    });
  }, [location.pathname, restaurantRef]);

  const value = useMemo<AppState>(
    () => ({
      restaurantRef,
      tableId,
      restaurantProfile,
      session,
      tableNumber: session?.tableNumber ?? null,
      guests: session?.guests ?? [],
      activeGuestId,
      selectGuest,
      addGuest,
      removeGuest,
      cart,
      order,
      unreadTabs,
      deviceId,
      isReturningDevice,
      startSession,
      addToCart,
      updateCartItem,
      changeQuantity,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      requestPayment,
      paymentRequest,
      callWaiter,
      requestBill,
      cancelOrder,
      cancelUnavailableLine,
      history,
      loadHistory,
      reorderFromOrder,
      resync,
      favorites,
      isFavorite,
      toggleFavorite,
    }),
    [
      restaurantRef,
      tableId,
      restaurantProfile,
      session,
      activeGuestId,
      selectGuest,
      addGuest,
      removeGuest,
      cart,
      order,
      unreadTabs,
      deviceId,
      isReturningDevice,
      startSession,
      addToCart,
      updateCartItem,
      changeQuantity,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      requestPayment,
      paymentRequest,
      callWaiter,
      requestBill,
      cancelOrder,
      cancelUnavailableLine,
      history,
      loadHistory,
      reorderFromOrder,
      resync,
      favorites,
      isFavorite,
      toggleFavorite,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans <AppProvider>');
  return ctx;
}
