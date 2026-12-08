/**
 * Informations de confidentialité — feature `client-customer-privacy`.
 *
 * L'application ne demande aucune donnée personnelle : seuls un identifiant
 * **anonyme** de device et des préférences locales (langue, favoris, anti-spam)
 * sont enregistrés dans le navigateur.
 */
import type { AlertType } from '@resto-qr/types';
import { LAST_ALERT_KEY_PREFIX } from './alerts.ts';
import { DEVICE_ID_STORAGE_KEY, type DeviceStorage } from './device.ts';
import { FAVORITES_STORAGE_KEY } from './favorites.ts';
import { LANGUAGE_STORAGE_KEY } from './language.ts';

const ALERT_TYPES: readonly AlertType[] = ['call_waiter', 'bill_request', 'payment_request'];

/** Clés de stockage local utilisées par l'application (toutes anonymes). */
export function storageKeysUsed(): string[] {
  return [
    DEVICE_ID_STORAGE_KEY,
    LANGUAGE_STORAGE_KEY,
    FAVORITES_STORAGE_KEY,
    ...ALERT_TYPES.map((type) => `${LAST_ALERT_KEY_PREFIX}${type}`),
  ];
}

/** Sous-ensemble des clés réellement présent dans le stockage. */
export function storedKeys(storage: DeviceStorage): string[] {
  return storageKeysUsed().filter((key) => storage.getItem(key) !== null);
}

/** Un identifiant de device est un UUID v4 anonyme (aucune donnée personnelle). */
export function isAnonymousDeviceId(deviceId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId);
}
