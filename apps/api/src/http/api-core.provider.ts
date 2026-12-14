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
import { createEventBus, type EventBus } from '../core/events.ts';
import { PrismaStore } from '../prisma/store.ts';
import { createDemoStoreInput } from '../seed.ts';
import {
  createFileDishPhotoStorage,
  createFileLogoStorage,
  type ImageStorage,
  type LogoStorage,
} from './logo-storage.ts';

export const API_CORE = 'API_CORE';
export const API_STORE = 'API_STORE';
export const AUTH_CORE = 'AUTH_CORE';
export const API_EVENTS = 'API_EVENTS';
export const LOGO_STORAGE = 'LOGO_STORAGE';
export const DISH_PHOTO_STORAGE = 'DISH_PHOTO_STORAGE';

function createStore(): Store {
  // `USE_MEMORY_STORE=1` force le store de démonstration, sans base. Utile pour les
  // tests HTTP et les démos : contrairement à `DATABASE_URL=""`, ce drapeau ne peut
  // pas être réécrit par le chargement du `.env` que fait Prisma Client.
  if (process.env.USE_MEMORY_STORE === '1') return createMemoryStore(createDemoStoreInput());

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

/**
 * Bus d'événements temps réel : le cœur y publie, le canal WebSocket s'y abonne
 * (`realtime.ts`). Instance unique pour tout le process.
 */
export const API_EVENTS_PROVIDER: Provider = {
  provide: API_EVENTS,
  useFactory: (): EventBus => createEventBus(),
};

export const API_CORE_PROVIDER: Provider = {
  provide: API_CORE,
  inject: [API_STORE, API_EVENTS],
  useFactory: (store: Store, events: EventBus): ApiCore => createApiCore(store, events),
};

export const AUTH_CORE_PROVIDER: Provider = {
  provide: AUTH_CORE,
  inject: [API_STORE],
  useFactory: (store: Store): AuthCore => new AuthCore(store),
};

/**
 * Stockage des logos : les data URLs reçues deviennent des fichiers servis en statique
 * (`/api/uploads/logos/…`), la base ne garde qu'une URL courte.
 */
export const LOGO_STORAGE_PROVIDER: Provider = {
  provide: LOGO_STORAGE,
  useFactory: (): LogoStorage => createFileLogoStorage(),
};

/**
 * Stockage des **photos de plats** : même principe que les logos, dans un dossier
 * distinct (`/api/uploads/dishes/…`) pour ne pas mélanger les deux.
 */
export const DISH_PHOTO_STORAGE_PROVIDER: Provider = {
  provide: DISH_PHOTO_STORAGE,
  useFactory: (): ImageStorage => createFileDishPhotoStorage(),
};
