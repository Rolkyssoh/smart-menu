/**
 * Logique pure de la fiche plat — feature `client-dish-details`.
 *
 * Extrait de `pages/Dish.tsx` pour être testable sans DOM : ingrédients
 * retirables / optionnels, régime sans gluten, allergènes (pictogrammes).
 */
import type { Allergen, Dish, Ingredient } from '@resto-qr/types';

/** Ingrédients que le client peut retirer (section « Supprimer »). */
export function removableIngredients(dish: Dish): Ingredient[] {
  return dish.ingredients.filter((ingredient) => ingredient.removable);
}

/** Ingrédients optionnels (section « Ajouter »), avec supplément éventuel. */
export function optionalIngredients(dish: Dish): Ingredient[] {
  return dish.ingredients.filter((ingredient) => ingredient.optional);
}

/** Le plat peut-il afficher la mention « Sans gluten » ? */
export function isGlutenFree(dish: Dish): boolean {
  return !dish.allergens.includes('gluten');
}

/** Allergènes présents, dédupliqués et triés (un pictogramme par allergène). */
export function dishAllergens(dish: Dish): Allergen[] {
  return [...new Set(dish.allergens)].sort();
}

/**
 * Ce que le client peut faire d'un plat selon sa disponibilité (marquée par le restaurant).
 *
 * Un plat indisponible n'est **ni ouvrable** depuis la liste (aucun clic sur la carte),
 * **ni commandable** (bouton « + » de la liste, « Ajouter au panier » de la fiche), **ni
 * personnalisable** (quantité, ingrédients, note) — y compris quand sa fiche est atteinte
 * par son URL directe. La fiche reste consultable (grisée), pour que le client voie le plat
 * et comprenne qu'il n'est plus disponible.
 */
export interface DishInteraction {
  /** Ouvrir la fiche détail depuis la liste. */
  openable: boolean;
  /** Ajouter au panier (bouton « + » de la liste, bouton « Ajouter au panier » de la fiche). */
  orderable: boolean;
  /** Modifier la quantité, les ingrédients ou la note sur la fiche. */
  customizable: boolean;
}

export function dishInteraction(dish: Pick<Dish, 'available'>): DishInteraction {
  const available = dish.available;
  return { openable: available, orderable: available, customizable: available };
}
