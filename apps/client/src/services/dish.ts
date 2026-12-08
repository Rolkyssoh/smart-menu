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
