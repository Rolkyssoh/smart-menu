/**
 * Stockage des images envoyées (logo du restaurant, photo d'un plat) — jamais de data
 * URL en base.
 *
 * Le formulaire envoie une data URL (compressée à ~20–60 Ko par le navigateur) ; le
 * serveur la décode, l'écrit sur disque et renvoie une **URL courte**
 * (`/api/uploads/logos/<hash>.<ext>` ou `/api/uploads/dishes/<hash>.<ext>`), servie par
 * la même origine que l'API — donc derrière le proxy `/api` des trois apps, sans
 * configuration supplémentaire.
 *
 * **Content-addressed** : le nom du fichier est le hash du contenu. Réenvoyer la même
 * image n'écrit pas de doublon (et changer d'image laisse l'ancien fichier, à nettoyer
 * plus tard par une tâche de purge — assumé pour l'instant).
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ApiError } from '../core/errors.ts';
import { LOGO_DATA_URL_MAX_LENGTH } from '../core/logo.ts';

export interface ImageStorage {
  /** Enregistre une image (data URL) et renvoie son **URL publique courte**. */
  save(dataUrl: string): Promise<string>;
}

/** Alias historique : un logo est une image stockée comme une autre. */
export type LogoStorage = ImageStorage;

/** Préfixes servis en statique (`app.useStaticAssets`) et proxifiés par les apps. */
export const LOGO_PUBLIC_PREFIX = '/api/uploads/logos';
export const DISH_PHOTO_PUBLIC_PREFIX = '/api/uploads/dishes';

/** Dossiers sous `uploads/` et préfixe public associé. */
const FOLDERS = {
  logos: { subdir: 'logos', prefix: LOGO_PUBLIC_PREFIX },
  dishes: { subdir: 'dishes', prefix: DISH_PHOTO_PUBLIC_PREFIX },
} as const;

export type ImageFolder = keyof typeof FOLDERS;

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

export interface DecodedImage {
  mime: string;
  extension: string;
  bytes: Buffer;
}

/** Alias historique. */
export type DecodedLogo = DecodedImage;

interface ImageKind {
  label: string;
  tooLarge: string;
  invalidCode: string;
  tooLargeCode: string;
}

const LOGO_KIND: ImageKind = {
  label: 'Logo',
  tooLarge: 'Logo trop volumineux : l’image doit être compressée avant l’envoi',
  invalidCode: 'logo_invalid',
  tooLargeCode: 'logo_too_large',
};

const PHOTO_KIND: ImageKind = {
  label: 'Photo',
  tooLarge: 'Photo trop volumineuse : l’image doit être compressée avant l’envoi',
  invalidCode: 'photo_invalid',
  tooLargeCode: 'photo_too_large',
};

/**
 * Décode une data URL d'image. Refuse (413) au-delà de la limite de poids et (400) un
 * type non supporté ou une data URL malformée.
 */
function decodeImageDataUrl(dataUrl: string, kind: ImageKind): DecodedImage {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new ApiError(400, `${kind.label} invalide : image en data URL attendue`, kind.invalidCode);
  }
  if (dataUrl.length > LOGO_DATA_URL_MAX_LENGTH) {
    throw new ApiError(413, kind.tooLarge, kind.tooLargeCode);
  }

  const match = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) {
    throw new ApiError(400, `${kind.label} invalide : image en data URL attendue`, kind.invalidCode);
  }

  const mime = (match[1] ?? '').toLowerCase();
  const extension = EXTENSIONS[mime];
  if (!extension) {
    throw new ApiError(400, `Type d’image non supporté : ${mime}`, kind.invalidCode);
  }

  return { mime, extension, bytes: Buffer.from(match[2] ?? '', 'base64') };
}

/** Décode une data URL de **logo**. */
export function decodeLogoDataUrl(dataUrl: string): DecodedImage {
  return decodeImageDataUrl(dataUrl, LOGO_KIND);
}

/** Décode une data URL de **photo de plat**. */
export function decodeDishPhotoDataUrl(dataUrl: string): DecodedImage {
  return decodeImageDataUrl(dataUrl, PHOTO_KIND);
}

/** Nom content-addressed : même contenu ⇒ même fichier. */
export function logoFileName(dataUrl: string, extension: string): string {
  const hash = createHash('sha256').update(dataUrl).digest('hex').slice(0, 16);
  return `${hash}.${extension}`;
}

/** Stockage fichier pour un dossier donné (`logos` ou `dishes`). */
export function createFileImageStorage(folder: ImageFolder): ImageStorage {
  const { subdir, prefix } = FOLDERS[folder];
  const directory = join(uploadsDirectory(), subdir);

  return {
    async save(dataUrl: string): Promise<string> {
      const decode = folder === 'logos' ? decodeLogoDataUrl : decodeDishPhotoDataUrl;
      const { extension, bytes } = decode(dataUrl);
      const fileName = logoFileName(dataUrl, extension);

      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), bytes);

      return `${prefix}/${fileName}`;
    },
  };
}

export function createFileLogoStorage(): LogoStorage {
  return createFileImageStorage('logos');
}

export function createFileDishPhotoStorage(): ImageStorage {
  return createFileImageStorage('dishes');
}
