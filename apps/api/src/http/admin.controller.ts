import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  CreateRestaurantPayload,
  CreateStaffUserPayload,
  Restaurant,
  UpdateRestaurantPayload,
  UpdateStaffUserPayload,
  User,
} from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { AUTH_CORE, LOGO_STORAGE } from './api-core.provider.ts';
import { AuthGuard, Roles, RolesGuard } from './auth.ts';
import type { LogoStorage } from './logo-storage.ts';

@Controller('api/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('platform_admin')
export class AdminController {
  constructor(
    @Inject(AUTH_CORE) private readonly auth: AuthCore,
    @Inject(LOGO_STORAGE) private readonly logos: LogoStorage
  ) {}

  /**
   * Une image envoyée en data URL (compressée par le formulaire) est écrite sur disque et
   * remplacée par une URL courte ; une URL existante passe inchangée. La base ne stocke
   * donc jamais de base64.
   */
  private async storeLogo(
    logoUrl: string | null | undefined
  ): Promise<string | null | undefined> {
    if (typeof logoUrl !== 'string' || !logoUrl.startsWith('data:')) return logoUrl;
    return this.logos.save(logoUrl);
  }

  @Get('restaurants')
  listRestaurants(@Query('includeArchived') includeArchived?: string): Promise<Restaurant[]> {
    return this.auth.listRestaurants(includeArchived === 'true');
  }

  @Get('subscriptions')
  listSubscriptions() {
    return this.auth.listSubscriptions();
  }

  @Post('restaurants')
  async createRestaurant(
    @Body() payload: CreateRestaurantPayload
  ): Promise<{ restaurant: Restaurant; manager: User }> {
    const logoUrl = await this.storeLogo(payload.logoUrl);
    return this.auth.createRestaurant({ ...payload, logoUrl: logoUrl ?? undefined });
  }

  @Patch('restaurants/:restaurantId')
  async updateRestaurant(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: UpdateRestaurantPayload
  ): Promise<Restaurant> {
    return this.auth.updateRestaurant(restaurantId, {
      ...payload,
      logoUrl: await this.storeLogo(payload.logoUrl),
    });
  }

  @Post('restaurants/:restaurantId/archive')
  archiveRestaurant(@Param('restaurantId') restaurantId: string): Promise<Restaurant> {
    return this.auth.setRestaurantArchived(restaurantId, true);
  }

  @Post('restaurants/:restaurantId/restore')
  restoreRestaurant(@Param('restaurantId') restaurantId: string): Promise<Restaurant> {
    return this.auth.setRestaurantArchived(restaurantId, false);
  }

  @Get('restaurants/:restaurantId/users')
  listRestaurantUsers(@Param('restaurantId') restaurantId: string): Promise<User[]> {
    return this.auth.listStaffUsers(restaurantId);
  }

  @Post('restaurants/:restaurantId/users')
  createRestaurantUser(
    @Param('restaurantId') restaurantId: string,
    @Body() payload: CreateStaffUserPayload
  ): Promise<User> {
    return this.auth.createStaffUser(restaurantId, payload);
  }

  @Patch('restaurants/:restaurantId/users/:userId')
  updateRestaurantUser(
    @Param('restaurantId') restaurantId: string,
    @Param('userId') userId: string,
    @Body() payload: UpdateStaffUserPayload
  ): Promise<User> {
    return this.auth.updateStaffUser(restaurantId, userId, payload);
  }
}
