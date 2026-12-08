/**
 * Chronologie de suivi de commande — feature `client-order-tracking`.
 *
 * Le calcul est extrait de `pages/Order.tsx` pour être testable sans DOM.
 */
import type { OrderStatus, OrderStatusChange } from '@resto-qr/types';

/** Étapes visibles par le client, dans l'ordre du cycle de vie. */
export const ORDER_FLOW = ['received', 'in_preparation', 'ready', 'served'] as const;

export type OrderFlowStatus = (typeof ORDER_FLOW)[number];

export type OrderStepState = 'done' | 'current' | 'todo';

export interface OrderTimelineStep {
  status: OrderFlowStatus;
  /** Clé i18n du libellé de l'étape. */
  labelKey: string;
  index: number;
  state: OrderStepState;
  /** Horodatage du passage à ce statut (depuis l'historique), si connu. */
  at?: string;
}

const STEP_LABELS: Record<OrderFlowStatus, string> = {
  received: 'client.stepReceived',
  in_preparation: 'client.stepPreparing',
  ready: 'client.stepReady',
  served: 'client.stepServed',
};

/** Nombre d'étapes validées (le statut courant compte comme validé). */
export function orderProgress(status: OrderStatus): number {
  const index = ORDER_FLOW.indexOf(status as OrderFlowStatus);
  return index < 0 ? 0 : index + 1;
}

/** Statut terminal : la commande n'évoluera plus. */
export function isTerminalOrder(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'refused';
}

/** Le client peut modifier sa commande tant qu'elle est au statut « reçue ». */
export function canModifyOrder(status: OrderStatus): boolean {
  return status === 'received';
}

/** Le client peut annuler tant qu'elle est « reçue » ; ensuite, seul le personnel. */
export function canCancelOrder(status: OrderStatus): boolean {
  return status === 'received';
}

/**
 * Chronologie affichée : les étapes avant le statut courant sont validées,
 * l'étape suivante est « en cours », les autres sont à venir.
 * Pour une commande annulée/refusée, aucune étape n'est en cours.
 */
export function orderTimeline(
  status: OrderStatus,
  history: readonly OrderStatusChange[] = []
): OrderTimelineStep[] {
  const terminal = isTerminalOrder(status);
  const doneCount = terminal ? 0 : orderProgress(status);

  return ORDER_FLOW.map((flowStatus, index) => {
    const state: OrderStepState = terminal
      ? 'todo'
      : index < doneCount
        ? 'done'
        : index === doneCount && doneCount < ORDER_FLOW.length
          ? 'current'
          : 'todo';

    const at = history.find((change) => change.status === flowStatus)?.at;
    return { status: flowStatus, labelKey: STEP_LABELS[flowStatus], index, state, at };
  });
}
