/**
 * Identité visuelle du restaurant affichée par la PWA client.
 *
 * Le logo est enregistré par l'admin et exposé par le profil public de l'API
 * (`GET /api/restaurants/:id`). Un échec — API coupée, restaurant inconnu, QR erroné —
 * ne doit **jamais** bloquer l'affichage : on renvoie `null` et l'en-tête retombe sur
 * l'emblème par défaut.
 */
import type { RestaurantProfile } from '@resto-qr/types';

/** Profil du restaurant ; `null` si le chargement échoue (repli visuel côté en-tête). */
export async function loadRestaurantProfile(
  load: () => Promise<RestaurantProfile>
): Promise<RestaurantProfile | null> {
  try {
    return await load();
  } catch {
    return null;
  }
}
