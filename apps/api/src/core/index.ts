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
  Category,
  CategoryWritePayload,
  CreateAlertPayload,
  Device,
  Dish,
  DishWritePayload,
  Favorite,
  Guest,
  Ingredient,
  IngredientWritePayload,
  Menu,
  Order,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  RealtimeEvent,
  RegisterDevicePayload,
  RestaurantProfile,
  Session,
  Table,
  UpdateCategoryPayload,
  UpdateDishPayload,
  UpdateIngredientPayload,
  UpdateOrderStatusPayload,
} from '@resto-qr/types';

import * as devicesApi from './devices.ts';
import * as menuApi from './menu.ts';
import * as orderingApi from './ordering.ts';
import * as sessionsApi from './sessions.ts';
import { NO_EVENTS, type EventPublisher } from './events.ts';
import type { Store } from './store.ts';

export { ApiError } from './errors.ts';
export { createEventBus, NO_EVENTS, type EventBus, type EventPublisher } from './events.ts';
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
  createCategory(restaurantId: string, payload: CategoryWritePayload): Promise<Category>;
  updateCategory(
    restaurantId: string,
    categoryId: string,
    payload: UpdateCategoryPayload
  ): Promise<Category>;
  deleteCategory(restaurantId: string, categoryId: string): Promise<void>;
  createDish(restaurantId: string, payload: DishWritePayload): Promise<Dish>;
  updateDish(restaurantId: string, dishId: string, payload: UpdateDishPayload): Promise<Dish>;
  deleteDish(restaurantId: string, dishId: string): Promise<void>;
  listIngredients(restaurantId: string): Promise<Ingredient[]>;
  createIngredient(restaurantId: string, payload: IngredientWritePayload): Promise<Ingredient>;
  updateIngredient(
    restaurantId: string,
    ingredientId: string,
    payload: UpdateIngredientPayload
  ): Promise<Ingredient>;
  deleteIngredient(restaurantId: string, ingredientId: string): Promise<void>;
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

/**
 * Branche le cœur métier sur un store (mémoire ou Prisma) et un bus d'événements.
 *
 * Les cas d'usage renvoient leurs résultats ; **c'est ici** qu'ils sont publiés sur le
 * canal temps réel — `ordering.ts` reste ainsi pur et testable sans bus.
 */
export function createApiCore(store: Store, events: EventPublisher = NO_EVENTS): ApiCore {
  /** Publie une copie : un abonné ne doit pas voir l'objet muter après coup. */
  const publish = (event: RealtimeEvent): void => events.publish(structuredClone(event));

  /**
   * Publie `menu_updated` avec l'identifiant **réel** du restaurant : l'appelant peut
   * avoir passé le slug public (`/r/<slug>`). Les abonnés rechargent alors leur menu.
   */
  const publishMenuUpdated = async (restaurantRef: string): Promise<void> => {
    const restaurant = await menuApi.requireRestaurant(store, restaurantRef);
    publish({ type: 'menu_updated', restaurantId: restaurant.id });
  };

  return {
    getRestaurantProfile: (restaurantId) => menuApi.getProfile(store, restaurantId),
    getMenu: (restaurantId) => menuApi.getMenu(store, restaurantId),
    setDishAvailability: async (restaurantId, dishId, available) => {
      await menuApi.setDishAvailability(store, restaurantId, dishId, available);
      await publishMenuUpdated(restaurantId);
    },
    createCategory: async (restaurantId, payload) => {
      const category = await menuApi.createCategory(store, restaurantId, payload);
      await publishMenuUpdated(restaurantId);
      return category;
    },
    updateCategory: async (restaurantId, categoryId, payload) => {
      const category = await menuApi.updateCategory(store, restaurantId, categoryId, payload);
      await publishMenuUpdated(restaurantId);
      return category;
    },
    deleteCategory: async (restaurantId, categoryId) => {
      await menuApi.deleteCategory(store, restaurantId, categoryId);
      await publishMenuUpdated(restaurantId);
    },
    createDish: async (restaurantId, payload) => {
      const dish = await menuApi.createDish(store, restaurantId, payload);
      await publishMenuUpdated(restaurantId);
      return dish;
    },
    updateDish: async (restaurantId, dishId, payload) => {
      const dish = await menuApi.updateDish(store, restaurantId, dishId, payload);
      await publishMenuUpdated(restaurantId);
      return dish;
    },
    deleteDish: async (restaurantId, dishId) => {
      await menuApi.deleteDish(store, restaurantId, dishId);
      await publishMenuUpdated(restaurantId);
    },
    listIngredients: (restaurantId) => menuApi.listIngredients(store, restaurantId),
    createIngredient: async (restaurantId, payload) => {
      const ingredient = await menuApi.createIngredient(store, restaurantId, payload);
      await publishMenuUpdated(restaurantId);
      return ingredient;
    },
    updateIngredient: async (restaurantId, ingredientId, payload) => {
      const ingredient = await menuApi.updateIngredient(store, restaurantId, ingredientId, payload);
      await publishMenuUpdated(restaurantId);
      return ingredient;
    },
    deleteIngredient: async (restaurantId, ingredientId) => {
      await menuApi.deleteIngredient(store, restaurantId, ingredientId);
      await publishMenuUpdated(restaurantId);
    },
    listTables: (restaurantId) => menuApi.listTables(store, restaurantId),

    createSession: (restaurantId, tableId) =>
      sessionsApi.createSession(store, restaurantId, tableId),
    getSession: (sessionId) => sessionsApi.getSession(store, sessionId),
    addGuest: (sessionId) => sessionsApi.addGuest(store, sessionId),
    removeGuest: (sessionId, guestId) => sessionsApi.removeGuest(store, sessionId, guestId),
    closeSession: (sessionId) => sessionsApi.closeSession(store, sessionId),

    placeOrder: async (payload) => {
      const order = await orderingApi.placeOrder(store, payload);
      publish({ type: 'order_created', order });
      return order;
    },
    getOrder: (orderId) => orderingApi.getOrder(store, orderId),
    listOrders: (restaurantId) => orderingApi.listOrders(store, restaurantId),
    updateOrderStatus: async (restaurantId, orderId, payload) => {
      const order = await orderingApi.updateOrderStatus(store, restaurantId, orderId, payload);
      publish({ type: 'order_updated', order });
      return order;
    },
    cancelOrder: async (orderId) => {
      const order = await orderingApi.cancelOrder(store, orderId);
      publish({ type: 'order_updated', order });
      return order;
    },
    approveOrder: async (orderId) => {
      const order = await orderingApi.approveOrder(store, orderId);
      publish({ type: 'order_updated', order });
      return order;
    },
    refuseOrder: async (orderId, reason) => {
      const order = await orderingApi.refuseOrder(store, orderId, reason);
      publish({ type: 'order_updated', order });
      return order;
    },
    markLineUnavailable: async (restaurantId, orderId, lineId) => {
      const order = await orderingApi.markLineUnavailable(store, restaurantId, orderId, lineId);
      publish({ type: 'order_updated', order });
      return order;
    },
    cancelUnavailableLine: async (orderId, lineId) => {
      const order = await orderingApi.cancelUnavailableLine(store, orderId, lineId);
      publish({ type: 'order_updated', order });
      return order;
    },

    getBill: (sessionId, scope, guestId) => orderingApi.getBill(store, sessionId, scope, guestId),
    requestPayment: async (orderId, scope, mode, guestId) => {
      const { request, alert } = await orderingApi.requestPayment(
        store,
        orderId,
        scope,
        mode,
        guestId
      );
      publish({ type: 'alert_created', alert });
      return request;
    },

    registerDevice: (payload) => devicesApi.registerDevice(store, payload),
    getDevice: (deviceId) => devicesApi.getDevice(store, deviceId),
    listFavorites: (deviceId) => devicesApi.listFavorites(store, deviceId),
    addFavorite: (deviceId, dishId) => devicesApi.addFavorite(store, deviceId, dishId),
    removeFavorite: (deviceId, dishId) => devicesApi.removeFavorite(store, deviceId, dishId),
    listOrdersByDevice: (deviceId) => devicesApi.listOrdersByDevice(store, deviceId),

    createAlert: async (payload) => {
      const alert = await orderingApi.createAlert(store, payload);
      publish({ type: 'alert_created', alert });
      return alert;
    },
    listAlerts: (restaurantId) => orderingApi.listAlerts(store, restaurantId),
    handleAlert: (alertId) => orderingApi.handleAlert(store, alertId),
  };
}
