/**
 * Fourniture du cœur de l'API à la couche Nest.
 *
 * Le port `Store` est injecté selon l'environnement :
 *  - `DATABASE_URL` défini → **PostgreSQL via Prisma** (`PrismaStore`) ;
 *  - sinon → `MemoryStore` (développement sans base, données de démonstration).
 *
 * Les contrôleurs ne connaissent que `ApiCore` : le choix du store ne les atteint pas.
 */
import type { Provider } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createApiCore, createMemoryStore, type ApiCore, type Store } from '../core/index.ts';
import { PrismaStore } from '../prisma/store.ts';
import { createDemoStoreInput } from '../seed.ts';

export const API_CORE = 'API_CORE';

function createStore(): Store {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return createMemoryStore(createDemoStoreInput());

  return new PrismaStore(new PrismaClient({ datasources: { db: { url: databaseUrl } } }));
}

export const API_CORE_PROVIDER: Provider = {
  provide: API_CORE,
  useFactory: (): ApiCore => createApiCore(createStore()),
};
