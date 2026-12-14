/**
 * QR d'accès d'un restaurant : contenu (l'URL publique) et rendu SVG.
 *
 * Le contenu est construit par `buildQrUrl` de `@resto-qr/config` — **la même fonction**
 * que l'URL affichée dans l'admin et le terminal : impossible que l'image encode autre
 * chose que le lien montré à l'écran.
 *
 * La base encodée suit l'adresse **courante** de l'utilisateur : l'écran (admin/terminal)
 * transmet sa base client via `?base=…` (`restaurantQrPath`), parce que le serveur ne
 * connaît pas l'adresse du navigateur (localhost, IP du réseau local, domaine déployé).
 * Sans `?base=`, on retombe sur `CLIENT_URL` puis le domaine de production — utile pour
 * un appel direct à l'API.
 */
import { DEFAULT_CLIENT_BASE, buildQrUrl } from '@resto-qr/config';
import QRCode from 'qrcode';
import { ApiError } from '../core/errors.ts';

/** Base encodée par défaut quand aucun `?base=` n'est fourni. */
export function qrClientBase(): string {
  return process.env.CLIENT_URL?.trim() || DEFAULT_CLIENT_BASE;
}

/**
 * Valide et normalise la base fournie par l'écran (`http:`/`https:` uniquement).
 * Lève `400 qr_base_invalid` sinon.
 */
export function resolveQrBase(base?: string): string {
  const candidate = base?.trim();
  if (!candidate) return qrClientBase();

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new ApiError(400, 'Base du QR invalide : URL http(s) attendue', 'qr_base_invalid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ApiError(400, 'Base du QR invalide : URL http(s) attendue', 'qr_base_invalid');
  }
  url.search = '';
  url.hash = '';
  return url.toString();
}

/** URL publique encodée dans le QR d'un restaurant (avec table facultative). */
export function qrAccessUrl(restaurantRef: string, tableId?: string, base?: string): string {
  return buildQrUrl({ restaurant: restaurantRef, tableId }, resolveQrBase(base));
}

/**
 * Rend le QR en SVG (vectoriel : imprimable à n'importe quelle taille, sans flou).
 * Correction d'erreur `M` (15 %) : le QR reste lisible avec une petite tache ou un pli.
 */
export async function renderQrSvg(
  restaurantRef: string,
  tableId?: string,
  base?: string
): Promise<string> {
  return QRCode.toString(qrAccessUrl(restaurantRef, tableId, base), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 512,
  });
}
