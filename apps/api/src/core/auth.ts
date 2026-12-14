import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type {
  AuthSession,
  CreateRestaurantPayload,
  CreateStaffUserPayload,
  LoginPayload,
  Restaurant,
  Subscription,
  UpdateRestaurantPayload,
  UpdateStaffUserPayload,
  User,
} from '@resto-qr/types';
import { badRequest, conflict, forbidden, notFound, unauthorized } from './errors.ts';
import { assertLogoPayload } from './logo.ts';
import { seedBaseCategories } from './menu.ts';
import { newId } from './ids.ts';
import {
  StoreConflictError,
  type RestaurantUpdate,
  type Store,
  type StoredUser,
} from './store.ts';

const scrypt = promisify(scryptCallback);
const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 12;

function publicUser(user: StoredUser): User {
  return {
    id: user.id,
    email: user.email,
    restaurantId: user.restaurantId,
    role: user.role,
    name: user.name,
    active: user.active,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateCredentials(name: string, email: string, password: string): void {
  if (!name.trim()) throw badRequest('Le nom est obligatoire');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw badRequest('Adresse e-mail invalide');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères`);
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('base64url');
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString('base64url')}`;
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, key, extra] = encoded.split('$');
  if (algorithm !== 'scrypt' || !salt || !key || extra !== undefined) return false;
  const expected = Buffer.from(key, 'base64url');
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class AuthCore {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  listRestaurants(includeArchived = false): Promise<Restaurant[]> {
    return this.store.listRestaurants(includeArchived);
  }

  async listStaffUsers(restaurantId: string): Promise<User[]> {
    if (!(await this.store.listRestaurants(true)).some((item) => item.id === restaurantId)) {
      throw notFound('Restaurant introuvable');
    }
    return this.store.listUsers(restaurantId);
  }

  listSubscriptions(): Promise<Subscription[]> {
    return this.store.listSubscriptions();
  }

  async ensureBootstrapAdmin(email: string, password: string): Promise<void> {
    const normalizedEmail = normalizeEmail(email);
    validateCredentials('Platform admin', normalizedEmail, password);
    const current = await this.store.findUserByEmail(normalizedEmail);
    if (current) {
      if (current.role !== 'platform_admin' || !current.active) {
        throw conflict('PLATFORM_ADMIN_EMAIL correspond à un compte non administrateur ou désactivé');
      }
      if (!current.passwordHash) {
        await this.store.updateUser(current.id, { passwordHash: await hashPassword(password) });
      }
      return;
    }

    await this.store.createUser(
      {
        id: newId('user'),
        email: normalizedEmail,
        role: 'platform_admin',
        name: 'Platform admin',
        active: true,
      },
      await hashPassword(password)
    );
  }

  async login(payload: LoginPayload): Promise<AuthSession> {
    if (
      !payload ||
      typeof payload.email !== 'string' ||
      typeof payload.password !== 'string'
    ) {
      throw unauthorized();
    }
    const email = normalizeEmail(payload.email);
    const user = await this.store.findUserByEmail(email);
    const valid =
      user?.active &&
      user.passwordHash &&
      user.role !== 'client' &&
      (await verifyPassword(payload.password, user.passwordHash));
    if (!valid || !user) throw unauthorized();

    if (user.role !== 'platform_admin') {
      if (!user.restaurantId || !(await this.store.getRestaurant(user.restaurantId))) {
        throw unauthorized();
      }
    }

    const accessToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS).toISOString();
    await this.store.createAuthSession({
      id: randomUUID(),
      userId: user.id,
      restaurantId: user.restaurantId,
      tokenHash: hashToken(accessToken),
      expiresAt,
    });

    return { accessToken, expiresAt, user: publicUser(user) };
  }

  async authenticate(accessToken: string | undefined): Promise<User | undefined> {
    if (!accessToken) return undefined;
    const session = await this.store.findAuthSessionByTokenHash(hashToken(accessToken));
    const expiresAt = session ? Date.parse(session.expiresAt) : Number.NaN;
    if (
      !session ||
      session.revokedAt ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() ||
      !session.user.active ||
      session.user.role === 'client' ||
      session.restaurantArchived
    ) {
      return undefined;
    }
    return publicUser(session.user);
  }

  async logout(accessToken: string): Promise<void> {
    await this.store.revokeAuthSession(hashToken(accessToken), new Date().toISOString());
  }

  async createRestaurant(payload: CreateRestaurantPayload): Promise<{
    restaurant: Restaurant;
    manager: User;
  }> {
    if (
      !payload ||
      typeof payload.name !== 'string' ||
      typeof payload.slug !== 'string' ||
      !payload.manager ||
      typeof payload.manager.name !== 'string' ||
      typeof payload.manager.email !== 'string' ||
      typeof payload.manager.password !== 'string' ||
      !payload.settings ||
      typeof payload.settings.cancellationRules !== 'string' ||
      !Number.isInteger(payload.settings.alertDelaySeconds) ||
      payload.settings.alertDelaySeconds < 0 ||
      !new Set(['MAD', 'EUR', 'USD']).has(String(payload.currency))
    ) {
      throw badRequest('Informations du restaurant invalides');
    }
    const managerEmail = normalizeEmail(payload.manager.email);
    validateCredentials(payload.manager.name, managerEmail, payload.manager.password);
    if (!payload.name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) {
      throw badRequest('Le nom et le slug du restaurant sont invalides');
    }
    if (await this.store.findUserByEmail(managerEmail)) {
      throw conflict('Cette adresse e-mail est déjà utilisée');
    }
    if ((await this.store.listRestaurants(true)).some((item) => item.slug === payload.slug)) {
      throw conflict('Ce slug est déjà utilisé');
    }

    // Le client recompresse le logo ; le serveur refuse tout de même un envoi brut.
    assertLogoPayload(payload.logoUrl);

    const restaurant: Restaurant = {
      id: newId('restaurant'),
      name: payload.name.trim(),
      slug: payload.slug,
      currency: payload.currency,
      logoUrl: payload.logoUrl?.trim() || undefined,
      address: payload.address?.trim() || undefined,
      settings: payload.settings,
    };
    const manager: User = {
      id: newId('user'),
      restaurantId: restaurant.id,
      email: managerEmail,
      role: 'manager',
      name: payload.manager.name.trim(),
      active: true,
    };
    try {
      await this.store.createRestaurant(restaurant, manager, await hashPassword(payload.manager.password));
    } catch (error) {
      if (error instanceof StoreConflictError) throw conflict('Le slug ou l’adresse e-mail est déjà utilisé');
      throw error;
    }
    // Tout menu neuf démarre avec les 4 catégories de base (entrées, plats, boissons,
    // desserts) : sans elles, le gérant n'a rien à quoi rattacher ses plats et le client
    // n'affiche aucun filtre sous la barre de recherche.
    await seedBaseCategories(this.store, restaurant.id);
    return { restaurant, manager };
  }

  async updateRestaurant(
    restaurantId: string,
    payload: UpdateRestaurantPayload
  ): Promise<Restaurant> {
    if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
      throw badRequest('Aucune modification fournie');
    }
    if (
      (payload.name !== undefined && typeof payload.name !== 'string') ||
      (payload.slug !== undefined && typeof payload.slug !== 'string') ||
      (payload.logoUrl !== undefined && payload.logoUrl !== null && typeof payload.logoUrl !== 'string') ||
      (payload.address !== undefined && payload.address !== null && typeof payload.address !== 'string') ||
      (payload.settings !== undefined &&
        (!payload.settings ||
          typeof payload.settings.cancellationRules !== 'string' ||
          !Number.isInteger(payload.settings.alertDelaySeconds) ||
          payload.settings.alertDelaySeconds < 0)) ||
      (payload.currency !== undefined &&
        !new Set(['MAD', 'EUR', 'USD']).has(String(payload.currency)))
    ) {
      throw badRequest('Modifications du restaurant invalides');
    }
    if (payload.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) {
      throw badRequest('Le slug du restaurant est invalide');
    }
    if (payload.name !== undefined && !payload.name.trim()) {
      throw badRequest('Le nom du restaurant est obligatoire');
    }
    if (
      payload.slug &&
      (await this.store.listRestaurants(true)).some(
        (restaurant) => restaurant.id !== restaurantId && restaurant.slug === payload.slug
      )
    ) {
      throw conflict('Ce slug est déjà utilisé');
    }
    if (typeof payload.logoUrl === 'string') assertLogoPayload(payload.logoUrl);

    const updates: RestaurantUpdate = {
      ...payload,
      name: payload.name?.trim(),
      logoUrl:
        payload.logoUrl === undefined ? undefined : payload.logoUrl?.trim() || null,
      address:
        payload.address === undefined ? undefined : payload.address?.trim() || null,
    };
    try {
      const updated = await this.store.updateRestaurant(restaurantId, updates);
      if (!updated) throw notFound('Restaurant introuvable');
      return updated;
    } catch (error) {
      if (error instanceof StoreConflictError) throw conflict('Ce slug est déjà utilisé');
      throw error;
    }
  }

  async setRestaurantArchived(restaurantId: string, archived: boolean): Promise<Restaurant> {
    const restaurant = (await this.store.listRestaurants(true)).find(
      (candidate) => candidate.id === restaurantId
    );
    if (!restaurant) throw notFound('Restaurant introuvable');
    const archivedAt = archived ? restaurant.archivedAt ?? new Date().toISOString() : undefined;
    if (!(await this.store.setRestaurantArchived(restaurantId, archivedAt))) {
      throw notFound('Restaurant introuvable');
    }
    return { ...restaurant, archivedAt };
  }

  async createStaffUser(
    restaurantId: string,
    payload: CreateStaffUserPayload
  ): Promise<User> {
    if (
      !payload ||
      typeof payload.name !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.password !== 'string'
    ) {
      throw badRequest('Informations de compte invalides');
    }
    const restaurant = await this.store.getRestaurant(restaurantId);
    if (!restaurant) throw notFound('Restaurant introuvable');
    const email = normalizeEmail(payload.email);
    validateCredentials(payload.name, email, payload.password);
    if (!new Set(['manager', 'server', 'kitchen']).has(String(payload.role))) {
      throw badRequest('Rôle de compte invalide');
    }
    if (await this.store.findUserByEmail(email)) {
      throw conflict('Cette adresse e-mail est déjà utilisée');
    }
    try {
      return await this.store.createUser(
        {
          id: newId('user'),
          restaurantId,
          email,
          role: payload.role,
          name: payload.name.trim(),
          active: true,
        },
        await hashPassword(payload.password)
      );
    } catch (error) {
      if (error instanceof StoreConflictError) throw conflict('Cette adresse e-mail est déjà utilisée');
      throw error;
    }
  }

  async updateStaffUser(
    restaurantId: string,
    userId: string,
    payload: UpdateStaffUserPayload
  ): Promise<User> {
    if (!payload || typeof payload !== 'object') throw badRequest('Modifications invalides');
    if (
      (payload.name !== undefined && typeof payload.name !== 'string') ||
      (payload.email !== undefined && typeof payload.email !== 'string') ||
      (payload.password !== undefined && typeof payload.password !== 'string') ||
      (payload.active !== undefined && typeof payload.active !== 'boolean')
    ) {
      throw badRequest('Modifications du compte invalides');
    }
    const user = await this.store.findUserById(userId);
    if (!user || user.restaurantId !== restaurantId || user.role === 'platform_admin') {
      throw notFound('Compte introuvable');
    }
    const updates: Parameters<Store['updateUser']>[1] = {};
    if (payload.name !== undefined) {
      if (!payload.name.trim()) throw badRequest('Le nom est obligatoire');
      updates.name = payload.name.trim();
    }
    if (payload.email !== undefined) {
      const email = normalizeEmail(payload.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Adresse e-mail invalide');
      const emailOwner = await this.store.findUserByEmail(email);
      if (emailOwner && emailOwner.id !== userId) throw conflict('Cette adresse e-mail est déjà utilisée');
      updates.email = email;
    }
    if (payload.password !== undefined) {
      if (payload.password.length < MIN_PASSWORD_LENGTH) {
        throw badRequest(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères`);
      }
      updates.passwordHash = await hashPassword(payload.password);
    }
    if (payload.active !== undefined) updates.active = payload.active;
    if (Object.keys(updates).length === 0) throw badRequest('Aucune modification fournie');

    try {
      const updated = await this.store.updateUser(userId, updates);
      if (!updated) throw notFound('Compte introuvable');
      return updated;
    } catch (error) {
      if (error instanceof StoreConflictError) throw conflict('Cette adresse e-mail est déjà utilisée');
      throw error;
    }
  }

  async assertManager(user: User): Promise<void> {
    if (user.role !== 'manager' && user.role !== 'platform_admin') {
      throw forbidden('Seul un gérant peut gérer les comptes du restaurant');
    }
  }

  assertRestaurantAccess(user: User, restaurantId: string): void {
    if (user.role !== 'platform_admin' && user.restaurantId !== restaurantId) {
      throw forbidden('Accès à un autre restaurant interdit');
    }
  }

  async assertSessionAccess(user: User, sessionId: string): Promise<void> {
    const session = await this.store.findSession(sessionId);
    if (!session) throw notFound('Session introuvable');
    this.assertRestaurantAccess(user, session.restaurantId);
  }

  async assertOrderAccess(user: User, orderId: string): Promise<void> {
    const order = await this.store.findOrder(orderId);
    if (!order) throw notFound('Commande introuvable');
    this.assertRestaurantAccess(user, order.restaurantId);
  }

  async assertAlertAccess(user: User, alertId: string): Promise<void> {
    const alert = await this.store.findAlert(alertId);
    if (!alert) throw notFound('Alerte introuvable');
    this.assertRestaurantAccess(user, alert.restaurantId);
  }
}
