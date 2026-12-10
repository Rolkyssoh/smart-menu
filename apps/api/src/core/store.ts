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
  Device,
  Dish,
  Favorite,
  Menu,
  Order,
  PaymentRequest,
  Restaurant,
  Session,
  Subscription,
  Table,
  TableStatus,
  User,
} from '@resto-qr/types';

// ---------------------------------------------------------------------------
// Port
// ---------------------------------------------------------------------------

export interface Store {
  listRestaurants(includeArchived?: boolean): Promise<Restaurant[]>;
  createRestaurant(restaurant: Restaurant, manager: User, passwordHash: string): Promise<void>;
  updateRestaurant(
    restaurantId: string,
    updates: RestaurantUpdate
  ): Promise<Restaurant | undefined>;
  setRestaurantArchived(restaurantId: string, archivedAt?: string): Promise<boolean>;
  listSubscriptions(): Promise<Subscription[]>;

  findUserByEmail(email: string): Promise<StoredUser | undefined>;
  findUserById(userId: string): Promise<StoredUser | undefined>;
  listUsers(restaurantId: string): Promise<User[]>;
  createUser(user: User, passwordHash: string): Promise<User>;
  updateUser(
    userId: string,
    updates: Partial<User> & { passwordHash?: string }
  ): Promise<User | undefined>;

  createAuthSession(session: StoredAuthSession): Promise<void>;
  findAuthSessionByTokenHash(tokenHash: string): Promise<StoredAuthSessionWithUser | undefined>;
  revokeAuthSession(tokenHash: string, revokedAt: string): Promise<void>;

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

  /** Appareil anonyme (idempotent : le même identifiant met à jour `lastSeenAt`). */
  saveDevice(device: Device): Promise<Device>;
  findDevice(deviceId: string): Promise<Device | undefined>;
  listFavorites(deviceId: string): Promise<Favorite[]>;
  /** Ajoute un favori (idempotent par `deviceId` + `dishId`). */
  addFavorite(favorite: Favorite): Promise<Favorite>;
  removeFavorite(deviceId: string, dishId: string): Promise<void>;
  /** Historique des commandes passées depuis un appareil (plus récentes d'abord). */
  listOrdersByDevice(deviceId: string): Promise<Order[]>;
}

export interface RestaurantUpdate extends Partial<Omit<Restaurant, 'logoUrl' | 'address'>> {
  logoUrl?: string | null;
  address?: string | null;
}

export class StoreConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreConflictError';
  }
}

export interface StoredUser extends User {
  passwordHash?: string;
}

export interface StoredAuthSession {
  id: string;
  userId: string;
  restaurantId?: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface StoredAuthSessionWithUser extends StoredAuthSession {
  user: StoredUser;
  restaurantArchived: boolean;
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
  restaurant: Restaurant;
  readonly restaurants: Restaurant[];
  readonly menu: Menu;
  readonly tables: Table[];
  readonly sessions: Session[] = [];
  readonly orders: Order[] = [];
  readonly alerts: Alert[] = [];
  readonly payments: PaymentRequest[] = [];
  readonly users: StoredUser[] = [];
  readonly authSessions: StoredAuthSession[] = [];
  readonly subscriptions: Subscription[] = [];
  readonly devices: Device[] = [];
  readonly favorites: Favorite[] = [];

  private orderSeq = 1;

  constructor({ restaurant, menu, tables = [] }: StoreInput) {
    this.restaurant = restaurant;
    this.restaurants = [restaurant];
    this.menu = menu;
    this.tables = tables;
  }

  async listRestaurants(includeArchived = false): Promise<Restaurant[]> {
    return this.restaurants.filter((restaurant) => includeArchived || !restaurant.archivedAt);
  }

  async createRestaurant(restaurant: Restaurant, manager: User, passwordHash: string): Promise<void> {
    this.restaurants.push(restaurant);
    this.users.push({ ...manager, passwordHash });
  }

  async updateRestaurant(
    restaurantId: string,
    updates: RestaurantUpdate
  ): Promise<Restaurant | undefined> {
    const restaurant = this.restaurants.find((candidate) => candidate.id === restaurantId);
    if (!restaurant) return undefined;
    const { logoUrl, address, ...rest } = updates;
    Object.assign(restaurant, rest);
    if (logoUrl !== undefined) {
      if (logoUrl === null) delete restaurant.logoUrl;
      else restaurant.logoUrl = logoUrl;
    }
    if (address !== undefined) {
      if (address === null) delete restaurant.address;
      else restaurant.address = address;
    }
    return restaurant;
  }

  async setRestaurantArchived(restaurantId: string, archivedAt?: string): Promise<boolean> {
    const restaurant = this.restaurants.find((candidate) => candidate.id === restaurantId);
    if (!restaurant) return false;
    if (archivedAt) {
      restaurant.archivedAt = archivedAt;
      for (const session of this.authSessions) {
        if (session.restaurantId === restaurantId && !session.revokedAt) {
          session.revokedAt = archivedAt;
        }
      }
    } else delete restaurant.archivedAt;
    return true;
  }

  async listSubscriptions(): Promise<Subscription[]> {
    return [...this.subscriptions];
  }

  async findUserByEmail(email: string): Promise<StoredUser | undefined> {
    return this.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  }

  async findUserById(userId: string): Promise<StoredUser | undefined> {
    return this.users.find((user) => user.id === userId);
  }

  async listUsers(restaurantId: string): Promise<User[]> {
    return this.users
      .filter((user) => user.restaurantId === restaurantId)
      .map(({ passwordHash: _passwordHash, ...user }) => user);
  }

  async createUser(user: User, passwordHash: string): Promise<User> {
    const stored = { ...user, passwordHash };
    this.users.push(stored);
    const { passwordHash: _passwordHash, ...publicUser } = stored;
    return publicUser;
  }

  async updateUser(
    userId: string,
    updates: Partial<User> & { passwordHash?: string }
  ): Promise<User | undefined> {
    const user = this.users.find((candidate) => candidate.id === userId);
    if (!user) return undefined;
    Object.assign(user, updates);
    if (updates.active === false || updates.passwordHash !== undefined) {
      for (const session of this.authSessions) {
        if (session.userId === userId && !session.revokedAt) {
          session.revokedAt = new Date().toISOString();
        }
      }
    }
    const { passwordHash: _passwordHash, ...publicUser } = user;
    return publicUser;
  }

  async createAuthSession(session: StoredAuthSession): Promise<void> {
    this.authSessions.push(session);
  }

  async findAuthSessionByTokenHash(
    tokenHash: string
  ): Promise<StoredAuthSessionWithUser | undefined> {
    const session = this.authSessions.find((candidate) => candidate.tokenHash === tokenHash);
    if (!session) return undefined;
    const user = this.users.find((candidate) => candidate.id === session.userId);
    if (!user) return undefined;
    const restaurant = session.restaurantId
      ? this.restaurants.find((candidate) => candidate.id === session.restaurantId)
      : undefined;
    return { ...session, user, restaurantArchived: Boolean(restaurant?.archivedAt) };
  }

  async revokeAuthSession(tokenHash: string, revokedAt: string): Promise<void> {
    const session = this.authSessions.find((candidate) => candidate.tokenHash === tokenHash);
    if (session) session.revokedAt = revokedAt;
  }

  async getRestaurant(restaurantId: string): Promise<Restaurant | undefined> {
    return this.restaurants.find(
      (restaurant) => restaurant.id === restaurantId && !restaurant.archivedAt
    );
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

  async saveDevice(device: Device): Promise<Device> {
    const index = this.devices.findIndex((candidate) => candidate.id === device.id);
    if (index >= 0) {
      this.devices[index] = { ...this.devices[index], ...device };
      return this.devices[index];
    }
    this.devices.push(device);
    return device;
  }

  async findDevice(deviceId: string): Promise<Device | undefined> {
    return this.devices.find((candidate) => candidate.id === deviceId);
  }

  async listFavorites(deviceId: string): Promise<Favorite[]> {
    return this.favorites.filter((favorite) => favorite.deviceId === deviceId);
  }

  async addFavorite(favorite: Favorite): Promise<Favorite> {
    const existing = this.favorites.find(
      (candidate) => candidate.deviceId === favorite.deviceId && candidate.dishId === favorite.dishId
    );
    if (existing) return existing;
    this.favorites.push(favorite);
    return favorite;
  }

  async removeFavorite(deviceId: string, dishId: string): Promise<void> {
    const index = this.favorites.findIndex(
      (candidate) => candidate.deviceId === deviceId && candidate.dishId === dishId
    );
    if (index >= 0) this.favorites.splice(index, 1);
  }

  async listOrdersByDevice(deviceId: string): Promise<Order[]> {
    return this.orders
      .filter((order) => order.deviceId === deviceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
