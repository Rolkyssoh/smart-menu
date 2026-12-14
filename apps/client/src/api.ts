import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';
import { getRealtimeSession } from './services/realtime-session';

/**
 * Parcours de commande : **API réelle** (`/api`, proxifiée vers le serveur Nest en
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

/**
 * Le restaurant n'est **plus** un identifiant global calculé au chargement de la page :
 * il vient de l'URL (`/r/:slug`, paramètre de route) et est fourni au store par
 * `AppProvider` (`restaurantRef`). Il n'existe aucun repli sur un restaurant de
 * démonstration : une adresse sans slug (`/`) n'affiche pas d'interface de restaurant.
 */
