/**
 * Jeu de données de démonstration du serveur.
 *
 * **Temporaire** : il sera remplacé par le seeder Prisma/PostgreSQL. En attendant,
 * c'est la seule source de données du serveur HTTP en développement — et les tests
 * du cœur s'appuient dessus, ce qui garantit qu'ils tournent sur le même menu.
 *
 * Renvoie des objets **neufs** à chaque appel : aucune mutation partagée entre le
 * serveur et les tests.
 */
import type { Ingredient, Menu, Restaurant, Table } from '@resto-qr/types';
import { BASE_CATEGORIES } from '@resto-qr/domain';
import type { StoreInput } from './core/store.ts';

const ingredient = (
  id: string,
  fr: string,
  price: number,
  options: Partial<Pick<Ingredient, 'removable' | 'optional'>> = {}
): Ingredient => ({
  id,
  name: { fr },
  price,
  removable: options.removable ?? true,
  optional: options.optional ?? false,
  available: true,
});

const olives = ingredient('ing_olives', 'Olives', 0);
const amandes = ingredient('ing_amandes', 'Amandes', 5, { removable: false, optional: true });
const citron = ingredient('ing_citron', 'Citron confit', 5, { optional: true });

const restaurant: Restaurant = {
  id: 'resto_1',
  name: 'Dar Zitoun',
  slug: 'dar-zitoun',
  currency: 'MAD',
  address: 'Casablanca, Maroc',
  settings: {
    alertDelaySeconds: 120,
    cancellationRules: 'Annulation possible tant que la commande n’est pas en préparation.',
  },
};

const menu: Menu = {
  restaurantId: restaurant.id,
  // Les 4 catégories de base, positions volontairement dans le désordre pour que la
  // lecture doive trier. Les ids de démo sont stables (icônes du client, tests).
  categories: [
    { id: 'cat_desserts', restaurantId: restaurant.id, name: BASE_CATEGORIES[3]!.name, position: 4 },
    { id: 'cat_plats', restaurantId: restaurant.id, name: BASE_CATEGORIES[1]!.name, position: 2 },
    { id: 'cat_boissons', restaurantId: restaurant.id, name: BASE_CATEGORIES[2]!.name, position: 3 },
    { id: 'cat_entrees', restaurantId: restaurant.id, name: BASE_CATEGORIES[0]!.name, position: 1 },
  ],
  dishes: [
    {
      id: 'dish_tajine',
      restaurantId: restaurant.id,
      categoryId: 'cat_plats',
      name: { fr: 'Tajine Poulet' },
      description: { fr: 'Délicieux tajine de poulet aux citrons confits et olives.' },
      price: 85,
      allergens: [],
      ingredients: [olives, amandes, citron],
      available: true,
    },
    {
      id: 'dish_couscous',
      restaurantId: restaurant.id,
      categoryId: 'cat_plats',
      name: { fr: 'Couscous Royal' },
      description: { fr: 'Semoule, légumes et viande.' },
      price: 95,
      allergens: ['gluten'],
      ingredients: [],
      available: true,
    },
    {
      id: 'dish_the',
      restaurantId: restaurant.id,
      categoryId: 'cat_boissons',
      name: { fr: 'Thé à la menthe' },
      description: { fr: 'Thé vert à la menthe fraîche.' },
      price: 15,
      allergens: [],
      ingredients: [],
      available: true,
    },
  ],
};

const tables: Table[] = [
  {
    id: 'table_1',
    restaurantId: restaurant.id,
    number: 1,
    qrCodeUrl: 'https://app.resto-qr.ma/r/dar-zitoun?table=1',
    status: 'free',
  },
  {
    id: 'table_8',
    restaurantId: restaurant.id,
    number: 8,
    qrCodeUrl: 'https://app.resto-qr.ma/r/dar-zitoun?table=8',
    status: 'free',
  },
];

/** Un jeu de données neuf (cloné) pour un serveur ou un test. */
export function createDemoStoreInput(): StoreInput {
  return {
    restaurant: structuredClone(restaurant),
    menu: structuredClone(menu),
    tables: structuredClone(tables),
  };
}
