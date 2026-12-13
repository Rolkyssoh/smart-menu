/**
 * Garde-fou sur le logo transmis au serveur (URL distante ou data URL).
 *
 * Le formulaire admin **recompresse** l'image avant l'envoi (512 px WebP, ~20–60 Ko),
 * mais le serveur ne peut pas faire confiance à un client : il refuse ce qui dépasse la
 * limite, pour qu'aucune image de plusieurs mégaoctets n'entre en base.
 *
 * ⚠️ `LOGO_DATA_URL_MAX_LENGTH` doit rester **aligné** avec la constante homonyme de
 * `@resto-qr/validation` (utilisée par le formulaire) : c'est la même limite vue des deux
 * côtés. La changer impose de changer les deux.
 */
import { ApiError } from './errors.ts';

export const LOGO_DATA_URL_MAX_LENGTH = 200_000;

const LOGO_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const LOGO_REMOTE_URL = /^https?:\/\/\S+$/;
/** URL relative servie par l'API elle-même (`/api/uploads/logos/…`). */
const LOGO_RELATIVE_URL = /^\/[^\s]*$/;

/** URL distante (http/https), URL relative de l'API, ou data URL d'image acceptée. */
export function isValidLogoUrl(value: string): boolean {
  return (
    LOGO_REMOTE_URL.test(value) || LOGO_RELATIVE_URL.test(value) || LOGO_DATA_URL.test(value)
  );
}

/** Taille, en kilo-octets, d'un data URL (approx. base64). */
export function logoKilobytes(value: string): number {
  return Math.ceil(value.length / 1024);
}

/**
 * Vérifie un logo avant de l'enregistrer.
 * - `413 logo_too_large` : au-delà de la limite (l'image n'a pas été compressée) ;
 * - `400 logo_invalid` : ni URL http(s), ni data URL d'image supportée.
 */
export function assertLogoPayload(logoUrl: string | null | undefined): void {
  if (logoUrl === undefined || logoUrl === null || logoUrl.trim() === '') return;

  if (logoUrl.length > LOGO_DATA_URL_MAX_LENGTH) {
    throw new ApiError(
      413,
      `Logo trop volumineux (${logoKilobytes(logoUrl)} Ko, maximum ${Math.round(
        LOGO_DATA_URL_MAX_LENGTH / 1024
      )} Ko) : l'image doit être compressée avant l'envoi`,
      'logo_too_large'
    );
  }

  if (!isValidLogoUrl(logoUrl)) {
    throw new ApiError(400, 'Logo invalide : URL ou image en data URL attendue', 'logo_invalid');
  }
}
