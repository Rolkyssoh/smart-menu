/**
 * Menu, disponibilité des plats et plan de salle.
 * Routes : `packages/api-client/src/http.ts` (GET menu, PATCH availability, GET tables).
 */
import { Body, Controller, Get, Inject, Param, Patch, UseGuards } from '@nestjs/common';
import type { Menu, RestaurantProfile, Table, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { badRequest } from '../core/errors.ts';
import type { ApiCore } from '../core/index.ts';
import { API_CORE, AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';

@Controller('api/restaurants/:restaurantId')
export class MenuController {
  constructor(
    @Inject(API_CORE) private readonly core: ApiCore,
    @Inject(AUTH_CORE) private readonly auth: AuthCore
  ) {}

  /** Profil public (nom, logo) : en-tête des interfaces client et terminal. */
  @Get()
  getProfile(@Param('restaurantId') restaurantId: string): Promise<RestaurantProfile> {
    return this.core.getRestaurantProfile(restaurantId);
  }

  @Get('menu')
  getMenu(@Param('restaurantId') restaurantId: string): Promise<Menu> {
    return this.core.getMenu(restaurantId);
  }

  @Patch('dishes/:dishId/availability')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager')
  async setDishAvailability(
    @Param('restaurantId') restaurantId: string,
    @Param('dishId') dishId: string,
    @Body() body: { available: boolean },
    @CurrentUser() user: User
  ): Promise<void> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    if (typeof body?.available !== 'boolean') {
      throw badRequest('La disponibilité doit être un booléen');
    }
    await this.core.setDishAvailability(restaurantId, dishId, body.available);
  }

  @Get('tables')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager', 'server', 'kitchen')
  listTables(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<Table[]> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.listTables(restaurantId);
  }
}
