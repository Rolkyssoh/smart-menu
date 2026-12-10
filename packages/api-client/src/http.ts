import type {
  Alert,
  AuthSession,
  Bill,
  BillScope,
  CreateRestaurantPayload,
  CreateStaffUserPayload,
  CreateAlertPayload,
  Device,
  Favorite,
  Guest,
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
  UpdateOrderStatusPayload,
  UpdateRestaurantPayload,
  UpdateStaffUserPayload,
  User,
} from '@resto-qr/types';
import type { ApiClient, RealtimeClient, RealtimeEvent } from './index';

const BASE_URL = '/api';
const ACCESS_TOKEN_KEY = 'resto-qr.access-token';
// URL du canal temps réel (à configurer selon l'environnement de déploiement).
const WS_URL = 'ws://localhost:8080';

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
    return typeof window === 'undefined'
      ? null
      : window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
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

/** Canal temps réel réel (WebSocket). À brancher sur le back-end. */
export class WebSocketRealtimeClient implements RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(event: RealtimeEvent) => void>();

  private ensureConnected() {
    if (this.ws) return;
    this.ws = new WebSocket(WS_URL);
    this.ws.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data as string) as RealtimeEvent;
        this.listeners.forEach((l) => l(event));
      } catch {
        /* ignore les messages non-JSON */
      }
    };
  }

  subscribe(listener: (event: RealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    this.ensureConnected();
    return () => this.listeners.delete(listener);
  }

  disconnect() {
    this.ws?.close();
    this.ws = null;
  }
}
