/**
 * Menu — lecture du catalogue du restaurant, disponibilité et CRUD (gérant).
 *
 * Les règles de saisie (nom obligatoire, prix positif, catégorie et ingrédients du
 * restaurant, suppression protégée) vivent ici pour être partagées par toutes les
 * implémentations du store ; le HTTP ne fait que traduire.
 */
import type {
  Allergen,
  Category,
  CategoryWritePayload,
  Dish,
  DishWritePayload,
  Ingredient,
  IngredientWritePayload,
  LocalizedText,
  Menu,
  Restaurant,
  RestaurantProfile,
  Table,
  UpdateCategoryPayload,
  UpdateDishPayload,
  UpdateIngredientPayload,
} from '@resto-qr/types';
import { BASE_CATEGORIES, isAllergen, round2 } from '@resto-qr/domain';
import { badRequest, conflict, notFound } from './errors.ts';
import { newId } from './ids.ts';
import type { Store } from './store.ts';

/**
 * Garde-fou multi-tenant : aucune route ne doit sortir des données d'un autre
 * restaurant. Toute opération de lecture/écriture le vérifie en premier.
 *
 * L'identifiant accepté est l'**id** (usage interne, ancien format `?resto=<id>`) ou le
 * **slug** (identifiant public, URL `/r/<slug>`). On ne cherche le slug que si l'id n'a
 * rien donné : les appels internes (personnel, sessions) restent une simple lecture par id.
 */
export async function requireRestaurant(store: Store, restaurantRef: string): Promise<Restaurant> {
  const byId = await store.getRestaurant(restaurantRef);
  if (byId) return byId;

  const bySlug = (await store.listRestaurants()).find(
    (restaurant) => restaurant.slug === restaurantRef
  );
  if (bySlug) return bySlug;

  throw notFound(`Restaurant inconnu : ${restaurantRef}`);
}

/** Profil public (nom, logo) : en-tête des interfaces client et terminal. */
export async function getProfile(
  store: Store,
  restaurantId: string
): Promise<RestaurantProfile> {
  const restaurant = await requireRestaurant(store, restaurantId);
  return {
    id: restaurant.id,
    name: restaurant.name,
    slug: restaurant.slug,
    currency: restaurant.currency,
    logoUrl: restaurant.logoUrl,
  };
}

export async function getMenu(store: Store, restaurantRef: string): Promise<Menu> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const { categories, dishes } = await store.getMenuData(restaurant.id);

  return {
    restaurantId: restaurant.id,
    categories: [...categories].sort((a, b) => a.position - b.position),
    dishes,
  };
}

/** Rend un plat disponible ou non (le client doit alors cesser de le proposer). */
export async function setDishAvailability(
  store: Store,
  restaurantId: string,
  dishId: string,
  available: boolean
): Promise<void> {
  await requireRestaurant(store, restaurantId);
  const updated = await store.setDishAvailability(dishId, available);
  if (!updated) throw notFound(`Plat inconnu : ${dishId}`);
}

/** Tables du restaurant (plan de salle, pastille « Table 08 », QR codes). */
export async function listTables(store: Store, restaurantRef: string): Promise<Table[]> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  return store.listTables(restaurant.id);
}

// ---------------------------------------------------------------------------
// Validation des saisies (gérant)
// ---------------------------------------------------------------------------

/** Texte localisé : `fr` obligatoire pour un nom, facultatif pour une description. */
function localizedText(value: unknown, field: string, required: boolean): LocalizedText {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest(`${field} : texte localisé attendu`);
  }
  const input = value as Record<string, unknown>;
  const fr = typeof input.fr === 'string' ? input.fr.trim() : '';
  if (required && !fr) throw badRequest(`${field} est obligatoire`);

  const result: LocalizedText = { fr };
  for (const locale of ['en', 'ar', 'es'] as const) {
    const text = input[locale];
    if (typeof text === 'string' && text.trim() !== '') result[locale] = text.trim();
  }
  return result;
}

/** Prix en MAD : nombre fini positif, arrondi au centime. */
function priceValue(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw badRequest(`${field} doit être un nombre positif`);
  }
  return round2(value);
}

function booleanValue(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw badRequest(`${field} doit être un booléen`);
  return value;
}

function positionValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw badRequest('La position doit être un entier positif');
  }
  return value;
}

function allergenList(value: unknown, field: string): Allergen[] {
  if (!Array.isArray(value)) throw badRequest(`${field} : liste attendue`);
  const unique: Allergen[] = [];
  for (const item of value) {
    if (!isAllergen(item)) throw badRequest(`${field} : allergène inconnu (${String(item)})`);
    if (!unique.includes(item)) unique.push(item);
  }
  return unique;
}

function optionalAllergen(value: unknown, field: string): Allergen | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isAllergen(value)) throw badRequest(`${field} : allergène inconnu (${String(value)})`);
  return value;
}

function photoValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw badRequest('La photo doit être une URL');
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^(https?:\/\/|data:image\/|\/)/.test(trimmed)) {
    throw badRequest('La photo doit être une URL http(s), une image ou un chemin de l’API');
  }
  return trimmed;
}

function ingredientIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw badRequest('ingredientIds : liste d’identifiants attendue');
  }
  return value as string[];
}

/** Résout les ids d'ingrédients dans le catalogue du restaurant (tous doivent exister). */
async function resolveIngredients(
  store: Store,
  restaurantId: string,
  ids: string[]
): Promise<Ingredient[]> {
  const catalog = await store.listIngredients(restaurantId);
  const resolved: Ingredient[] = [];
  for (const id of ids) {
    const ingredient = catalog.find((candidate) => candidate.id === id);
    if (!ingredient) throw badRequest(`Ingrédient inconnu : ${id}`);
    if (!resolved.includes(ingredient)) resolved.push(ingredient);
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Catégories
// ---------------------------------------------------------------------------

/**
 * Crée les 4 catégories de base dans le menu d'un restaurant.
 * Appelé à l'ouverture d'un restaurant (le manager peut ensuite les renommer,
 * les déplacer ou en ajouter d'autres). Idempotence non requise : à n'appeler
 * que sur un menu neuf.
 */
export async function seedBaseCategories(
  store: Store,
  restaurantRef: string
): Promise<Category[]> {
  const created: Category[] = [];
  for (const base of BASE_CATEGORIES) {
    created.push(
      await createCategory(store, restaurantRef, {
        name: { ...base.name },
        position: base.position,
      })
    );
  }
  return created;
}

export async function createCategory(
  store: Store,
  restaurantRef: string,
  payload: CategoryWritePayload
): Promise<Category> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  if (!payload || typeof payload !== 'object') throw badRequest('Catégorie invalide');

  const { categories } = await store.getMenuData(restaurant.id);
  const name = localizedText(payload.name, 'Le nom de la catégorie', true);
  const nextPosition =
    categories.length === 0 ? 0 : Math.max(...categories.map((category) => category.position)) + 1;
  const category: Category = {
    id: newId('category'),
    restaurantId: restaurant.id,
    name,
    position: payload.position === undefined ? nextPosition : positionValue(payload.position),
  };
  return store.createCategory(category);
}

export async function updateCategory(
  store: Store,
  restaurantRef: string,
  categoryId: string,
  payload: UpdateCategoryPayload
): Promise<Category> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const { categories } = await store.getMenuData(restaurant.id);
  if (!categories.some((category) => category.id === categoryId)) {
    throw notFound(`Catégorie inconnue : ${categoryId}`);
  }
  if (!payload || typeof payload !== 'object') throw badRequest('Catégorie invalide');

  const updates: { name?: LocalizedText; position?: number } = {};
  if (payload.name !== undefined) {
    updates.name = localizedText(payload.name, 'Le nom de la catégorie', true);
  }
  if (payload.position !== undefined) updates.position = positionValue(payload.position);
  if (Object.keys(updates).length === 0) throw badRequest('Aucune modification fournie');

  const updated = await store.updateCategory(categoryId, updates);
  if (!updated) throw notFound(`Catégorie inconnue : ${categoryId}`);
  return updated;
}

export async function deleteCategory(
  store: Store,
  restaurantRef: string,
  categoryId: string
): Promise<void> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const { categories, dishes } = await store.getMenuData(restaurant.id);
  if (!categories.some((category) => category.id === categoryId)) {
    throw notFound(`Catégorie inconnue : ${categoryId}`);
  }

  const attached = dishes.filter((dish) => dish.categoryId === categoryId).length;
  if (attached > 0) {
    throw conflict(
      `Catégorie non vide : ${attached} plat(s) y sont rattachés. Déplacez-les ou supprimez-les d'abord.`
    );
  }

  const deleted = await store.deleteCategory(categoryId);
  if (!deleted) throw notFound(`Catégorie inconnue : ${categoryId}`);
}

// ---------------------------------------------------------------------------
// Plats
// ---------------------------------------------------------------------------

export async function createDish(
  store: Store,
  restaurantRef: string,
  payload: DishWritePayload
): Promise<Dish> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  if (!payload || typeof payload !== 'object') throw badRequest('Plat invalide');

  const { categories } = await store.getMenuData(restaurant.id);
  if (!categories.some((category) => category.id === payload.categoryId)) {
    throw badRequest(`Catégorie inconnue pour ce restaurant : ${String(payload.categoryId)}`);
  }

  const dish: Dish = {
    id: newId('dish'),
    restaurantId: restaurant.id,
    categoryId: payload.categoryId,
    name: localizedText(payload.name, 'Le nom du plat', true),
    description: localizedText(payload.description, 'La description du plat', false),
    price: priceValue(payload.price, 'Le prix du plat'),
    photoUrl: photoValue(payload.photoUrl),
    allergens: payload.allergens === undefined ? [] : allergenList(payload.allergens, 'allergens'),
    ingredients:
      payload.ingredientIds === undefined
        ? []
        : await resolveIngredients(store, restaurant.id, ingredientIdList(payload.ingredientIds)),
    available: payload.available === undefined ? true : booleanValue(payload.available, 'available'),
  };

  return store.createDish(dish);
}

export async function updateDish(
  store: Store,
  restaurantRef: string,
  dishId: string,
  payload: UpdateDishPayload
): Promise<Dish> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const { categories, dishes } = await store.getMenuData(restaurant.id);
  const existing = dishes.find((dish) => dish.id === dishId);
  if (!existing) throw notFound(`Plat inconnu : ${dishId}`);
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
    throw badRequest('Aucune modification fournie');
  }

  const next: Dish = { ...existing };

  if (payload.categoryId !== undefined) {
    if (!categories.some((category) => category.id === payload.categoryId)) {
      throw badRequest(`Catégorie inconnue pour ce restaurant : ${String(payload.categoryId)}`);
    }
    next.categoryId = payload.categoryId;
  }
  if (payload.name !== undefined) next.name = localizedText(payload.name, 'Le nom du plat', true);
  if (payload.description !== undefined) {
    next.description = localizedText(payload.description, 'La description du plat', false);
  }
  if (payload.price !== undefined) next.price = priceValue(payload.price, 'Le prix du plat');
  if (payload.photoUrl !== undefined) next.photoUrl = photoValue(payload.photoUrl);
  if (payload.allergens !== undefined) next.allergens = allergenList(payload.allergens, 'allergens');
  if (payload.available !== undefined) next.available = booleanValue(payload.available, 'available');
  if (payload.ingredientIds !== undefined) {
    next.ingredients = await resolveIngredients(
      store,
      restaurant.id,
      ingredientIdList(payload.ingredientIds)
    );
  }

  const updated = await store.updateDish(next);
  if (!updated) throw notFound(`Plat inconnu : ${dishId}`);
  return updated;
}

export async function deleteDish(
  store: Store,
  restaurantRef: string,
  dishId: string
): Promise<void> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const { dishes } = await store.getMenuData(restaurant.id);
  if (!dishes.some((dish) => dish.id === dishId)) throw notFound(`Plat inconnu : ${dishId}`);

  // Les lignes de commande gardent un snapshot du plat, mais la base interdit de
  // supprimer un plat encore référencé : on refuse avec un conseil actionnable.
  const orders = await store.listOrdersByRestaurant(restaurant.id);
  const used = orders.some((order) => order.lines.some((line) => line.dishId === dishId));
  if (used) {
    throw conflict(
      'Ce plat figure dans des commandes : marquez-le indisponible au lieu de le supprimer.'
    );
  }

  const deleted = await store.deleteDish(dishId);
  if (!deleted) throw notFound(`Plat inconnu : ${dishId}`);
}

// ---------------------------------------------------------------------------
// Ingrédients (catalogue du restaurant)
// ---------------------------------------------------------------------------

export async function listIngredients(
  store: Store,
  restaurantRef: string
): Promise<Ingredient[]> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  return store.listIngredients(restaurant.id);
}

export async function createIngredient(
  store: Store,
  restaurantRef: string,
  payload: IngredientWritePayload
): Promise<Ingredient> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  if (!payload || typeof payload !== 'object') throw badRequest('Ingrédient invalide');

  const ingredient: Ingredient = {
    id: newId('ingredient'),
    name: localizedText(payload.name, 'Le nom de l’ingrédient', true),
    price: payload.price === undefined ? 0 : priceValue(payload.price, 'Le prix de l’ingrédient'),
    removable: payload.removable === undefined ? true : booleanValue(payload.removable, 'removable'),
    optional: payload.optional === undefined ? false : booleanValue(payload.optional, 'optional'),
    allergen: optionalAllergen(payload.allergen, 'allergen'),
    available: payload.available === undefined ? true : booleanValue(payload.available, 'available'),
  };

  return store.createIngredient(restaurant.id, ingredient);
}

export async function updateIngredient(
  store: Store,
  restaurantRef: string,
  ingredientId: string,
  payload: UpdateIngredientPayload
): Promise<Ingredient> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const catalog = await store.listIngredients(restaurant.id);
  const existing = catalog.find((candidate) => candidate.id === ingredientId);
  if (!existing) throw notFound(`Ingrédient inconnu : ${ingredientId}`);
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
    throw badRequest('Aucune modification fournie');
  }

  const next: Ingredient = { ...existing };
  if (payload.name !== undefined) next.name = localizedText(payload.name, 'Le nom de l’ingrédient', true);
  if (payload.price !== undefined) next.price = priceValue(payload.price, 'Le prix de l’ingrédient');
  if (payload.removable !== undefined) next.removable = booleanValue(payload.removable, 'removable');
  if (payload.optional !== undefined) next.optional = booleanValue(payload.optional, 'optional');
  if (payload.available !== undefined) next.available = booleanValue(payload.available, 'available');
  if (payload.allergen !== undefined) {
    next.allergen =
      payload.allergen === null ? undefined : optionalAllergen(payload.allergen, 'allergen');
  }

  const updated = await store.updateIngredient(restaurant.id, next);
  if (!updated) throw notFound(`Ingrédient inconnu : ${ingredientId}`);
  return updated;
}

export async function deleteIngredient(
  store: Store,
  restaurantRef: string,
  ingredientId: string
): Promise<void> {
  const restaurant = await requireRestaurant(store, restaurantRef);
  const catalog = await store.listIngredients(restaurant.id);
  if (!catalog.some((candidate) => candidate.id === ingredientId)) {
    throw notFound(`Ingrédient inconnu : ${ingredientId}`);
  }

  const deleted = await store.deleteIngredient(restaurant.id, ingredientId);
  if (!deleted) throw notFound(`Ingrédient inconnu : ${ingredientId}`);
}
