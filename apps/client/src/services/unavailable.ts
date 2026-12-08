/**
 * Lignes indisponibles après commande — feature `client-unavailable-item-handling`.
 *
 * Le personnel signale un plat manquant ; le client est informé et peut retirer
 * la ligne concernée (le total est recalculé côté API).
 */
import type { Order, OrderLine } from '@resto-qr/types';

/** Lignes signalées indisponibles par le personnel. */
export function unavailableLines(order: Pick<Order, 'lines'>): OrderLine[] {
  return order.lines.filter((line) => line.unavailable === true);
}

export function hasUnavailableLines(order: Pick<Order, 'lines'>): boolean {
  return unavailableLines(order).length > 0;
}

/** Total de la commande si la ligne est retirée (sans appeler l'API). */
export function totalWithoutLine(order: Pick<Order, 'lines'>, lineId: string): number {
  return order.lines
    .filter((line) => line.id !== lineId)
    .reduce((sum, line) => sum + line.lineTotal, 0);
}
