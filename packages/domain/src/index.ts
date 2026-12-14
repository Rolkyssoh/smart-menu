/**
 * @resto-qr/domain — les règles métier pures, partagées.
 *
 * Ce paquet existe pour qu'une règle métier n'ait **qu'une seule** implémentation :
 * le mock in-memory (`packages/api-client`), les handlers MSW et le futur serveur
 * (`apps/api`) importent tous ce module au lieu de recopier les calculs.
 *
 * Contraintes de conception :
 *  - **aucune dépendance** (ni framework, ni stockage, ni horloge) : le package est
 *    importé par les tests exécutés in-process (type stripping de Node) et, à
 *    terme, compilé par le serveur ;
 *  - les types viennent de `@resto-qr/types` en **import de type** (rien à charger
 *    à l'exécution) ;
 *  - les fonctions sont pures : mêmes entrées → mêmes sorties, sans effet de bord.
 */
import type {
  Allergen,
  BillScope,
  Guest,
  LocalizedText,
  Order,
  OrderStatus,
  ValidationStatus,
} from '@resto-qr/types';

// ---------------------------------------------------------------------------
// Prix
// ---------------------------------------------------------------------------

/**
 * Allergènes reconnus par le contrat (`Allergen`) — liste canonique pour la validation
 * des plats et des ingrédients (une seule source, partagée serveur / mock).
 */
export const ALLERGENS = [
  'gluten',
  'lactose',
  'nuts',
  'eggs',
  'fish',
  'shellfish',
  'soy',
  'celery',
  'mustard',
  'sesame',
  'sulfites',
] as const;

export function isAllergen(value: unknown): value is Allergen {
  return typeof value === 'string' && (ALLERGENS as readonly string[]).includes(value);
}

/** Taux de TVA affiché (« Taxes (10%) » de la maquette). */
export const TAX_RATE = 0.1;

// ---------------------------------------------------------------------------
// Catégories de base du menu
// ---------------------------------------------------------------------------

/**
 * Les **4 catégories de base** présentes dans tout menu, dans cet ordre :
 * entrées, plats, boissons, desserts.
 *
 * Elles sont créées à l'ouverture d'un restaurant (et composent le menu de
 * démonstration). Chaque restaurant peut ensuite les renommer ou en ajouter
 * d'autres — elles ne sont qu'un point de départ, pas une liste fermée.
 *
 * Le client affiche les catégories du menu comme filtres sous la barre de
 * recherche : ces libellés FR servent aussi de repli pour retrouver l'icône
 * (les catégories créées à la volée n'ont pas l'id de démo).
 */
export interface BaseCategoryDefinition {
  key: 'entrees' | 'plats' | 'boissons' | 'desserts';
  position: number;
  name: LocalizedText;
}

export const BASE_CATEGORIES: readonly BaseCategoryDefinition[] = [
  {
    key: 'entrees',
    position: 1,
    name: { fr: 'Entrées', en: 'Starters', ar: 'المقبلات', es: 'Entrantes' },
  },
  {
    key: 'plats',
    position: 2,
    name: { fr: 'Plats', en: 'Main courses', ar: 'الأطباق الرئيسية', es: 'Platos principales' },
  },
  {
    key: 'boissons',
    position: 3,
    name: { fr: 'Boissons', en: 'Drinks', ar: 'المشروبات', es: 'Bebidas' },
  },
  {
    key: 'desserts',
    position: 4,
    name: { fr: 'Desserts', en: 'Desserts', ar: 'الحلويات', es: 'Postres' },
  },
];

/** Arrondi monétaire au centime (évite les 0.30000000000000004). */
export const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Ingrédient ajouté par le client : référence + quantité. */
export interface AddedIngredient {
  ingredientId: string;
  quantity: number;
}

/** Ce qu'il faut connaître d'un ingrédient pour le facturer. */
export interface PricedIngredient {
  price: number;
}

/**
 * Résolution d'une référence d'ingrédient : par identifiant (payload client) ou
 * par libellé (« sans oignon »). Chaque implémentation choisit son référentiel
 * (ingrédients du plat côté client, catalogue du restaurant côté serveur).
 */
export type IngredientLookup = (ref: string) => PricedIngredient | undefined;

/** Personnalisation demandée sur une ligne de commande. */
export interface Customization {
  added?: readonly AddedIngredient[];
  removed?: readonly string[];
}

/** Suppléments facturés pour les ingrédients ajoutés (prix unitaire × quantité). */
export function addedSurcharge(
  added: readonly AddedIngredient[],
  lookup: IngredientLookup
): number {
  return added.reduce((sum, item) => {
    const ingredient = lookup(item.ingredientId);
    return sum + (ingredient?.price ?? 0) * item.quantity;
  }, 0);
}

/** RG6 : retirer un ingrédient **payant** réduit le prix de la ligne. */
export function removedDeduction(
  removed: readonly string[],
  lookup: IngredientLookup
): number {
  return removed.reduce((sum, ref) => sum + (lookup(ref)?.price ?? 0), 0);
}

/** Prix unitaire = prix de base + suppléments ajoutés − retraits payants. */
export function computeUnitPrice(
  basePrice: number,
  customization: Customization,
  lookup: IngredientLookup
): number {
  return (
    basePrice +
    addedSurcharge(customization.added ?? [], lookup) -
    removedDeduction(customization.removed ?? [], lookup)
  );
}

/** Total d'une ligne = prix unitaire × quantité. */
export function lineTotal(unitPrice: number, quantity: number): number {
  return unitPrice * quantity;
}

/** Somme des totaux de lignes déjà chiffrées. */
export function sumLineTotals(lines: readonly { lineTotal: number }[]): number {
  return lines.reduce((sum, line) => sum + line.lineTotal, 0);
}

/** Détail d'une addition : sous-total, taxes, total. */
export interface Totals {
  subtotal: number;
  tax: number;
  total: number;
}

/** Détail d'une addition à partir du sous-total (taxes appliquées au sous-total). */
export function totalsFromSubtotal(subtotal: number): Totals {
  const roundedSubtotal = round2(subtotal);
  const tax = round2(roundedSubtotal * TAX_RATE);
  return { subtotal: roundedSubtotal, tax, total: round2(roundedSubtotal + tax) };
}

/** Détail d'une addition à partir de lignes chiffrées. */
export function totalsFromLines(lines: readonly { lineTotal: number }[]): Totals {
  return totalsFromSubtotal(sumLineTotals(lines));
}

// ---------------------------------------------------------------------------
// Cycle de vie d'une commande
// ---------------------------------------------------------------------------

/**
 * Étapes de préparation, dans l'ordre. `cancelled` / `refused` sont des issues
 * hors flux (voir `isTerminalStatus`), `served` en est la dernière étape.
 */
export const ORDER_FLOW: readonly OrderStatus[] = [
  'received',
  'in_preparation',
  'ready',
  'served',
];

/** Statuts terminaux : la commande n'évolue plus. */
const TERMINAL_STATUSES: readonly OrderStatus[] = ['cancelled', 'refused'];

/** Statuts non facturables : une commande annulée ou refusée n'entre pas dans l'addition. */
const NON_BILLABLE_STATUSES: readonly OrderStatus[] = ['cancelled', 'refused'];

export function isTerminalStatus(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function isBillableStatus(status: OrderStatus): boolean {
  return !NON_BILLABLE_STATUSES.includes(status);
}

/** Étape suivante de la préparation ; `null` pour la dernière étape ou hors flux. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  const index = ORDER_FLOW.indexOf(status);
  if (index === -1 || index === ORDER_FLOW.length - 1) return null;
  return ORDER_FLOW[index + 1] ?? null;
}

// ---------------------------------------------------------------------------
// Validation de la première commande
// ---------------------------------------------------------------------------

/**
 * La **première** commande d'une session passe par la validation du personnel ;
 * les suivantes sont acceptées directement (cahier des charges v1.1).
 */
export function initialValidation(isFirstOrderOfSession: boolean): ValidationStatus | undefined {
  return isFirstOrderOfSession ? 'pending' : undefined;
}

// ---------------------------------------------------------------------------
// Addition
// ---------------------------------------------------------------------------

/**
 * Commandes d'une session qui entrent dans l'addition, filtrées par portée :
 *  - `table` / `guests` : toutes les commandes facturables de la session ;
 *  - `guest` : uniquement celles du convive demandé.
 */
export function selectBillableOrders(
  orders: readonly Order[],
  sessionId: string,
  scope: BillScope,
  guestId?: string
): Order[] {
  return orders.filter((order) => {
    if (order.sessionId !== sessionId) return false;
    if (!isBillableStatus(order.status)) return false;
    if (scope === 'guest' && guestId) return order.guestId === guestId;
    return true;
  });
}

/** Total de l'addition : somme des totaux des commandes retenues. */
export function sumOrderTotals(orders: readonly { total: number }[]): number {
  return orders.reduce((sum, order) => sum + order.total, 0);
}

// ---------------------------------------------------------------------------
// Sessions de table
// ---------------------------------------------------------------------------

export type SessionState = 'open' | 'closed' | 'expired';

/**
 * État d'une session à un instant donné.
 *
 * Une session clôturée par le personnel l'emporte sur l'expiration (le message
 * « Session clôturée » est plus utile au client qu'un « expirée »). Une date
 * d'expiration invalide est traitée comme expirée : on ne laisse jamais une
 * session inutilisable ouverte (dégradation sûre).
 */
export function sessionState(
  session: { expiresAt: string; closedAt?: string },
  now: number
): SessionState {
  if (session.closedAt) return 'closed';
  const expiresAt = Date.parse(session.expiresAt);
  if (Number.isNaN(expiresAt) || expiresAt <= now) return 'expired';
  return 'open';
}

/** Session utilisable : ni clôturée par le personnel, ni expirée. */
export function canUseSession(
  session: { expiresAt: string; closedAt?: string },
  now: number
): boolean {
  return sessionState(session, now) === 'open';
}

// ---------------------------------------------------------------------------
// Convives
// ---------------------------------------------------------------------------

/** Prochain nom de convive : « Convive N+1 » à partir du plus grand numéro présent. */
export function nextGuestName(guests: readonly Guest[]): string {
  const max = guests.reduce((acc, guest) => {
    const match = /^Convive (\d+)$/.exec(guest.name);
    return Math.max(acc, match ? Number(match[1]) : 0);
  }, 0);
  return `Convive ${max + 1}`;
}
