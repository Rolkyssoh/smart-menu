/**
 * Favoris du client — feature `client-favorites`.
 *
 * Opérations pures (nouvel ensemble, aucune mutation) + sérialisation pour le
 * stockage local : les favoris sont ainsi retrouvés à chaque visite.
 */
import type { DeviceStorage } from './device';

export const FAVORITES_STORAGE_KEY = 'resto-qr:favorites';

export function hasFavorite(favorites: ReadonlySet<string>, dishId: string): boolean {
  return favorites.has(dishId);
}

/** Ajoute ou retire un plat, en retournant un NOUVEL ensemble (aucune mutation). */
export function toggleFavorite(favorites: ReadonlySet<string>, dishId: string): Set<string> {
  const next = new Set(favorites);
  if (next.has(dishId)) next.delete(dishId);
  else next.add(dishId);
  return next;
}

export function serializeFavorites(favorites: ReadonlySet<string>): string {
  return JSON.stringify([...favorites]);
}

/** Relit une liste de favoris ; ignore les données corrompues ou non textuelles. */
export function parseFavorites(raw: string | null): Set<string> {
  if (raw === null) return new Set();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function readFavorites(storage: DeviceStorage): Set<string> {
  return parseFavorites(storage.getItem(FAVORITES_STORAGE_KEY));
}

export function persistFavorites(storage: DeviceStorage, favorites: ReadonlySet<string>): void {
  storage.setItem(FAVORITES_STORAGE_KEY, serializeFavorites(favorites));
}
