/**
 * Persistance du serveur — un **port** (interface) et son implémentation mémoire.
 *
 * Le cœur (`menu.ts`, `sessions.ts`, `ordering.ts`) ne connaît que l'interface
 * `Store` : il ne sait pas si les données vivent dans des tableaux ou dans
 * PostgreSQL. Deux implémentations :
 *
 *  - `MemoryStore` (ce fichier) : tests et développement sans base ;
 *  - `PrismaStore` (à venir) : mêmes méthodes, requêtes SQL via Prisma.
 *
 * Règle : **ajouter une méthode ici oblige à l'implémenter dans les deux**. Le port
 * ne contient que ce dont le cœur a besoin — ni plus, ni moins.
 */
import type {
  Alert,
  Category,
  Dish,
  Menu,
  Order,
  PaymentRequest,
  Restaurant,
  Session,
  Table,
  TableStatus,
} from '@resto-qr/types';

// ---------------------------------------------------------------------------
// Port
// ---------------------------------------------------------------------------

export interface Store {
  /** Restaurant (et ses réglages) ; `undefined` si l'identifiant est inconnu. */
  getRestaurant(restaurantId: string): Promise<Restaurant | undefined>;

  /** Catégories et plats du restaurant (le cœur trie et filtre lui-même). */
  getMenuData(restaurantId: string): Promise<{ categories: Category[]; dishes: Dish[] }>;

  /** Rend un plat disponible ou non ; renvoie `false` si le plat n'existe pas. */
  setDishAvailability(dishId: string, available: boolean): Promise<boolean>;

  listTables(restaurantId: string): Promise<Table[]>;
  findTable(tableId: string): Promise<Table | undefined>;
  setTableStatus(tableId: string, status: TableStatus): Promise<void>;

  createSession(session: Session): Promise<Session>;
  findSession(sessionId: string): Promise<Session | undefined>;
  saveSession(session: Session): Promise<void>;
  addGuest(sessionId: string, guest: Session['guests'][number]): Promise<void>;
  removeGuest(sessionId: string, guestId: string): Promise<void>;

  /** Numéro de commande suivant, séquentiel **par restaurant**. */
  nextOrderNumber(restaurantId: string): Promise<number>;
  createOrder(order: Order): Promise<Order>;
  findOrder(orderId: string): Promise<Order | undefined>;
  saveOrder(order: Order): Promise<void>;
  countOrdersBySession(sessionId: string): Promise<number>;
  listOrdersBySession(sessionId: string): Promise<Order[]>;
  listOrdersByRestaurant(restaurantId: string): Promise<Order[]>;

  createAlert(alert: Alert): Promise<Alert>;
  listAlerts(restaurantId: string): Promise<Alert[]>;
  findAlert(alertId: string): Promise<Alert | undefined>;
  markAlertHandled(alertId: string): Promise<void>;

  createPaymentRequest(request: PaymentRequest): Promise<PaymentRequest>;
}

export interface StoreInput {
  restaurant: Restaurant;
  menu: Menu;
  tables?: Table[];
}

// ---------------------------------------------------------------------------
// Implémentation mémoire
// ---------------------------------------------------------------------------

/**
 * État en mémoire : convient aux tests et au développement sans base.
 *
 * Les tableaux sont **publics** : les tests de comportement du cœur inspectent
 * l'état (vieillir une session, vérifier le statut d'une table). Cette classe est
 * un doublure de test assumée, pas une API de production.
 */
export class MemoryStore implements Store {
  readonly restaurant: Restaurant;
  readonly menu: Menu;
  readonly tables: Table[];
  readonly sessions: Session[] = [];
  readonly orders: Order[] = [];
  readonly alerts: Alert[] = [];
  readonly payments: PaymentRequest[] = [];

  private orderSeq = 1;

  constructor({ restaurant, menu, tables = [] }: StoreInput) {
    this.restaurant = restaurant;
    this.menu = menu;
    this.tables = tables;
  }

  async getRestaurant(restaurantId: string): Promise<Restaurant | undefined> {
    return this.restaurant.id === restaurantId ? this.restaurant : undefined;
  }

  async getMenuData(restaurantId: string): Promise<{ categories: Category[]; dishes: Dish[] }> {
    if (this.restaurant.id !== restaurantId) return { categories: [], dishes: [] };
    return { categories: [...this.menu.categories], dishes: [...this.menu.dishes] };
  }

  async setDishAvailability(dishId: string, available: boolean): Promise<boolean> {
    const dish = this.menu.dishes.find((candidate) => candidate.id === dishId);
    if (!dish) return false;
    dish.available = available;
    return true;
  }

  async listTables(restaurantId: string): Promise<Table[]> {
    return this.tables.filter((table) => table.restaurantId === restaurantId);
  }

  async findTable(tableId: string): Promise<Table | undefined> {
    return this.tables.find((table) => table.id === tableId);
  }

  async setTableStatus(tableId: string, status: TableStatus): Promise<void> {
    const table = this.tables.find((candidate) => candidate.id === tableId);
    if (table) table.status = status;
  }

  async createSession(session: Session): Promise<Session> {
    this.sessions.push(session);
    return session;
  }

  async findSession(sessionId: string): Promise<Session | undefined> {
    return this.sessions.find((session) => session.id === sessionId);
  }

  async saveSession(session: Session): Promise<void> {
    const index = this.sessions.findIndex((candidate) => candidate.id === session.id);
    if (index >= 0) this.sessions[index] = session;
  }

  async addGuest(sessionId: string, guest: Session['guests'][number]): Promise<void> {
    const session = this.sessions.find((candidate) => candidate.id === sessionId);
    if (session) session.guests.push(guest);
  }

  async removeGuest(sessionId: string, guestId: string): Promise<void> {
    const session = this.sessions.find((candidate) => candidate.id === sessionId);
    if (session) session.guests = session.guests.filter((guest) => guest.id !== guestId);
  }

  async nextOrderNumber(restaurantId: string): Promise<number> {
    if (this.restaurant.id !== restaurantId) return 0;
    return this.orderSeq++;
  }

  async createOrder(order: Order): Promise<Order> {
    this.orders.push(order);
    return order;
  }

  async findOrder(orderId: string): Promise<Order | undefined> {
    return this.orders.find((order) => order.id === orderId);
  }

  async saveOrder(order: Order): Promise<void> {
    const index = this.orders.findIndex((candidate) => candidate.id === order.id);
    if (index >= 0) this.orders[index] = order;
  }

  async countOrdersBySession(sessionId: string): Promise<number> {
    return this.orders.filter((order) => order.sessionId === sessionId).length;
  }

  async listOrdersBySession(sessionId: string): Promise<Order[]> {
    return this.orders.filter((order) => order.sessionId === sessionId);
  }

  async listOrdersByRestaurant(restaurantId: string): Promise<Order[]> {
    return this.orders.filter((order) => order.restaurantId === restaurantId);
  }

  async createAlert(alert: Alert): Promise<Alert> {
    this.alerts.push(alert);
    return alert;
  }

  async listAlerts(restaurantId: string): Promise<Alert[]> {
    return this.alerts.filter((alert) => alert.restaurantId === restaurantId);
  }

  async findAlert(alertId: string): Promise<Alert | undefined> {
    return this.alerts.find((alert) => alert.id === alertId);
  }

  async markAlertHandled(alertId: string): Promise<void> {
    const alert = this.alerts.find((candidate) => candidate.id === alertId);
    if (alert) alert.handled = true;
  }

  async createPaymentRequest(request: PaymentRequest): Promise<PaymentRequest> {
    this.payments.push(request);
    return request;
  }
}

/** Raccourci de construction pour les tests et le serveur de développement. */
export function createMemoryStore(input: StoreInput): MemoryStore {
  return new MemoryStore(input);
}
