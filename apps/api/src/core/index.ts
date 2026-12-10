/**
 * Cœur de l'API resto-qr — façade transport-agnostique.
 *
 * Ces fonctions implémentent le contrat `ApiClient` côté serveur : le store est
 * injecté, les règles viennent de `@resto-qr/domain`, et **aucune** dépendance
 * HTTP n'est nécessaire pour les tester (voir `apps/api/tests/`).
 *
 * La couche Nest (contrôleurs, gateway WebSocket) se branchera sur `createApiCore`
 * sans réimplémenter quoi que ce soit.
 */
import type {
  Alert,
  Bill,
  BillScope,
  CreateAlertPayload,
  Device,
  Favorite,
  Guest,
  Menu,
  Order,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  RegisterDevicePayload,
  RestaurantProfile,
  Session,
  Table,
  UpdateOrderStatusPayload,
} from '@resto-qr/types';

import * as devicesApi from './devices.ts';
import * as menuApi from './menu.ts';
import * as orderingApi from './ordering.ts';
import * as sessionsApi from './sessions.ts';
import type { Store } from './store.ts';

export { ApiError } from './errors.ts';
export {
  MemoryStore,
  createMemoryStore,
  type Store,
  type StoreInput,
} from './store.ts';

/** Sous-ensemble du contrat `ApiClient` servi par ce cœur (le reste vient après). */
export interface ApiCore {
  // --- menu & salle ---
  getRestaurantProfile(restaurantId: string): Promise<RestaurantProfile>;
  getMenu(restaurantId: string): Promise<Menu>;
  setDishAvailability(restaurantId: string, dishId: string, available: boolean): Promise<void>;
  listTables(restaurantId: string): Promise<Table[]>;

  // --- sessions de table ---
  createSession(restaurantId: string, tableId?: string): Promise<Session>;
  getSession(sessionId: string): Promise<Session | undefined>;
  addGuest(sessionId: string): Promise<Guest>;
  removeGuest(sessionId: string, guestId: string): Promise<void>;
  closeSession(sessionId: string): Promise<Session>;

  // --- commandes ---
  placeOrder(payload: PlaceOrderPayload): Promise<Order>;
  getOrder(orderId: string): Promise<Order | undefined>;
  listOrders(restaurantId: string): Promise<Order[]>;
  updateOrderStatus(
    restaurantId: string,
    orderId: string,
    payload: UpdateOrderStatusPayload
  ): Promise<Order>;
  cancelOrder(orderId: string): Promise<Order>;
  approveOrder(orderId: string): Promise<Order>;
  refuseOrder(orderId: string, reason?: string): Promise<Order>;
  markLineUnavailable(restaurantId: string, orderId: string, lineId: string): Promise<Order>;
  cancelUnavailableLine(orderId: string, lineId: string): Promise<Order>;

  // --- addition & paiement ---
  getBill(sessionId: string, scope: BillScope, guestId?: string): Promise<Bill>;
  requestPayment(
    orderId: string,
    scope: PaymentScope,
    mode: PaymentMode,
    guestId?: string
  ): Promise<PaymentRequest>;

  // --- appareils, favoris & historique ---
  registerDevice(payload: RegisterDevicePayload): Promise<Device>;
  getDevice(deviceId: string): Promise<Device | undefined>;
  listFavorites(deviceId: string): Promise<Favorite[]>;
  addFavorite(deviceId: string, dishId: string): Promise<Favorite>;
  removeFavorite(deviceId: string, dishId: string): Promise<void>;
  listOrdersByDevice(deviceId: string): Promise<Order[]>;

  // --- alertes ---
  createAlert(payload: CreateAlertPayload): Promise<Alert>;
  listAlerts(restaurantId: string): Promise<Alert[]>;
  handleAlert(alertId: string): Promise<void>;
}

/** Branche le cœur métier sur un store : mémoire (tests/dev) ou Prisma (production). */
export function createApiCore(store: Store): ApiCore {
  return {
    getRestaurantProfile: (restaurantId) => menuApi.getProfile(store, restaurantId),
    getMenu: (restaurantId) => menuApi.getMenu(store, restaurantId),
    setDishAvailability: (restaurantId, dishId, available) =>
      menuApi.setDishAvailability(store, restaurantId, dishId, available),
    listTables: (restaurantId) => menuApi.listTables(store, restaurantId),

    createSession: (restaurantId, tableId) =>
      sessionsApi.createSession(store, restaurantId, tableId),
    getSession: (sessionId) => sessionsApi.getSession(store, sessionId),
    addGuest: (sessionId) => sessionsApi.addGuest(store, sessionId),
    removeGuest: (sessionId, guestId) => sessionsApi.removeGuest(store, sessionId, guestId),
    closeSession: (sessionId) => sessionsApi.closeSession(store, sessionId),

    placeOrder: (payload) => orderingApi.placeOrder(store, payload),
    getOrder: (orderId) => orderingApi.getOrder(store, orderId),
    listOrders: (restaurantId) => orderingApi.listOrders(store, restaurantId),
    updateOrderStatus: (restaurantId, orderId, payload) =>
      orderingApi.updateOrderStatus(store, restaurantId, orderId, payload),
    cancelOrder: (orderId) => orderingApi.cancelOrder(store, orderId),
    approveOrder: (orderId) => orderingApi.approveOrder(store, orderId),
    refuseOrder: (orderId, reason) => orderingApi.refuseOrder(store, orderId, reason),
    markLineUnavailable: (restaurantId, orderId, lineId) =>
      orderingApi.markLineUnavailable(store, restaurantId, orderId, lineId),
    cancelUnavailableLine: (orderId, lineId) =>
      orderingApi.cancelUnavailableLine(store, orderId, lineId),

    getBill: (sessionId, scope, guestId) => orderingApi.getBill(store, sessionId, scope, guestId),
    requestPayment: (orderId, scope, mode, guestId) =>
      orderingApi.requestPayment(store, orderId, scope, mode, guestId),

    registerDevice: (payload) => devicesApi.registerDevice(store, payload),
    getDevice: (deviceId) => devicesApi.getDevice(store, deviceId),
    listFavorites: (deviceId) => devicesApi.listFavorites(store, deviceId),
    addFavorite: (deviceId, dishId) => devicesApi.addFavorite(store, deviceId, dishId),
    removeFavorite: (deviceId, dishId) => devicesApi.removeFavorite(store, deviceId, dishId),
    listOrdersByDevice: (deviceId) => devicesApi.listOrdersByDevice(store, deviceId),

    createAlert: (payload) => orderingApi.createAlert(store, payload),
    listAlerts: (restaurantId) => orderingApi.listAlerts(store, restaurantId),
    handleAlert: (alertId) => orderingApi.handleAlert(store, alertId),
  };
}
