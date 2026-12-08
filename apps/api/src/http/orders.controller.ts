/**
 * Commandes : passage, suivi, préparation (personnel), lignes indisponibles, paiement.
 * Routes : `packages/api-client/src/http.ts` (orders, status, payment).
 */
import { Body, Controller, Delete, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import type {
  Order,
  PaymentMode,
  PaymentRequest,
  PaymentScope,
  PlaceOrderPayload,
  UpdateOrderStatusPayload,
} from '@resto-qr/types';
import type { ApiCore } from '../core/index.ts';
import { notFound } from '../core/errors.ts';
import { API_CORE } from './api-core.provider.ts';

@Controller()
export class OrdersController {
  constructor(@Inject(API_CORE) private readonly core: ApiCore) {}

  @Post('api/orders')
  placeOrder(@Body() payload: PlaceOrderPayload): Promise<Order> {
    return this.core.placeOrder(payload);
  }

  @Get('api/orders/:orderId')
  async getOrder(@Param('orderId') orderId: string): Promise<Order> {
    const order = await this.core.getOrder(orderId);
    if (!order) throw notFound('Commande introuvable');
    return order;
  }

  @Get('api/restaurants/:restaurantId/orders')
  listOrders(@Param('restaurantId') restaurantId: string): Promise<Order[]> {
    return this.core.listOrders(restaurantId);
  }

  @Post('api/orders/:orderId/cancel')
  cancelOrder(@Param('orderId') orderId: string): Promise<Order> {
    return this.core.cancelOrder(orderId);
  }

  @Post('api/orders/:orderId/approve')
  approveOrder(@Param('orderId') orderId: string): Promise<Order> {
    return this.core.approveOrder(orderId);
  }

  @Post('api/orders/:orderId/refuse')
  refuseOrder(
    @Param('orderId') orderId: string,
    @Body() body: { reason?: string }
  ): Promise<Order> {
    return this.core.refuseOrder(orderId, body?.reason);
  }

  @Post('api/orders/:orderId/payment')
  requestPayment(
    @Param('orderId') orderId: string,
    @Body() body: { scope: PaymentScope; mode: PaymentMode; guestId?: string }
  ): Promise<PaymentRequest> {
    return this.core.requestPayment(orderId, body.scope, body.mode, body.guestId);
  }

  @Patch('api/restaurants/:restaurantId/orders/:orderId/status')
  updateOrderStatus(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @Body() payload: UpdateOrderStatusPayload
  ): Promise<Order> {
    return this.core.updateOrderStatus(restaurantId, orderId, payload);
  }

  @Post('api/restaurants/:restaurantId/orders/:orderId/lines/:lineId/unavailable')
  markLineUnavailable(
    @Param('restaurantId') restaurantId: string,
    @Param('orderId') orderId: string,
    @Param('lineId') lineId: string
  ): Promise<Order> {
    return this.core.markLineUnavailable(restaurantId, orderId, lineId);
  }

  @Delete('api/orders/:orderId/lines/:lineId/unavailable')
  cancelUnavailableLine(
    @Param('orderId') orderId: string,
    @Param('lineId') lineId: string
  ): Promise<Order> {
    return this.core.cancelUnavailableLine(orderId, lineId);
  }
}
