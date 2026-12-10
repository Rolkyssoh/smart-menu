/**
 * Menu — lecture du catalogue du restaurant et disponibilité des plats.
 */
import type { Menu, Restaurant, RestaurantProfile, Table } from '@resto-qr/types';
import { notFound } from './errors.ts';
import type { Store } from './store.ts';

/**
 * Garde-fou multi-tenant : aucune route ne doit sortir des données d'un autre
 * restaurant. Toute opération de lecture/écriture le vérifie en premier.
 */
export async function requireRestaurant(store: Store, restaurantId: string): Promise<Restaurant> {
  const restaurant = await store.getRestaurant(restaurantId);
  if (!restaurant) throw notFound(`Restaurant inconnu : ${restaurantId}`);
  return restaurant;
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

export async function getMenu(store: Store, restaurantId: string): Promise<Menu> {
  await requireRestaurant(store, restaurantId);
  const { categories, dishes } = await store.getMenuData(restaurantId);

  return {
    restaurantId,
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
export async function listTables(store: Store, restaurantId: string): Promise<Table[]> {
  await requireRestaurant(store, restaurantId);
  return store.listTables(restaurantId);
}
