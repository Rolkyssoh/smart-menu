/**
 * Commandes, addition et alertes — le cœur métier du serveur.
 *
 * Toute la logique chiffrée vient de `@resto-qr/domain` (prix, RG6, taxes,
 * validation de la 1re commande, sélection des commandes facturables) : ce module
 * ne fait que l'ordonnancement (lecture du store, écriture de l'historique,
 * génération d'alertes). Aucun calcul de prix n'est réécrit ici.
 *
 * Le store est un **port** (`Store`) : la même logique tourne sur des tableaux en
 * mémoire (tests) ou sur PostgreSQL via Prisma (production).
 */
import type {
  Alert,
  Bill,
  BillScope,
  CreateAlertPayload,
  Order,
  OrderLine,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  UpdateOrderStatusPayload,
} from '@resto-qr/types';
import {
  computeUnitPrice,
  initialValidation,
  lineTotal,
  selectBillableOrders,
  sumLineTotals,
  sumOrderTotals,
} from '@resto-qr/domain';
import { createCatalogue } from './catalogue.ts';
import { badRequest, conflict, notFound } from './errors.ts';
import { newId, nowIso } from './ids.ts';
import { requireRestaurant } from './menu.ts';
import { requireOpenSession, requireSession } from './sessions.ts';
import type { Store } from './store.ts';

async function requireOrder(store: Store, orderId: string): Promise<Order> {
  const order = await store.findOrder(orderId);
  if (!order) throw notFound('Commande introuvable');
  return order;
}

function requireLine(order: Order, lineId: string): OrderLine {
  const line = order.lines.find((candidate) => candidate.id === lineId);
  if (!line) throw notFound('Ligne introuvable');
  return line;
}

function pushHistory(order: Order, status: Order['status'], by?: string, reason?: string): void {
  order.history.push({ status, at: nowIso(), by, reason });
}

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------

/**
 * Crée une commande. Le prix de chaque ligne est recalculé **côté serveur** à
 * partir du menu (jamais celui envoyé par le client), et la 1re commande d'une
 * session attend la validation du personnel.
 */
export async function placeOrder(store: Store, payload: PlaceOrderPayload): Promise<Order> {
  const session = await requireOpenSession(store, payload.sessionId);
  if (payload.lines.length === 0) throw badRequest('Commande vide');

  const isFirstOrderOfSession = (await store.countOrdersBySession(session.id)) === 0;
  const { dishes } = await store.getMenuData(session.restaurantId);
  const catalogue = createCatalogue(dishes);

  const lines = payload.lines.map((line): OrderLine => {
    const dish = dishes.find((candidate) => candidate.id === line.dishId);
    if (!dish) throw notFound(`Plat inconnu : ${line.dishId}`);
    if (!dish.available) throw conflict(`Plat indisponible : ${dish.name.fr}`);

    const unitPrice = computeUnitPrice(
      dish.price,
      { added: line.addedIngredients, removed: line.removedIngredients },
      catalogue.lookup
    );

    return {
      id: newId('line'),
      dishId: dish.id,
      dishName: dish.name.fr,
      quantity: line.quantity,
      removedIngredients: [...line.removedIngredients],
      addedIngredients: line.addedIngredients.map((added) => {
        const ingredient = catalogue.resolve(added.ingredientId);
        return {
          ingredientId: added.ingredientId,
          name: ingredient?.name.fr ?? added.ingredientId,
          quantity: added.quantity,
          surcharge: (ingredient?.price ?? 0) * added.quantity,
        };
      }),
      note: line.note,
      unitPrice,
      lineTotal: lineTotal(unitPrice, line.quantity),
    };
  });

  const order: Order = {
    id: newId('order'),
    number: await store.nextOrderNumber(session.restaurantId),
    restaurantId: session.restaurantId,
    tableId: session.tableId,
    tableNumber: session.tableNumber,
    sessionId: session.id,
    deviceId: payload.deviceId,
    guestId: payload.guestId,
    status: 'received',
    validation: initialValidation(isFirstOrderOfSession),
    lines,
    total: sumLineTotals(lines),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    history: [],
  };
  pushHistory(order, 'received', 'client');

  await store.createOrder(order);
  return order;
}

export async function getOrder(store: Store, orderId: string): Promise<Order | undefined> {
  return store.findOrder(orderId);
}

export async function listOrders(store: Store, restaurantId: string): Promise<Order[]> {
  await requireRestaurant(store, restaurantId);
  const orders = await store.listOrdersByRestaurant(restaurantId);
  return [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Tableau de préparation (personnel) : chaque changement est tracé dans l'historique. */
export async function updateOrderStatus(
  store: Store,
  restaurantId: string,
  orderId: string,
  payload: UpdateOrderStatusPayload
): Promise<Order> {
  await requireRestaurant(store, restaurantId);
  const order = await requireOrder(store, orderId);

  order.status = payload.status;
  order.updatedAt = nowIso();
  pushHistory(order, payload.status, 'personnel', payload.reason);

  await store.saveOrder(order);
  return order;
}

/** Annulation par le client. */
export async function cancelOrder(store: Store, orderId: string): Promise<Order> {
  const order = await requireOrder(store, orderId);

  order.status = 'cancelled';
  order.updatedAt = nowIso();
  pushHistory(order, 'cancelled', 'client');

  await store.saveOrder(order);
  return order;
}

/** Validation de la 1re commande d'une session : ne change pas le statut de préparation. */
export async function approveOrder(store: Store, orderId: string): Promise<Order> {
  const order = await requireOrder(store, orderId);

  order.validation = 'approved';
  order.updatedAt = nowIso();

  await store.saveOrder(order);
  return order;
}

/** Refus de la 1re commande : la commande est refusée, avec un motif facultatif. */
export async function refuseOrder(
  store: Store,
  orderId: string,
  reason?: string
): Promise<Order> {
  const order = await requireOrder(store, orderId);

  order.validation = 'refused';
  order.status = 'refused';
  order.updatedAt = nowIso();
  pushHistory(order, 'refused', 'personnel', reason);

  await store.saveOrder(order);
  return order;
}

/** Le personnel signale une ligne en rupture ; le total n'est pas encore modifié. */
export async function markLineUnavailable(
  store: Store,
  restaurantId: string,
  orderId: string,
  lineId: string
): Promise<Order> {
  await requireRestaurant(store, restaurantId);
  const order = await requireOrder(store, orderId);
  const line = requireLine(order, lineId);

  line.unavailable = true;
  order.updatedAt = nowIso();

  await store.saveOrder(order);
  return order;
}

/** Le client retire une ligne signalée indisponible : le total est recalculé. */
export async function cancelUnavailableLine(
  store: Store,
  orderId: string,
  lineId: string
): Promise<Order> {
  const order = await requireOrder(store, orderId);
  const line = requireLine(order, lineId);
  if (!line.unavailable) throw conflict('La ligne n’est pas signalée indisponible');

  order.lines = order.lines.filter((candidate) => candidate.id !== lineId);
  order.total = sumLineTotals(order.lines);
  order.updatedAt = nowIso();

  await store.saveOrder(order);
  return order;
}

// ---------------------------------------------------------------------------
// Addition & paiement
// ---------------------------------------------------------------------------

/** Addition de la session, filtrée par portée (table, convive, convives). */
export async function getBill(
  store: Store,
  sessionId: string,
  scope: BillScope,
  guestId?: string
): Promise<Bill> {
  const session = await requireSession(store, sessionId);
  const orders = await store.listOrdersBySession(sessionId);
  const billable = selectBillableOrders(orders, sessionId, scope, guestId);

  return {
    sessionId,
    tableNumber: session.tableNumber,
    scope,
    guestId,
    orderCount: billable.length,
    total: sumOrderTotals(billable),
  };
}

/**
 * Demande de paiement : crée un `PaymentRequest` et l'alerte correspondante côté
 * restaurant. En mode sans table, l'alerte est identifiée par le numéro de commande.
 */
/**
 * Demande de paiement : crée un `PaymentRequest` et l'alerte correspondante côté
 * restaurant. En mode sans table, l'alerte est identifiée par le numéro de commande.
 *
 * Renvoie l'alerte en plus de la demande : la façade la publie sur le canal temps réel
 * (le cas d'usage, lui, ne connaît pas le bus).
 */
export async function requestPayment(
  store: Store,
  orderId: string,
  scope: PaymentScope,
  mode: PaymentMode,
  guestId?: string
): Promise<{ request: PaymentRequest; alert: Alert }> {
  const order = await requireOrder(store, orderId);

  const request: PaymentRequest = {
    id: newId('pay'),
    orderId,
    tableNumber: order.tableNumber,
    guestId,
    mode,
    scope,
    status: 'sent',
    createdAt: nowIso(),
  };
  await store.createPaymentRequest(request);

  const alert: Alert = {
    id: newId('alert'),
    restaurantId: order.restaurantId,
    type: 'payment_request',
    tableNumber: order.tableNumber,
    orderNumber: order.tableNumber ? undefined : order.number,
    guestId,
    mode,
    createdAt: nowIso(),
    handled: false,
  };
  await store.createAlert(alert);

  return { request, alert };
}

// ---------------------------------------------------------------------------
// Alertes (appel serveur, addition)
// ---------------------------------------------------------------------------

/**
 * Alerte levée par le client. Une alerte doit toujours être identifiable :
 * par sa table, ou à défaut par son numéro de commande (QR unique).
 */
export async function createAlert(store: Store, payload: CreateAlertPayload): Promise<Alert> {
  // Le client peut envoyer le slug public : l'alerte est rattachée à l'id réel.
  const restaurant = await requireRestaurant(store, payload.restaurantId);
  if (payload.tableNumber == null && payload.orderNumber == null) {
    throw badRequest('Alerte sans identifiant (table ou numéro de commande)');
  }

  const alert: Alert = {
    id: newId('alert'),
    restaurantId: restaurant.id,
    type: payload.type,
    tableNumber: payload.tableNumber,
    orderNumber: payload.orderNumber,
    guestId: payload.guestId,
    mode: payload.mode,
    createdAt: nowIso(),
    handled: false,
  };
  await store.createAlert(alert);
  return alert;
}

export async function listAlerts(store: Store, restaurantId: string): Promise<Alert[]> {
  await requireRestaurant(store, restaurantId);
  const alerts = await store.listAlerts(restaurantId);
  return [...alerts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function handleAlert(store: Store, alertId: string): Promise<void> {
  const alert = await store.findAlert(alertId);
  if (!alert) throw notFound('Alerte introuvable');
  await store.markAlertHandled(alertId);
}
