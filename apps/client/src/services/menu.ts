/**
 * Logique pure de consultation du menu — feature `client-menu-browsing`.
 *
 * Le parcours du menu (catégories + recherche) est extrait de la page pour être
 * testable sans DOM ni rendu React. La page `pages/Menu.tsx` ne fait plus que
 * l'affichage.
 */
import type { Category, Dish, Menu } from '@resto-qr/types';

export interface MenuFilter {
  /** `null` = toutes les catégories. */
  categoryId: string | null;
  /** Texte libre saisi par le client (nom ou courte description). */
  query: string;
}

/** Catégories triées par position, sans muter le tableau source. */
export function sortedCategories(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => a.position - b.position);
}

function searchableText(dish: Dish): string {
  return [dish.name.fr, dish.name.en, dish.description.fr, dish.description.en]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

/**
 * Plats visibles pour une catégorie et une recherche données.
 * - `categoryId: null` → tout le menu ;
 * - `query` vide → pas de filtrage texte ;
 * - recherche insensible à la casse et aux espaces superflus.
 */
export function filterMenu(menu: Menu, filter: MenuFilter): Dish[] {
  const query = filter.query.trim().toLowerCase();
  return menu.dishes.filter((dish) => {
    if (filter.categoryId !== null && dish.categoryId !== filter.categoryId) return false;
    if (query === '') return true;
    return searchableText(dish).includes(query);
  });
}
