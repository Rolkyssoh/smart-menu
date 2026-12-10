import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';
import { demoRestaurantId, demoTableId } from '@resto-qr/config';
import { parseQrTarget } from './services/qr';

export const api = createApiClient('mock');
export const realtime = createRealtimeClient('mock');

// Identité visuelle : le logo enregistré par l'admin vit dans l'API réelle, alors que
// le parcours de commande tourne encore sur le mock (voir services/branding.ts).
export const brandingApi = createApiClient('http');

// Le QR code encode le restaurant (et la table si la gestion de table est active).
// Sans QR (démo), on retombe sur les identifiants de démonstration ; un QR sans
// table active le mode « sans table » (session non rattachée à une table).
const qrTarget = parseQrTarget(window.location.search);

export const RESTAURANT_ID = qrTarget?.restaurantId ?? demoRestaurantId;
export const TABLE_ID: string | undefined = qrTarget ? qrTarget.tableId : demoTableId;
