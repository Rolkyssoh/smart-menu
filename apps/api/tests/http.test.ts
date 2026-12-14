/**
 * Test de fumée de la couche HTTP et du canal temps réel — le seul garde-fou
 * automatisé sur les routes Nest et le WebSocket.
 *
 * Démarre **la vraie application** (`createApp` + `startServer`) sur un port
 * éphémère, puis l'interroge avec `fetch` et un `WebSocket` natif : aucune
 * dépendance, aucun process enfant (compatible sandbox DSH).
 *
 * ⚠️ Le module est importé depuis `dist/api` : il utilise des décorateurs, que Node
 * ne sait pas exécuter depuis les sources. `pnpm check` construit l'API **avant** de
 * lancer ces tests (étape « build API Nest »).
 *
 * Le store est celui du **mémoire** (données de démo `resto_1`), avec un super-admin
 * de démonstration pour obtenir un jeton de session (le canal temps réel l'exige).
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type {
  Alert,
  AuthSession,
  Bill,
  Category,
  Dish,
  Ingredient,
  Menu,
  Order,
  RealtimeEvent,
  RestaurantProfile,
  Session,
} from '@resto-qr/types';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..', '..');
const ENTRY = join(ROOT, 'dist', 'api', 'apps', 'api', 'src', 'http', 'create-app.js');

const ADMIN_EMAIL = 'admin@test.local';
const ADMIN_PASSWORD = 'mot-de-passe-de-test-1234';

interface ServerAddress {
  port: number;
}

interface BootedApp {
  listen(port: number): Promise<unknown>;
  getHttpServer(): { address(): unknown };
  close(): Promise<void>;
}

type RealtimeSocket = Pick<
  WebSocket,
  'close' | 'onmessage' | 'onopen' | 'onclose' | 'readyState'
>;

let app: BootedApp | undefined;
let dispose: (() => void) | undefined;
let baseUrl = '';
let port = 0;

before(async () => {
  assert.ok(
    existsSync(ENTRY),
    `build API manquant (${ENTRY}). Lancer \`pnpm check\` : l'étape « build API Nest » doit précéder les tests HTTP.`
  );

  // Super-admin de démonstration : provisionné par le provider au premier démarrage.
  process.env.PLATFORM_ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.PLATFORM_ADMIN_PASSWORD = ADMIN_PASSWORD;
  delete process.env.DATABASE_URL;
  // Les logos écrits par les tests ne doivent pas atterrir dans le dépôt.
  process.env.UPLOADS_DIR = join(ROOT, '.tmp', 'uploads-test');

  const module_ = (await import(pathToFileURL(ENTRY).href)) as {
    createApp: (options?: {
      logger?: boolean;
      memoryStore?: boolean;
    }) => Promise<BootedApp>;
    startServer: (app: BootedApp, port: number) => Promise<() => void>;
  };

  app = await module_.createApp({ logger: false, memoryStore: true });
  dispose = await module_.startServer(app, 0);

  const address = app.getHttpServer().address();
  assert.ok(address && typeof address === 'object', 'adresse du serveur introuvable');
  port = (address as ServerAddress).port;
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  dispose?.();
  await app?.close();
});

// ---------------------------------------------------------------------------
// Helpers HTTP
// ---------------------------------------------------------------------------

const get = (path: string, init?: RequestInit): Promise<Response> =>
  fetch(`${baseUrl}${path}`, init);

const postJson = (path: string, body: unknown, token?: string): Promise<Response> =>
  fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Ouvre une session de table (client anonyme, par QR). */
async function createSession(tableId: string): Promise<Session> {
  const response = await postJson('/api/restaurants/resto_1/sessions', { tableId });
  assert.ok(response.ok, `session refusée (${response.status})`);
  return (await response.json()) as Session;
}

/** Passe une commande dans une session existante. */
async function orderInSession(sessionId: string, dishId = 'dish_tajine'): Promise<Order> {
  const response = await postJson('/api/orders', {
    sessionId,
    lines: [{ dishId, quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  assert.ok(response.ok, `commande refusée (${response.status})`);
  return (await response.json()) as Order;
}

/** Ouvre une session de table et y passe une commande (client anonyme). */
async function placeOrder(dishId = 'dish_tajine'): Promise<Order> {
  const session = await createSession('table_1');
  return orderInSession(session.id, dishId);
}

async function login(email = ADMIN_EMAIL, password = ADMIN_PASSWORD): Promise<string> {
  const response = await postJson('/api/auth/login', { email, password });
  assert.ok(response.ok, `connexion refusée (${response.status})`);
  const session = (await response.json()) as AuthSession;
  return session.accessToken;
}

// ---------------------------------------------------------------------------
// Helpers temps réel
// ---------------------------------------------------------------------------

interface RealtimeCredential {
  token?: string;
  sessionId?: string;
}

function socketUrl(credential: RealtimeCredential = {}): string {
  const params = new URLSearchParams();
  if (credential.token) params.set('token', credential.token);
  if (credential.sessionId) params.set('session', credential.sessionId);
  const query = params.toString();
  return `ws://127.0.0.1:${port}/ws${query ? `?${query}` : ''}`;
}

interface Collected {
  events: RealtimeEvent[];
  close: () => void;
}

/** Ouvre un canal authentifié (jeton personnel ou session de table) et collecte les événements. */
async function openChannel(credential: RealtimeCredential): Promise<Collected> {
  const socket: RealtimeSocket = new WebSocket(socketUrl(credential));
  const events: RealtimeEvent[] = [];

  socket.onmessage = (event: MessageEvent) => {
    if (typeof event.data !== 'string') return;
    events.push(JSON.parse(event.data) as RealtimeEvent);
  };

  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onclose = () => reject(new Error('canal fermé avant ouverture (credential refusée ?)'));
  });

  // Le serveur ferme juste après la poignée de main si la credential est refusée :
  // sans ce contrôle, un test d'isolation passerait à vide (aucun événement reçu).
  await delay(150);
  if (socket.readyState !== WebSocket.OPEN) {
    throw new Error('canal fermé juste après ouverture (credential refusée ?)');
  }

  return { events, close: () => socket.close() };
}

/** Ouvre une connexion refusée et renvoie son code de fermeture. */
function refusalCode(credential: RealtimeCredential = {}): Promise<number> {
  const socket: RealtimeSocket = new WebSocket(socketUrl(credential));

  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('aucune fermeture reçue')), 3000);
    socket.onclose = (event: CloseEvent) => {
      clearTimeout(timer);
      resolve(event.code);
    };
  });
}

/** Attend qu'un événement satisfaisant le prédicat arrive. */
async function waitForEvent(
  channel: Collected,
  predicate: (event: RealtimeEvent) => boolean,
  timeoutMs = 3000
): Promise<RealtimeEvent> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = channel.events.find(predicate);
    if (found) return found;
    await delay(25);
  }
  throw new Error(`aucun événement attendu (reçus : ${channel.events.length})`);
}

// ---------------------------------------------------------------------------
// Routes publiques
// ---------------------------------------------------------------------------

test('GET /menu renvoie le menu de démonstration, catégories triées', async () => {
  const response = await get('/api/restaurants/resto_1/menu');
  assert.equal(response.status, 200);

  const menu = (await response.json()) as Menu;
  assert.equal(menu.restaurantId, 'resto_1');
  assert.ok(menu.dishes.length >= 3, 'le menu de démo contient au moins 3 plats');

  const positions = menu.categories.map((category) => category.position);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'catégories triées');
});

test('GET /restaurants/:id renvoie le profil public (sans réglages internes)', async () => {
  const response = await get('/api/restaurants/resto_1');
  assert.equal(response.status, 200);

  const profile = (await response.json()) as RestaurantProfile & { settings?: unknown };
  assert.equal(profile.name, 'Dar Zitoun');
  assert.equal(profile.settings, undefined, 'les réglages internes ne sortent pas du profil');
});

// ---------------------------------------------------------------------------
// Erreurs : statut + corps { code, message }
// ---------------------------------------------------------------------------

test('un restaurant inconnu renvoie 404 avec un corps { code, message }', async () => {
  const response = await get('/api/restaurants/resto_inconnu/menu');
  assert.equal(response.status, 404);

  const body = (await response.json()) as { code?: string; message?: string };
  assert.equal(body.code, 'not_found');
  assert.match(body.message ?? '', /Restaurant inconnu/);
});

test('une commande sur une session inconnue est refusée', async () => {
  const response = await postJson('/api/orders', { sessionId: 'session_inconnue', lines: [] });
  assert.equal(response.status, 404);

  const body = (await response.json()) as { code?: string; message?: string };
  assert.match(body.message ?? '', /Session introuvable/);
});

// ---------------------------------------------------------------------------
// Parcours de commande
// ---------------------------------------------------------------------------

test('session → commande → addition : le serveur recalcule les montants', async () => {
  const sessionResponse = await postJson('/api/restaurants/resto_1/sessions', {
    tableId: 'table_8',
  });
  assert.equal(sessionResponse.status, 201, 'Nest renvoie 201 à la création');

  const session = (await sessionResponse.json()) as Session;
  assert.equal(session.tableNumber, 8);
  assert.equal(session.guests.length, 1);

  // Commande sur CETTE session : l'addition doit la compter.
  const orderResponse = await postJson('/api/orders', {
    sessionId: session.id,
    lines: [{ dishId: 'dish_tajine', quantity: 1, removedIngredients: [], addedIngredients: [] }],
  });
  assert.equal(orderResponse.status, 201);
  const order = (await orderResponse.json()) as Order;

  assert.equal(order.status, 'received');
  assert.equal(order.validation, 'pending', '1re commande d’une session : validation requise');
  assert.equal(order.total, 85, 'prix recalculé côté serveur');

  const billResponse = await get(`/api/sessions/${session.id}/bill?scope=table`);
  assert.equal(billResponse.status, 200);

  const bill = (await billResponse.json()) as Bill;
  assert.equal(bill.orderCount, 1);
  assert.equal(bill.total, order.total);
});

// ---------------------------------------------------------------------------
// Guards (RBAC)
// ---------------------------------------------------------------------------

test('une route du personnel refuse un appel sans jeton (401)', async () => {
  const response = await get('/api/restaurants/resto_1/tables');
  assert.equal(response.status, 401);
});

test('une route protégée refuse un jeton inventé (401)', async () => {
  const response = await get('/api/restaurants/resto_1/tables', {
    headers: { authorization: 'Bearer jeton-invalide' },
  });
  assert.equal(response.status, 401);
});

test('le super-admin exige une authentification (401)', async () => {
  const response = await get('/api/admin/restaurants');
  assert.equal(response.status, 401);
});

// ---------------------------------------------------------------------------
// Temps réel (WebSocket)
// ---------------------------------------------------------------------------

test('le canal refuse une connexion sans credential (4401)', async () => {
  assert.equal(await refusalCode(), 4401);
});

test('une session de table inconnue est refusée (4401)', async () => {
  assert.equal(await refusalCode({ sessionId: 'session_inconnue' }), 4401);
});

test('une commande passée en HTTP est poussée sur le canal du personnel', async () => {
  const channel = await openChannel({ token: await login() });
  try {
    const order = await placeOrder();

    const event = await waitForEvent(
      channel,
      (candidate) => candidate.type === 'order_created' && candidate.order.id === order.id
    );

    assert.equal(event.type, 'order_created');
    if (event.type !== 'order_created') return;
    assert.equal(event.order.restaurantId, 'resto_1');
    assert.equal(event.order.total, 85);
  } finally {
    channel.close();
  }
});

test('un invité suit sa propre commande sur le canal temps réel', async () => {
  const session = await createSession('table_1');
  const channel = await openChannel({ sessionId: session.id });
  try {
    const order = await orderInSession(session.id);

    const event = await waitForEvent(
      channel,
      (candidate) => candidate.type === 'order_created' && candidate.order.id === order.id
    );

    assert.equal(event.type, 'order_created');
    if (event.type !== 'order_created') return;
    assert.equal(event.order.sessionId, session.id);
  } finally {
    channel.close();
  }
});

test('un invité ne reçoit pas les commandes d’une autre table', async () => {
  const mine = await createSession('table_1');
  const other = await createSession('table_8');
  const channel = await openChannel({ sessionId: mine.id });
  try {
    const order = await orderInSession(other.id);

    await delay(400);
    const leaked = channel.events.filter(
      (event) => event.type === 'order_created' && event.order.id === order.id
    );
    assert.deepEqual(leaked, [], 'une table ne doit pas voir la commande d’une autre');
  } finally {
    channel.close();
  }
});

test('un gérant ne reçoit pas les commandes d’un autre restaurant', async () => {
  const adminToken = await login();
  const suffix = Date.now();
  const managerEmail = `gerant-${suffix}@test.local`;

  const created = await postJson(
    '/api/admin/restaurants',
    {
      name: `Autre Restaurant ${suffix}`,
      slug: `autre-${suffix}`,
      currency: 'MAD',
      settings: { alertDelaySeconds: 120, cancellationRules: 'Annulation libre avant préparation.' },
      manager: { name: 'Gérant Test', email: managerEmail, password: 'mot-de-passe-1234' },
    },
    adminToken
  );
  assert.ok(created.ok, `création du restaurant refusée (${created.status})`);

  const channel = await openChannel({ token: await login(managerEmail, 'mot-de-passe-1234') });
  try {
    const order = await placeOrder();

    await delay(500);
    const leaked = channel.events.filter(
      (event) => event.type === 'order_created' && event.order.id === order.id
    );
    assert.deepEqual(leaked, [], 'les événements d’un autre restaurant ne doivent pas fuiter');
  } finally {
    channel.close();
  }
});

// ---------------------------------------------------------------------------
// Logo : poids plafonné côté serveur
// ---------------------------------------------------------------------------

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function restaurantPayload(suffix: number, logoUrl?: string) {
  return {
    name: `Restaurant Logo ${suffix}`,
    slug: `logo-${suffix}`,
    currency: 'MAD',
    settings: { alertDelaySeconds: 60, cancellationRules: 'Annulation libre.' },
    ...(logoUrl ? { logoUrl } : {}),
    manager: { name: 'Gérant Logo', email: `logo-${suffix}@test.local`, password: 'mot-de-passe-1234' },
  };
}

test('un logo non compressé est refusé en 413 (aucune image brute en base)', async () => {
  const adminToken = await login();
  const suffix = Date.now();
  const oversized = `data:image/png;base64,${'A'.repeat(300_000)}`;

  const response = await postJson(
    '/api/admin/restaurants',
    restaurantPayload(suffix, oversized),
    adminToken
  );

  assert.equal(response.status, 413);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, 'logo_too_large');
});

test('un logo compressé est écrit sur disque et servi par son URL courte', async () => {
  const adminToken = await login();
  const suffix = Date.now();

  const created = await postJson(
    '/api/admin/restaurants',
    restaurantPayload(suffix, TINY_PNG),
    adminToken
  );
  assert.ok(created.ok, `création refusée (${created.status})`);
  // L'API renvoie le restaurant créé **et** son premier gérant.
  const { restaurant } = (await created.json()) as { restaurant: { id: string } };

  const profileResponse = await get(`/api/restaurants/${restaurant.id}`);
  assert.equal(profileResponse.status, 200);
  const profile = (await profileResponse.json()) as RestaurantProfile;

  // La base ne stocke plus de base64 : une URL courte content-addressed.
  assert.match(profile.logoUrl ?? '', /^\/api\/uploads\/logos\/[0-9a-f]{16}\.png$/);

  const image = await get(profile.logoUrl ?? '');
  assert.equal(image.status, 200, 'le fichier est bien servi par l’API');

  const bytes = Buffer.from(await image.arrayBuffer());
  assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG', 'signature PNG intacte');
});

// ---------------------------------------------------------------------------
// URL publique par slug (/r/<slug>) : l'API résout slug ou id
// ---------------------------------------------------------------------------

test('le profil et le menu répondent au slug public et renvoient l’id réel', async () => {
  const profileResponse = await get('/api/restaurants/dar-zitoun');
  assert.equal(profileResponse.status, 200);
  const profile = (await profileResponse.json()) as RestaurantProfile;
  assert.equal(profile.id, 'resto_1');
  assert.equal(profile.slug, 'dar-zitoun');

  const menuResponse = await get('/api/restaurants/dar-zitoun/menu');
  assert.equal(menuResponse.status, 200);
  const menu = (await menuResponse.json()) as Menu;
  assert.equal(menu.restaurantId, 'resto_1', 'le menu porte l’id réel, pas le slug');
});

test('une session ouverte depuis le slug retient l’id réel du restaurant', async () => {
  const response = await postJson('/api/restaurants/dar-zitoun/sessions', { tableId: 'table_1' });
  assert.equal(response.status, 201, 'Nest renvoie 201 à la création');

  const session = (await response.json()) as Session;
  assert.equal(session.restaurantId, 'resto_1');

  const order = await orderInSession(session.id);
  assert.equal(order.restaurantId, 'resto_1', 'la commande est rattachée au restaurant réel');
});

test('un slug inconnu renvoie 404 (aucun repli silencieux)', async () => {
  const response = await get('/api/restaurants/restaurant-inexistant/menu');
  assert.equal(response.status, 404);
});

test('l’image QR du restaurant est servie en SVG', async () => {
  const response = await get('/api/restaurants/dar-zitoun/qr.svg');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /image\/svg\+xml/);

  const svg = await response.text();
  assert.match(svg, /<svg[\s>]/);
});

test('le QR d’une table inconnue est refusé (400)', async () => {
  const response = await get('/api/restaurants/dar-zitoun/qr.svg?table=table_inconnue');
  assert.equal(response.status, 400);
});

test('le QR d’une table existante est servi', async () => {
  const response = await get('/api/restaurants/dar-zitoun/qr.svg?table=table_1');
  assert.equal(response.status, 200);
});

test('le QR suit la base courante transmise par l’écran (?base=)', async () => {
  const localBase = 'http://localhost:5173/';
  const local = await get(
    `/api/restaurants/dar-zitoun/qr.svg?base=${encodeURIComponent(localBase)}`
  );
  assert.equal(local.status, 200);
  const localSvg = await local.text();
  assert.match(localSvg, /<svg[\s>]/);

  // Le QR local n'encode pas le domaine de production : un autre contenu.
  const productionSvg = await (await get('/api/restaurants/dar-zitoun/qr.svg')).text();
  assert.notEqual(localSvg, productionSvg, 'le QR local diffère du QR de production');

  // Table + base : le QR de table accepte aussi la base.
  const table = await get(
    `/api/restaurants/dar-zitoun/qr.svg?base=${encodeURIComponent(localBase)}&table=table_1`
  );
  assert.equal(table.status, 200);
});

test('une base de QR invalide est refusée (400 qr_base_invalid)', async () => {
  const response = await get('/api/restaurants/dar-zitoun/qr.svg?base=ftp%3A%2F%2Fexample.test%2F');
  assert.equal(response.status, 400);
  assert.equal(((await response.json()) as { code?: string }).code, 'qr_base_invalid');
});

// ---------------------------------------------------------------------------
// Menu — CRUD réservé au gérant du restaurant
// ---------------------------------------------------------------------------

let menuSuffix = 0;
const menuId = (): number => Date.now() * 10 + menuSeqIncrement();

function menuSeqIncrement(): number {
  menuSuffix += 1;
  return menuSuffix;
}

/** Crée un restaurant neuf (via l'admin) et renvoie son id + l'e-mail de son gérant. */
async function ownedRestaurant(suffix: number): Promise<{ id: string; managerEmail: string }> {
  const adminToken = await login();
  const payload = restaurantPayload(suffix);
  const created = await postJson('/api/admin/restaurants', payload, adminToken);
  assert.ok(created.ok, `création du restaurant refusée (${created.status})`);
  const { restaurant } = (await created.json()) as { restaurant: { id: string } };
  return { id: restaurant.id, managerEmail: payload.manager.email };
}

const del = (path: string, token: string): Promise<Response> =>
  fetch(`${baseUrl}${path}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  });

test('un restaurant neuf démarre avec les 4 catégories de base et un menu vide', async () => {
  const owned = await ownedRestaurant(menuId());
  const token = await login(owned.managerEmail, 'mot-de-passe-1234');
  const base = `/api/restaurants/${owned.id}`;

  const menu = (await (await get(`${base}/menu`)).json()) as Menu;
  assert.deepEqual(
    menu.categories.map((item) => item.name.fr),
    ['Entrées', 'Plats', 'Boissons', 'Desserts']
  );
  assert.deepEqual(
    menu.categories.map((item) => item.position),
    [1, 2, 3, 4]
  );
  assert.ok(
    menu.categories.every((item) => item.restaurantId === owned.id),
    'les catégories appartiennent au nouveau restaurant'
  );
  assert.deepEqual(menu.dishes, []);

  // Le catalogue d'ingrédients est propre au restaurant (pas celui de la démo).
  const catalog = (await (
    await get(`${base}/ingredients`, { headers: { authorization: `Bearer ${token}` } })
  ).json()) as Ingredient[];
  assert.deepEqual(catalog, []);
});

test('un gérant crée ingrédient, catégorie et plat, et ils apparaissent au menu', async () => {
  const owned = await ownedRestaurant(menuId());
  const token = await login(owned.managerEmail, 'mot-de-passe-1234');
  const base = `/api/restaurants/${owned.id}`;

  const ingredientResponse = await postJson(
    `${base}/ingredients`,
    { name: { fr: 'Menthe' }, price: 1, optional: true },
    token
  );
  assert.equal(ingredientResponse.status, 201);
  const ingredient = (await ingredientResponse.json()) as Ingredient;

  const categoryResponse = await postJson(
    `${base}/categories`,
    { name: { fr: 'Spécialités' } },
    token
  );
  assert.equal(categoryResponse.status, 201);
  const category = (await categoryResponse.json()) as Category;
  assert.equal(category.position, 5, 'ajoutée après les 4 catégories de base');

  const dishResponse = await postJson(
    `${base}/dishes`,
    {
      categoryId: category.id,
      name: { fr: 'Thé à la menthe' },
      description: { fr: 'Menthe fraîche.' },
      price: 12,
      ingredientIds: [ingredient.id],
    },
    token
  );
  assert.equal(dishResponse.status, 201);
  const dish = (await dishResponse.json()) as Dish;
  assert.deepEqual(
    dish.ingredients.map((item) => item.id),
    [ingredient.id]
  );

  const menu = (await (await get(`${base}/menu`)).json()) as Menu;
  assert.deepEqual(
    menu.categories.map((item) => item.name.fr),
    ['Entrées', 'Plats', 'Boissons', 'Desserts', 'Spécialités']
  );
  assert.deepEqual(
    menu.dishes.map((item) => item.id),
    [dish.id]
  );

  // Le catalogue d'ingrédients n'est pas public : réservé au personnel.
  assert.equal((await get(`${base}/ingredients`)).status, 401);
  const catalog = (await (await get(`${base}/ingredients`, { headers: { authorization: `Bearer ${token}` } })).json()) as Ingredient[];
  assert.deepEqual(
    catalog.map((item) => item.id),
    [ingredient.id]
  );
});

test('la photo d’un plat envoyée en data URL est stockée en fichier et servie', async () => {
  const owned = await ownedRestaurant(menuId());
  const token = await login(owned.managerEmail, 'mot-de-passe-1234');
  const base = `/api/restaurants/${owned.id}`;

  const category = (await (
    await postJson(`${base}/categories`, { name: { fr: 'Spécialités' } }, token)
  ).json()) as Category;

  const dishResponse = await postJson(
    `${base}/dishes`,
    {
      categoryId: category.id,
      name: { fr: 'Pastilla' },
      description: { fr: '' },
      price: 70,
      photoUrl: TINY_PNG,
    },
    token
  );
  assert.equal(dishResponse.status, 201);
  const dish = (await dishResponse.json()) as Dish;

  // Comme le logo : data URL → fichier content-addressed + URL courte, servie par l'API.
  assert.match(dish.photoUrl ?? '', /^\/api\/uploads\/dishes\/[0-9a-f]{16}\.png$/);
  const image = await get(dish.photoUrl ?? '');
  assert.equal(image.status, 200, 'la photo est servie par l’API');
  const bytes = Buffer.from(await image.arrayBuffer());
  assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG', 'signature PNG intacte');

  // Retirer la photo (photoUrl: null) efface le champ.
  const clearedResponse = await fetch(`${baseUrl}${base}/dishes/${dish.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ photoUrl: null }),
  });
  assert.equal(clearedResponse.status, 200);
  const cleared = (await clearedResponse.json()) as Dish;
  assert.equal(cleared.photoUrl, undefined);

  // Une photo non compressée est refusée en 413 photo_too_large.
  const oversized = `data:image/png;base64,${'A'.repeat(300_000)}`;
  const refused = await postJson(
    `${base}/dishes`,
    {
      categoryId: category.id,
      name: { fr: 'Photo lourde' },
      description: { fr: '' },
      price: 10,
      photoUrl: oversized,
    },
    token
  );
  assert.equal(refused.status, 413);
  assert.equal(((await refused.json()) as { code?: string }).code, 'photo_too_large');
});

test('un serveur (non gérant) ne peut pas modifier le menu (403)', async () => {
  const suffix = menuId();
  const owned = await ownedRestaurant(suffix);
  const adminToken = await login();

  const serverEmail = `serveur-${suffix}@test.local`;
  const created = await postJson(
    `/api/admin/restaurants/${owned.id}/users`,
    { name: 'Serveur Test', email: serverEmail, password: 'mot-de-passe-1234', role: 'server' },
    adminToken
  );
  assert.ok(created.ok, `création du serveur refusée (${created.status})`);
  const serverToken = await login(serverEmail, 'mot-de-passe-1234');

  const response = await postJson(
    `/api/restaurants/${owned.id}/categories`,
    { name: { fr: 'Interdit' } },
    serverToken
  );
  assert.equal(response.status, 403);
});

test('la cuisine lit les alertes mais ne peut pas les traiter (403)', async () => {
  const adminToken = await login();
  const suffix = Date.now();
  const kitchenEmail = `cuisine-${suffix}@test.local`;
  const created = await postJson(
    '/api/admin/restaurants/resto_1/users',
    { name: 'Cuisine Test', email: kitchenEmail, password: 'mot-de-passe-1234', role: 'kitchen' },
    adminToken
  );
  assert.ok(created.ok, `création du cuisinier refusée (${created.status})`);
  const kitchenToken = await login(kitchenEmail, 'mot-de-passe-1234');

  // Alerte client non traitée dans le restaurant de démo.
  const alertResponse = await postJson('/api/alerts', {
    restaurantId: 'resto_1',
    type: 'call_waiter',
    tableNumber: 1,
  });
  assert.ok(alertResponse.ok, `création de l’alerte refusée (${alertResponse.status})`);
  const alert = (await alertResponse.json()) as Alert;

  const list = await get('/api/restaurants/resto_1/alerts', {
    headers: { authorization: `Bearer ${kitchenToken}` },
  });
  assert.equal(list.status, 200, 'la cuisine peut lire les alertes');
  const alerts = (await list.json()) as Alert[];
  const mine = alerts.find((item) => item.id === alert.id);
  assert.ok(mine, 'l’alerte est visible par la cuisine');
  assert.equal(mine?.handled, false, 'elle est en attente');

  const refused = await postJson(`/api/alerts/${alert.id}/handle`, {}, kitchenToken);
  assert.equal(refused.status, 403, 'la cuisine ne peut pas traiter une alerte');

  // Un serveur, lui, peut la traiter.
  const serverEmail = `serveur-alertes-${suffix}@test.local`;
  const server = await postJson(
    '/api/admin/restaurants/resto_1/users',
    { name: 'Serveur Alertes', email: serverEmail, password: 'mot-de-passe-1234', role: 'server' },
    adminToken
  );
  assert.ok(server.ok, `création du serveur refusée (${server.status})`);
  const serverToken = await login(serverEmail, 'mot-de-passe-1234');
  const handled = await postJson(`/api/alerts/${alert.id}/handle`, {}, serverToken);
  assert.equal(handled.status, 201, 'un serveur traite l’alerte');
});

test('un gérant ne peut pas modifier le menu d’un autre restaurant (403)', async () => {
  const first = await ownedRestaurant(menuId());
  const second = await ownedRestaurant(menuId());
  const firstToken = await login(first.managerEmail, 'mot-de-passe-1234');

  const response = await postJson(
    `/api/restaurants/${second.id}/categories`,
    { name: { fr: 'Intrusion' } },
    firstToken
  );
  assert.equal(response.status, 403);
});

test('supprimer une catégorie non vide est refusé en 409, et l’ingrédient se retire du plat', async () => {
  const owned = await ownedRestaurant(menuId());
  const token = await login(owned.managerEmail, 'mot-de-passe-1234');
  const base = `/api/restaurants/${owned.id}`;

  const category = (await (
    await postJson(`${base}/categories`, { name: { fr: 'Plats' } }, token)
  ).json()) as Category;
  const ingredient = (await (
    await postJson(`${base}/ingredients`, { name: { fr: 'Ail' }, price: 0 }, token)
  ).json()) as Ingredient;
  const dish = (await (
    await postJson(
      `${base}/dishes`,
      {
        categoryId: category.id,
        name: { fr: 'Tajine' },
        description: { fr: '' },
        price: 80,
        ingredientIds: [ingredient.id],
      },
      token
    )
  ).json()) as Dish;

  const refused = await del(`${base}/categories/${category.id}`, token);
  assert.equal(refused.status, 409);

  const removed = await del(`${base}/ingredients/${ingredient.id}`, token);
  assert.equal(removed.status, 204);

  const menu = (await (await get(`${base}/menu`)).json()) as Menu;
  const reread = menu.dishes.find((item) => item.id === dish.id);
  assert.deepEqual(reread?.ingredients, [], 'l’ingrédient supprimé disparaît du plat');
});

// ---------------------------------------------------------------------------
// Temps réel du menu : client et personnel prévenus, autres restaurants isolés
// ---------------------------------------------------------------------------

test('un changement de menu est poussé au client et au personnel, pas aux autres restaurants', async () => {
  const owned = await ownedRestaurant(menuId());
  const token = await login(owned.managerEmail, 'mot-de-passe-1234');
  const base = `/api/restaurants/${owned.id}`;

  // Un invité (session de table) et un membre du personnel du restaurant.
  const sessionResponse = await postJson(`${base}/sessions`, {});
  assert.equal(sessionResponse.status, 201);
  const session = (await sessionResponse.json()) as Session;
  const guestChannel = await openChannel({ sessionId: session.id });
  const staffChannel = await openChannel({ token });

  // Un gérant d'un autre restaurant : ne doit rien recevoir de ce menu.
  const other = await ownedRestaurant(menuId());
  const otherToken = await login(other.managerEmail, 'mot-de-passe-1234');
  const otherChannel = await openChannel({ token: otherToken });

  try {
    const categoryResponse = await postJson(
      `${base}/categories`,
      { name: { fr: 'Spécialités' } },
      token
    );
    assert.equal(categoryResponse.status, 201);

    const guestEvent = await waitForEvent(guestChannel, (event) => event.type === 'menu_updated');
    assert.equal(guestEvent.type, 'menu_updated');
    if (guestEvent.type === 'menu_updated') {
      assert.equal(guestEvent.restaurantId, owned.id, 'l’événement porte le restaurant du menu');
    }

    const staffEvent = await waitForEvent(staffChannel, (event) => event.type === 'menu_updated');
    assert.equal(staffEvent.type, 'menu_updated');

    // Chaque écriture du menu émet : création d'un plat → nouvel événement.
    const category = (await categoryResponse.json()) as Category;
    const dishResponse = await postJson(
      `${base}/dishes`,
      {
        categoryId: category.id,
        name: { fr: 'Pastilla' },
        description: { fr: '' },
        price: 70,
      },
      token
    );
    assert.equal(dishResponse.status, 201);

    // Deuxième menu_updated attendu (après celui de la catégorie).
    const deadline = Date.now() + 3000;
    const menuEvents = () => guestChannel.events.filter((event) => event.type === 'menu_updated');
    while (Date.now() < deadline && menuEvents().length < 2) await delay(25);
    assert.equal(menuEvents().length, 2, 'créer un plat a poussé un nouvel événement');

    await delay(400);
    assert.equal(
      otherChannel.events.filter((event) => event.type === 'menu_updated').length,
      0,
      'le menu d’un restaurant ne fuit pas vers un autre'
    );
  } finally {
    guestChannel.close();
    staffChannel.close();
    otherChannel.close();
  }
});
