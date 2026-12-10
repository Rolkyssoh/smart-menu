/**
 * Appareils anonymes, favoris et historique par appareil.
 *
 * Le client est anonyme : son identifiant d'appareil (UUID stocké sur le téléphone) sert
 * de clé pour retrouver ses favoris et ses commandes à chaque visite.
 */
import type { Device, Favorite, Order, RegisterDevicePayload } from '@resto-qr/types';
import { badRequest, notFound } from './errors.ts';
import type { Store } from './store.ts';

const DEVICE_TYPES = ['client', 'staff'] as const;

function requireText(value: unknown, message: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw badRequest(message);
  return value.trim();
}

export async function registerDevice(
  store: Store,
  payload: RegisterDevicePayload,
  now: Date = new Date()
): Promise<Device> {
  const id = requireText(payload?.id, 'L’identifiant de l’appareil est obligatoire');
  if (!DEVICE_TYPES.includes(payload.type)) throw badRequest('Type d’appareil inconnu');

  const existing = await store.findDevice(id);
  const device: Device = {
    id,
    type: payload.type,
    platform: payload.platform?.trim() || undefined,
    userId: payload.userId,
    createdAt: existing?.createdAt ?? now.toISOString(),
    lastSeenAt: now.toISOString(),
  };
  return store.saveDevice(device);
}

export async function getDevice(store: Store, deviceId: string): Promise<Device | undefined> {
  return store.findDevice(deviceId);
}

export async function listFavorites(store: Store, deviceId: string): Promise<Favorite[]> {
  return store.listFavorites(deviceId);
}

/** Ajoute un favori (idempotent) ; le plat doit exister dans le menu du restaurant. */
export async function addFavorite(
  store: Store,
  deviceId: string,
  dishId: string,
  now: Date = new Date()
): Promise<Favorite> {
  const id = requireText(deviceId, 'L’identifiant de l’appareil est obligatoire');
  const dish = requireText(dishId, 'L’identifiant du plat est obligatoire');
  return store.addFavorite({ deviceId: id, dishId: dish, createdAt: now.toISOString() });
}

export async function removeFavorite(
  store: Store,
  deviceId: string,
  dishId: string
): Promise<void> {
  const id = requireText(deviceId, 'L’identifiant de l’appareil est obligatoire');
  const dish = requireText(dishId, 'L’identifiant du plat est obligatoire');
  await store.removeFavorite(id, dish);
}

/** Historique des commandes d'un appareil (plus récentes d'abord). */
export async function listOrdersByDevice(store: Store, deviceId: string): Promise<Order[]> {
  const id = requireText(deviceId, 'L’identifiant de l’appareil est obligatoire');
  const device = await store.findDevice(id);
  if (!device) throw notFound(`Appareil inconnu : ${id}`);
  return store.listOrdersByDevice(id);
}
