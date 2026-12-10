/**
 * Configuration partagée de l'application.
 * Les presets ESLint/Prettier vivent dans ce package (fichiers .js).
 * Ce module expose les constantes communes.
 */

/** Ports de dev de chaque application. */
export const appPorts = {
  client: 5173,
  restaurant: 5174,
  admin: 5175,
} as const;

/** Identifiant du restaurant de démonstration (mock). */
export const demoRestaurantId = 'resto_1';

/** Identifiant de la table de démonstration côté client (mock).
 * Table 8 pour reproduire la pastille « Table 08 » de la maquette. */
export const demoTableId = 'table_8';

// ---------------------------------------------------------------------------
// Accès client (QR / URL d'un restaurant)
// ---------------------------------------------------------------------------

/** Base par défaut de la PWA client : c'est l'URL que scannent les clients. */
export const DEFAULT_CLIENT_BASE = 'https://app.resto-qr.ma/';

const viteEnv = (import.meta as { env?: { DEV?: boolean; VITE_CLIENT_URL?: string } }).env;

/**
 * Base réelle de la PWA client : `VITE_CLIENT_URL` si fournie, sinon le serveur de dev
 * (`http://localhost:5173/`, cliquable en local), sinon le domaine de production.
 */
export const clientBaseUrl: string =
  viteEnv?.VITE_CLIENT_URL ??
  (viteEnv?.DEV ? `http://localhost:${appPorts.client}/` : DEFAULT_CLIENT_BASE);

export const QR_RESTAURANT_PARAM = 'resto';
export const QR_TABLE_PARAM = 'table';

/** Cible encodée par un QR code d'accès. */
export interface QrTarget {
  restaurantId: string;
  tableId?: string;
}

/** Extrait la cible d'un QR code (URL complète ou paramètres seuls). */
export function parseQrTarget(raw: string): QrTarget | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;

  const search = trimmed.includes('?')
    ? trimmed.slice(trimmed.indexOf('?') + 1)
    : trimmed.replace(/^\?/, '');
  const params = new URLSearchParams(search);

  const restaurantId = params.get(QR_RESTAURANT_PARAM)?.trim();
  if (!restaurantId) return null;

  const tableId = params.get(QR_TABLE_PARAM)?.trim() || undefined;
  return tableId ? { restaurantId, tableId } : { restaurantId };
}

/** Construit l'URL à encoder dans un QR code (côté restaurant). */
export function buildQrUrl(target: QrTarget, base: string = clientBaseUrl): string {
  const url = new URL(base);
  url.searchParams.set(QR_RESTAURANT_PARAM, target.restaurantId);
  if (target.tableId) url.searchParams.set(QR_TABLE_PARAM, target.tableId);
  return url.toString();
}

/** URL d'accès au menu d'un restaurant (sans table) : affichée au gérant et à l'admin. */
export function restaurantAccessUrl(restaurantId: string, base?: string): string {
  return buildQrUrl({ restaurantId }, base);
}
