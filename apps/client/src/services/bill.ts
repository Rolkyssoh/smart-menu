/**
 * Demande d'addition — feature `client-bill-request`.
 *
 * Le client demande l'addition pour toute la table ou pour son propre convive ;
 * le montant est calculé par l'API (`getBill`) à partir des commandes facturables.
 */
import type { Bill, BillScope } from '@resto-qr/types';

/** Portées proposées (MVP) : toute la table, ou son propre convive. */
export const BILL_SCOPES: readonly BillScope[] = ['table', 'guest'];

/** L'addition n'est demandable que si des commandes sont facturables. */
export function canRequestBill(bill: Pick<Bill, 'orderCount' | 'total'>): boolean {
  return bill.orderCount > 0 && bill.total > 0;
}

/** Clé i18n du libellé d'une portée d'addition. */
export function billScopeLabelKey(scope: BillScope): string {
  return scope === 'table' ? 'client.wholeTable' : 'client.partialOnly';
}
