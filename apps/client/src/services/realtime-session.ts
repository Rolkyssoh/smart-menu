/**
 * Session de table courante, exposée au canal temps réel.
 *
 * Le client QR est **anonyme** : il n'a pas de jeton d'API. Sa session de table est
 * donc sa credential — le serveur ne lui pousse que les événements des commandes de
 * cette session (voir `apps/api/src/http/realtime-access.ts`).
 *
 * Module volontairement minimal (une variable) : le store React la met à jour quand la
 * session est créée, la façade `ApiClient` la relit à chaque connexion WebSocket.
 */
let currentSessionId: string | null = null;

export function setRealtimeSession(sessionId: string | null): void {
  currentSessionId = sessionId;
}

export function getRealtimeSession(): string | null {
  return currentSessionId;
}
