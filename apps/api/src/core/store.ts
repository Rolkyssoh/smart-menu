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
  Ingredient,
  LocalizedText,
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

  // --- menu : écriture (gérant) ---
  createCategory(category: Category): Promise<Category>;
  updateCategory(
    categoryId: string,
    updates: { name?: LocalizedText; position?: number }
  ): Promise<Category | undefined>;
  deleteCategory(categoryId: string): Promise<boolean>;
  createDish(dish: Dish): Promise<Dish>;
  /** Remplace le plat (id conservé) et resynchronise ses liens d'ingrédients. */
  updateDish(dish: Dish): Promise<Dish | undefined>;
  deleteDish(dishId: string): Promise<boolean>;
  listIngredients(restaurantId: string): Promise<Ingredient[]>;
  createIngredient(restaurantId: string, ingredient: Ingredient): Promise<Ingredient>;
  /** Remplace un ingrédient (id conservé) ; `undefined` s'il n'existe pas. */
  updateIngredient(restaurantId: string, ingredient: Ingredient): Promise<Ingredient | undefined>;
  deleteIngredient(restaurantId: string, ingredientId: string): Promise<boolean>;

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
  /** Catalogue d'ingrédients ; à défaut, il est déduit des plats du menu. */
  ingredients?: Ingredient[];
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
  /**
   * Menus et catalogues d'ingrédients **par restaurant** : le restaurant de démo et
   * ceux créés depuis l'admin (un restaurant neuf démarre avec un menu vide).
   */
  readonly menus = new Map<string, Menu>();
  readonly catalogues = new Map<string, Ingredient[]>();

  private orderSeq = 1;

  constructor({ restaurant, menu, ingredients, tables = [] }: StoreInput) {
    this.restaurant = restaurant;
    this.restaurants = [restaurant];
    this.tables = tables;

    // Catalogue déduit des plats si non fourni, puis normalisé : chaque plat référence
    // l'instance du catalogue, si bien qu'éditer un ingrédient se voit dans tous les plats.
    const catalog = new Map<string, Ingredient>();
    for (const ingredient of ingredients ?? []) catalog.set(ingredient.id, ingredient);
    for (const dish of menu.dishes) {
      for (const ingredient of dish.ingredients) {
        if (!catalog.has(ingredient.id)) catalog.set(ingredient.id, ingredient);
      }
    }
    for (const dish of menu.dishes) {
      dish.ingredients = dish.ingredients.map(
        (ingredient) => catalog.get(ingredient.id) ?? ingredient
      );
    }
    this.menus.set(restaurant.id, menu);
    this.catalogues.set(restaurant.id, [...catalog.values()]);
  }

  /** Menu du restaurant de démo (raccourci pratique pour les tests). */
  get menu(): Menu {
    return this.menus.get(this.restaurant.id) ?? { restaurantId: this.restaurant.id, categories: [], dishes: [] };
  }

  /** Catalogue d'ingrédients du restaurant de démo (raccourci pratique). */
  get ingredients(): Ingredient[] {
    return this.catalogues.get(this.restaurant.id) ?? [];
  }

  async listRestaurants(includeArchived = false): Promise<Restaurant[]> {
    return this.restaurants.filter((restaurant) => includeArchived || !restaurant.archivedAt);
  }

  async createRestaurant(restaurant: Restaurant, manager: User, passwordHash: string): Promise<void> {
    this.restaurants.push(restaurant);
    this.users.push({ ...manager, passwordHash });
    this.menus.set(restaurant.id, { restaurantId: restaurant.id, categories: [], dishes: [] });
    this.catalogues.set(restaurant.id, []);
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
    const menu = this.menus.get(restaurantId);
    if (!menu) return { categories: [], dishes: [] };
    return { categories: [...menu.categories], dishes: [...menu.dishes] };
  }

  async setDishAvailability(dishId: string, available: boolean): Promise<boolean> {
    for (const menu of this.menus.values()) {
      const dish = menu.dishes.find((candidate) => candidate.id === dishId);
      if (dish) {
        dish.available = available;
        return true;
      }
    }
    return false;
  }

  /** Retrouve le menu qui contient une catégorie (ids uniques par construction). */
  private menuOfCategory(categoryId: string): Menu | undefined {
    for (const menu of this.menus.values()) {
      if (menu.categories.some((candidate) => candidate.id === categoryId)) return menu;
    }
    return undefined;
  }

  async createCategory(category: Category): Promise<Category> {
    this.menus.get(category.restaurantId)?.categories.push(category);
    return category;
  }

  async updateCategory(
    categoryId: string,
    updates: { name?: LocalizedText; position?: number }
  ): Promise<Category | undefined> {
    const menu = this.menuOfCategory(categoryId);
    const category = menu?.categories.find((candidate) => candidate.id === categoryId);
    if (!category) return undefined;
    if (updates.name !== undefined) category.name = updates.name;
    if (updates.position !== undefined) category.position = updates.position;
    return category;
  }

  async deleteCategory(categoryId: string): Promise<boolean> {
    const menu = this.menuOfCategory(categoryId);
    if (!menu) return false;
    const index = menu.categories.findIndex((candidate) => candidate.id === categoryId);
    if (index < 0) return false;
    menu.categories.splice(index, 1);
    return true;
  }

  async createDish(dish: Dish): Promise<Dish> {
    this.menus.get(dish.restaurantId)?.dishes.push(dish);
    return dish;
  }

  async updateDish(dish: Dish): Promise<Dish | undefined> {
    const menu = this.menus.get(dish.restaurantId);
    const index = menu?.dishes.findIndex((candidate) => candidate.id === dish.id) ?? -1;
    if (!menu || index < 0) return undefined;
    menu.dishes[index] = dish;
    return dish;
  }

  async deleteDish(dishId: string): Promise<boolean> {
    for (const menu of this.menus.values()) {
      const index = menu.dishes.findIndex((candidate) => candidate.id === dishId);
      if (index >= 0) {
        menu.dishes.splice(index, 1);
        return true;
      }
    }
    return false;
  }

  async listIngredients(restaurantId: string): Promise<Ingredient[]> {
    return [...(this.catalogues.get(restaurantId) ?? [])];
  }

  async createIngredient(restaurantId: string, ingredient: Ingredient): Promise<Ingredient> {
    const catalogue = this.catalogues.get(restaurantId);
    if (catalogue) catalogue.push(ingredient);
    return ingredient;
  }

  async updateIngredient(
    restaurantId: string,
    ingredient: Ingredient
  ): Promise<Ingredient | undefined> {
    const catalogue = this.catalogues.get(restaurantId);
    const existing = catalogue?.find((candidate) => candidate.id === ingredient.id);
    if (!existing) return undefined;
    // Mutation en place : les plats qui référencent l'ingrédient voient la mise à jour.
    Object.assign(existing, ingredient);
    return existing;
  }

  async deleteIngredient(restaurantId: string, ingredientId: string): Promise<boolean> {
    const catalogue = this.catalogues.get(restaurantId);
    const index = catalogue?.findIndex((candidate) => candidate.id === ingredientId) ?? -1;
    if (!catalogue || index < 0) return false;
    catalogue.splice(index, 1);
    const menu = this.menus.get(restaurantId);
    for (const dish of menu?.dishes ?? []) {
      dish.ingredients = dish.ingredients.filter((ingredient) => ingredient.id !== ingredientId);
    }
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
