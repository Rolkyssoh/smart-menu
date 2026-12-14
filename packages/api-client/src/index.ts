export * from '@resto-qr/types';

import type {
  Alert,
  AuthSession,
  Bill,
  BillScope,
  Category,
  CategoryWritePayload,
  CreateRestaurantPayload,
  CreateStaffUserPayload,
  CreateAlertPayload,
  Device,
  Dish,
  DishWritePayload,
  Favorite,
  Guest,
  Ingredient,
  IngredientWritePayload,
  LoginPayload,
  Menu,
  RegisterDevicePayload,
  Order,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  /** Le contrat des événements temps réel vit dans `@resto-qr/types`. */
  RealtimeEvent,
  Restaurant,
  RestaurantProfile,
  Session,
  StatsSummary,
  Subscription,
  Table,
  UpdateCategoryPayload,
  UpdateDishPayload,
  UpdateIngredientPayload,
  UpdateOrderStatusPayload,
  UpdateRestaurantPayload,
  UpdateStaffUserPayload,
  User,
} from '@resto-qr/types';
import { getMockApiClient, getMockRealtimeClient } from './mock';
import { HttpApiClient, WebSocketRealtimeClient } from './http';

export { handlers, startMockWorker } from './msw';

/**
 * Contrat de l'API — la façade unique utilisée par les 3 apps.
 * L'implémentation HTTP réelle remplacera le mock sans changer les apps.
 */
export interface ApiClient {
  // ---- côté client ----
  /** Profil public (nom, logo) : en-tête des interfaces client et terminal. */
  getRestaurantProfile(restaurantId: string): Promise<RestaurantProfile>;
  getMenu(restaurantId: string): Promise<Menu>;
  /** Sans `tableId`, la session n'est rattachée à aucune table (QR unique du restaurant). */
  createSession(restaurantId: string, tableId?: string): Promise<Session>;
  getSession(sessionId: string): Promise<Session | undefined>;
  /** Ajoute un convive à la session (« Convive N+1 »). */
  addGuest(sessionId: string): Promise<Guest>;
  /** Retire un convive ; au moins un convive doit rester. */
  removeGuest(sessionId: string, guestId: string): Promise<void>;
  /** Clôture la session (personnel) : la table est libérée. */
  closeSession(sessionId: string): Promise<Session>;
  placeOrder(payload: PlaceOrderPayload): Promise<Order>;
  /** Valide la 1re commande d'une session (personnel). */
  approveOrder(orderId: string): Promise<Order>;
  /** Refuse la 1re commande d'une session (personnel). */
  refuseOrder(orderId: string, reason?: string): Promise<Order>;
  /** Signale une ligne indisponible (personnel). */
  markLineUnavailable(restaurantId: string, orderId: string, lineId: string): Promise<Order>;
  /** Retire une ligne signalée indisponible (client), total recalculé. */
  cancelUnavailableLine(orderId: string, lineId: string): Promise<Order>;
  getOrder(orderId: string): Promise<Order | undefined>;
  cancelOrder(orderId: string): Promise<Order>;
  requestPayment(
    orderId: string,
    scope: PaymentScope,
    mode: PaymentMode,
    guestId?: string
  ): Promise<PaymentRequest>;
  /** Appel serveur / demande d'addition : crée une alerte côté restaurant. */
  createAlert(payload: CreateAlertPayload): Promise<Alert>;
  /** Addition de la session (toute la table ou un convive). */
  getBill(sessionId: string, scope: BillScope, guestId?: string): Promise<Bill>;
  /** Enregistre (ou met à jour) un device client — idempotent par identifiant. */
  registerDevice(payload: RegisterDevicePayload): Promise<Device>;
  /** Retrouve un device par son identifiant. */
  getDevice(deviceId: string): Promise<Device | undefined>;
  /** Favoris d'un device (retrouvés à chaque visite). */
  listFavorites(deviceId: string): Promise<Favorite[]>;
  /** Ajoute un plat aux favoris (idempotent). */
  addFavorite(deviceId: string, dishId: string): Promise<Favorite>;
  /** Retire un plat des favoris. */
  removeFavorite(deviceId: string, dishId: string): Promise<void>;
  /** Historique des commandes passées par un device (plus récentes d'abord). */
  listOrdersByDevice(deviceId: string): Promise<Order[]>;

  // ---- côté restaurant ----
  listOrders(restaurantId: string): Promise<Order[]>;
  updateOrderStatus(
    restaurantId: string,
    orderId: string,
    payload: UpdateOrderStatusPayload
  ): Promise<Order>;
  setDishAvailability(restaurantId: string, dishId: string, available: boolean): Promise<void>;

  // ---- menu : CRUD gérant (catégories, plats, ingrédients) ----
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
  /** Catalogue d'ingrédients du restaurant (pour composer un plat). */
  listIngredients(restaurantId: string): Promise<Ingredient[]>;
  createIngredient(restaurantId: string, payload: IngredientWritePayload): Promise<Ingredient>;
  updateIngredient(
    restaurantId: string,
    ingredientId: string,
    payload: UpdateIngredientPayload
  ): Promise<Ingredient>;
  deleteIngredient(restaurantId: string, ingredientId: string): Promise<void>;

  listTables(restaurantId: string): Promise<Table[]>;
  createTable(restaurantId: string, number: number): Promise<Table>;
  listUsers(restaurantId: string): Promise<User[]>;
  createUser(restaurantId: string, payload: CreateStaffUserPayload): Promise<User>;
  updateUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ): Promise<User>;
  listAlerts(restaurantId: string): Promise<Alert[]>;
  handleAlert(alertId: string): Promise<void>;
  getStats(restaurantId: string): Promise<StatsSummary>;

  // ---- côté admin plateforme ----
  login(payload: LoginPayload): Promise<AuthSession>;
  getCurrentUser(): Promise<User | undefined>;
  logout(): Promise<void>;
  listRestaurants(includeArchived?: boolean): Promise<Restaurant[]>;
  createRestaurant(
    payload: CreateRestaurantPayload
  ): Promise<{ restaurant: Restaurant; manager: User }>;
  updateRestaurant(restaurantId: string, payload: UpdateRestaurantPayload): Promise<Restaurant>;
  archiveRestaurant(restaurantId: string): Promise<Restaurant>;
  restoreRestaurant(restaurantId: string): Promise<Restaurant>;
  listRestaurantUsers(restaurantId: string): Promise<User[]>;
  createRestaurantUser(restaurantId: string, payload: CreateStaffUserPayload): Promise<User>;
  updateRestaurantUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ): Promise<User>;
  listSubscriptions(): Promise<Subscription[]>;
}

/**
 * Événements temps réel : le type est défini dans `@resto-qr/types` (contrat partagé,
 * ré-exporté par ce package) — le serveur peut l'émettre sans dépendre du client.
 */
export interface RealtimeClient {
  /** Retourne une fonction de désabonnement. */
  subscribe(listener: (event: RealtimeEvent) => void): () => void;
  disconnect(): void;
}

export type ApiMode = 'mock' | 'http';

/**
 * Credential du client QR anonyme : l'identifiant de sa session de table.
 * Relu à **chaque** connexion, car la session est créée après le premier montage.
 */
export type RealtimeSessionIdProvider = () => string | null | undefined;

export function createApiClient(mode: ApiMode = 'mock'): ApiClient {
  if (mode === 'http') return new HttpApiClient();
  return getMockApiClient();
}

export function createRealtimeClient(
  mode: ApiMode = 'mock',
  getSessionId?: RealtimeSessionIdProvider
): RealtimeClient {
  if (mode === 'http') return new WebSocketRealtimeClient(getSessionId);
  return getMockRealtimeClient();
}
