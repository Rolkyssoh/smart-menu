/**
 * `PrismaStore` — implémentation PostgreSQL du port `Store`.
 *
 * Le cœur métier (`apps/api/src/core`) ne change pas : il reçoit ce store et
 * continue d'appeler `findOrder`, `saveOrder`, `nextOrderNumber`… C'est ici, et
 * seulement ici, que vivent le SQL, les `include` et les conversions de types.
 *
 * Deux conversions systématiques :
 *  - `Decimal(10,2)` → `number` (le contrat expose des nombres MAD, jamais des
 *    chaînes ni des Decimal) ;
 *  - colonnes `Json` → `LocalizedText` (le contrat garantit `fr`).
 *
 * ⚠️ Ce fichier est **typechecké** mais n'a pas encore été exécuté contre une base :
 * il faut `docker compose up -d` + `pnpm --filter @resto-qr/api run db:migrate` et
 * un test d'intégration sur une machine avec PostgreSQL (voir docs/HANDOFF.md).
 */
import { Prisma, PrismaClient } from '@prisma/client';
import type {
  Alert,
  Category,
  Device,
  Dish,
  Favorite,
  Ingredient,
  LocalizedText,
  Order,
  OrderLine,
  PaymentRequest,
  Restaurant,
  Session,
  Subscription,
  Table,
  TableStatus,
  User,
} from '@resto-qr/types';
import {
  StoreConflictError,
  type RestaurantUpdate,
  type Store,
  type StoredAuthSession,
  type StoredAuthSessionWithUser,
  type StoredUser,
} from '../core/store.ts';

// ---------------------------------------------------------------------------
// Conversions base → contrat
// ---------------------------------------------------------------------------

type DishRow = Prisma.DishGetPayload<{
  include: { ingredients: { include: { ingredient: true } } };
}>;
type OrderRow = Prisma.OrderGetPayload<{
  include: { lines: { include: { addedIngredients: true } }; history: true };
}>;
type SessionRow = Prisma.SessionGetPayload<{
  include: { guests: true; table: { select: { number: true } } };
}>;

const localized = (value: Prisma.JsonValue): LocalizedText => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as unknown as LocalizedText;
  }
  return { fr: String(value ?? '') };
};

/** `Decimal(10,2)` → nombre MAD (le contrat ne transporte que des nombres). */
const money = (value: Prisma.Decimal | number): number => Number(value);

const toRestaurant = (row: Prisma.RestaurantGetPayload<Record<string, never>>): Restaurant => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  currency: row.currency,
  logoUrl: row.logoUrl ?? undefined,
  address: row.address ?? undefined,
  archivedAt: row.archivedAt?.toISOString(),
  settings: {
    alertDelaySeconds: row.alertDelaySeconds,
    cancellationRules: row.cancellationRules,
  },
});

const toUser = (row: Prisma.UserGetPayload<Record<string, never>>): User => ({
  id: row.id,
  email: row.email ?? undefined,
  restaurantId: row.restaurantId ?? undefined,
  role: row.role,
  name: row.name,
  active: row.active,
});

const toStoredUser = (
  row: Prisma.UserGetPayload<Record<string, never>>
): StoredUser => ({
  ...toUser(row),
  passwordHash: row.passwordHash ?? undefined,
});

const toStoredAuthSession = (
  row: Prisma.AuthSessionGetPayload<{ include: { user: true; restaurant: true } }>
): StoredAuthSessionWithUser => ({
  id: row.id,
  userId: row.userId,
  restaurantId: row.restaurantId ?? undefined,
  tokenHash: row.tokenHash,
  expiresAt: row.expiresAt.toISOString(),
  revokedAt: row.revokedAt?.toISOString(),
  user: toStoredUser(row.user),
  restaurantArchived: Boolean(row.restaurant?.archivedAt),
});

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function rethrowWriteError(error: unknown): never {
  if (isUniqueConstraintError(error)) {
    throw new StoreConflictError('A restaurant slug or account email is already in use');
  }
  throw error;
}

const toIngredient = (row: Prisma.IngredientGetPayload<Record<string, never>>): Ingredient => ({
  id: row.id,
  name: localized(row.name),
  price: money(row.price),
  removable: row.removable,
  optional: row.optional,
  allergen: row.allergen ?? undefined,
  available: row.available,
});

const toDish = (row: DishRow): Dish => ({
  id: row.id,
  restaurantId: row.restaurantId,
  categoryId: row.categoryId,
  name: localized(row.name),
  description: localized(row.description),
  price: money(row.price),
  photoUrl: row.photoUrl ?? undefined,
  allergens: row.allergens,
  ingredients: row.ingredients.map((link) => toIngredient(link.ingredient)),
  available: row.available,
  rating: row.rating ?? undefined,
  reviewCount: row.reviewCount ?? undefined,
});

const toCategory = (row: Prisma.CategoryGetPayload<Record<string, never>>): Category => ({
  id: row.id,
  restaurantId: row.restaurantId,
  name: localized(row.name),
  position: row.position,
});

const toTable = (row: Prisma.TableGetPayload<Record<string, never>>): Table => ({
  id: row.id,
  restaurantId: row.restaurantId,
  number: row.number,
  qrCodeUrl: row.qrCodeUrl,
  status: row.status,
});

const toSession = (row: SessionRow): Session => ({
  id: row.id,
  restaurantId: row.restaurantId,
  tableId: row.tableId ?? undefined,
  // Le numéro de table n'est pas dupliqué en base : il vient de la table liée.
  tableNumber: row.table?.number,
  guests: row.guests.map((guest) => ({ id: guest.id, name: guest.name })),
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt.toISOString(),
  closedAt: row.closedAt?.toISOString(),
});

const toLine = (row: OrderRow['lines'][number]): OrderLine => ({
  id: row.id,
  dishId: row.dishId,
  dishName: row.dishName,
  quantity: row.quantity,
  removedIngredients: row.removedIngredients,
  addedIngredients: row.addedIngredients.map((added) => ({
    ingredientId: added.ingredientId,
    name: added.name,
    quantity: added.quantity,
    surcharge: money(added.surcharge),
  })),
  note: row.note ?? undefined,
  unitPrice: money(row.unitPrice),
  lineTotal: money(row.lineTotal),
  unavailable: row.unavailable || undefined,
});

const toOrder = (row: OrderRow): Order => ({
  id: row.id,
  number: row.number,
  restaurantId: row.restaurantId,
  tableId: row.tableId ?? undefined,
  tableNumber: row.tableNumber ?? undefined,
  sessionId: row.sessionId ?? undefined,
  deviceId: row.deviceId ?? undefined,
  guestId: row.guestId ?? undefined,
  status: row.status,
  validation: row.validation ?? undefined,
  lines: row.lines.map(toLine),
  total: money(row.total),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  history: row.history
    .map((change) => ({
      status: change.status,
      at: change.at.toISOString(),
      by: change.by ?? undefined,
      reason: change.reason ?? undefined,
    }))
    .sort((a, b) => a.at.localeCompare(b.at)),
});

const toAlert = (row: Prisma.AlertGetPayload<Record<string, never>>): Alert => ({
  id: row.id,
  restaurantId: row.restaurantId,
  type: row.type,
  tableNumber: row.tableNumber ?? undefined,
  orderNumber: row.orderNumber ?? undefined,
  guestId: row.guestId ?? undefined,
  mode: row.mode ?? undefined,
  createdAt: row.createdAt.toISOString(),
  handled: row.handled,
});

const toPaymentRequest = (
  row: Prisma.PaymentRequestGetPayload<Record<string, never>>
): PaymentRequest => ({
  id: row.id,
  orderId: row.orderId,
  tableNumber: row.tableNumber ?? undefined,
  guestId: row.guestId ?? undefined,
  mode: row.mode,
  scope: row.scope,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
});

const toDevice = (row: Prisma.DeviceGetPayload<Record<string, never>>): Device => ({
  id: row.id,
  type: row.type,
  platform: row.platform ?? undefined,
  userId: row.userId ?? undefined,
  createdAt: row.createdAt.toISOString(),
  lastSeenAt: row.lastSeenAt.toISOString(),
});

const toFavorite = (row: Prisma.FavoriteGetPayload<Record<string, never>>): Favorite => ({
  deviceId: row.deviceId,
  dishId: row.dishId,
  createdAt: row.createdAt.toISOString(),
});

const toSubscription = (
  row: Prisma.SubscriptionGetPayload<Record<string, never>>
): Subscription => ({
  id: row.id,
  restaurantId: row.restaurantId,
  plan: row.plan,
  status: row.status,
  startedAt: row.startedAt.toISOString(),
  renewsAt: row.renewsAt.toISOString(),
});

const ORDER_INCLUDE = {
  lines: { include: { addedIngredients: true } },
  history: true,
} as const;

// ---------------------------------------------------------------------------
// Implémentation
// ---------------------------------------------------------------------------

export class PrismaStore implements Store {
  constructor(private readonly prisma: PrismaClient) {}

  async listRestaurants(includeArchived = false): Promise<Restaurant[]> {
    const rows = await this.prisma.restaurant.findMany({
      where: includeArchived ? undefined : { archivedAt: null },
      orderBy: { name: 'asc' },
    });
    return rows.map(toRestaurant);
  }

  async createRestaurant(restaurant: Restaurant, manager: User, passwordHash: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.restaurant.create({
          data: {
            id: restaurant.id,
            name: restaurant.name,
            slug: restaurant.slug,
            currency: restaurant.currency,
            logoUrl: restaurant.logoUrl ?? null,
            address: restaurant.address ?? null,
            alertDelaySeconds: restaurant.settings.alertDelaySeconds,
            cancellationRules: restaurant.settings.cancellationRules,
          },
        });
        await transaction.user.create({
          data: {
            id: manager.id,
            restaurantId: restaurant.id,
            role: manager.role,
            name: manager.name,
            email: manager.email,
            passwordHash,
            active: manager.active,
          },
        });
      });
    } catch (error) {
      rethrowWriteError(error);
    }
  }

  async updateRestaurant(
    restaurantId: string,
    updates: RestaurantUpdate
  ): Promise<Restaurant | undefined> {
    const data: Prisma.RestaurantUpdateInput = {};
    if (updates.name !== undefined) data.name = updates.name;
    if (updates.slug !== undefined) data.slug = updates.slug;
    if (updates.currency !== undefined) data.currency = updates.currency;
    if (updates.logoUrl !== undefined) data.logoUrl = updates.logoUrl;
    if (updates.address !== undefined) data.address = updates.address;
    if (updates.settings !== undefined) {
      data.alertDelaySeconds = updates.settings.alertDelaySeconds;
      data.cancellationRules = updates.settings.cancellationRules;
    }
    try {
      const { count } = await this.prisma.restaurant.updateMany({
        where: { id: restaurantId },
        data,
      });
      if (!count) return undefined;
      const row = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
      return row ? toRestaurant(row) : undefined;
    } catch (error) {
      rethrowWriteError(error);
    }
  }

  async setRestaurantArchived(restaurantId: string, archivedAt?: string): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.restaurant.updateMany({
        where: { id: restaurantId },
        data: { archivedAt: archivedAt ? new Date(archivedAt) : null },
      });
      if (count && archivedAt) {
        await transaction.authSession.updateMany({
          where: { restaurantId, revokedAt: null },
          data: { revokedAt: new Date(archivedAt) },
        });
      }
      return count > 0;
    });
  }

  async listSubscriptions(): Promise<Subscription[]> {
    const rows = await this.prisma.subscription.findMany({ orderBy: { startedAt: 'desc' } });
    return rows.map(toSubscription);
  }

  async findUserByEmail(email: string): Promise<StoredUser | undefined> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row ? toStoredUser(row) : undefined;
  }

  async findUserById(userId: string): Promise<StoredUser | undefined> {
    const row = await this.prisma.user.findUnique({ where: { id: userId } });
    return row ? toStoredUser(row) : undefined;
  }

  async listUsers(restaurantId: string): Promise<User[]> {
    const rows = await this.prisma.user.findMany({
      where: { restaurantId },
      orderBy: { name: 'asc' },
    });
    return rows.map(toUser);
  }

  async createUser(user: User, passwordHash: string): Promise<User> {
    try {
      const row = await this.prisma.user.create({
        data: {
          id: user.id,
          restaurantId: user.restaurantId,
          role: user.role,
          name: user.name,
          email: user.email,
          passwordHash,
          active: user.active,
        },
      });
      return toUser(row);
    } catch (error) {
      rethrowWriteError(error);
    }
  }

  async updateUser(
    userId: string,
    updates: Partial<User> & { passwordHash?: string }
  ): Promise<User | undefined> {
    const data: Prisma.UserUpdateInput = {};
    if (updates.name !== undefined) data.name = updates.name;
    if (updates.email !== undefined) data.email = updates.email;
    if (updates.active !== undefined) data.active = updates.active;
    if (updates.passwordHash !== undefined) data.passwordHash = updates.passwordHash;
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const { count } = await transaction.user.updateMany({ where: { id: userId }, data });
        if (!count) return undefined;
        if (updates.active === false || updates.passwordHash !== undefined) {
          await transaction.authSession.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        const row = await transaction.user.findUnique({ where: { id: userId } });
        return row ? toUser(row) : undefined;
      });
    } catch (error) {
      rethrowWriteError(error);
    }
  }

  async createAuthSession(session: StoredAuthSession): Promise<void> {
    await this.prisma.authSession.create({
      data: {
        id: session.id,
        userId: session.userId,
        restaurantId: session.restaurantId,
        tokenHash: session.tokenHash,
        expiresAt: new Date(session.expiresAt),
        revokedAt: session.revokedAt ? new Date(session.revokedAt) : null,
      },
    });
  }

  async findAuthSessionByTokenHash(
    tokenHash: string
  ): Promise<StoredAuthSessionWithUser | undefined> {
    const row = await this.prisma.authSession.findUnique({
      where: { tokenHash },
      include: { user: true, restaurant: true },
    });
    return row ? toStoredAuthSession(row) : undefined;
  }

  async revokeAuthSession(tokenHash: string, revokedAt: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date(revokedAt) },
    });
  }

  async getRestaurant(restaurantId: string): Promise<Restaurant | undefined> {
    const row = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, archivedAt: null },
    });
    return row ? toRestaurant(row) : undefined;
  }

  async getMenuData(
    restaurantId: string
  ): Promise<{ categories: Category[]; dishes: Dish[] }> {
    const [categories, dishes] = await Promise.all([
      this.prisma.category.findMany({ where: { restaurantId } }),
      this.prisma.dish.findMany({
        where: { restaurantId },
        include: {
          ingredients: { include: { ingredient: true }, orderBy: { position: 'asc' } },
        },
      }),
    ]);

    return { categories: categories.map(toCategory), dishes: dishes.map(toDish) };
  }

  async setDishAvailability(dishId: string, available: boolean): Promise<boolean> {
    const { count } = await this.prisma.dish.updateMany({
      where: { id: dishId },
      data: { available },
    });
    return count > 0;
  }

  // --- menu : écriture (gérant) ---

  async createCategory(category: Category): Promise<Category> {
    const row = await this.prisma.category.create({
      data: {
        id: category.id,
        restaurantId: category.restaurantId,
        name: category.name as unknown as Prisma.InputJsonValue,
        position: category.position,
      },
    });
    return toCategory(row);
  }

  async updateCategory(
    categoryId: string,
    updates: { name?: LocalizedText; position?: number }
  ): Promise<Category | undefined> {
    const data: Prisma.CategoryUpdateManyMutationInput = {};
    if (updates.name !== undefined) data.name = updates.name as unknown as Prisma.InputJsonValue;
    if (updates.position !== undefined) data.position = updates.position;

    const { count } = await this.prisma.category.updateMany({ where: { id: categoryId }, data });
    if (!count) return undefined;
    const row = await this.prisma.category.findUnique({ where: { id: categoryId } });
    return row ? toCategory(row) : undefined;
  }

  async deleteCategory(categoryId: string): Promise<boolean> {
    const { count } = await this.prisma.category.deleteMany({ where: { id: categoryId } });
    return count > 0;
  }

  async createDish(dish: Dish): Promise<Dish> {
    const row = await this.prisma.dish.create({
      data: {
        id: dish.id,
        restaurantId: dish.restaurantId,
        categoryId: dish.categoryId,
        name: dish.name as unknown as Prisma.InputJsonValue,
        description: dish.description as unknown as Prisma.InputJsonValue,
        price: dish.price,
        photoUrl: dish.photoUrl ?? null,
        allergens: dish.allergens,
        available: dish.available,
        rating: dish.rating ?? null,
        reviewCount: dish.reviewCount ?? null,
        ingredients: {
          create: dish.ingredients.map((ingredient, position) => ({
            position,
            ingredient: { connect: { id: ingredient.id } },
          })),
        },
      },
      include: { ingredients: { include: { ingredient: true }, orderBy: { position: 'asc' } } },
    });
    return toDish(row);
  }

  async updateDish(dish: Dish): Promise<Dish | undefined> {
    return this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.dish.updateMany({
        where: { id: dish.id },
        data: {
          categoryId: dish.categoryId,
          name: dish.name as unknown as Prisma.InputJsonValue,
          description: dish.description as unknown as Prisma.InputJsonValue,
          price: dish.price,
          photoUrl: dish.photoUrl ?? null,
          allergens: dish.allergens,
          available: dish.available,
          rating: dish.rating ?? null,
          reviewCount: dish.reviewCount ?? null,
        },
      });
      if (!count) return undefined;

      // Les liens plat↔ingrédients sont remplacés en bloc (l'ordre fait foi).
      await transaction.dishIngredient.deleteMany({ where: { dishId: dish.id } });
      if (dish.ingredients.length > 0) {
        await transaction.dishIngredient.createMany({
          data: dish.ingredients.map((ingredient, position) => ({
            dishId: dish.id,
            ingredientId: ingredient.id,
            position,
          })),
        });
      }

      const row = await transaction.dish.findUnique({
        where: { id: dish.id },
        include: { ingredients: { include: { ingredient: true }, orderBy: { position: 'asc' } } },
      });
      return row ? toDish(row) : undefined;
    });
  }

  async deleteDish(dishId: string): Promise<boolean> {
    const { count } = await this.prisma.dish.deleteMany({ where: { id: dishId } });
    return count > 0;
  }

  async listIngredients(restaurantId: string): Promise<Ingredient[]> {
    const rows = await this.prisma.ingredient.findMany({ where: { restaurantId } });
    return rows.map(toIngredient);
  }

  async createIngredient(restaurantId: string, ingredient: Ingredient): Promise<Ingredient> {
    const row = await this.prisma.ingredient.create({
      data: {
        id: ingredient.id,
        restaurantId,
        name: ingredient.name as unknown as Prisma.InputJsonValue,
        price: ingredient.price,
        removable: ingredient.removable,
        optional: ingredient.optional,
        allergen: ingredient.allergen ?? null,
        available: ingredient.available,
      },
    });
    return toIngredient(row);
  }

  async updateIngredient(
    restaurantId: string,
    ingredient: Ingredient
  ): Promise<Ingredient | undefined> {
    const { count } = await this.prisma.ingredient.updateMany({
      where: { id: ingredient.id, restaurantId },
      data: {
        name: ingredient.name as unknown as Prisma.InputJsonValue,
        price: ingredient.price,
        removable: ingredient.removable,
        optional: ingredient.optional,
        allergen: ingredient.allergen ?? null,
        available: ingredient.available,
      },
    });
    if (!count) return undefined;
    const row = await this.prisma.ingredient.findUnique({ where: { id: ingredient.id } });
    return row ? toIngredient(row) : undefined;
  }

  async deleteIngredient(restaurantId: string, ingredientId: string): Promise<boolean> {
    const { count } = await this.prisma.ingredient.deleteMany({
      where: { id: ingredientId, restaurantId },
    });
    return count > 0;
  }

  async listTables(restaurantId: string): Promise<Table[]> {
    const rows = await this.prisma.table.findMany({
      where: { restaurantId },
      orderBy: { number: 'asc' },
    });
    return rows.map(toTable);
  }

  async findTable(tableId: string): Promise<Table | undefined> {
    const row = await this.prisma.table.findUnique({ where: { id: tableId } });
    return row ? toTable(row) : undefined;
  }

  async setTableStatus(tableId: string, status: TableStatus): Promise<void> {
    await this.prisma.table.updateMany({ where: { id: tableId }, data: { status } });
  }

  async createSession(session: Session): Promise<Session> {
    const row = await this.prisma.session.create({
      data: {
        id: session.id,
        restaurantId: session.restaurantId,
        tableId: session.tableId ?? null,
        createdAt: new Date(session.createdAt),
        expiresAt: new Date(session.expiresAt),
        closedAt: session.closedAt ? new Date(session.closedAt) : null,
        guests: {
          create: session.guests.map((guest) => ({ id: guest.id, name: guest.name })),
        },
      },
      include: { guests: true, table: { select: { number: true } } },
    });
    return toSession(row);
  }

  async findSession(sessionId: string): Promise<Session | undefined> {
    const row = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { guests: true, table: { select: { number: true } } },
    });
    return row ? toSession(row) : undefined;
  }

  /** Seuls `closedAt` et l'expiration évoluent après création. */
  async saveSession(session: Session): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: session.id },
      data: {
        closedAt: session.closedAt ? new Date(session.closedAt) : null,
        expiresAt: new Date(session.expiresAt),
      },
    });
  }

  async addGuest(sessionId: string, guest: Session['guests'][number]): Promise<void> {
    await this.prisma.guest.create({
      data: { id: guest.id, sessionId, name: guest.name },
    });
  }

  async removeGuest(sessionId: string, guestId: string): Promise<void> {
    await this.prisma.guest.deleteMany({ where: { id: guestId, sessionId } });
  }

  /**
   * Numéro suivant, **par restaurant**. La contrainte `@@unique([restaurantId,
   * number])` protège contre deux créations simultanées : la seconde échoue et le
   * serveur doit réessayer (voir `ORDER_RETRY` dans le README serveur).
   */
  async nextOrderNumber(restaurantId: string): Promise<number> {
    const last = await this.prisma.order.findFirst({
      where: { restaurantId },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    return (last?.number ?? 0) + 1;
  }

  async createOrder(order: Order): Promise<Order> {
    const row = await this.prisma.order.create({
      data: {
        id: order.id,
        number: order.number,
        restaurantId: order.restaurantId,
        sessionId: order.sessionId ?? null,
        guestId: order.guestId ?? null,
        tableId: order.tableId ?? null,
        tableNumber: order.tableNumber ?? null,
        deviceId: order.deviceId ?? null,
        status: order.status,
        validation: order.validation ?? null,
        total: new Prisma.Decimal(order.total),
        createdAt: new Date(order.createdAt),
        lines: {
          create: order.lines.map((line) => ({
            id: line.id,
            dishId: line.dishId,
            dishName: line.dishName,
            quantity: line.quantity,
            removedIngredients: [...line.removedIngredients],
            note: line.note ?? null,
            unitPrice: new Prisma.Decimal(line.unitPrice),
            lineTotal: new Prisma.Decimal(line.lineTotal),
            unavailable: line.unavailable ?? false,
            addedIngredients: {
              create: line.addedIngredients.map((added) => ({
                ingredientId: added.ingredientId,
                name: added.name,
                quantity: added.quantity,
                surcharge: new Prisma.Decimal(added.surcharge),
              })),
            },
          })),
        },
        history: {
          create: order.history.map((change) => ({
            status: change.status,
            at: new Date(change.at),
            by: change.by ?? null,
            reason: change.reason ?? null,
          })),
        },
      },
      include: ORDER_INCLUDE,
    });
    return toOrder(row);
  }

  async findOrder(orderId: string): Promise<Order | undefined> {
    const row = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });
    return row ? toOrder(row) : undefined;
  }

  /**
   * Persiste l'état d'une commande modifiée en mémoire par le cœur.
   *
   * Les lignes sont **mises à jour** (jamais supprimées/recréées) : leur `id` est
   * exposé au client (ligne indisponible). L'historique, lui, n'expose aucun
   * identifiant dans le contrat : il est remplacé à l'identique.
   */
  async saveOrder(order: Order): Promise<void> {
    const lineIds = order.lines.map((line) => line.id);

    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: order.id },
        data: {
          status: order.status,
          validation: order.validation ?? null,
          total: new Prisma.Decimal(order.total),
        },
      }),
      this.prisma.orderLine.deleteMany({
        where: { orderId: order.id, id: { notIn: lineIds } },
      }),
      ...order.lines.map((line) =>
        this.prisma.orderLine.update({
          where: { id: line.id },
          data: { unavailable: line.unavailable ?? false },
        })
      ),
      this.prisma.orderStatusChange.deleteMany({ where: { orderId: order.id } }),
      this.prisma.orderStatusChange.createMany({
        data: order.history.map((change) => ({
          orderId: order.id,
          status: change.status,
          at: new Date(change.at),
          by: change.by ?? null,
          reason: change.reason ?? null,
        })),
      }),
    ]);
  }

  async countOrdersBySession(sessionId: string): Promise<number> {
    return this.prisma.order.count({ where: { sessionId } });
  }

  async listOrdersBySession(sessionId: string): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: { sessionId },
      include: ORDER_INCLUDE,
      orderBy: { number: 'asc' },
    });
    return rows.map(toOrder);
  }

  async listOrdersByRestaurant(restaurantId: string): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: { restaurantId },
      include: ORDER_INCLUDE,
      orderBy: { number: 'desc' },
    });
    return rows.map(toOrder);
  }

  async createAlert(alert: Alert): Promise<Alert> {
    const row = await this.prisma.alert.create({
      data: {
        id: alert.id,
        restaurantId: alert.restaurantId,
        type: alert.type,
        tableNumber: alert.tableNumber ?? null,
        orderNumber: alert.orderNumber ?? null,
        guestId: alert.guestId ?? null,
        mode: alert.mode ?? null,
        createdAt: new Date(alert.createdAt),
        handled: alert.handled,
      },
    });
    return toAlert(row);
  }

  async listAlerts(restaurantId: string): Promise<Alert[]> {
    const rows = await this.prisma.alert.findMany({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toAlert);
  }

  async findAlert(alertId: string): Promise<Alert | undefined> {
    const row = await this.prisma.alert.findUnique({ where: { id: alertId } });
    return row ? toAlert(row) : undefined;
  }

  async markAlertHandled(alertId: string): Promise<void> {
    await this.prisma.alert.updateMany({ where: { id: alertId }, data: { handled: true } });
  }

  async saveDevice(device: Device): Promise<Device> {
    const row = await this.prisma.device.upsert({
      where: { id: device.id },
      create: {
        id: device.id,
        type: device.type,
        platform: device.platform ?? null,
        userId: device.userId ?? null,
        createdAt: new Date(device.createdAt),
        lastSeenAt: new Date(device.lastSeenAt),
      },
      update: {
        type: device.type,
        platform: device.platform ?? null,
        lastSeenAt: new Date(device.lastSeenAt),
      },
    });
    return toDevice(row);
  }

  async findDevice(deviceId: string): Promise<Device | undefined> {
    const row = await this.prisma.device.findUnique({ where: { id: deviceId } });
    return row ? toDevice(row) : undefined;
  }

  async listFavorites(deviceId: string): Promise<Favorite[]> {
    const rows = await this.prisma.favorite.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toFavorite);
  }

  async addFavorite(favorite: Favorite): Promise<Favorite> {
    const row = await this.prisma.favorite.upsert({
      where: { deviceId_dishId: { deviceId: favorite.deviceId, dishId: favorite.dishId } },
      create: {
        deviceId: favorite.deviceId,
        dishId: favorite.dishId,
        createdAt: new Date(favorite.createdAt),
      },
      update: {},
    });
    return toFavorite(row);
  }

  async removeFavorite(deviceId: string, dishId: string): Promise<void> {
    await this.prisma.favorite.deleteMany({ where: { deviceId, dishId } });
  }

  async listOrdersByDevice(deviceId: string): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: { deviceId },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toOrder);
  }

  async createPaymentRequest(request: PaymentRequest): Promise<PaymentRequest> {
    const row = await this.prisma.paymentRequest.create({
      data: {
        id: request.id,
        orderId: request.orderId,
        tableNumber: request.tableNumber ?? null,
        guestId: request.guestId ?? null,
        mode: request.mode,
        scope: request.scope,
        status: request.status,
        createdAt: new Date(request.createdAt),
      },
    });
    return toPaymentRequest(row);
  }
}
