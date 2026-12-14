import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthCore } from '../src/core/auth.ts';
import { ApiError } from '../src/core/errors.ts';
import { createMemoryStore } from '../src/core/store.ts';
import { createDemoStoreInput } from '../src/seed.ts';

const PASSWORD = 'Strong-password-123';

test('bootstrap admin login stores no plaintext password and logout revokes the session', async () => {
  const store = createMemoryStore(createDemoStoreInput());
  const auth = new AuthCore(store);

  await auth.ensureBootstrapAdmin('  admin@example.test ', PASSWORD);
  const session = await auth.login({ email: 'ADMIN@example.test', password: PASSWORD });

  assert.equal(session.user.role, 'platform_admin');
  assert.equal(session.user.email, 'admin@example.test');
  assert.equal('passwordHash' in session.user, false);
  assert.equal((await auth.authenticate(session.accessToken))?.id, session.user.id);

  const storedSession = store.authSessions.find((item) => item.userId === session.user.id);
  assert.ok(storedSession);
  storedSession.expiresAt = new Date(Date.now() - 1_000).toISOString();
  assert.equal(await auth.authenticate(session.accessToken), undefined);

  const activeSession = await auth.login({ email: 'admin@example.test', password: PASSWORD });
  await auth.logout(activeSession.accessToken);
  assert.equal(await auth.authenticate(activeSession.accessToken), undefined);
  await assert.rejects(
    auth.login({ email: 'admin@example.test', password: 'incorrect-password' }),
    (error: unknown) => error instanceof ApiError && error.status === 401
  );
});

test('restaurant creation provisions a manager and archived tenants cannot authenticate', async () => {
  const store = createMemoryStore(createDemoStoreInput());
  const auth = new AuthCore(store);
  await auth.ensureBootstrapAdmin('admin@example.test', PASSWORD);

  const created = await auth.createRestaurant({
    name: 'Le Jardin',
    slug: 'le-jardin',
    currency: 'MAD',
    address: 'Casablanca',
    logoUrl: 'https://example.test/logo.png',
    settings: { alertDelaySeconds: 120, cancellationRules: 'Rules' },
    manager: { name: 'Manager', email: 'manager@example.test', password: PASSWORD },
  });
  const session = await auth.login({ email: 'manager@example.test', password: PASSWORD });
  const updatedRestaurant = await auth.updateRestaurant(created.restaurant.id, {
    name: 'Le Jardin rénové',
    address: null,
    logoUrl: null,
  });
  assert.equal(updatedRestaurant.name, 'Le Jardin rénové');
  assert.equal(updatedRestaurant.address, undefined);
  assert.equal(updatedRestaurant.logoUrl, undefined);
  const persistedSession = {
    id: 'existing-session',
    restaurantId: created.restaurant.id,
    guests: [{ id: 'guest-1', name: 'Guest' }],
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  store.sessions.push(persistedSession);
  const persistedOrder = {
    id: 'existing-order',
    number: 1,
    restaurantId: created.restaurant.id,
    status: 'served' as const,
    lines: [],
    total: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [],
  };
  store.orders.push(persistedOrder);

  await auth.setRestaurantArchived(created.restaurant.id, true);
  assert.equal(await auth.authenticate(session.accessToken), undefined);
  assert.equal(store.sessions[0], persistedSession);
  assert.equal(store.orders[0], persistedOrder);

  const restored = await auth.setRestaurantArchived(created.restaurant.id, false);
  assert.equal(restored.archivedAt, undefined);
  assert.equal(await auth.authenticate(session.accessToken), undefined);
  assert.equal((await auth.login({ email: 'manager@example.test', password: PASSWORD })).user.id, created.manager.id);
});

test('manager account password changes revoke existing sessions and tenant checks reject cross-restaurant access', async () => {
  const store = createMemoryStore(createDemoStoreInput());
  const auth = new AuthCore(store);
  const restaurantId = store.restaurant.id;
  const account = await auth.createStaffUser(restaurantId, {
    name: 'Serveur',
    email: 'server@example.test',
    password: PASSWORD,
    role: 'server',
  });
  const session = await auth.login({ email: 'server@example.test', password: PASSWORD });
  await auth.updateStaffUser(restaurantId, account.id, { password: 'Another-strong-pass-12' });

  assert.equal(await auth.authenticate(session.accessToken), undefined);
  await assert.rejects(
    auth.login({ email: 'server@example.test', password: PASSWORD }),
    (error: unknown) => error instanceof ApiError && error.status === 401
  );
  assert.equal(
    (await auth.login({ email: 'server@example.test', password: 'Another-strong-pass-12' })).user.id,
    account.id
  );

  assert.throws(
    () => auth.assertRestaurantAccess(session.user, 'another-restaurant'),
    (error: unknown) => error instanceof ApiError && error.status === 403
  );
});

test('creating a restaurant provisions the four base menu categories (and only them)', async () => {
  const store = createMemoryStore(createDemoStoreInput());
  const auth = new AuthCore(store);
  await auth.ensureBootstrapAdmin('admin@example.test', PASSWORD);

  const created = await auth.createRestaurant({
    name: 'Le Jardin',
    slug: 'le-jardin',
    currency: 'MAD',
    settings: { alertDelaySeconds: 120, cancellationRules: 'Rules' },
    manager: { name: 'Manager', email: 'manager@example.test', password: PASSWORD },
  });

  const { categories, dishes } = await store.getMenuData(created.restaurant.id);
  assert.deepEqual(
    categories.map((category) => category.name.fr),
    ['Entrées', 'Plats', 'Boissons', 'Desserts'],
    'les 4 catégories de base, dans l’ordre'
  );
  assert.deepEqual(
    categories.map((category) => category.position),
    [1, 2, 3, 4]
  );
  assert.ok(categories.every((category) => category.restaurantId === created.restaurant.id));
  assert.equal(new Set(categories.map((category) => category.id)).size, 4, 'ids uniques');
  assert.equal(dishes.length, 0, 'un restaurant neuf n’a pas de plat');

  // Le menu de démo n'est pas touché par la création d'un autre restaurant.
  const demo = await store.getMenuData('resto_1');
  assert.equal(demo.categories.length, 4);
  assert.equal(demo.dishes.length, 3);
});
