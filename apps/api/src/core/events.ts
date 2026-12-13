/**
 * Bus d'événements temps réel du serveur.
 *
 * Port minimal : le cœur **publie** des `RealtimeEvent` (contrat partagé
 * `@resto-qr/types`), le transport WebSocket **s'abonne** et diffuse aux clients
 * autorisés. Aucun détail de transport n'entre ici : le bus est testable in-process.
 *
 * Séparation volontaire : les cas d'usage (`ordering.ts`, `sessions.ts`…) restent
 * purs et renvoient leurs résultats ; c'est la façade (`createApiCore`) qui publie.
 */
import type { RealtimeEvent } from '@resto-qr/types';

export type RealtimeListener = (event: RealtimeEvent) => void;

/** Ce dont le cœur a besoin : publier un événement. */
export interface EventPublisher {
  publish(event: RealtimeEvent): void;
}

export interface EventBus extends EventPublisher {
  /** Retourne la fonction de désabonnement. */
  subscribe(listener: RealtimeListener): () => void;
}

/** Bus en mémoire : notification synchrone des abonnés. */
export function createEventBus(): EventBus {
  const listeners = new Set<RealtimeListener>();

  return {
    publish(event: RealtimeEvent): void {
      for (const listener of listeners) listener(event);
    },
    subscribe(listener: RealtimeListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Bus inerte : pour les appels qui ne s'intéressent pas au temps réel (tests unitaires). */
export const NO_EVENTS: EventPublisher = {
  publish: () => undefined,
};
