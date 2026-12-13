/**
 * Stockage des logos — le logo n'est plus une data URL en base.
 *
 * Le formulaire envoie encore une data URL (compressée à ~20–60 Ko par le navigateur) ;
 * le serveur la décode, l'écrit sur disque et renvoie une **URL courte**
 * (`/api/uploads/logos/<hash>.<ext>`), servie par la même origine que l'API — donc
 * derrière le proxy `/api` des trois apps, sans configuration supplémentaire.
 *
 * **Content-addressed** : le nom du fichier est le hash du contenu. Réenvoyer la même
 * image n'écrit pas de doublon (et changer de logo laisse l'ancien fichier, à nettoyer
 * plus tard par une tâche de purge — assumé pour l'instant).
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ApiError } from '../core/errors.ts';
import { LOGO_DATA_URL_MAX_LENGTH } from '../core/logo.ts';

export interface LogoStorage {
  /** Enregistre un logo et renvoie son **URL publique courte**. */
  save(dataUrl: string): Promise<string>;
}

/** Préfixe servi en statique (`app.useStaticAssets`) et proxifié par les apps. */
export const LOGO_PUBLIC_PREFIX = '/api/uploads/logos';

const LOGO_SUBDIR = 'logos';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

/** Répertoire racine des fichiers envoyés (surchargeable pour les tests). */
export function uploadsDirectory(): string {
  return process.env.UPLOADS_DIR ?? join(process.cwd(), 'uploads');
}

export interface DecodedLogo {
  mime: string;
  extension: string;
  bytes: Buffer;
}

/**
 * Décode une data URL d'image. Refuse (413) au-delà de la limite de poids et (400) un
 * type non supporté ou une data URL malformée.
 */
export function decodeLogoDataUrl(dataUrl: string): DecodedLogo {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new ApiError(400, 'Logo invalide : image en data URL attendue', 'logo_invalid');
  }
  if (dataUrl.length > LOGO_DATA_URL_MAX_LENGTH) {
    throw new ApiError(
      413,
      'Logo trop volumineux : l’image doit être compressée avant l’envoi',
      'logo_too_large'
    );
  }

  const match = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) {
    throw new ApiError(400, 'Logo invalide : image en data URL attendue', 'logo_invalid');
  }

  const mime = (match[1] ?? '').toLowerCase();
  const extension = EXTENSIONS[mime];
  if (!extension) {
    throw new ApiError(400, `Type d’image non supporté : ${mime}`, 'logo_invalid');
  }

  return { mime, extension, bytes: Buffer.from(match[2] ?? '', 'base64') };
}

/** Nom content-addressed : même contenu ⇒ même fichier. */
export function logoFileName(dataUrl: string, extension: string): string {
  const hash = createHash('sha256').update(dataUrl).digest('hex').slice(0, 16);
  return `${hash}.${extension}`;
}

export function createFileLogoStorage(directory = join(uploadsDirectory(), LOGO_SUBDIR)): LogoStorage {
  return {
    async save(dataUrl: string): Promise<string> {
      const { extension, bytes } = decodeLogoDataUrl(dataUrl);
      const fileName = logoFileName(dataUrl, extension);

      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), bytes);

      return `${LOGO_PUBLIC_PREFIX}/${fileName}`;
    },
  };
}
