import { http, HttpResponse } from 'msw';
import type { CreateAlertPayload, RegisterDevicePayload } from '@resto-qr/types';
import { getMockApiClient } from './mock';

/**
 * Intégration MSW (Mock Service Worker) : les mêmes règles métier du mock
 * in-memory, exposées au niveau réseau. Les apps peuvent appeler
 * `startMockWorker()` pour intercepter les requêtes `fetch('/api/...')`
 * sans toucher à leur code de production.
 */

const api = getMockApiClient();

export const handlers = [
  // ---- client ----
  http.get('/api/restaurants/:restaurantId', async ({ params }) =>
    HttpResponse.json(await api.getRestaurantProfile(String(params.restaurantId)))
  ),
  http.get('/api/restaurants/:restaurantId/menu', async ({ params }) =>
    HttpResponse.json(await api.getMenu(String(params.restaurantId)))
  ),
  http.post('/api/restaurants/:restaurantId/sessions', async ({ params, request }) => {
    const body = (await request.json()) as { tableId?: string };
    return HttpResponse.json(await api.createSession(String(params.restaurantId), body.tableId));
  }),
  http.get('/api/sessions/:sessionId', async ({ params }) => {
    const session = await api.getSession(String(params.sessionId));
    return session ? HttpResponse.json(session) : HttpResponse.json(null, { status: 404 });
  }),
  http.post('/api/sessions/:sessionId/guests', async ({ params }) =>
    HttpResponse.json(await api.addGuest(String(params.sessionId)))
  ),
  http.delete('/api/sessions/:sessionId/guests/:guestId', async ({ params }) => {
    await api.removeGuest(String(params.sessionId), String(params.guestId));
    return new HttpResponse(null, { status: 204 });
  }),
  http.post('/api/sessions/:sessionId/close', async ({ params }) =>
    HttpResponse.json(await api.closeSession(String(params.sessionId)))
  ),
  http.post('/api/orders', async ({ request }) => {
    const body = (await request.json()) as Parameters<typeof api.placeOrder>[0];
    return HttpResponse.json(await api.placeOrder(body));
  }),
  http.post('/api/orders/:orderId/approve', async ({ params }) =>
    HttpResponse.json(await api.approveOrder(String(params.orderId)))
  ),
  http.post('/api/orders/:orderId/refuse', async ({ params, request }) => {
    const body = (await request.json()) as { reason?: string };
    return HttpResponse.json(await api.refuseOrder(String(params.orderId), body.reason));
  }),
  http.post(
    '/api/restaurants/:restaurantId/orders/:orderId/lines/:lineId/unavailable',
    async ({ params }) =>
      HttpResponse.json(
        await api.markLineUnavailable(
          String(params.restaurantId),
          String(params.orderId),
          String(params.lineId)
        )
      )
  ),
  http.delete('/api/orders/:orderId/lines/:lineId/unavailable', async ({ params }) =>
    HttpResponse.json(
      await api.cancelUnavailableLine(String(params.orderId), String(params.lineId))
    )
  ),
  http.get('/api/orders/:orderId', async ({ params }) => {
    const order = await api.getOrder(String(params.orderId));
    return order ? HttpResponse.json(order) : HttpResponse.json(null, { status: 404 });
  }),
  http.post('/api/orders/:orderId/payment', async ({ params, request }) => {
    const body = (await request.json()) as {
      scope: Parameters<typeof api.requestPayment>[1];
      mode: Parameters<typeof api.requestPayment>[2];
      guestId?: string;
    };
    return HttpResponse.json(
      await api.requestPayment(String(params.orderId), body.scope, body.mode, body.guestId)
    );
  }),
  http.post('/api/alerts', async ({ request }) => {
    const body = (await request.json()) as CreateAlertPayload;
    return HttpResponse.json(await api.createAlert(body));
  }),
  http.get('/api/sessions/:sessionId/bill', async ({ params, request }) => {
    const url = new URL(request.url);
    const scope = (url.searchParams.get('scope') ?? 'table') as Parameters<typeof api.getBill>[1];
    const guestId = url.searchParams.get('guestId') ?? undefined;
    return HttpResponse.json(await api.getBill(String(params.sessionId), scope, guestId));
  }),
  http.post('/api/devices', async ({ request }) => {
    const body = (await request.json()) as RegisterDevicePayload;
    return HttpResponse.json(await api.registerDevice(body));
  }),
  http.get('/api/devices/:deviceId', async ({ params }) => {
    const device = await api.getDevice(String(params.deviceId));
    return device ? HttpResponse.json(device) : HttpResponse.json(null, { status: 404 });
  }),
  http.get('/api/devices/:deviceId/favorites', async ({ params }) =>
    HttpResponse.json(await api.listFavorites(String(params.deviceId)))
  ),
  http.post('/api/devices/:deviceId/favorites', async ({ params, request }) => {
    const body = (await request.json()) as { dishId: string };
    return HttpResponse.json(await api.addFavorite(String(params.deviceId), body.dishId));
  }),
  http.delete('/api/devices/:deviceId/favorites/:dishId', async ({ params }) => {
    await api.removeFavorite(String(params.deviceId), String(params.dishId));
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('/api/devices/:deviceId/orders', async ({ params }) =>
    HttpResponse.json(await api.listOrdersByDevice(String(params.deviceId)))
  ),

  // ---- restaurant ----
  http.get('/api/restaurants/:restaurantId/orders', async ({ params }) =>
    HttpResponse.json(await api.listOrders(String(params.restaurantId)))
  ),
  http.patch('/api/restaurants/:restaurantId/orders/:orderId/status', async ({ params, request }) => {
    const body = (await request.json()) as Parameters<typeof api.updateOrderStatus>[2];
    return HttpResponse.json(
      await api.updateOrderStatus(String(params.restaurantId), String(params.orderId), body)
    );
  }),
  http.get('/api/restaurants/:restaurantId/tables', async ({ params }) =>
    HttpResponse.json(await api.listTables(String(params.restaurantId)))
  ),
  http.get('/api/restaurants/:restaurantId/alerts', async ({ params }) =>
    HttpResponse.json(await api.listAlerts(String(params.restaurantId)))
  ),
  http.get('/api/restaurants/:restaurantId/stats', async ({ params }) =>
    HttpResponse.json(await api.getStats(String(params.restaurantId)))
  ),

  // ---- admin ----
  http.get('/api/restaurants', async () => HttpResponse.json(await api.listRestaurants())),
  http.get('/api/subscriptions', async () => HttpResponse.json(await api.listSubscriptions())),
];

/** Démarre le service worker MSW dans le navigateur. */
export async function startMockWorker() {
  const { setupWorker } = await import('msw/browser');
  const worker = setupWorker(...handlers);
  await worker.start({ onUnhandledRequest: 'bypass' });
  return worker;
}
