/**
 * Logique pure de consultation du menu — feature `client-menu-browsing`.
 *
 * Le parcours du menu (catégories + recherche) est extrait de la page pour être
 * testable sans DOM ni rendu React. La page `pages/Menu.tsx` ne fait plus que
 * l'affichage.
 */
import type { Category, Dish, Menu, RealtimeEvent } from '@resto-qr/types';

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

/** Clés d'icônes des 4 catégories de base (voir `BASE_CATEGORIES` dans `@resto-qr/domain`). */
export type CategoryIconKey = 'cat_entrees' | 'cat_plats' | 'cat_boissons' | 'cat_desserts';

const BASE_ICON_BY_ID: Record<string, CategoryIconKey> = {
  cat_entrees: 'cat_entrees',
  cat_plats: 'cat_plats',
  cat_boissons: 'cat_boissons',
  cat_desserts: 'cat_desserts',
};

/**
 * Libellés FR des catégories de base → icône. Les restaurants créés depuis l'admin
 * reçoivent des catégories de base avec un id généré (`category_…`) : sans ce repli,
 * leurs 4 catégories afficheraient toutes l'icône générique.
 */
const BASE_ICON_BY_NAME: Record<string, CategoryIconKey> = {
  Entrées: 'cat_entrees',
  Plats: 'cat_plats',
  Boissons: 'cat_boissons',
  Desserts: 'cat_desserts',
};

/** Icône d'une catégorie : par id de démo, sinon par libellé FR de base, sinon `null`. */
export function categoryIconKey(category: Pick<Category, 'id' | 'name'>): CategoryIconKey | null {
  return BASE_ICON_BY_ID[category.id] ?? BASE_ICON_BY_NAME[category.name.fr.trim()] ?? null;
}

/**
 * L'événement temps réel signale-t-il un changement de menu à recharger ?
 * (Le serveur filtre déjà par restaurant ; la page recharge son menu quand c'est le cas.)
 */
export function isMenuUpdated(event: RealtimeEvent): boolean {
  return event.type === 'menu_updated';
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
