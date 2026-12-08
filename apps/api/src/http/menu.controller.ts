/**
 * Menu, disponibilité des plats et plan de salle.
 * Routes : `packages/api-client/src/http.ts` (GET menu, PATCH availability, GET tables).
 */
import { Body, Controller, Get, Inject, Param, Patch } from '@nestjs/common';
import type { Menu, Table } from '@resto-qr/types';
import type { ApiCore } from '../core/index.ts';
import { API_CORE } from './api-core.provider.ts';

@Controller('api/restaurants/:restaurantId')
export class MenuController {
  constructor(@Inject(API_CORE) private readonly core: ApiCore) {}

  @Get('menu')
  getMenu(@Param('restaurantId') restaurantId: string): Promise<Menu> {
    return this.core.getMenu(restaurantId);
  }

  @Patch('dishes/:dishId/availability')
  async setDishAvailability(
    @Param('restaurantId') restaurantId: string,
    @Param('dishId') dishId: string,
    @Body() body: { available: boolean }
  ): Promise<void> {
    await this.core.setDishAvailability(restaurantId, dishId, body.available);
  }

  @Get('tables')
  listTables(@Param('restaurantId') restaurantId: string): Promise<Table[]> {
    return this.core.listTables(restaurantId);
  }
}
