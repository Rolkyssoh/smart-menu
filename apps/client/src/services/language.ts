/**
 * Résolution de la langue de l'interface — feature `client-language-selection`.
 *
 * - détection à partir des langues du navigateur (repli français) ;
 * - la langue choisie est mémorisée puis relue aux visites suivantes.
 *
 * Le service est pur : le stockage est injecté, donc testable sans DOM.
 */
import type { LanguageCode } from '@resto-qr/types';
import type { DeviceStorage } from './device';

/** Clé de stockage local de la langue choisie. */
export const LANGUAGE_STORAGE_KEY = 'resto-qr:language';

/** Langues exposées par l'i18n de l'app (FR par défaut, AR = RTL). */
export const SUPPORTED_LANGUAGES: readonly LanguageCode[] = ['fr', 'en', 'ar', 'es'];

export const DEFAULT_LANGUAGE: LanguageCode = 'fr';

/** 'en-US' → 'en' ; langue non supportée → null. */
export function normalizeLanguage(tag: string): LanguageCode | null {
  const primary = tag.trim().toLowerCase().split('-')[0];
  return SUPPORTED_LANGUAGES.find((language) => language === primary) ?? null;
}

/** Première langue supportée parmi celles du navigateur, sinon le français. */
export function detectLanguage(browserLanguages: readonly string[]): LanguageCode {
  for (const tag of browserLanguages) {
    const match = normalizeLanguage(tag);
    if (match) return match;
  }
  return DEFAULT_LANGUAGE;
}

/** Langue mémorisée (validée), ou null si absente / invalide. */
export function readStoredLanguage(storage: DeviceStorage): LanguageCode | null {
  const stored = storage.getItem(LANGUAGE_STORAGE_KEY);
  return stored === null ? null : normalizeLanguage(stored);
}

/** Langue mémorisée prioritaire, sinon détection navigateur. */
export function resolveInitialLanguage(
  storage: DeviceStorage,
  browserLanguages: readonly string[]
): LanguageCode {
  return readStoredLanguage(storage) ?? detectLanguage(browserLanguages);
}

/** Mémorise la langue choisie pour les visites suivantes. */
export function persistLanguage(storage: DeviceStorage, language: LanguageCode): void {
  storage.setItem(LANGUAGE_STORAGE_KEY, language);
}
