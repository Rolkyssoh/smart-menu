/**
 * Canal temps réel du serveur — WebSocket brut, chemin `/ws`, protocole JSON.
 *
 * Deux façons de s'y connecter :
 *  - `/ws?token=<jeton de session>` : personnel / super-admin (vérifié par `AuthCore`) ;
 *  - `/ws?session=<id de session de table>` : client QR anonyme — la session existe
 *    (vérifiée sur le store), il ne reçoit que ses propres commandes.
 *
 * Aucun message n'est attendu du client : c'est un canal de diffusion. Le transport ne
 * connaît ni Nest ni les règles métier : il s'abonne au bus du cœur et filtre avec
 * `canReceive` (règle pure, testée à part).
 */
import type { Server } from 'node:http';
import type { RealtimeEvent } from '@resto-qr/types';
import { WebSocket, WebSocketServer } from 'ws';
import type { AuthCore } from '../core/auth.ts';
import type { EventBus } from '../core/events.ts';
import type { Store } from '../core/store.ts';
import { canReceive, type RealtimeSubscriber } from './realtime-access.ts';

export const REALTIME_PATH = '/ws';

/** Code de fermeture : jeton ou session absents, invalides ou expirés. */
export const UNAUTHORIZED_CLOSE_CODE = 4401;

export interface RealtimeDeps {
  bus: EventBus;
  auth: AuthCore;
  store: Store;
}

export interface RealtimeCredential {
  token?: string;
  sessionId?: string;
}

/** Extrait la credential de l'URL de connexion (`/ws?token=…` ou `/ws?session=…`). */
export function credentialFromUrl(url: string | undefined): RealtimeCredential {
  if (!url) return {};
  const params = new URL(url, 'http://localhost').searchParams;
  return {
    token: params.get('token') ?? undefined,
    sessionId: params.get('session') ?? undefined,
  };
}

/** Résout la credential en identité, ou `undefined` si elle est invalide. */
export async function resolveSubscriber(
  credential: RealtimeCredential,
  deps: Pick<RealtimeDeps, 'auth' | 'store'>
): Promise<RealtimeSubscriber | undefined> {
  if (credential.token) {
    const user = await deps.auth.authenticate(credential.token);
    return user ? { kind: 'staff', user } : undefined;
  }

  if (credential.sessionId) {
    const session = await deps.store.findSession(credential.sessionId);
    return session
      ? { kind: 'guest', sessionId: session.id, restaurantId: session.restaurantId }
      : undefined;
  }

  return undefined;
}

/**
 * Attache le canal au serveur HTTP existant. Renvoie la fonction d'arrêt
 * (tests, arrêt propre du serveur).
 */
export function attachRealtime(server: Server, deps: RealtimeDeps): () => void {
  const { bus } = deps;
  const wss = new WebSocketServer({ server, path: REALTIME_PATH });
  const clients = new Map<WebSocket, RealtimeSubscriber>();

  wss.on('connection', (socket, request) => {
    const credential = credentialFromUrl(request.url);
    void resolveSubscriber(credential, deps).then((subscriber) => {
      if (!subscriber) {
        socket.close(UNAUTHORIZED_CLOSE_CODE, 'unauthorized');
        return;
      }
      clients.set(socket, subscriber);
      socket.on('close', () => clients.delete(socket));
    });
  });

  const unsubscribe = bus.subscribe((event: RealtimeEvent) => {
    const payload = JSON.stringify(event);
    for (const [socket, subscriber] of clients) {
      if (socket.readyState === WebSocket.OPEN && canReceive(event, subscriber)) {
        socket.send(payload);
      }
    }
  });

  return () => {
    unsubscribe();
    for (const socket of clients.keys()) socket.close();
    clients.clear();
    wss.close();
  };
}
