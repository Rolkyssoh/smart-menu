import type {
  Alert,
  Bill,
  BillScope,
  Category,
  CreateAlertPayload,
  Device,
  Dish,
  Favorite,
  Guest,
  Ingredient,
  LocalizedText,
  Menu,
  Order,
  OrderLine,
  OrderStatus,
  OrderStatusChange,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  RegisterDevicePayload,
  Restaurant,
  Session,
  StatsSummary,
  Subscription,
  Table,
  UpdateOrderStatusPayload,
  User,
} from '@resto-qr/types';
import type { ApiClient, RealtimeClient, RealtimeEvent } from './index';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const text = (fr: string, en?: string, ar?: string, es?: string): LocalizedText => ({
  fr,
  en,
  ar,
  es,
});

const delay = (ms = 250) => new Promise<void>((r) => setTimeout(r, ms));

let seq = 1;
const id = (prefix: string) => `${prefix}_${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const nowIso = () => new Date().toISOString();

/** « Convive N+1 » à partir du plus grand numéro présent. */
function nextGuestName(guests: readonly Guest[]): string {
  const max = guests.reduce((acc, guest) => {
    const match = /^Convive (\d+)$/.exec(guest.name);
    return Math.max(acc, match ? Number(match[1]) : 0);
  }, 0);
  return `Convive ${max + 1}`;
}

// ---------------------------------------------------------------------------
// Bus d'événements (temps réel simulé, in-process)
// ---------------------------------------------------------------------------

type Listener = (e: RealtimeEvent) => void;
const listeners = new Set<Listener>();
function emit(e: RealtimeEvent) {
  listeners.forEach((l) => l(e));
}

// ---------------------------------------------------------------------------
// Données de démonstration
// ---------------------------------------------------------------------------

const restaurant: Restaurant = {
  id: 'resto_1',
  name: 'Dar Zitoun',
  slug: 'dar-zitoun',
  currency: 'MAD',
  address: 'Casablanca, Maroc',
  settings: {
    alertDelaySeconds: 900,
    cancellationRules: 'Annulation possible tant que la commande est au statut « Reçue ».',
  },
};

const ingredients: Record<string, Ingredient> = {
  oignon: { id: 'ing_oignon', name: text('Oignon', 'Onion'), price: 0, removable: true, optional: false, available: true },
  ail: { id: 'ing_ail', name: text('Ail', 'Garlic'), price: 0, removable: true, optional: false, available: true },
  tomate: { id: 'ing_tomate', name: text('Tomate', 'Tomato'), price: 0, removable: true, optional: false, available: true },
  fromage: { id: 'ing_fromage', name: text('Fromage', 'Cheese'), price: 8, removable: true, optional: true, allergen: 'lactose', available: true },
  coriandre: { id: 'ing_coriandre', name: text('Coriandre', 'Coriander'), price: 0, removable: true, optional: false, available: true },
  poulet: { id: 'ing_poulet', name: text('Poulet', 'Chicken'), price: 15, removable: false, optional: true, available: true },
  agneau: { id: 'ing_agneau', name: text('Agneau', 'Lamb'), price: 20, removable: false, optional: true, available: true },
  noix: { id: 'ing_noix', name: text('Amandes', 'Almonds'), price: 6, removable: true, optional: true, allergen: 'nuts', available: true },
  olives: { id: 'ing_olives', name: text('Olives', 'Olives'), price: 0, removable: true, optional: false, available: true },
  amandes: { id: 'ing_amandes', name: text('Amandes', 'Almonds'), price: 5, removable: false, optional: true, allergen: 'nuts', available: true },
  citron: { id: 'ing_citron', name: text('Citron confit', 'Preserved lemon'), price: 5, removable: false, optional: true, available: true },
};

const categories: Category[] = [
  { id: 'cat_entrees', restaurantId: restaurant.id, name: text('Entrées', 'Starters'), position: 1 },
  { id: 'cat_plats', restaurantId: restaurant.id, name: text('Plats', 'Main courses'), position: 2 },
  { id: 'cat_desserts', restaurantId: restaurant.id, name: text('Desserts', 'Desserts'), position: 3 },
  { id: 'cat_boissons', restaurantId: restaurant.id, name: text('Boissons', 'Drinks'), position: 4 },
];

const dishes: Dish[] = [
  {
    id: 'dish_zalouk',
    restaurantId: restaurant.id,
    categoryId: 'cat_entrees',
    name: text('Salade Marocaine', 'Moroccan salad'),
    description: text(
      'Salade fraîche aux légumes et olives.',
      'Fresh salad with vegetables and olives.'
    ),
    price: 45,
    allergens: [],
    ingredients: [ingredients.tomate, ingredients.coriandre, ingredients.olives],
    available: true,
    photoUrl: '/images/dish-salade.jpg',
    rating: 4.7,
    reviewCount: 98,
  },
  {
    id: 'dish_tajine_poulet',
    restaurantId: restaurant.id,
    categoryId: 'cat_plats',
    name: text('Tajine Poulet', 'Chicken tagine'),
    description: text(
      'Délicieux tajine de poulet aux citrons confits et olives.',
      'Delicious chicken tagine with preserved lemons and olives.'
    ),
    price: 85,
    allergens: [],
    ingredients: [ingredients.olives, ingredients.amandes, ingredients.citron],
    available: true,
    photoUrl: '/images/dish-tajine.jpg',
    rating: 4.8,
    reviewCount: 124,
  },
  {
    id: 'dish_briouates',
    restaurantId: restaurant.id,
    categoryId: 'cat_entrees',
    name: text('Briouates au fromage', 'Cheese briouates'),
    description: text('Feuilles de brick croustillantes au fromage.', 'Crispy pastry with cheese.'),
    price: 32,
    allergens: ['gluten', 'lactose'],
    ingredients: [ingredients.fromage],
    available: true,
    rating: 4.6,
    reviewCount: 76,
  },
  {
    id: 'dish_couscous',
    restaurantId: restaurant.id,
    categoryId: 'cat_plats',
    name: text('Couscous Royal', 'Royal couscous'),
    description: text('Semoule, légumes et viande.', 'Semolina, vegetables and meat.'),
    price: 95,
    allergens: ['gluten'],
    ingredients: [ingredients.agneau, ingredients.oignon, ingredients.tomate],
    available: true,
    rating: 4.9,
    reviewCount: 210,
  },
  {
    id: 'dish_pastilla',
    restaurantId: restaurant.id,
    categoryId: 'cat_plats',
    name: text('Pastilla au poulet', 'Chicken pastilla'),
    description: text('Feuilleté sucré-salé aux amandes.', 'Sweet & savoury pastry with almonds.'),
    price: 90,
    allergens: ['gluten', 'nuts', 'eggs'],
    ingredients: [ingredients.poulet, ingredients.noix],
    available: true,
    rating: 4.7,
    reviewCount: 143,
  },
  {
    id: 'dish_cornes_gazelle',
    restaurantId: restaurant.id,
    categoryId: 'cat_desserts',
    name: text('Cornes de gazelle', 'Gazelle horns'),
    description: text(
      'Pâtisseries aux amandes et à la fleur d’oranger.',
      'Almond pastries with orange blossom.'
    ),
    price: 35,
    allergens: ['gluten', 'nuts', 'eggs'],
    ingredients: [ingredients.noix],
    available: true,
    rating: 4.7,
    reviewCount: 87,
  },
  {
    id: 'dish_orange_cannelle',
    restaurantId: restaurant.id,
    categoryId: 'cat_desserts',
    name: text('Orange à la cannelle', 'Cinnamon orange'),
    description: text('Oranges fraîches, cannelle et miel.', 'Fresh oranges, cinnamon and honey.'),
    price: 25,
    allergens: [],
    ingredients: [],
    available: true,
    rating: 4.6,
    reviewCount: 63,
  },
  {
    id: 'dish_the_menthe',
    restaurantId: restaurant.id,
    categoryId: 'cat_boissons',
    name: text('Thé à la menthe', 'Mint tea'),
    description: text('Thé vert à la menthe fraîche.', 'Green tea with fresh mint.'),
    price: 15,
    allergens: [],
    ingredients: [],
    available: true,
    rating: 4.5,
    reviewCount: 61,
  },
  {
    id: 'dish_orange',
    restaurantId: restaurant.id,
    categoryId: 'cat_boissons',
    name: text('Jus d’orange pressé', 'Fresh orange juice'),
    description: text('Oranges pressées à la minute.', 'Freshly squeezed oranges.'),
    price: 20,
    allergens: [],
    ingredients: [],
    available: true,
    rating: 4.6,
    reviewCount: 54,
  },
];

const tables: Table[] = Array.from({ length: 8 }, (_, i) => ({
  id: `table_${i + 1}`,
  restaurantId: restaurant.id,
  number: i + 1,
  qrCodeUrl: `https://app.resto-qr.local/r/${restaurant.slug}?table=${i + 1}`,
  status: 'free',
}));

const users: User[] = [
  { id: 'user_1', restaurantId: restaurant.id, role: 'manager', name: 'Yassine (Gérant)', active: true },
  { id: 'user_2', restaurantId: restaurant.id, role: 'server', name: 'Salma (Serveuse)', active: true },
  { id: 'user_3', restaurantId: restaurant.id, role: 'kitchen', name: 'Karim (Cuisine)', active: true },
];

const subscriptions: Subscription[] = [
  {
    id: 'sub_1',
    restaurantId: restaurant.id,
    plan: 'basic',
    status: 'trial',
    startedAt: '2026-11-01T00:00:00.000Z',
    renewsAt: '2026-12-01T00:00:00.000Z',
  },
];

// ---------------------------------------------------------------------------
// Store in-memory
// ---------------------------------------------------------------------------

interface Store {
  restaurant: Restaurant;
  categories: Category[];
  dishes: Dish[];
  tables: Table[];
  users: User[];
  orders: Order[];
  sessions: Session[];
  alerts: Alert[];
  devices: Device[];
  favorites: Favorite[];
  subscriptions: Subscription[];
  orderSeq: number;
}

const store: Store = {
  restaurant,
  categories,
  dishes,
  tables,
  users,
  orders: [],
  sessions: [],
  alerts: [],
  devices: [],
  favorites: [],
  subscriptions,
  orderSeq: 100,
};

// ---------------------------------------------------------------------------
// Logique métier (règles de gestion simplifiées)
// ---------------------------------------------------------------------------

/**
 * Retrouve un ingrédient par identifiant (payload client) ou par libellé FR/EN
 * (« sans oignon »). Le store est indexé par nom court, pas par `ingredient.id` :
 * chercher par id sans ce helper laissait les ajouts à 0 MAD.
 */
function findIngredient(ref: string): Ingredient | undefined {
  const all = Object.values(ingredients);
  return all.find((i) => i.id === ref) ?? all.find((i) => i.name.fr === ref || i.name.en === ref);
}

function computeLine(dish: Dish, line: PlaceOrderPayload['lines'][number]): OrderLine {
  const unitPrice =
    dish.price +
    line.addedIngredients.reduce((sum, a) => {
      const ing = findIngredient(a.ingredientId);
      return ing ? sum + ing.price * a.quantity : sum;
    }, 0) -
    line.removedIngredients.reduce((sum, name) => {
      const ing = findIngredient(name);
      return ing ? sum + ing.price : sum; // RG6 : retrait d'un ingrédient payant réduit le prix
    }, 0);

  return {
    id: id('line'),
    dishId: dish.id,
    dishName: dish.name.fr,
    quantity: line.quantity,
    removedIngredients: line.removedIngredients,
    addedIngredients: line.addedIngredients.map((a) => {
      const ing = findIngredient(a.ingredientId);
      return {
        ingredientId: a.ingredientId,
        name: ing?.name.fr ?? a.ingredientId,
        quantity: a.quantity,
        surcharge: (ing?.price ?? 0) * a.quantity,
      };
    }),
    note: line.note,
    unitPrice,
    lineTotal: unitPrice * line.quantity,
  };
}

function pushHistory(order: Order, status: OrderStatus, by?: string, reason?: string): OrderStatusChange {
  const change: OrderStatusChange = { status, at: nowIso(), by, reason };
  order.history.push(change);
  return change;
}

// ---------------------------------------------------------------------------
// Données de démonstration (commandes & alertes pour le terminal restaurant)
// Chaque application a son propre store mock en mémoire : on amorce donc des
// commandes/alertes pour que le terminal ne soit pas vide.
// ---------------------------------------------------------------------------

function seedDemoOrdersAndAlerts(): void {
  const flow: OrderStatus[] = ['received', 'in_preparation', 'ready', 'served'];

  const specs: {
    table: number;
    status: OrderStatus;
    agoMin: number;
    lines: { dishId: string; quantity: number; removed?: string[]; added?: string[] }[];
  }[] = [
    {
      table: 3,
      status: 'received',
      agoMin: 2,
      lines: [
        {
          dishId: 'dish_tajine_poulet',
          quantity: 1,
          removed: ['Olives'],
          added: ['ing_amandes'],
        },
      ],
    },
    {
      table: 5,
      status: 'in_preparation',
      agoMin: 9,
      lines: [
        { dishId: 'dish_couscous', quantity: 2 },
        { dishId: 'dish_the_menthe', quantity: 2 },
      ],
    },
    {
      table: 8,
      status: 'ready',
      agoMin: 16,
      lines: [
        { dishId: 'dish_zalouk', quantity: 1 },
        { dishId: 'dish_orange_cannelle', quantity: 2 },
      ],
    },
    {
      table: 2,
      status: 'served',
      agoMin: 34,
      lines: [{ dishId: 'dish_pastilla', quantity: 1 }],
    },
  ];

  for (const spec of specs) {
    const table = store.tables.find((t) => t.number === spec.table);
    if (!table) continue;
    const lines = spec.lines
      .map((l) => {
        const dish = store.dishes.find((d) => d.id === l.dishId);
        if (!dish) return null;
        return computeLine(dish, {
          dishId: l.dishId,
          quantity: l.quantity,
          removedIngredients: l.removed ?? [],
          addedIngredients: (l.added ?? []).map((id) => ({ ingredientId: id, quantity: 1 })),
        });
      })
      .filter((l): l is OrderLine => l !== null);
    if (lines.length === 0) continue;

    const createdAt = new Date(Date.now() - spec.agoMin * 60_000).toISOString();
    const order: Order = {
      id: id('order'),
      number: store.orderSeq++,
      restaurantId: store.restaurant.id,
      tableId: table.id,
      tableNumber: table.number,
      status: spec.status,
      lines,
      total: lines.reduce((s, l) => s + l.lineTotal, 0),
      createdAt,
      updatedAt: createdAt,
      history: [],
    };

    const finalIdx = flow.indexOf(spec.status);
    for (let i = 0; i <= finalIdx; i++) {
      order.history.push({
        status: flow[i],
        at: new Date(Date.now() - (spec.agoMin - i * 3) * 60_000).toISOString(),
        by: i === 0 ? 'client' : 'personnel',
      });
    }

    store.orders.push(order);
    table.status = 'occupied';
  }

  const alertSpecs: { type: Alert['type']; table: number; mode?: PaymentMode }[] = [
    { type: 'call_waiter', table: 4 },
    { type: 'bill_request', table: 6 },
    { type: 'payment_request', table: 8, mode: 'card' },
  ];
  for (const a of alertSpecs) {
    const table = store.tables.find((t) => t.number === a.table);
    if (!table) continue;
    store.alerts.push({
      id: id('alert'),
      restaurantId: store.restaurant.id,
      type: a.type,
      tableNumber: table.number,
      mode: a.mode,
      createdAt: new Date(Date.now() - 4 * 60_000).toISOString(),
      handled: false,
    });
  }
}

seedDemoOrdersAndAlerts();

// ---------------------------------------------------------------------------
// MockApiClient
// ---------------------------------------------------------------------------

class MockApiClient implements ApiClient {
  private getRestaurantOrThrow(restaurantId: string): Restaurant {
    if (restaurantId !== store.restaurant.id) throw new Error(`Restaurant inconnu : ${restaurantId}`);
    return store.restaurant;
  }

  async getMenu(restaurantId: string): Promise<Menu> {
    await delay();
    this.getRestaurantOrThrow(restaurantId);
    return {
      restaurantId,
      categories: [...store.categories].sort((a, b) => a.position - b.position),
      dishes: [...store.dishes],
    };
  }

  async createSession(restaurantId: string, tableId?: string): Promise<Session> {
    await delay(150);
    this.getRestaurantOrThrow(restaurantId);
    const table = tableId ? store.tables.find((t) => t.id === tableId) : undefined;
    const session: Session = {
      id: id('session'),
      restaurantId,
      tableId: table?.id,
      tableNumber: table?.number,
      guests: [{ id: id('guest'), name: 'Convive 1' }],
      createdAt: nowIso(),
      expiresAt: new Date(Date.now() + 4 * 3600_000).toISOString(),
    };
    store.sessions.push(session);
    if (table) table.status = 'occupied';
    return session;
  }

  async getSession(sessionId: string): Promise<Session | undefined> {
    await delay(60);
    return store.sessions.find((session) => session.id === sessionId);
  }

  async addGuest(sessionId: string): Promise<Guest> {
    await delay(80);
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session introuvable');

    const guest: Guest = { id: id('guest'), name: nextGuestName(session.guests) };
    session.guests.push(guest);
    return guest;
  }

  async removeGuest(sessionId: string, guestId: string): Promise<void> {
    await delay(80);
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session introuvable');
    if (session.guests.length <= 1) throw new Error('Impossible de retirer le dernier convive');

    session.guests = session.guests.filter((guest) => guest.id !== guestId);
  }

  async closeSession(sessionId: string): Promise<Session> {
    await delay(100);
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session introuvable');

    session.closedAt = nowIso();
    return session;
  }

  async placeOrder(payload: PlaceOrderPayload): Promise<Order> {
    await delay();
    const session = store.sessions.find((s) => s.id === payload.sessionId);
    if (!session) throw new Error('Session introuvable');
    if (session.closedAt) throw new Error('Session clôturée');

    // La 1re commande d'une session passe par la validation du personnel.
    const isFirstOrderOfSession = !store.orders.some(
      (existing) => existing.sessionId === session.id
    );

    const lines = payload.lines.map((l) => {
      const dish = store.dishes.find((d) => d.id === l.dishId);
      if (!dish) throw new Error(`Plat inconnu : ${l.dishId}`);
      return computeLine(dish, l);
    });

    const order: Order = {
      id: id('order'),
      number: store.orderSeq++,
      restaurantId: session.restaurantId,
      tableId: session.tableId,
      tableNumber: session.tableNumber,
      sessionId: session.id,
      deviceId: payload.deviceId,
      guestId: payload.guestId,
      status: 'received',
      validation: isFirstOrderOfSession ? 'pending' : undefined,
      lines,
      total: lines.reduce((s, l) => s + l.lineTotal, 0),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      history: [],
    };
    pushHistory(order, 'received', 'client');
    store.orders.push(order);
    emit({ type: 'order_created', order: { ...order, history: [...order.history], lines: order.lines.map((l) => ({ ...l })) } });
    return order;
  }

  async getOrder(orderId: string): Promise<Order | undefined> {
    await delay(100);
    return store.orders.find((o) => o.id === orderId);
  }

  async cancelOrder(orderId: string): Promise<Order> {
    await delay();
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');
    order.status = 'cancelled';
    order.updatedAt = nowIso();
    pushHistory(order, 'cancelled', 'client');
    emit({ type: 'order_updated', order });
    return order;
  }

  async approveOrder(orderId: string): Promise<Order> {
    await delay(100);
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');

    order.validation = 'approved';
    order.updatedAt = nowIso();
    emit({ type: 'order_updated', order });
    return order;
  }

  async refuseOrder(orderId: string, reason?: string): Promise<Order> {
    await delay(100);
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');

    order.validation = 'refused';
    order.status = 'refused';
    order.updatedAt = nowIso();
    pushHistory(order, 'refused', 'personnel', reason);
    emit({ type: 'order_updated', order });
    return order;
  }

  async markLineUnavailable(
    restaurantId: string,
    orderId: string,
    lineId: string
  ): Promise<Order> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');

    const line = order.lines.find((l) => l.id === lineId);
    if (!line) throw new Error('Ligne introuvable');

    line.unavailable = true;
    order.updatedAt = nowIso();
    emit({ type: 'order_updated', order });
    return order;
  }

  async cancelUnavailableLine(orderId: string, lineId: string): Promise<Order> {
    await delay(100);
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');

    const line = order.lines.find((l) => l.id === lineId);
    if (!line) throw new Error('Ligne introuvable');
    if (!line.unavailable) throw new Error('La ligne n’est pas signalée indisponible');

    order.lines = order.lines.filter((l) => l.id !== lineId);
    order.total = order.lines.reduce((sum, current) => sum + current.lineTotal, 0);
    order.updatedAt = nowIso();
    emit({ type: 'order_updated', order });
    return order;
  }

  async requestPayment(
    orderId: string,
    scope: PaymentScope,
    mode: PaymentMode,
    guestId?: string
  ): Promise<PaymentRequest> {
    await delay();
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');
    const req: PaymentRequest = {
      id: id('pay'),
      orderId,
      tableNumber: order.tableNumber,
      guestId,
      mode,
      scope,
      status: 'sent',
      createdAt: nowIso(),
    };
    const alert: Alert = {
      id: id('alert'),
      restaurantId: order.restaurantId,
      type: 'payment_request',
      tableNumber: order.tableNumber,
      guestId,
      mode,
      createdAt: nowIso(),
      handled: false,
    };
    store.alerts.push(alert);
    emit({ type: 'alert_created', alert });
    return req;
  }

  async listOrders(restaurantId: string): Promise<Order[]> {
    await delay();
    this.getRestaurantOrThrow(restaurantId);
    return [...store.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateOrderStatus(
    restaurantId: string,
    orderId: string,
    payload: UpdateOrderStatusPayload
  ): Promise<Order> {
    await delay(150);
    this.getRestaurantOrThrow(restaurantId);
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Commande introuvable');
    order.status = payload.status;
    order.updatedAt = nowIso();
    pushHistory(order, payload.status, 'personnel', payload.reason);
    emit({ type: 'order_updated', order });
    return order;
  }

  async setDishAvailability(restaurantId: string, dishId: string, available: boolean): Promise<void> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const dish = store.dishes.find((d) => d.id === dishId);
    if (dish) dish.available = available;
  }

  async listTables(restaurantId: string): Promise<Table[]> {
    await delay();
    this.getRestaurantOrThrow(restaurantId);
    return [...store.tables];
  }

  async createTable(restaurantId: string, number: number): Promise<Table> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const table: Table = {
      id: id('table'),
      restaurantId,
      number,
      qrCodeUrl: `https://app.resto-qr.local/r/${store.restaurant.slug}?table=${number}`,
      status: 'free',
    };
    store.tables.push(table);
    return table;
  }

  async listUsers(restaurantId: string): Promise<User[]> {
    await delay();
    this.getRestaurantOrThrow(restaurantId);
    return store.users.filter((u) => u.restaurantId === restaurantId);
  }

  async listAlerts(restaurantId: string): Promise<Alert[]> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    return [...store.alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async handleAlert(alertId: string): Promise<void> {
    await delay(80);
    const alert = store.alerts.find((a) => a.id === alertId);
    if (alert) alert.handled = true;
  }

  async createAlert(payload: CreateAlertPayload): Promise<Alert> {
    await delay(120);
    this.getRestaurantOrThrow(payload.restaurantId);
    if (payload.tableNumber == null && payload.orderNumber == null) {
      throw new Error('Alerte sans identifiant (table ou numéro de commande)');
    }
    const alert: Alert = {
      id: id('alert'),
      restaurantId: payload.restaurantId,
      type: payload.type,
      tableNumber: payload.tableNumber,
      orderNumber: payload.orderNumber,
      guestId: payload.guestId,
      mode: payload.mode,
      createdAt: nowIso(),
      handled: false,
    };
    store.alerts.push(alert);
    emit({ type: 'alert_created', alert });
    return alert;
  }

  async getBill(sessionId: string, scope: BillScope, guestId?: string): Promise<Bill> {
    await delay(150);
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session introuvable');

    // Les commandes annulées/refusées ne sont pas facturées.
    const billable = store.orders.filter(
      (order) =>
        order.sessionId === sessionId &&
        order.status !== 'cancelled' &&
        order.status !== 'refused'
    );
    const orders =
      scope === 'guest' && guestId
        ? billable.filter((order) => order.guestId === guestId)
        : billable;

    return {
      sessionId,
      tableNumber: session.tableNumber,
      scope,
      guestId,
      orderCount: orders.length,
      total: orders.reduce((sum, order) => sum + order.total, 0),
    };
  }

  async registerDevice(payload: RegisterDevicePayload): Promise<Device> {
    await delay(80);
    const now = nowIso();

    // Idempotent : un device existant est mis à jour, pas dupliqué.
    const existing = store.devices.find((device) => device.id === payload.id);
    if (existing) {
      existing.platform = payload.platform ?? existing.platform;
      existing.userId = payload.userId ?? existing.userId;
      existing.lastSeenAt = now;
      return existing;
    }

    const device: Device = {
      id: payload.id,
      type: payload.type,
      platform: payload.platform,
      userId: payload.userId,
      createdAt: now,
      lastSeenAt: now,
    };
    store.devices.push(device);
    return device;
  }

  async getDevice(deviceId: string): Promise<Device | undefined> {
    await delay(60);
    return store.devices.find((device) => device.id === deviceId);
  }

  async listFavorites(deviceId: string): Promise<Favorite[]> {
    await delay(60);
    return store.favorites.filter((favorite) => favorite.deviceId === deviceId);
  }

  async addFavorite(deviceId: string, dishId: string): Promise<Favorite> {
    await delay(60);
    const existing = store.favorites.find(
      (favorite) => favorite.deviceId === deviceId && favorite.dishId === dishId
    );
    if (existing) return existing;

    const favorite: Favorite = { deviceId, dishId, createdAt: nowIso() };
    store.favorites.push(favorite);
    return favorite;
  }

  async removeFavorite(deviceId: string, dishId: string): Promise<void> {
    await delay(60);
    store.favorites = store.favorites.filter(
      (favorite) => !(favorite.deviceId === deviceId && favorite.dishId === dishId)
    );
  }

  async listOrdersByDevice(deviceId: string): Promise<Order[]> {
    await delay(80);
    return store.orders
      .filter((order) => order.deviceId === deviceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getStats(restaurantId: string): Promise<StatsSummary> {
    await delay();
    this.getRestaurantOrThrow(restaurantId);
    return {
      topDishes: [
        { dishName: 'Tajine de poulet au citron', count: 42 },
        { dishName: 'Couscous royal', count: 31 },
        { dishName: 'Thé à la menthe', count: 58 },
      ],
      avgPreparationSeconds: 720,
      revenueByPeriod: [
        { period: 'Lun', amount: 3200 },
        { period: 'Mar', amount: 2800 },
        { period: 'Mer', amount: 3600 },
        { period: 'Jeu', amount: 4100 },
        { period: 'Ven', amount: 5900 },
        { period: 'Sam', amount: 7200 },
        { period: 'Dim', amount: 5300 },
      ],
      peakHours: [
        { hour: 13, count: 24 },
        { hour: 20, count: 31 },
        { hour: 21, count: 27 },
      ],
    };
  }

  async listRestaurants(): Promise<Restaurant[]> {
    await delay();
    return [store.restaurant];
  }

  async listSubscriptions(): Promise<Subscription[]> {
    await delay();
    return [...store.subscriptions];
  }
}

// ---------------------------------------------------------------------------
// Realtime (mock)
// ---------------------------------------------------------------------------

class MockRealtimeClient implements RealtimeClient {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  disconnect() {
    listeners.clear();
  }
}

// Singleton (partagé dans le même process pour que l'API et le bus temps réel
// partagent le même état de démonstration).
let api: MockApiClient | undefined;
let realtime: MockRealtimeClient | undefined;

export function getMockApiClient(): ApiClient {
  api ??= new MockApiClient();
  return api;
}

export function getMockRealtimeClient(): RealtimeClient {
  realtime ??= new MockRealtimeClient();
  return realtime;
}
