/**
 * Chronologie de suivi de commande — feature `client-order-tracking`.
 *
 * Le calcul est extrait de `pages/Order.tsx` pour être testable sans DOM.
 */
import type { Order, OrderStatus, OrderStatusChange } from '@resto-qr/types';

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

/**
 * Titre de l'écran de suivi : « Commande reçue ! » reste affiché jusqu'à la remise
 * (« servie »), où il devient « Terminé ! ».
 */
export function orderTitleKey(status: OrderStatus): string {
  return status === 'served' ? 'client.orderFinishedTitle' : 'client.orderReceivedTitle';
}

/**
 * Intention visuelle du message de suivi :
 *  - `waiting` : en attente (validation ou préparation) ;
 *  - `success` : commande validée / en préparation ;
 *  - `ready` : prête, service imminent ;
 *  - `served` : servie → « Bon appétit ! » mis en avant (gras, couleur du cœur favori
 *    plein — `text-terracotta`) ;
 *  - `error` : refusée ou annulée.
 */
export type OrderFeedbackTone = 'waiting' | 'success' | 'ready' | 'served' | 'error';

export interface OrderFeedback {
  /** Clé i18n du message affiché sous le titre. */
  labelKey: string;
  tone: OrderFeedbackTone;
}

/**
 * Message de suivi **dynamique**, piloté par le statut de la commande (et l'état de
 * validation tant qu'elle est « reçue ») :
 *
 *  - reçue, validation en attente → « En attente de validation par le personnel » ;
 *  - reçue, validée → « Commande validée » ;
 *  - reçue, sans validation requise (commande suivante) → « En attente de préparation » ;
 *  - en préparation → « Commande validée » ;
 *  - prête → « Vous serez bientôt servis » ;
 *  - servie → « Bon appétit ! » (mis en avant) ;
 *  - refusée → « Commande refusée » ; annulée → « Commande annulée ».
 */
export function orderFeedback(order: Pick<Order, 'status' | 'validation'>): OrderFeedback | null {
  switch (order.status) {
    case 'received':
      if (order.validation === 'pending') {
        return { labelKey: 'client.validationPending', tone: 'waiting' };
      }
      if (order.validation === 'approved') {
        return { labelKey: 'client.validationApproved', tone: 'success' };
      }
      return { labelKey: 'client.orderWaiting', tone: 'waiting' };
    case 'in_preparation':
      return { labelKey: 'client.validationApproved', tone: 'success' };
    case 'ready':
      return { labelKey: 'client.orderAlmostServed', tone: 'ready' };
    case 'served':
      return { labelKey: 'client.bonAppetit', tone: 'served' };
    case 'refused':
      return { labelKey: 'client.validationRefused', tone: 'error' };
    case 'cancelled':
      return { labelKey: 'client.orderCancelled', tone: 'error' };
    default:
      return null;
  }
}
