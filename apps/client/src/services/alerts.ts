/**
 * Appel du serveur / demande d'addition — feature `client-call-waiter`.
 *
 * Logique pure (libellés, anti-spam) + mémorisation locale du dernier envoi
 * par type d'alerte, pour éviter les appels en rafale.
 */
import type { AlertType } from '@resto-qr/types';
import type { DeviceStorage } from './device';

/** Délai minimal entre deux appels (anti-spam). */
export const ALERT_COOLDOWN_MS = 30_000;

export const LAST_ALERT_KEY_PREFIX = 'resto-qr:last-alert:';

/** Types d'alerte que le client peut émettre (`order_timeout` est interne au restaurant). */
export type ClientAlertType = Extract<AlertType, 'call_waiter' | 'bill_request' | 'payment_request'>;

/** Clé i18n du libellé d'une alerte. */
export function alertTypeLabelKey(type: ClientAlertType): string {
  switch (type) {
    case 'call_waiter':
      return 'client.callWaiter';
    case 'bill_request':
      return 'client.askBill';
    case 'payment_request':
      return 'client.jePaie';
  }
}

/**
 * Un nouvel envoi est autorisé si aucun envoi récent.
 * Une date invalide est traitée comme « aucun envoi » (dégradation).
 */
export function canSendAlert(
  lastSentAt: string | null,
  now: number,
  cooldownMs = ALERT_COOLDOWN_MS
): boolean {
  if (lastSentAt === null) return true;

  const last = Date.parse(lastSentAt);
  if (Number.isNaN(last)) return true;

  return now - last >= cooldownMs;
}

/** Millisecondes restantes avant un nouvel envoi (0 si disponible). */
export function alertCooldownRemaining(
  lastSentAt: string | null,
  now: number,
  cooldownMs = ALERT_COOLDOWN_MS
): number {
  if (lastSentAt === null) return 0;

  const last = Date.parse(lastSentAt);
  if (Number.isNaN(last)) return 0;

  return Math.max(0, cooldownMs - (now - last));
}

export function readLastAlertAt(storage: DeviceStorage, type: AlertType): string | null {
  return storage.getItem(LAST_ALERT_KEY_PREFIX + type);
}

export function persistLastAlertAt(storage: DeviceStorage, type: AlertType, at: string): void {
  storage.setItem(LAST_ALERT_KEY_PREFIX + type, at);
}

export interface AlertTarget {
  tableNumber?: number;
  orderNumber?: number;
}

/**
 * Identifiant d'une alerte : la table si la gestion de table est active,
 * sinon le numéro de commande (mode sans table). `null` si aucun des deux.
 */
export function alertTarget(
  tableNumber?: number | null,
  orderNumber?: number | null
): AlertTarget | null {
  if (tableNumber != null) return { tableNumber };
  if (orderNumber != null) return { orderNumber };
  return null;
}
