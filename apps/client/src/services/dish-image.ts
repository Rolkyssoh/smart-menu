/**
 * Quelle image afficher pour un plat, selon le contexte (panier, fiche plat…).
 *
 * Règle unique :
 *  1. la **photo du plat** (`dish.photoUrl` — photo choisie par le gérant, stockée en
 *     fichier côté serveur) ;
 *  2. sinon une **vignette de démo** connue pour cette fiche (`thumbnails`, assets de la
 *     maquette) ;
 *  3. sinon un dégradé avec pictogramme (`DishVisual` sans photo).
 *
 * La photo du plat passe **toujours avant** la vignette de démo : une photo ajoutée par
 * le gérant doit remplacer l'ancien visuel, même sur un plat de démonstration.
 */
import type { Dish } from '@resto-qr/types';

export type DishImage =
  | { kind: 'photo'; src: string }
  | { kind: 'thumbnail'; src: string }
  | { kind: 'placeholder' };

export function dishImageSource(
  dish: Pick<Dish, 'id' | 'photoUrl'>,
  thumbnails: Readonly<Record<string, string>> = {}
): DishImage {
  const photo = dish.photoUrl?.trim();
  if (photo) return { kind: 'photo', src: photo };

  const thumbnail = thumbnails[dish.id];
  if (thumbnail) return { kind: 'thumbnail', src: thumbnail };

  return { kind: 'placeholder' };
}
