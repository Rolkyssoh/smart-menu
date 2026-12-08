/**
 * Validation de la 1ʳᵉ commande — feature `client-first-order-validation`.
 *
 * Le client voit l'état de la validation ; l'approbation/refus est faite par le
 * personnel (autre app).
 */
import type { Order, ValidationStatus } from '@resto-qr/types';

/** Libellé i18n de l'état de validation. */
export function validationLabelKey(status: ValidationStatus): string {
  switch (status) {
    case 'pending':
      return 'client.validationPending';
    case 'approved':
      return 'client.validationApproved';
    case 'refused':
      return 'client.validationRefused';
  }
}

/** La commande attend la validation du personnel. */
export function isAwaitingValidation(order: Pick<Order, 'validation'>): boolean {
  return order.validation === 'pending';
}

/** La commande a été refusée à la validation. */
export function isValidationRefused(order: Pick<Order, 'validation'>): boolean {
  return order.validation === 'refused';
}
