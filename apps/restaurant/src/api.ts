import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';
import { demoRestaurantId } from '@resto-qr/config';

export const api = createApiClient('mock');
export const realtime = createRealtimeClient('mock');

export const RESTAURANT_ID = demoRestaurantId;
