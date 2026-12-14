/**
 * Contrat partagé de l'application — cahier des charges v1.1.
 * Ce package ne contient QUE des types (aucun code d'exécution).
 * Il est la source de vérité partagée entre les 3 apps et le futur back-end.
 */

// ---------------------------------------------------------------------------
// Enums / unions
// ---------------------------------------------------------------------------

/** Cycle de vie d'une commande (section 6 du cahier des charges). */
export type OrderStatus =
  | 'draft' // brouillon : panier en cours côté client
  | 'received' // reçue : commande validée, visible côté restaurant
  | 'in_preparation' // en préparation
  | 'ready' // prête : en attente de service
  | 'served' // servie : remise au client
  | 'cancelled' // annulée (état terminal)
  | 'refused'; // refusée (état terminal)

/** Validation de la 1re commande d'une session par le personnel. */
export type ValidationStatus = 'pending' | 'approved' | 'refused';

/** Rôles du système (section 3). */
export type Role = 'client' | 'server' | 'kitchen' | 'manager' | 'platform_admin';

export type PaymentMode = 'cash' | 'card';

export type PaymentRequestStatus = 'sent' | 'waiter_on_the_way' | 'paid';

export type PaymentScope = 'table' | 'guest' | 'guests';

export type LanguageCode = 'fr' | 'en' | 'ar' | 'es';

export type Currency = 'MAD' | 'EUR' | 'USD';

export type Allergen =
  | 'gluten'
  | 'lactose'
  | 'nuts'
  | 'eggs'
  | 'fish'
  | 'shellfish'
  | 'soy'
  | 'celery'
  | 'mustard'
  | 'sesame'
  | 'sulfites';

export type TableStatus = 'free' | 'occupied' | 'closed';

export type AlertType =
  | 'call_waiter'
  | 'bill_request'
  | 'payment_request'
  | 'order_timeout';

export type SubscriptionPlan = 'basic' | 'advanced';

export type SubscriptionStatus = 'trial' | 'active' | 'suspended';

// ---------------------------------------------------------------------------
// Entités
// ---------------------------------------------------------------------------

/** Texte localisé (FR/EN/AR/ES). Au minimum `fr` est présent. */
export interface LocalizedText {
  fr: string;
  en?: string;
  ar?: string;
  es?: string;
}

export interface RestaurantSettings {
  alertDelaySeconds: number;
  cancellationRules: string;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  currency: Currency;
  logoUrl?: string;
  address?: string;
  settings: RestaurantSettings;
  archivedAt?: string;
}

/**
 * Profil public d'un restaurant : ce que les interfaces client et terminal affichent
 * (emblème, nom). Les réglages internes du restaurant n'en font pas partie.
 */
export interface RestaurantProfile {
  id: string;
  name: string;
  slug: string;
  currency: Currency;
  logoUrl?: string;
}

export interface Category {
  id: string;
  restaurantId: string;
  name: LocalizedText;
  position: number;
}

export interface Ingredient {
  id: string;
  name: LocalizedText;
  /** Prix du supplément (0 si gratuit). Le retrait d'un ingrédient payant réduit le prix (RG6). */
  price: number;
  removable: boolean;
  optional: boolean;
  allergen?: Allergen;
  available: boolean;
}

export interface Dish {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  photoUrl?: string;
  allergens: Allergen[];
  ingredients: Ingredient[];
  available: boolean;
  /** Note moyenne affichée côté client (0–5). */
  rating?: number;
  /** Nombre d'avis (affiché entre parenthèses). */
  reviewCount?: number;
}

export interface Menu {
  restaurantId: string;
  categories: Category[];
  dishes: Dish[];
}

// ---------------------------------------------------------------------------
// Menu — payloads d'écriture (CRUD gérant)
// ---------------------------------------------------------------------------

/** Création d'une catégorie ; sans `position`, elle est ajoutée en fin de menu. */
export interface CategoryWritePayload {
  name: LocalizedText;
  position?: number;
}

export type UpdateCategoryPayload = Partial<CategoryWritePayload>;

/**
 * Création d'un plat. `ingredientIds` remplace la liste des ingrédients rattachés
 * (ids issus du catalogue `GET …/ingredients`) ; `available` vaut `true` par défaut.
 */
export interface DishWritePayload {
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  photoUrl?: string | null;
  allergens?: Allergen[];
  ingredientIds?: string[];
  available?: boolean;
}

export type UpdateDishPayload = Partial<DishWritePayload>;

/** Création d'un ingrédient du catalogue du restaurant. */
export interface IngredientWritePayload {
  name: LocalizedText;
  price?: number;
  removable?: boolean;
  optional?: boolean;
  allergen?: Allergen | null;
  available?: boolean;
}

export type UpdateIngredientPayload = Partial<IngredientWritePayload>;

export interface Table {
  id: string;
  restaurantId: string;
  number: number;
  qrCodeUrl: string;
  status: TableStatus;
}

export interface Guest {
  id: string;
  name: string; // « Convive 1 », « Convive 2 », …
}

export interface Session {
  id: string;
  restaurantId: string;
  /** Absent lorsque la gestion de table est désactivée (QR unique du restaurant). */
  tableId?: string;
  tableNumber?: number;
  guests: Guest[];
  createdAt: string;
  expiresAt: string;
  /** Horodatage de clôture par le personnel (table libérée). */
  closedAt?: string;
}

export interface OrderLineIngredient {
  ingredientId: string;
  name: string;
  quantity: number;
  surcharge: number;
}

export interface OrderLine {
  id: string;
  dishId: string;
  dishName: string;
  quantity: number;
  /** Noms des ingrédients retirés (« sans oignon »). */
  removedIngredients: string[];
  addedIngredients: OrderLineIngredient[];
  note?: string;
  unitPrice: number;
  lineTotal: number;
  /** Signalée indisponible par le personnel : le client peut retirer la ligne. */
  unavailable?: boolean;
}

export interface OrderStatusChange {
  status: OrderStatus;
  at: string;
  by?: string;
  reason?: string; // motif pour annulée/refusée
}

export interface Order {
  id: string;
  number: number;
  restaurantId: string;
  /** Absents lorsque la gestion de table est désactivée. */
  tableId?: string;
  tableNumber?: number;
  /** Session à laquelle la commande appartient (absente pour les données de démo). */
  sessionId?: string;
  /** Device anonyme qui a passé la commande (historique par appareil). */
  deviceId?: string;
  guestId?: string;
  status: OrderStatus;
  /** Présent seulement pour la 1re commande d'une session (validation du personnel). */
  validation?: ValidationStatus;
  lines: OrderLine[];
  total: number;
  createdAt: string;
  updatedAt: string;
  history: OrderStatusChange[];
}

export interface PaymentRequest {
  id: string;
  orderId: string;
  tableNumber?: number;
  guestId?: string;
  mode: PaymentMode;
  scope: PaymentScope;
  status: PaymentRequestStatus;
  createdAt: string;
}

export interface User {
  id: string;
  email?: string;
  /** absent pour un admin plateforme. */
  restaurantId?: string;
  role: Role;
  name: string;
  active: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthSession {
  accessToken: string;
  expiresAt: string;
  user: User;
}

export interface RestaurantWritePayload {
  name: string;
  slug: string;
  currency: Currency;
  logoUrl?: string;
  address?: string;
  settings: RestaurantSettings;
}

export interface CreateRestaurantPayload extends RestaurantWritePayload {
  manager: {
    name: string;
    email: string;
    password: string;
  };
}

export type UpdateRestaurantPayload = Partial<
  Omit<RestaurantWritePayload, 'logoUrl' | 'address'>
> & {
  logoUrl?: string | null;
  address?: string | null;
};

export interface CreateStaffUserPayload {
  name: string;
  email: string;
  password: string;
  role: Exclude<Role, 'client' | 'platform_admin'>;
}

export interface UpdateStaffUserPayload {
  name?: string;
  email?: string;
  password?: string;
  active?: boolean;
}

export interface Subscription {
  id: string;
  restaurantId: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  startedAt: string;
  renewsAt: string;
}

export interface Alert {
  id: string;
  restaurantId: string;
  type: AlertType;
  /** Absent en mode sans table (alerte identifiée par la commande). */
  tableNumber?: number;
  /** Numéro de commande quand la gestion de table est désactivée. */
  orderNumber?: number;
  guestId?: string;
  mode?: PaymentMode;
  createdAt: string;
  handled: boolean;
}

/** Payload d'une alerte créée par le client (appel serveur, demande d'addition…). */
export interface CreateAlertPayload {
  restaurantId: string;
  type: AlertType;
  tableNumber?: number;
  /** Identifiant alternatif en mode sans table. */
  orderNumber?: number;
  guestId?: string;
  mode?: PaymentMode;
}

/** Portée de l'addition demandée par le client. */
export type BillScope = 'table' | 'guest' | 'guests';

/**
 * Événements temps réel poussés par le serveur sur le canal WebSocket.
 *
 * Contrat partagé : le serveur les émet (`apps/api/src/core/events.ts`), les façades
 * client les consomment (`RealtimeClient.subscribe`). Chaque événement porte de quoi
 * savoir à quel restaurant il appartient (`order.restaurantId` / `alert.restaurantId`).
 */
export type RealtimeEvent =
  | { type: 'order_created'; order: Order }
  | { type: 'order_updated'; order: Order }
  | { type: 'alert_created'; alert: Alert }
  /** Le menu du restaurant a changé (catégorie, plat, disponibilité, ingrédient). */
  | { type: 'menu_updated'; restaurantId: string };

/** Addition d'une session (toute la table ou un convive). */
export interface Bill {
  sessionId: string;
  tableNumber?: number;
  scope: BillScope;
  guestId?: string;
  orderCount: number;
  total: number;
}

/** Type d'appareil enregistré. */
export type DeviceType = 'client' | 'staff';

/** Appareil anonyme (device client sans compte utilisateur). */
export interface Device {
  id: string;
  type: DeviceType;
  platform?: string;
  /** Absent pour un device client (aucun compte lié). */
  userId?: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface RegisterDevicePayload {
  id: string;
  type: DeviceType;
  platform?: string;
  userId?: string;
}

/** Plat mis en favori par un device (favoris retrouvés à chaque visite). */
export interface Favorite {
  deviceId: string;
  dishId: string;
  createdAt: string;
}

export interface StatsSummary {
  topDishes: { dishName: string; count: number }[];
  avgPreparationSeconds: number;
  revenueByPeriod: { period: string; amount: number }[];
  peakHours: { hour: number; count: number }[];
}

// ---------------------------------------------------------------------------
// Payloads (entrées de l'API)
// ---------------------------------------------------------------------------

export interface DraftOrderLine {
  dishId: string;
  quantity: number;
  removedIngredients: string[];
  addedIngredients: { ingredientId: string; quantity: number }[];
  note?: string;
}

export interface PlaceOrderPayload {
  sessionId: string;
  guestId?: string;
  /** Device anonyme du client (rattache la commande à son appareil). */
  deviceId?: string;
  lines: DraftOrderLine[];
}

export interface UpdateOrderStatusPayload {
  status: OrderStatus;
  reason?: string;
}
