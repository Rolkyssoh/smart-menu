import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';
import { demoRestaurantId, demoTableId } from '@resto-qr/config';
import { parseQrTarget } from './services/qr';
import { getRealtimeSession } from './services/realtime-session';

/**
 * Parcours de commande : **API réelle** (`/api`, proxifié vers le serveur Nest en
 * développement — voir `vite.config.ts`). Le mock in-memory reste utilisé par les
 * tests unitaires, qui instancient la façade directement.
 */
export const api = createApiClient('http');

/**
 * Temps réel : canal WebSocket du serveur (`/ws`, proxifié par Vite en dev).
 * Le client QR est anonyme : sa **session de table** sert de credential (fournie par
 * le store au moment de sa création, relue à chaque (re)connexion).
 */
export const realtime = createRealtimeClient('http', getRealtimeSession);

// Le QR code encode le restaurant (slug public, URL `/r/<slug>`, ou format historique
// `?resto=<id>`) et la table si la gestion de table est active. Sans QR (démo), on
// retombe sur les identifiants de démonstration ; un QR sans table active le mode
// « sans table » (session non rattachée à une table).
const qrTarget = parseQrTarget(window.location.href);

/**
 * Identifiant public du restaurant : son **slug** (`/r/<slug>`) ou, en format historique,
 * son id. Les routes publiques de l'API acceptent les deux (`requireRestaurant` résout
 * par id puis par slug) et enregistrent toujours l'id réel (sessions, commandes, alertes).
 */
export const RESTAURANT_ID = qrTarget?.restaurant ?? demoRestaurantId;
export const TABLE_ID: string | undefined = qrTarget ? qrTarget.tableId : demoTableId;
