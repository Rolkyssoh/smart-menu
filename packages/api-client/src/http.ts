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
import type { ApiClient, RealtimeClient, RealtimeEvent, RealtimeSessionIdProvider } from './index';
import { realtimeUrlFor } from './realtime-url.ts';

const BASE_URL = '/api';
const ACCESS_TOKEN_KEY = 'resto-qr.access-token';
/** Délai avant reconnexion automatique du canal temps réel. */
const REALTIME_RETRY_MS = 2000;

/**
 * Jeton de session du personnel. **`sessionStorage`** — c'est là que `login()` l'écrit
 * (et non `localStorage`, qui contenait le jeton fantôme cherché par le WebSocket).
 */
function storedAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * URL du canal temps réel : **même origine** que l'application (`/ws`), proxifié vers
 * le serveur Nest en développement (voir `server.proxy` des apps Vite).
 *
 * Deux credentials possibles, selon qui se connecte :
 *  - `sessionId` (client QR anonyme) — prioritaire, fourni par l'appelant ;
 *  - jeton de session (personnel) — lu dans `sessionStorage` ;
 * la construction elle-même est dans `realtime-url.ts` (fonction pure, testée).
 *
 * `guest = true` (un provider de session a été fourni au client) : on n'envoie
 * **jamais** le jeton du personnel, même s'il traîne dans le stockage de la même origine.
 */
function realtimeUrl(sessionId?: string | null, guest = false): string {
  if (typeof window === 'undefined') return 'ws://localhost:4200/ws';

  return realtimeUrlFor({
    locationHref: window.location.href,
    protocol: window.location.protocol,
    token: guest ? null : storedAccessToken(),
    sessionId,
  });
}

/**
 * Implémentation HTTP réelle du contrat. Les apps appellent la même façade
 * `ApiClient` ; seule la création (`createApiClient('http')`) change.
 */
export class HttpApiClient implements ApiClient {
  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    headers.set('Content-Type', 'application/json');
    const token = this.getStoredToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
    const responseText = await res.text();
    if (!res.ok) {
      if (res.status === 401) this.clearStoredToken();
      let message = `HTTP ${res.status} ${res.statusText}`;
      if (responseText) {
        const body = JSON.parse(responseText) as { message?: unknown };
        if (typeof body.message === 'string') message = body.message;
      }
      throw new Error(message);
    }
    if (!responseText) return undefined as T;
    return JSON.parse(responseText) as T;
  }

  private getStoredToken(): string | null {
    return storedAccessToken();
  }

  private clearStoredToken(): void {
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  }

  async login(payload: LoginPayload): Promise<AuthSession> {
    const session = await this.request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
    }
    return session;
  }

  async getCurrentUser(): Promise<User | undefined> {
    if (!this.getStoredToken()) return undefined;
    return this.request<User>('/auth/me');
  }

  async logout(): Promise<void> {
    if (!this.getStoredToken()) return;
    try {
      await this.request<void>('/auth/logout', { method: 'POST' });
    } finally {
      this.clearStoredToken();
    }
  }

  getRestaurantProfile(restaurantId: string) {
    return this.request<RestaurantProfile>(`/restaurants/${restaurantId}`);
  }
  getMenu(restaurantId: string) {
    return this.request<Menu>(`/restaurants/${restaurantId}/menu`);
  }
  createSession(restaurantId: string, tableId?: string) {
    return this.request<Session>(`/restaurants/${restaurantId}/sessions`, {
      method: 'POST',
      body: JSON.stringify({ tableId }),
    });
  }
  getSession(sessionId: string) {
    return this.request<Session | undefined>(`/sessions/${sessionId}`);
  }
  addGuest(sessionId: string) {
    return this.request<Guest>(`/sessions/${sessionId}/guests`, { method: 'POST' });
  }
  removeGuest(sessionId: string, guestId: string) {
    return this.request<void>(`/sessions/${sessionId}/guests/${guestId}`, { method: 'DELETE' });
  }
  closeSession(sessionId: string) {
    return this.request<Session>(`/sessions/${sessionId}/close`, { method: 'POST' });
  }
  placeOrder(payload: PlaceOrderPayload) {
    return this.request<Order>(`/orders`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async getOrder(orderId: string) {
    return this.request<Order>(`/orders/${orderId}`);
  }
  cancelOrder(orderId: string) {
    return this.request<Order>(`/orders/${orderId}/cancel`, { method: 'POST' });
  }
  approveOrder(orderId: string) {
    return this.request<Order>(`/orders/${orderId}/approve`, { method: 'POST' });
  }
  refuseOrder(orderId: string, reason?: string) {
    return this.request<Order>(`/orders/${orderId}/refuse`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }
  markLineUnavailable(restaurantId: string, orderId: string, lineId: string) {
    return this.request<Order>(
      `/restaurants/${restaurantId}/orders/${orderId}/lines/${lineId}/unavailable`,
      { method: 'POST' }
    );
  }
  cancelUnavailableLine(orderId: string, lineId: string) {
    return this.request<Order>(`/orders/${orderId}/lines/${lineId}/unavailable`, {
      method: 'DELETE',
    });
  }
  requestPayment(orderId: string, scope: PaymentScope, mode: PaymentMode, guestId?: string) {
    return this.request<PaymentRequest>(`/orders/${orderId}/payment`, {
      method: 'POST',
      body: JSON.stringify({ scope, mode, guestId }),
    });
  }
  createAlert(payload: CreateAlertPayload) {
    return this.request<Alert>('/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  getBill(sessionId: string, scope: BillScope, guestId?: string) {
    const params = new URLSearchParams({ scope });
    if (guestId) params.set('guestId', guestId);
    return this.request<Bill>(`/sessions/${sessionId}/bill?${params.toString()}`);
  }
  registerDevice(payload: RegisterDevicePayload) {
    return this.request<Device>('/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  getDevice(deviceId: string) {
    return this.request<Device | undefined>(`/devices/${deviceId}`);
  }
  listFavorites(deviceId: string) {
    return this.request<Favorite[]>(`/devices/${deviceId}/favorites`);
  }
  addFavorite(deviceId: string, dishId: string) {
    return this.request<Favorite>(`/devices/${deviceId}/favorites`, {
      method: 'POST',
      body: JSON.stringify({ dishId }),
    });
  }
  removeFavorite(deviceId: string, dishId: string) {
    return this.request<void>(`/devices/${deviceId}/favorites/${dishId}`, { method: 'DELETE' });
  }
  listOrdersByDevice(deviceId: string) {
    return this.request<Order[]>(`/devices/${deviceId}/orders`);
  }
  listOrders(restaurantId: string) {
    return this.request<Order[]>(`/restaurants/${restaurantId}/orders`);
  }
  updateOrderStatus(restaurantId: string, orderId: string, payload: UpdateOrderStatusPayload) {
    return this.request<Order>(`/restaurants/${restaurantId}/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
  setDishAvailability(restaurantId: string, dishId: string, available: boolean) {
    return this.request<void>(`/restaurants/${restaurantId}/dishes/${dishId}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ available }),
    });
  }

  // ---- menu : CRUD gérant (catégories, plats, ingrédients) ----

  createCategory(restaurantId: string, payload: CategoryWritePayload) {
    return this.request<Category>(`/restaurants/${restaurantId}/categories`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateCategory(restaurantId: string, categoryId: string, payload: UpdateCategoryPayload) {
    return this.request<Category>(
      `/restaurants/${restaurantId}/categories/${categoryId}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
  }
  deleteCategory(restaurantId: string, categoryId: string) {
    return this.request<void>(`/restaurants/${restaurantId}/categories/${categoryId}`, {
      method: 'DELETE',
    });
  }
  createDish(restaurantId: string, payload: DishWritePayload) {
    return this.request<Dish>(`/restaurants/${restaurantId}/dishes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateDish(restaurantId: string, dishId: string, payload: UpdateDishPayload) {
    return this.request<Dish>(`/restaurants/${restaurantId}/dishes/${dishId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
  deleteDish(restaurantId: string, dishId: string) {
    return this.request<void>(`/restaurants/${restaurantId}/dishes/${dishId}`, {
      method: 'DELETE',
    });
  }
  listIngredients(restaurantId: string) {
    return this.request<Ingredient[]>(`/restaurants/${restaurantId}/ingredients`);
  }
  createIngredient(restaurantId: string, payload: IngredientWritePayload) {
    return this.request<Ingredient>(`/restaurants/${restaurantId}/ingredients`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateIngredient(restaurantId: string, ingredientId: string, payload: UpdateIngredientPayload) {
    return this.request<Ingredient>(
      `/restaurants/${restaurantId}/ingredients/${ingredientId}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
  }
  deleteIngredient(restaurantId: string, ingredientId: string) {
    return this.request<void>(`/restaurants/${restaurantId}/ingredients/${ingredientId}`, {
      method: 'DELETE',
    });
  }

  listTables(restaurantId: string) {
    return this.request<Table[]>(`/restaurants/${restaurantId}/tables`);
  }
  createTable(restaurantId: string, number: number) {
    return this.request<Table>(`/restaurants/${restaurantId}/tables`, {
      method: 'POST',
      body: JSON.stringify({ number }),
    });
  }
  listUsers(restaurantId: string) {
    return this.request<User[]>(`/restaurants/${restaurantId}/users`);
  }
  createUser(restaurantId: string, payload: CreateStaffUserPayload) {
    return this.request<User>(`/restaurants/${restaurantId}/users`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateUser(restaurantId: string, userId: string, payload: UpdateStaffUserPayload) {
    return this.request<User>(`/restaurants/${restaurantId}/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
  listAlerts(restaurantId: string) {
    return this.request<Alert[]>(`/restaurants/${restaurantId}/alerts`);
  }
  handleAlert(alertId: string) {
    return this.request<void>(`/alerts/${alertId}/handle`, { method: 'POST' });
  }
  getStats(restaurantId: string) {
    return this.request<StatsSummary>(`/restaurants/${restaurantId}/stats`);
  }
  listRestaurants(includeArchived = false) {
    const params = new URLSearchParams({ includeArchived: String(includeArchived) });
    return this.request<Restaurant[]>(`/admin/restaurants?${params.toString()}`);
  }
  createRestaurant(payload: CreateRestaurantPayload) {
    return this.request<{ restaurant: Restaurant; manager: User }>('/admin/restaurants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateRestaurant(restaurantId: string, payload: UpdateRestaurantPayload) {
    return this.request<Restaurant>(`/admin/restaurants/${restaurantId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
  archiveRestaurant(restaurantId: string) {
    return this.request<Restaurant>(`/admin/restaurants/${restaurantId}/archive`, {
      method: 'POST',
    });
  }
  restoreRestaurant(restaurantId: string) {
    return this.request<Restaurant>(`/admin/restaurants/${restaurantId}/restore`, {
      method: 'POST',
    });
  }
  listRestaurantUsers(restaurantId: string) {
    return this.request<User[]>(`/admin/restaurants/${restaurantId}/users`);
  }
  createRestaurantUser(restaurantId: string, payload: CreateStaffUserPayload) {
    return this.request<User>(`/admin/restaurants/${restaurantId}/users`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  updateRestaurantUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ) {
    return this.request<User>(`/admin/restaurants/${restaurantId}/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
  listSubscriptions() {
    return this.request<Subscription[]>(`/admin/subscriptions`);
  }
}

/**
 * Canal temps réel (WebSocket) : reçoit les `RealtimeEvent` du serveur.
 *
 * Reconnexion automatique tant qu'il reste des abonnés — le serveur peut redémarrer
 * ou le réseau mobile se couper. `disconnect()` (ou le dernier désabonnement) arrête.
 */
export class WebSocketRealtimeClient implements RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(event: RealtimeEvent) => void>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private readonly getSessionId: RealtimeSessionIdProvider;
  /** Un provider de session fourni = client invité (QR) : jamais de jeton du personnel. */
  private readonly guest: boolean;

  /**
   * @param getSessionId credential du client QR anonyme (session de table). Relue à
   * chaque connexion : la session peut être créée après le premier abonnement.
   * **Omis** pour le personnel (terminal, admin) : le jeton de session est alors lu dans
   * `sessionStorage`.
   */
  constructor(getSessionId?: RealtimeSessionIdProvider) {
    this.guest = getSessionId !== undefined;
    this.getSessionId = getSessionId ?? (() => null);
  }

  private connect(): void {
    if (this.ws || this.stopped) return;

    const sessionId = this.guest ? this.getSessionId() : null;
    const socket = new WebSocket(realtimeUrl(sessionId, this.guest));
    this.ws = socket;

    socket.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data as string) as RealtimeEvent;
        this.listeners.forEach((listener) => listener(event));
      } catch {
        /* ignore les messages non-JSON */
      }
    };

    socket.onclose = () => {
      this.ws = null;
      if (this.stopped || this.listeners.size === 0) return;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.connect();
      }, REALTIME_RETRY_MS);
    };
  }

  subscribe(listener: (event: RealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    this.stopped = false;
    this.connect();

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.disconnect();
    };
  }

  disconnect(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.ws?.close();
    this.ws = null;
  }
}
