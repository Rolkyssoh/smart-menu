import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';

export const api = createApiClient('http');
/** Temps réel : canal WebSocket du serveur (`/ws`, proxifié par Vite en dev). */
export const realtime = createRealtimeClient('http');
