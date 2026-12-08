import { Body, Controller, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import type { CreateStaffUserPayload, UpdateStaffUserPayload, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { badRequest } from '../core/errors.ts';
import { AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';

@Controller('api/restaurants/:restaurantId/users')
@UseGuards(AuthGuard, RolesGuard)
@Roles('manager')
export class UsersController {
  constructor(@Inject(AUTH_CORE) private readonly auth: AuthCore) {}

  @Get()
  listUsers(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<User[]> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.auth.listStaffUsers(restaurantId);
  }

  @Post()
  createUser(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: CreateStaffUserPayload,
    @CurrentUser() user: User
  ): Promise<User> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    if (!payload || (payload.role !== 'server' && payload.role !== 'kitchen')) {
      throw badRequest('Un gérant ne peut créer que des comptes serveur ou cuisine');
    }
    return this.auth.createStaffUser(restaurantId, payload);
  }

  @Patch(':userId')
  updateUser(
    @Param('restaurantId') restaurantId: string,
    @Param('userId') userId: string,
    @Body() payload: UpdateStaffUserPayload,
    @CurrentUser() user: User
  ): Promise<User> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.auth.updateStaffUser(restaurantId, userId, payload);
  }
}
