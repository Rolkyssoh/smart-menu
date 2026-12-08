import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import type { StatsSummary, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { summarizeOrders } from '../core/stats.ts';
import type { Store } from '../core/store.ts';
import { API_STORE, AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';

@Controller('api/restaurants/:restaurantId/stats')
@UseGuards(AuthGuard, RolesGuard)
@Roles('manager')
export class StatsController {
  constructor(
    @Inject(API_STORE) private readonly store: Store,
    @Inject(AUTH_CORE) private readonly auth: AuthCore
  ) {}

  @Get()
  async getStats(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<StatsSummary> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return summarizeOrders(await this.store.listOrdersByRestaurant(restaurantId));
  }
}
