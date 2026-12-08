/**
 * Catalogue des ingrédients du restaurant, dérivé du menu.
 *
 * Même politique de résolution que la façade mock : par identifiant (payload
 * client), puis par libellé FR ou EN (« sans oignon »). Les règles de prix du
 * domaine (`@resto-qr/domain`) reçoivent `lookup`, la construction d'une ligne de
 * commande utilise `resolve` (elle a besoin du nom, pas seulement du prix).
 */
import type { Dish, Ingredient } from '@resto-qr/types';
import type { IngredientLookup } from '@resto-qr/domain';

export interface Catalogue {
  /** Résolution « prix seul », pour les règles pures. */
  lookup: IngredientLookup;
  /** Ingrédient complet (nom, prix), pour construire une ligne de commande. */
  resolve: (ref: string) => Ingredient | undefined;
}

export function createCatalogue(dishes: readonly Dish[]): Catalogue {
  const all: Ingredient[] = [];
  const seen = new Set<string>();
  for (const dish of dishes) {
    for (const ingredient of dish.ingredients) {
      if (seen.has(ingredient.id)) continue;
      seen.add(ingredient.id);
      all.push(ingredient);
    }
  }

  const resolve = (ref: string): Ingredient | undefined =>
    all.find((ingredient) => ingredient.id === ref) ??
    all.find((ingredient) => ingredient.name.fr === ref || ingredient.name.en === ref);

  return {
    lookup: (ref) => resolve(ref),
    resolve,
  };
}
