/**
 * Compression du logo côté navigateur — **avant** l'envoi.
 *
 * Un logo s'affiche à 40–80 px (en-tête) et 80 px dans l'aperçu admin : conserver une
 * photo de 3000 px / 2 Mo n'apporte rien. On redimensionne à 512 px de côté et on
 * réencode en WebP qualité 0.85 — visuellement identique, ~20–60 Ko au lieu de 2 Mo.
 *
 * Le SVG est laissé tel quel : c'est du vectoriel, le rasteriser dégraderait la qualité
 * pour un gain nul (un logo SVG pèse quelques Ko).
 *
 * `fitWithin` et `formatBytes` sont **purs** (testés in-process) ; `compressImageFile`
 * dépend du DOM (canvas) et ne s'exécute que dans le navigateur.
 */
import { LOGO_MAX_DIMENSION, LOGO_QUALITY } from '@resto-qr/validation';

export interface TargetSize {
  width: number;
  height: number;
}

/**
 * Dimensions cible en conservant le ratio. **Jamais d'agrandissement** : une petite
 * image reste à sa taille (l'agrandir ne ferait que gonfler le poids).
 */
export function fitWithin(width: number, height: number, max = LOGO_MAX_DIMENSION): TargetSize {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }

  const longest = Math.max(width, height);
  if (longest <= max) return { width: Math.round(width), height: Math.round(height) };

  const scale = max / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** « 24 Ko », « 1,3 Mo » — pour afficher le poids réel dans le formulaire. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 Ko';
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export interface CompressedLogo {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

const readAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('lecture'));
    reader.onerror = () => reject(new Error('lecture'));
    reader.readAsDataURL(blob);
  });

const toBlob = (canvas: HTMLCanvasElement, type: string): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, LOGO_QUALITY));

/**
 * Recompresse un fichier image. Renvoie le data URL réduit et son poids réel.
 * À n'appeler que dans le navigateur (`createImageBitmap` + canvas).
 */
export async function compressImageFile(file: File): Promise<CompressedLogo> {
  if (file.type === 'image/svg+xml') {
    // Vectoriel : rien à gagner, et le rasteriser dégraderait le rendu.
    return { dataUrl: await readAsDataUrl(file), width: 0, height: 0, bytes: file.size };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    if (width === 0 || height === 0) throw new Error('dimensions invalides');

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas indisponible');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);

    // WebP garde la transparence ; JPEG en repli si le navigateur ne l'encode pas.
    const supportsWebp = canvas.toDataURL('image/webp').startsWith('data:image/webp');
    const blob = await toBlob(canvas, supportsWebp ? 'image/webp' : 'image/jpeg');
    if (!blob) throw new Error('compression impossible');

    return { dataUrl: await readAsDataUrl(blob), width, height, bytes: blob.size };
  } finally {
    bitmap.close();
  }
}
