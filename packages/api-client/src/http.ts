import type {
  Alert,
  Bill,
  BillScope,
  CreateAlertPayload,
  Device,
  Favorite,
  Guest,
  Menu,
  RegisterDevicePayload,
  Order,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  Restaurant,
  Session,
  StatsSummary,
  Subscription,
  Table,
  UpdateOrderStatusPayload,
  User,
} from '@resto-qr/types';
import type { ApiClient, RealtimeClient, RealtimeEvent } from './index';

const BASE_URL = '/api';
// URL du canal temps réel (à configurer selon l'environnement de déploiement).
const WS_URL = 'ws://localhost:8080';

/**
 * Implémentation HTTP réelle du contrat. Les apps appellent la même façade
 * `ApiClient` ; seule la création (`createApiClient('http')`) change.
 */
export class HttpApiClient implements ApiClient {
  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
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
  listAlerts(restaurantId: string) {
    return this.request<Alert[]>(`/restaurants/${restaurantId}/alerts`);
  }
  handleAlert(alertId: string) {
    return this.request<void>(`/alerts/${alertId}/handle`, { method: 'POST' });
  }
  getStats(restaurantId: string) {
    return this.request<StatsSummary>(`/restaurants/${restaurantId}/stats`);
  }
  listRestaurants() {
    return this.request<Restaurant[]>(`/restaurants`);
  }
  listSubscriptions() {
    return this.request<Subscription[]>(`/subscriptions`);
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
