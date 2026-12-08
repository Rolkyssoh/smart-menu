/**
 * Décodage du QR code d'accès — feature `client-qr-code-access`.
 *
 * Le QR encode le restaurant et, si la gestion de table est active, la table.
 * Format : `https://app.resto-qr.ma/?resto=<id>&table=<id>`.
 */
export interface QrTarget {
  restaurantId: string;
  tableId?: string;
}

export const QR_RESTAURANT_PARAM = 'resto';
export const QR_TABLE_PARAM = 'table';
export const DEFAULT_QR_BASE = 'https://app.resto-qr.ma/';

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
export function buildQrUrl(target: QrTarget, base = DEFAULT_QR_BASE): string {
  const url = new URL(base);
  url.searchParams.set(QR_RESTAURANT_PARAM, target.restaurantId);
  if (target.tableId) url.searchParams.set(QR_TABLE_PARAM, target.tableId);
  return url.toString();
}
