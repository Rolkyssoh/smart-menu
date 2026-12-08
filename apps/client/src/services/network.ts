/**
 * Résilience réseau — feature `client-weak-network-resilience`.
 *
 * Aides pures pour détecter une coupure et réessayer avec un backoff exponentiel
 * plafonné (utilisées par la resynchronisation au retour de la connexion).
 */

export const BASE_RETRY_MS = 1000;
export const MAX_RETRY_MS = 15_000;
export const MAX_ATTEMPTS = 3;

/** L'interface est hors ligne quand le navigateur n'est pas connecté. */
export function isOffline(online: boolean): boolean {
  return !online;
}

/** Délai avant le prochain essai : 1 s, 2 s, 4 s… plafonné à 15 s. */
export function retryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(BASE_RETRY_MS * 2 ** safeAttempt, MAX_RETRY_MS);
}

/** Nombre de tentatives restantes (3 par défaut). */
export function canRetry(attempt: number, maxAttempts: number = MAX_ATTEMPTS): boolean {
  return attempt < maxAttempts;
}
