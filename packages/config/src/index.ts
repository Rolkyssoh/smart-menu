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
 * Base réelle de la PWA client **figée au build** : `VITE_CLIENT_URL` si fournie, sinon
 * `http://localhost:5173/` en dev, sinon le domaine de production.
 *
 * Préférer `currentClientBase()` pour tout ce qui est affiché ou scanné : elle suit
 * l'adresse réellement utilisée par le navigateur courant.
 */
export const clientBaseUrl: string =
  viteEnv?.VITE_CLIENT_URL ??
  (viteEnv?.DEV ? `http://localhost:${appPorts.client}/` : DEFAULT_CLIENT_BASE);

/**
 * Base de la PWA client **à l'instant présent**, celle que le navigateur courant utilise
 * pour ouvrir les menus (lien affiché et contenu du QR) :
 *
 *  - `VITE_CLIENT_URL` si fournie (override explicite) ;
 *  - en dev (`import.meta.env.DEV`), le client tourne sur son propre port, sur le **même
 *    hôte** que la page courante : `http://<hôte>:5173/` — `localhost` en local, ou l'IP
 *    du réseau local si l'admin/le terminal est ouvert par cette IP (un téléphone sur le
 *    même Wi-Fi peut alors scanner le QR) ;
 *  - sinon (build de production), l'**origine courante** (`window.location.origin`) : le
 *    QR suit le domaine réellement déployé (production, préprod, tunnel…) ;
 *  - sans `window` (tests Node), le domaine de production.
 */
export function currentClientBase(): string {
  const explicit = viteEnv?.VITE_CLIENT_URL;
  if (explicit) return explicit;

  const location = typeof window !== 'undefined' ? window.location : undefined;
  if (!location) return DEFAULT_CLIENT_BASE;

  if (viteEnv?.DEV) {
    return `${location.protocol}//${location.hostname}:${appPorts.client}/`;
  }
  return `${location.origin}/`;
}

export const QR_RESTAURANT_PARAM = 'resto';
export const QR_TABLE_PARAM = 'table';

/**
 * Cible encodée par un QR code d'accès.
 *
 * Format **canonique** : `https://<base>/r/<slug>?table=<tableId>`.
 * Le format historique `?resto=<id>` reste relu par `parseQrTarget` (compatibilité).
 */
export interface QrTarget {
  /** Slug public du restaurant (`/r/<slug>`), ou id en format historique `?resto=<id>`. */
  restaurant: string;
  tableId?: string;
}

/**
 * Extrait la cible d'un QR code (URL complète, chemin `/r/<slug>`, ou paramètres seuls).
 *
 * Accepte deux écritures :
 *  - canonique : `.../r/<slug>?table=<tableId>` ;
 *  - historique : `...?resto=<id>&table=<tableId>`.
 */
export function parseQrTarget(raw: string): QrTarget | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;

  let pathname = '';
  let search = '';

  if (trimmed.startsWith('?')) {
    search = trimmed;
  } else if (!trimmed.includes('/') && !trimmed.includes('?')) {
    // Paramètres seuls, sans base : `resto=…&table=…`.
    search = `?${trimmed}`;
  } else {
    try {
      const url = new URL(trimmed, 'https://placeholder.invalid');
      pathname = url.pathname;
      search = url.search;
    } catch {
      return null;
    }
  }

  const params = new URLSearchParams(search);

  const fromPath = /(?:^|\/)r\/([^/]+)\/?$/.exec(pathname)?.[1];
  const restaurant = (fromPath ? decodeURIComponent(fromPath) : params.get(QR_RESTAURANT_PARAM) ?? '')
    .trim();
  if (!restaurant) return null;

  const tableId = params.get(QR_TABLE_PARAM)?.trim() || undefined;
  return tableId ? { restaurant, tableId } : { restaurant };
}

/**
 * Construit l'URL à encoder dans un QR code : `<base>/r/<slug>[?table=<id>]`.
 * Par défaut la base **courante** (`currentClientBase()`), pour que le QR suive l'adresse
 * réellement utilisée (locales ou de déploiement).
 */
export function buildQrUrl(target: QrTarget, base: string = currentClientBase()): string {
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/r/${encodeURIComponent(target.restaurant)}`;
  if (target.tableId) url.searchParams.set(QR_TABLE_PARAM, target.tableId);
  else url.searchParams.delete(QR_TABLE_PARAM);
  url.hash = '';
  return url.toString();
}

/** URL d'accès au menu d'un restaurant (sans table) : affichée au gérant et à l'admin. */
export function restaurantAccessUrl(restaurant: string, base?: string): string {
  return buildQrUrl({ restaurant }, base);
}

/**
 * Chemin de l'image QR (servie par l'API) pour un restaurant ou une table.
 *
 * La base encodée dans le QR est celle du **lien affiché à côté** (`currentClientBase`) :
 * le QR ouvre donc exactement l'adresse montrée, y compris en local — le serveur ne
 * connaît pas l'adresse du navigateur, c'est l'écran qui la lui transmet (`?base=`).
 */
export function restaurantQrPath(
  restaurant: string,
  options: { tableId?: string; base?: string } = {}
): string {
  const params = new URLSearchParams();
  params.set('base', options.base ?? currentClientBase());
  if (options.tableId) params.set(QR_TABLE_PARAM, options.tableId);
  return `/api/restaurants/${encodeURIComponent(restaurant)}/qr.svg?${params.toString()}`;
}
