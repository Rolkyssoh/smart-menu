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
import { AuthCore } from '../core/auth.ts';
import { createApiCore, createMemoryStore, type ApiCore, type Store } from '../core/index.ts';
import { PrismaStore } from '../prisma/store.ts';
import { createDemoStoreInput } from '../seed.ts';

export const API_CORE = 'API_CORE';
export const API_STORE = 'API_STORE';
export const AUTH_CORE = 'AUTH_CORE';

function createStore(): Store {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return createMemoryStore(createDemoStoreInput());

  return new PrismaStore(new PrismaClient({ datasources: { db: { url: databaseUrl } } }));
}

export const API_STORE_PROVIDER: Provider = {
  provide: API_STORE,
  useFactory: async (): Promise<Store> => {
    const store = createStore();
    const email = process.env.PLATFORM_ADMIN_EMAIL;
    const password = process.env.PLATFORM_ADMIN_PASSWORD;
    if (email || password) {
      if (!email || !password) {
        throw new Error('PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD must both be configured');
      }
      await new AuthCore(store).ensureBootstrapAdmin(email, password);
    }
    return store;
  },
};

export const API_CORE_PROVIDER: Provider = {
  provide: API_CORE,
  inject: [API_STORE],
  useFactory: (store: Store): ApiCore => createApiCore(store),
};

export const AUTH_CORE_PROVIDER: Provider = {
  provide: AUTH_CORE,
  inject: [API_STORE],
  useFactory: (store: Store): AuthCore => new AuthCore(store),
};
