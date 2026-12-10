/**
 * Appareils anonymes, favoris et historique par appareil.
 * Routes : `packages/api-client/src/http.ts` (client anonyme, aucun jeton requis).
 */
import { Body, Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import type { Device, Favorite, Order, RegisterDevicePayload } from '@resto-qr/types';
import type { ApiCore } from '../core/index.ts';
import { API_CORE } from './api-core.provider.ts';

@Controller('api/devices')
export class DevicesController {
  constructor(@Inject(API_CORE) private readonly core: ApiCore) {}

  @Post()
  register(@Body() body: RegisterDevicePayload): Promise<Device> {
    return this.core.registerDevice(body);
  }

  @Get(':deviceId')
  get(@Param('deviceId') deviceId: string): Promise<Device | undefined> {
    return this.core.getDevice(deviceId);
  }

  @Get(':deviceId/favorites')
  listFavorites(@Param('deviceId') deviceId: string): Promise<Favorite[]> {
    return this.core.listFavorites(deviceId);
  }

  @Post(':deviceId/favorites')
  addFavorite(
    @Param('deviceId') deviceId: string,
    @Body() body: { dishId?: unknown }
  ): Promise<Favorite> {
    return this.core.addFavorite(deviceId, typeof body?.dishId === 'string' ? body.dishId : '');
  }

  @Delete(':deviceId/favorites/:dishId')
  async removeFavorite(
    @Param('deviceId') deviceId: string,
    @Param('dishId') dishId: string
  ): Promise<void> {
    await this.core.removeFavorite(deviceId, dishId);
  }

  @Get(':deviceId/orders')
  listOrders(@Param('deviceId') deviceId: string): Promise<Order[]> {
    return this.core.listOrdersByDevice(deviceId);
  }
}
