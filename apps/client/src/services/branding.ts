/**
 * Identité visuelle du restaurant affichée par la PWA client.
 *
 * La PWA tourne encore sur la façade mock (parcours QR), mais le logo enregistré par
 * l'admin vit dans l'API : on interroge donc l'API en premier et on retombe sur le mock
 * quand elle n'est pas joignable, pour ne jamais bloquer l'affichage.
 */
import type { RestaurantProfile } from '@resto-qr/types';

/** Première source qui répond ; `null` si aucune ne répond. */
export async function firstAvailableProfile(
  loaders: ReadonlyArray<() => Promise<RestaurantProfile>>
): Promise<RestaurantProfile | null> {
  for (const load of loaders) {
    try {
      return await load();
    } catch {
      // Source indisponible : on essaie la suivante.
    }
  }
  return null;
}
