/**
 * Seeder PostgreSQL — `pnpm --filter @resto-qr/api run db:seed`
 * (ou `prisma db seed`, configuré dans `apps/api/package.json`).
 *
 * ⚠️ Nécessite une base qui tourne et les migrations appliquées :
 *   docker compose up -d
 *   pnpm --filter @resto-qr/api run db:migrate
 *
 * Le seed **vide la base** puis réinsère le jeu de démonstration. C'est un outil de
 * développement : ne jamais le lancer sur une base contenant de vraies commandes.
 */
import { PrismaClient } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { buildSeedRows } from './seed-data.ts';

const prisma = new PrismaClient();

/**
 * `LocalizedText` est une interface (sans index signature) : TypeScript refuse de la
 * considérer comme un `InputJsonValue`. La conversion est sûre — l'objet est déjà du
 * JSON pur (`{ fr, en?, ar?, es? }`).
 */
const json = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;

/**
 * Tables vidées avant réinsertion, dans l'ordre inverse des dépendances.
 * `CASCADE` couvre les tables de jointure non listées.
 */
const TABLES = [
  'order_status_changes',
  'order_line_ingredients',
  'order_lines',
  'payment_requests',
  'alerts',
  'orders',
  'guests',
  'sessions',
  'favorites',
  'devices',
  'dish_ingredients',
  'dishes',
  'categories',
  'ingredients',
  'tables',
  'users',
  'subscriptions',
  'restaurants',
];

async function main(): Promise<void> {
  const rows = buildSeedRows();

  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${TABLES.map((table) => `"${table}"`).join(', ')} RESTART IDENTITY CASCADE`
  );

  await prisma.restaurant.create({ data: rows.restaurant });
  await prisma.user.createMany({ data: rows.users });
  await prisma.table.createMany({ data: rows.tables });
  await prisma.category.createMany({
    data: rows.categories.map((category) => ({ ...category, name: json(category.name) })),
  });
  await prisma.ingredient.createMany({
    data: rows.ingredients.map((ingredient) => ({ ...ingredient, name: json(ingredient.name) })),
  });
  await prisma.dish.createMany({
    data: rows.dishes.map((dish) => ({
      ...dish,
      name: json(dish.name),
      description: json(dish.description),
    })),
  });
  await prisma.dishIngredient.createMany({ data: rows.dishIngredients });

  console.log(
    [
      'Seed terminé :',
      `1 restaurant (${rows.restaurant.slug})`,
      `${rows.users.length} utilisateurs`,
      `${rows.tables.length} tables`,
      `${rows.categories.length} catégories`,
      `${rows.ingredients.length} ingrédients`,
      `${rows.dishes.length} plats`,
      `${rows.dishIngredients.length} liens plat↔ingrédient`,
    ].join(' ')
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed échoué :', error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
