/**
 * Construction de l'URL du canal temps réel (`/ws`).
 *
 * Les navigateurs n'acceptent pas d'en-tête `Authorization` sur une poignée de main
 * WebSocket : la credential passe en paramètres de requête. Deux populations, **jamais
 * mélangées** :
 *
 *  - **client QR** (invité) : `?session=<id de session de table>` — prioritaire. On
 *    n'ajoute pas le jeton du personnel même s'il traîne dans le stockage de la même
 *    origine : le client reste un invité (sinon il verrait les commandes de tout le
 *    restaurant).
 *  - **personnel** : `?token=<jeton de session>` — lu dans `sessionStorage`, là où
 *    `HttpApiClient.login` l'écrit (c'était `localStorage` par erreur : le terminal ne
 *    s'authentifiait jamais au WebSocket).
 *
 * Fonction pure : l'appelant fournit l'origine, le protocole et les credentials.
 */
export interface RealtimeUrlInput {
  /** `window.location.href` de l'application. */
  locationHref: string;
  /** `window.location.protocol` (`http:` ou `https:`). */
  protocol: string;
  /** Jeton de session du personnel (sessionStorage), si présent. */
  token?: string | null;
  /** Session de table du client QR (voir `getRealtimeSession`), si connue. */
  sessionId?: string | null;
}

export function realtimeUrlFor(input: RealtimeUrlInput): string {
  const url = new URL('/ws', input.locationHref);
  url.protocol = input.protocol === 'https:' ? 'wss:' : 'ws:';

  if (input.sessionId) {
    url.searchParams.set('session', input.sessionId);
  } else if (input.token) {
    url.searchParams.set('token', input.token);
  }

  return url.toString();
}
