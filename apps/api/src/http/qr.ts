/**
 * QR d'accès d'un restaurant : contenu (l'URL publique) et rendu SVG.
 *
 * Le contenu est construit par `buildQrUrl` de `@resto-qr/config` — **la même fonction**
 * que l'URL affichée dans l'admin et le terminal : impossible que l'image encode autre
 * chose que le lien montré à l'écran.
 *
 * La base des QR est choisie côté serveur : `CLIENT_URL` si définie (ex.
 * `http://localhost:5173` en dev), sinon le domaine de production. Un QR doit rester
 * valable une fois imprimé : on ne met pas l'URL de dev par défaut.
 */
import { DEFAULT_CLIENT_BASE, buildQrUrl } from '@resto-qr/config';
import QRCode from 'qrcode';

/** Base encodée dans les QR : `CLIENT_URL` sinon le domaine de production. */
export function qrClientBase(): string {
  return process.env.CLIENT_URL?.trim() || DEFAULT_CLIENT_BASE;
}

/** URL publique encodée dans le QR d'un restaurant (avec table facultative). */
export function qrAccessUrl(restaurantRef: string, tableId?: string): string {
  return buildQrUrl({ restaurant: restaurantRef, tableId }, qrClientBase());
}

/**
 * Rend le QR en SVG (vectoriel : imprimable à n'importe quelle taille, sans flou).
 * Correction d'erreur `M` (15 %) : le QR reste lisible avec une petite tache ou un pli.
 */
export async function renderQrSvg(restaurantRef: string, tableId?: string): Promise<string> {
  return QRCode.toString(qrAccessUrl(restaurantRef, tableId), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 512,
  });
}
