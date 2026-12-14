/**
 * Menu — lecture du catalogue du restaurant et disponibilité des plats.
 */
import type { Menu, Restaurant, RestaurantProfile, Table } from '@resto-qr/types';
import { notFound } from './errors.ts';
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
