import { createApiClient, createRealtimeClient } from '@resto-qr/api-client';

export const api = createApiClient('http');
export const realtime = createRealtimeClient('mock');
