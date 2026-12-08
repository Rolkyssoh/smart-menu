/**
 * Fixtures des tests du serveur : un store mémoire neuf à chaque appel, alimenté
 * par le même jeu de démonstration que le serveur HTTP (`src/seed.ts`).
 */
import {
  createApiCore,
  createMemoryStore,
  type ApiCore,
  type MemoryStore,
} from '../src/core/index.ts';
import { createDemoStoreInput } from '../src/seed.ts';

export interface Harness {
  store: MemoryStore;
  api: ApiCore;
}

/** Un serveur neuf et isolé pour chaque test. */
export function makeApi(): Harness {
  const store = createMemoryStore(createDemoStoreInput());
  return { store, api: createApiCore(store) };
}
