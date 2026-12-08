/**
 * Données de seed, **déterministes**, prêtes pour PostgreSQL.
 *
 * Fonction pure : elle transforme le jeu de démonstration (`src/seed.ts`) en lignes
 * de base. Aucune dépendance à Prisma ici, ce qui permet de **tester la
 * transformation** in-process (voir `apps/api/tests/seed-data.test.ts`) sans base.
 *
 * Point clé : le menu seedé est **exactement** celui sur lequel tournent les tests
 * du cœur (`makeApi()` appelle le même `createDemoStoreInput`). Impossible que la
 * base et les tests divergent sur un prix ou un plat.
 */
import type { Allergen, Currency, LocalizedText } from '@resto-qr/types';
import type { StoreInput } from '../src/core/store.ts';
import { createDemoStoreInput } from '../src/seed.ts';

export interface RestaurantSeed {
  id: string;
  name: string;
  slug: string;
  currency: Currency;
  address: string | null;
  alertDelaySeconds: number;
  cancellationRules: string;
}

export interface UserSeed {
  id: string;
  restaurantId: string;
  role: 'client' | 'server' | 'kitchen' | 'manager' | 'platform_admin';
  name: string;
  active: boolean;
}

export interface TableSeed {
  id: string;
  restaurantId: string;
  number: number;
  qrCodeUrl: string;
  status: 'free' | 'occupied' | 'closed';
}

export interface CategorySeed {
  id: string;
  restaurantId: string;
  name: LocalizedText;
  position: number;
}

export interface IngredientSeed {
  id: string;
  restaurantId: string;
  name: LocalizedText;
  price: number;
  removable: boolean;
  optional: boolean;
  allergen: Allergen | null;
  available: boolean;
}

export interface DishSeed {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  photoUrl: string | null;
  allergens: Allergen[];
  available: boolean;
  rating: number | null;
  reviewCount: number | null;
}

export interface DishIngredientSeed {
  dishId: string;
  ingredientId: string;
  position: number;
}

export interface SeedRows {
  restaurant: RestaurantSeed;
  users: UserSeed[];
  tables: TableSeed[];
  categories: CategorySeed[];
  ingredients: IngredientSeed[];
  dishes: DishSeed[];
  dishIngredients: DishIngredientSeed[];
}

/** Équipe de démonstration (mêmes rôles que la façade mock). */
const demoUsers: Omit<UserSeed, 'restaurantId'>[] = [
  { id: 'user_manager', role: 'manager', name: 'Yassine (Gérant)', active: true },
  { id: 'user_server', role: 'server', name: 'Salma (Serveuse)', active: true },
  { id: 'user_kitchen', role: 'kitchen', name: 'Karim (Cuisine)', active: true },
];

/**
 * Transforme un jeu de démonstration en lignes insérables.
 * Le catalogue d'ingrédients est dédupliqué : un ingrédient partagé par deux plats
 * n'existe qu'une fois en base, les plats y sont reliés par `dishIngredients`.
 */
export function buildSeedRows(input: StoreInput = createDemoStoreInput()): SeedRows {
  const { restaurant, menu, tables = [] } = input;

  const restaurantSeed: RestaurantSeed = {
    id: restaurant.id,
    name: restaurant.name,
    slug: restaurant.slug,
    currency: restaurant.currency,
    address: restaurant.address ?? null,
    alertDelaySeconds: restaurant.settings.alertDelaySeconds,
    cancellationRules: restaurant.settings.cancellationRules,
  };

  const ingredientsById = new Map<string, IngredientSeed>();
  const dishIngredients: DishIngredientSeed[] = [];

  for (const dish of menu.dishes) {
    dish.ingredients.forEach((ingredient, position) => {
      if (!ingredientsById.has(ingredient.id)) {
        ingredientsById.set(ingredient.id, {
          id: ingredient.id,
          restaurantId: dish.restaurantId,
          name: ingredient.name,
          price: ingredient.price,
          removable: ingredient.removable,
          optional: ingredient.optional,
          allergen: ingredient.allergen ?? null,
          available: ingredient.available,
        });
      }
      dishIngredients.push({ dishId: dish.id, ingredientId: ingredient.id, position });
    });
  }

  return {
    restaurant: restaurantSeed,
    users: demoUsers.map((user) => ({ ...user, restaurantId: restaurant.id })),
    tables: tables.map((table) => ({
      id: table.id,
      restaurantId: table.restaurantId,
      number: table.number,
      qrCodeUrl: table.qrCodeUrl,
      status: table.status,
    })),
    categories: menu.categories.map((category) => ({
      id: category.id,
      restaurantId: category.restaurantId,
      name: category.name,
      position: category.position,
    })),
    ingredients: [...ingredientsById.values()],
    dishes: menu.dishes.map((dish) => ({
      id: dish.id,
      restaurantId: dish.restaurantId,
      categoryId: dish.categoryId,
      name: dish.name,
      description: dish.description,
      price: dish.price,
      photoUrl: dish.photoUrl ?? null,
      allergens: [...dish.allergens],
      available: dish.available,
      rating: dish.rating ?? null,
      reviewCount: dish.reviewCount ?? null,
    })),
    dishIngredients,
  };
}
