/**
 * Logique du bouton « Je paie » — feature `client-pay-button`.
 *
 * Le client choisit un mode (espèces / carte) et ce qu'il règle (toute la table
 * ou son propre convive). Le calcul est pur, donc testable sans DOM.
 */
import type {
  Order,
  OrderStatus,
  PaymentMode,
  PaymentRequestStatus,
  PaymentScope,
} from '@resto-qr/types';

/** Modes de paiement proposés au client. */
export const PAYMENT_MODES: readonly PaymentMode[] = ['cash', 'card'];

/** Portées proposées (MVP) : toute la table, ou son propre convive. */
export const PAYMENT_SCOPES: readonly PaymentScope[] = ['table', 'guest'];

export interface PaymentSelection {
  mode: PaymentMode;
  scope: PaymentScope;
}

export const DEFAULT_PAYMENT_SELECTION: PaymentSelection = { mode: 'cash', scope: 'table' };

const PAYABLE_STATUSES: readonly OrderStatus[] = ['received', 'in_preparation', 'ready', 'served'];

/** Une commande ne peut être réglée qu'une fois validée (ni brouillon, ni annulée/refusée). */
export function isPayable(order: Pick<Order, 'status'>): boolean {
  return PAYABLE_STATUSES.includes(order.status);
}

/** Clé i18n du libellé d'une portée de paiement. */
export function scopeLabelKey(scope: PaymentScope): string {
  return scope === 'table' ? 'client.wholeTable' : 'client.partialOnly';
}

/** Cycle de vie affiché d'une demande de paiement. */
export const PAYMENT_STATUS_FLOW = ['sent', 'waiter_on_the_way', 'paid'] as const;

export type PaymentFlowStatus = (typeof PAYMENT_STATUS_FLOW)[number];

/** Progression affichée (0 = envoyée, 1 = serveur en route, 2 = payé). */
export function paymentStatusStep(status: PaymentRequestStatus): number {
  return PAYMENT_STATUS_FLOW.indexOf(status as PaymentFlowStatus);
}

/** Clé i18n du libellé d'un état de paiement. */
export function paymentStatusLabelKey(status: PaymentRequestStatus): string {
  switch (status) {
    case 'sent':
      return 'client.paymentStatusSent';
    case 'waiter_on_the_way':
      return 'client.paymentStatusWaiter';
    case 'paid':
      return 'client.paymentStatusPaid';
  }
}

export function isPaymentComplete(status: PaymentRequestStatus): boolean {
  return status === 'paid';
}
