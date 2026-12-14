import type {
  Alert,
  Allergen,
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
import type { ApiClient, RealtimeClient, RealtimeEvent } from './index';
import * as rules from '@resto-qr/domain';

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

/**
 * Catalogue des ingrédients du restaurant, indexé par `ingredient.id`.
 * Les plats embarquent les **mêmes objets** que ce catalogue : les mettre à jour
 * en place (et les retirer des plats à la suppression) garde l'identité cohérente.
 */
const ingredients: Record<string, Ingredient> = {
  ing_oignon: { id: 'ing_oignon', name: text('Oignon', 'Onion'), price: 0, removable: true, optional: false, available: true },
  ing_ail: { id: 'ing_ail', name: text('Ail', 'Garlic'), price: 0, removable: true, optional: false, available: true },
  ing_tomate: { id: 'ing_tomate', name: text('Tomate', 'Tomato'), price: 0, removable: true, optional: false, available: true },
  ing_fromage: { id: 'ing_fromage', name: text('Fromage', 'Cheese'), price: 8, removable: true, optional: true, allergen: 'lactose', available: true },
  ing_coriandre: { id: 'ing_coriandre', name: text('Coriandre', 'Coriander'), price: 0, removable: true, optional: false, available: true },
  ing_poulet: { id: 'ing_poulet', name: text('Poulet', 'Chicken'), price: 15, removable: false, optional: true, available: true },
  ing_agneau: { id: 'ing_agneau', name: text('Agneau', 'Lamb'), price: 20, removable: false, optional: true, available: true },
  ing_noix: { id: 'ing_noix', name: text('Amandes', 'Almonds'), price: 6, removable: true, optional: true, allergen: 'nuts', available: true },
  ing_olives: { id: 'ing_olives', name: text('Olives', 'Olives'), price: 0, removable: true, optional: false, available: true },
  ing_amandes: { id: 'ing_amandes', name: text('Amandes', 'Almonds'), price: 5, removable: false, optional: true, allergen: 'nuts', available: true },
  ing_citron: { id: 'ing_citron', name: text('Citron confit', 'Preserved lemon'), price: 5, removable: false, optional: true, available: true },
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
    ingredients: [ingredients.ing_tomate, ingredients.ing_coriandre, ingredients.ing_olives],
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
    ingredients: [ingredients.ing_olives, ingredients.ing_amandes, ingredients.ing_citron],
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
    ingredients: [ingredients.ing_fromage],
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
    ingredients: [ingredients.ing_agneau, ingredients.ing_oignon, ingredients.ing_tomate],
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
    ingredients: [ingredients.ing_poulet, ingredients.ing_noix],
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
    ingredients: [ingredients.ing_noix],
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
  qrCodeUrl: `https://app.resto-qr.ma/r/${restaurant.slug}?table=${i + 1}`,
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
  restaurants: Restaurant[];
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
  restaurants: [restaurant],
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
 * (« sans oignon »). Le catalogue est indexé par `ingredient.id`.
 */
function findIngredient(ref: string): Ingredient | undefined {
  const all = Object.values(ingredients);
  return all.find((i) => i.id === ref) ?? all.find((i) => i.name.fr === ref || i.name.en === ref);
}

// --- Validation des saisies (gérant) : mêmes règles et mêmes messages que le serveur
// (`apps/api/src/core/menu.ts`), pour que le client voie le même comportement en mock
// et en HTTP.

/** Texte localisé : `fr` obligatoire pour un nom, facultatif pour une description. */
function localizedText(value: unknown, field: string, required: boolean): LocalizedText {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field} : texte localisé attendu`);
  }
  const input = value as Record<string, unknown>;
  const fr = typeof input.fr === 'string' ? input.fr.trim() : '';
  if (required && !fr) throw new Error(`${field} est obligatoire`);

  const result: LocalizedText = { fr };
  for (const locale of ['en', 'ar', 'es'] as const) {
    const text = input[locale];
    if (typeof text === 'string' && text.trim() !== '') result[locale] = text.trim();
  }
  return result;
}

/** Prix en MAD : nombre fini positif ou nul, arrondi au centime. */
function priceValue(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${field} doit être un nombre positif`);
  }
  return rules.round2(value);
}

function booleanValue(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${field} doit être un booléen`);
  return value;
}

function positionValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error('La position doit être un entier positif');
  }
  return value;
}

function allergenList(value: unknown, field: string): Allergen[] {
  if (!Array.isArray(value)) throw new Error(`${field} : liste attendue`);
  const unique: Allergen[] = [];
  for (const item of value) {
    if (!rules.isAllergen(item)) {
      throw new Error(`${field} : allergène inconnu (${String(item)})`);
    }
    if (!unique.includes(item)) unique.push(item);
  }
  return unique;
}

function optionalAllergen(value: unknown, field: string): Allergen | undefined {
  if (value === undefined || value === null) return undefined;
  if (!rules.isAllergen(value)) {
    throw new Error(`${field} : allergène inconnu (${String(value)})`);
  }
  return value;
}

function photoValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new Error('La photo doit être une URL');
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^(https?:\/\/|data:image\/|\/)/.test(trimmed)) {
    throw new Error(
      'La photo doit être une URL http(s), une image ou un chemin de l’API'
    );
  }
  return trimmed;
}

function ingredientIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error('ingredientIds : liste d’identifiants attendue');
  }
  return value as string[];
}

/**
 * Résout `ingredientIds` vers les objets du catalogue (identité partagée avec
 * les plats : une mise à jour en place de l'ingrédient se reflète dans le plat).
 */
function resolveIngredients(ids: readonly string[]): Ingredient[] {
  const resolved: Ingredient[] = [];
  for (const ingredientId of ids) {
    const ingredient = Object.hasOwn(ingredients, ingredientId)
      ? ingredients[ingredientId]
      : undefined;
    if (!ingredient) throw new Error(`Ingrédient inconnu : ${ingredientId}`);
    if (!resolved.includes(ingredient)) resolved.push(ingredient);
  }
  return resolved;
}

function computeLine(dish: Dish, line: PlaceOrderPayload['lines'][number]): OrderLine {
  const unitPrice = rules.computeUnitPrice(
    dish.price,
    { added: line.addedIngredients, removed: line.removedIngredients },
    findIngredient
  );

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
    lineTotal: rules.lineTotal(unitPrice, line.quantity),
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
  const flow: readonly OrderStatus[] = rules.ORDER_FLOW;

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
      total: rules.sumLineTotals(lines),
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
    const found = store.restaurants.find(
      (candidate) => candidate.id === restaurantId && !candidate.archivedAt
    );
    if (!found) throw new Error(`Restaurant inconnu : ${restaurantId}`);
    return found;
  }

  private findCategoryOrThrow(restaurantId: string, categoryId: string): Category {
    const category = store.categories.find(
      (candidate) => candidate.id === categoryId && candidate.restaurantId === restaurantId
    );
    if (!category) throw new Error(`Catégorie inconnue : ${categoryId}`);
    return category;
  }

  /** Catégorie cible d'un plat : message distinct de celui des catégories elles-mêmes. */
  private assertCategoryExists(restaurantId: string, categoryId: string): void {
    const exists = store.categories.some(
      (category) => category.id === categoryId && category.restaurantId === restaurantId
    );
    if (!exists) {
      throw new Error(`Catégorie inconnue pour ce restaurant : ${String(categoryId)}`);
    }
  }

  private findDishOrThrow(restaurantId: string, dishId: string): Dish {
    const dish = store.dishes.find(
      (candidate) => candidate.id === dishId && candidate.restaurantId === restaurantId
    );
    if (!dish) throw new Error(`Plat inconnu : ${dishId}`);
    return dish;
  }

  private findIngredientOrThrow(ingredientId: string): Ingredient {
    const ingredient = Object.hasOwn(ingredients, ingredientId)
      ? ingredients[ingredientId]
      : undefined;
    if (!ingredient) throw new Error(`Ingrédient inconnu : ${ingredientId}`);
    return ingredient;
  }

  async getRestaurantProfile(restaurantId: string): Promise<RestaurantProfile> {
    await delay();
    const found = this.getRestaurantOrThrow(restaurantId);
    return {
      id: found.id,
      name: found.name,
      slug: found.slug,
      currency: found.currency,
      logoUrl: found.logoUrl,
    };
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
    if (tableId && !table) throw new Error(`Table inconnue : ${tableId}`);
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

    const guest: Guest = { id: id('guest'), name: rules.nextGuestName(session.guests) };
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
    const table = session.tableId
      ? store.tables.find((candidate) => candidate.id === session.tableId)
      : undefined;
    if (table) table.status = 'free';
    return session;
  }

  async placeOrder(payload: PlaceOrderPayload): Promise<Order> {
    await delay();
    const session = store.sessions.find((s) => s.id === payload.sessionId);
    if (!session) throw new Error('Session introuvable');
    const state = rules.sessionState(session, Date.now());
    if (state === 'closed') throw new Error('Session clôturée');
    if (state === 'expired') throw new Error('Session expirée');

    // La 1re commande d'une session passe par la validation du personnel.
    const isFirstOrderOfSession = !store.orders.some(
      (existing) => existing.sessionId === session.id
    );

    const lines = payload.lines.map((l) => {
      const dish = store.dishes.find((d) => d.id === l.dishId);
      if (!dish) throw new Error(`Plat inconnu : ${l.dishId}`);
      if (!dish.available) throw new Error(`Plat indisponible : ${dish.name.fr}`);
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
      validation: rules.initialValidation(isFirstOrderOfSession),
      lines,
      total: rules.sumLineTotals(lines),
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
    order.total = rules.sumLineTotals(order.lines);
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

  // ---- menu : CRUD gérant (catégories, plats, ingrédients) ----

  async createCategory(restaurantId: string, payload: CategoryWritePayload): Promise<Category> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    if (!payload || typeof payload !== 'object') throw new Error('Catégorie invalide');

    const name = localizedText(payload.name, 'Le nom de la catégorie', true);
    const nextPosition =
      store.categories.length === 0
        ? 0
        : Math.max(...store.categories.map((category) => category.position)) + 1;
    const category: Category = {
      id: id('category'),
      restaurantId,
      name,
      position: payload.position === undefined ? nextPosition : positionValue(payload.position),
    };
    store.categories.push(category);
    return category;
  }

  async updateCategory(
    restaurantId: string,
    categoryId: string,
    payload: UpdateCategoryPayload
  ): Promise<Category> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const category = this.findCategoryOrThrow(restaurantId, categoryId);
    if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
      throw new Error('Aucune modification fournie');
    }

    // Valider avant de modifier (aucune mise à jour partielle).
    const name =
      payload.name !== undefined
        ? localizedText(payload.name, 'Le nom de la catégorie', true)
        : undefined;
    const position =
      payload.position !== undefined ? positionValue(payload.position) : undefined;

    if (name !== undefined) category.name = name;
    if (position !== undefined) category.position = position;
    return category;
  }

  async deleteCategory(restaurantId: string, categoryId: string): Promise<void> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    this.findCategoryOrThrow(restaurantId, categoryId);
    const attached = store.dishes.filter((dish) => dish.categoryId === categoryId).length;
    if (attached > 0) {
      throw new Error(
        `Catégorie non vide : ${attached} plat(s) y sont rattachés. Déplacez-les ou supprimez-les d'abord.`
      );
    }
    store.categories = store.categories.filter((category) => category.id !== categoryId);
  }

  async createDish(restaurantId: string, payload: DishWritePayload): Promise<Dish> {
    await delay(120);
    this.getRestaurantOrThrow(restaurantId);
    if (!payload || typeof payload !== 'object') throw new Error('Plat invalide');
    this.assertCategoryExists(restaurantId, payload.categoryId);

    // Validations dans l'ordre du serveur : catégorie, nom, description, prix, photo,
    // allergènes, ingrédients, disponibilité.
    const name = localizedText(payload.name, 'Le nom du plat', true);
    const description = localizedText(payload.description, 'La description du plat', false);
    const price = priceValue(payload.price, 'Le prix du plat');
    const photoUrl = photoValue(payload.photoUrl);
    const allergens =
      payload.allergens === undefined ? [] : allergenList(payload.allergens, 'allergens');
    const dishIngredients =
      payload.ingredientIds === undefined
        ? []
        : resolveIngredients(ingredientIdList(payload.ingredientIds));
    const available =
      payload.available === undefined ? true : booleanValue(payload.available, 'available');

    const dish: Dish = {
      id: id('dish'),
      restaurantId,
      categoryId: payload.categoryId,
      name,
      description,
      price,
      allergens,
      ingredients: dishIngredients,
      available,
    };
    if (photoUrl !== undefined) dish.photoUrl = photoUrl;
    store.dishes.push(dish);
    return dish;
  }

  async updateDish(
    restaurantId: string,
    dishId: string,
    payload: UpdateDishPayload
  ): Promise<Dish> {
    await delay(120);
    this.getRestaurantOrThrow(restaurantId);
    const dish = this.findDishOrThrow(restaurantId, dishId);
    if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
      throw new Error('Aucune modification fournie');
    }

    // Valider tout le payload avant de modifier le plat (aucune mise à jour partielle).
    if (payload.categoryId !== undefined) {
      this.assertCategoryExists(restaurantId, payload.categoryId);
    }
    const name =
      payload.name !== undefined
        ? localizedText(payload.name, 'Le nom du plat', true)
        : undefined;
    const description =
      payload.description !== undefined
        ? localizedText(payload.description, 'La description du plat', false)
        : undefined;
    const price =
      payload.price !== undefined ? priceValue(payload.price, 'Le prix du plat') : undefined;
    const photoUrl = payload.photoUrl !== undefined ? photoValue(payload.photoUrl) : undefined;
    const allergens =
      payload.allergens !== undefined
        ? allergenList(payload.allergens, 'allergens')
        : undefined;
    const available =
      payload.available !== undefined
        ? booleanValue(payload.available, 'available')
        : undefined;
    const dishIngredients =
      payload.ingredientIds !== undefined
        ? resolveIngredients(ingredientIdList(payload.ingredientIds))
        : undefined;

    if (payload.categoryId !== undefined) dish.categoryId = payload.categoryId;
    if (name !== undefined) dish.name = name;
    if (description !== undefined) dish.description = description;
    if (price !== undefined) dish.price = price;
    if (payload.photoUrl !== undefined) {
      if (photoUrl === undefined) delete dish.photoUrl;
      else dish.photoUrl = photoUrl;
    }
    if (allergens !== undefined) dish.allergens = allergens;
    if (available !== undefined) dish.available = available;
    if (dishIngredients !== undefined) dish.ingredients = dishIngredients;
    return dish;
  }

  async deleteDish(restaurantId: string, dishId: string): Promise<void> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    this.findDishOrThrow(restaurantId, dishId);
    // Garde-fou serveur : un plat commandé est conservé (les lignes de commande en
    // gardent un instantané, mais la base interdirait la suppression).
    if (store.orders.some((order) => order.lines.some((line) => line.dishId === dishId))) {
      throw new Error(
        'Ce plat figure dans des commandes : marquez-le indisponible au lieu de le supprimer.'
      );
    }
    store.dishes = store.dishes.filter((dish) => dish.id !== dishId);
    // Un plat supprimé ne doit plus apparaître dans les favoris des devices.
    store.favorites = store.favorites.filter((favorite) => favorite.dishId !== dishId);
  }

  async listIngredients(restaurantId: string): Promise<Ingredient[]> {
    await delay(80);
    this.getRestaurantOrThrow(restaurantId);
    // Copie du catalogue : l'appelant ne peut pas muter le store par accident.
    return Object.values(ingredients).map((ingredient) => ({
      ...ingredient,
      name: { ...ingredient.name },
    }));
  }

  async createIngredient(
    restaurantId: string,
    payload: IngredientWritePayload
  ): Promise<Ingredient> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    if (!payload || typeof payload !== 'object') throw new Error('Ingrédient invalide');

    const name = localizedText(payload.name, 'Le nom de l’ingrédient', true);
    const price =
      payload.price === undefined ? 0 : priceValue(payload.price, 'Le prix de l’ingrédient');
    const removable =
      payload.removable === undefined ? true : booleanValue(payload.removable, 'removable');
    const optional =
      payload.optional === undefined ? false : booleanValue(payload.optional, 'optional');
    const available =
      payload.available === undefined ? true : booleanValue(payload.available, 'available');
    const allergen = optionalAllergen(payload.allergen, 'allergen');

    const ingredient: Ingredient = {
      id: id('ingredient'),
      name,
      price,
      removable,
      optional,
      available,
    };
    if (allergen !== undefined) ingredient.allergen = allergen;
    ingredients[ingredient.id] = ingredient;
    return ingredient;
  }

  async updateIngredient(
    restaurantId: string,
    ingredientId: string,
    payload: UpdateIngredientPayload
  ): Promise<Ingredient> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const ingredient = this.findIngredientOrThrow(ingredientId);
    if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
      throw new Error('Aucune modification fournie');
    }

    // Valider avant de muter (aucune mise à jour partielle).
    const name =
      payload.name !== undefined
        ? localizedText(payload.name, 'Le nom de l’ingrédient', true)
        : undefined;
    const price =
      payload.price !== undefined
        ? priceValue(payload.price, 'Le prix de l’ingrédient')
        : undefined;
    const removable =
      payload.removable !== undefined
        ? booleanValue(payload.removable, 'removable')
        : undefined;
    const optional =
      payload.optional !== undefined ? booleanValue(payload.optional, 'optional') : undefined;
    const available =
      payload.available !== undefined
        ? booleanValue(payload.available, 'available')
        : undefined;
    const allergen =
      payload.allergen !== undefined
        ? optionalAllergen(payload.allergen, 'allergen')
        : undefined;

    // Mutation en place : les plats embarquent cet objet, la mise à jour s'y reflète.
    if (name !== undefined) ingredient.name = name;
    if (price !== undefined) ingredient.price = price;
    if (removable !== undefined) ingredient.removable = removable;
    if (optional !== undefined) ingredient.optional = optional;
    if (available !== undefined) ingredient.available = available;
    if (payload.allergen !== undefined) {
      if (allergen === undefined) delete ingredient.allergen;
      else ingredient.allergen = allergen;
    }
    return ingredient;
  }

  async deleteIngredient(restaurantId: string, ingredientId: string): Promise<void> {
    await delay(100);
    this.getRestaurantOrThrow(restaurantId);
    const ingredient = this.findIngredientOrThrow(ingredientId);
    delete ingredients[ingredient.id];
    // Retrait du catalogue ET de tous les plats qui le référençaient.
    for (const dish of store.dishes) {
      dish.ingredients = dish.ingredients.filter((item) => item.id !== ingredient.id);
    }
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
      qrCodeUrl: `https://app.resto-qr.ma/r/${store.restaurant.slug}?table=${number}`,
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

  async createUser(restaurantId: string, payload: CreateStaffUserPayload): Promise<User> {
    this.getRestaurantOrThrow(restaurantId);
    if (payload.role !== 'server' && payload.role !== 'kitchen') {
      throw new Error('Un gérant ne peut créer que des comptes serveur ou cuisine');
    }
    return this.createRestaurantUser(restaurantId, payload);
  }

  async updateUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ): Promise<User> {
    return this.updateRestaurantUser(restaurantId, userId, payload);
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

    const orders = rules.selectBillableOrders(store.orders, sessionId, scope, guestId);

    return {
      sessionId,
      tableNumber: session.tableNumber,
      scope,
      guestId,
      orderCount: orders.length,
      total: rules.sumOrderTotals(orders),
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

  async login(_payload: LoginPayload): Promise<AuthSession> {
    throw new Error('L’authentification nécessite le mode HTTP');
  }

  async getCurrentUser(): Promise<User | undefined> {
    return undefined;
  }

  async logout(): Promise<void> {
    await delay(0);
  }

  async listRestaurants(includeArchived = false): Promise<Restaurant[]> {
    await delay();
    return store.restaurants.filter((candidate) => includeArchived || !candidate.archivedAt);
  }

  async createRestaurant(payload: CreateRestaurantPayload) {
    await delay();
    const created: Restaurant = {
      id: id('restaurant'),
      name: payload.name,
      slug: payload.slug,
      currency: payload.currency,
      logoUrl: payload.logoUrl,
      address: payload.address,
      settings: payload.settings,
    };
    const manager: User = {
      id: id('user'),
      restaurantId: created.id,
      email: payload.manager.email,
      role: 'manager',
      name: payload.manager.name,
      active: true,
    };
    store.restaurants.push(created);
    store.users.push(manager);
    return { restaurant: created, manager };
  }

  async updateRestaurant(restaurantId: string, payload: UpdateRestaurantPayload) {
    await delay();
    const restaurant = store.restaurants.find((candidate) => candidate.id === restaurantId);
    if (!restaurant) throw new Error(`Restaurant inconnu : ${restaurantId}`);
    const { settings, logoUrl, address, ...rest } = payload;
    Object.assign(restaurant, rest);
    if (settings) restaurant.settings = { ...restaurant.settings, ...settings };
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

  async archiveRestaurant(restaurantId: string) {
    await delay();
    const restaurant = store.restaurants.find((candidate) => candidate.id === restaurantId);
    if (!restaurant) throw new Error(`Restaurant inconnu : ${restaurantId}`);
    restaurant.archivedAt = nowIso();
    return restaurant;
  }

  async restoreRestaurant(restaurantId: string) {
    await delay();
    const restaurant = store.restaurants.find((candidate) => candidate.id === restaurantId);
    if (!restaurant) throw new Error(`Restaurant inconnu : ${restaurantId}`);
    delete restaurant.archivedAt;
    return restaurant;
  }

  async listRestaurantUsers(restaurantId: string): Promise<User[]> {
    await delay();
    return store.users.filter((user) => user.restaurantId === restaurantId);
  }

  async createRestaurantUser(restaurantId: string, payload: CreateStaffUserPayload): Promise<User> {
    await delay();
    const user: User = {
      id: id('user'),
      restaurantId,
      email: payload.email,
      role: payload.role,
      name: payload.name,
      active: true,
    };
    store.users.push(user);
    return user;
  }

  async updateRestaurantUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ): Promise<User> {
    await delay();
    const user = store.users.find(
      (candidate) => candidate.id === userId && candidate.restaurantId === restaurantId
    );
    if (!user) throw new Error(`Compte inconnu : ${userId}`);
    if (payload.name !== undefined) user.name = payload.name;
    if (payload.email !== undefined) user.email = payload.email;
    if (payload.active !== undefined) user.active = payload.active;
    return user;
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
