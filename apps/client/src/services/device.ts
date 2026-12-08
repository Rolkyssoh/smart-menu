/**
 * Identité anonyme du device — feature `client-device-first-visit-registration`.
 *
 * Contrat :
 *  - première visite → génère un UUID v4, le persiste dans le stockage local
 *    du navigateur et signale `isNew` ;
 *  - visites suivantes → relit l'identifiant sans le régénérer
 *    (voir `client-returning-device-recognition`).
 *
 * Le service est pur : le stockage et le générateur sont injectés, ce qui permet
 * de le tester avec un faux stockage (aucun DOM requis).
 */

/** Clé de stockage local de l'identifiant device. */
export const DEVICE_ID_STORAGE_KEY = 'resto-qr:device-id';

/** Sous-ensemble de `Storage` réellement utilisé (`localStorage` en production). */
export interface DeviceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DeviceIdentity {
  /** Identifiant anonyme du device, stable entre les visites. */
  deviceId: string;
  /** `true` si le device vient d'être créé (première visite). */
  isNew: boolean;
}

/**
 * Génère un UUID v4. Utilise `crypto.randomUUID` quand il est disponible
 * (contexte sécurisé : https ou localhost), avec un repli pour les navigateurs
 * plus anciens ou les contextes non sécurisés.
 */
export function generateDeviceId(): string {
  const webCrypto = globalThis.crypto;
  if (typeof webCrypto?.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof webCrypto?.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  // Version 4 + variante RFC 4122.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * Relit l'identifiant device du stockage local, ou en crée un à la première
 * visite. Une valeur vide/blanche est traitée comme absente (stockage effacé,
 * navigation privée, nouveau téléphone → nouveau device, cf. RG13).
 */
export function getOrCreateDeviceId(
  storage: DeviceStorage,
  createId: () => string = generateDeviceId
): DeviceIdentity {
  const stored = storage.getItem(DEVICE_ID_STORAGE_KEY);
  if (stored !== null && stored.trim().length > 0) {
    return { deviceId: stored, isNew: false };
  }

  const deviceId = createId();
  storage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  return { deviceId, isNew: true };
}

/** Sous-ensemble de l'API suffisant pour reconnaître un device. */
export interface DeviceRegistryClient {
  getDevice(deviceId: string): Promise<{ id: string } | undefined>;
  registerDevice(payload: { id: string; type: 'client' }): Promise<unknown>;
}

export interface ResolvedDevice {
  deviceId: string;
  /** `true` si le device était déjà connu de l'API (visite suivante). */
  isReturning: boolean;
}

/**
 * Relit (ou crée) l'identifiant local, interroge l'API et enregistre le device.
 * `isReturning` vaut `true` seulement si l'API connaissait déjà l'identifiant :
 * aucun nouveau device n'est alors créé, seule la dernière activité est mise à jour.
 */
export async function resolveDeviceIdentity(
  storage: DeviceStorage,
  client: DeviceRegistryClient,
  createId: () => string = generateDeviceId
): Promise<ResolvedDevice> {
  const { deviceId, isNew } = getOrCreateDeviceId(storage, createId);

  if (!isNew) {
    const existing = await client.getDevice(deviceId);
    if (existing) {
      await client.registerDevice({ id: deviceId, type: 'client' });
      return { deviceId, isReturning: true };
    }
  }

  await client.registerDevice({ id: deviceId, type: 'client' });
  return { deviceId, isReturning: false };
}
