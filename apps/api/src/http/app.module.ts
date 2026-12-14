/**
 * Module Nest du serveur resto-qr.
 *
 * Les contrôleurs ne font que traduire HTTP → `ApiCore` (aucune règle métier ici) ;
 * toute la logique vit dans `apps/api/src/core` et est testée in-process.
 */
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AdminController } from './admin.controller.ts';
import { AlertsController } from './alerts.controller.ts';
import { AuthController } from './auth.controller.ts';
import {
  API_CORE_PROVIDER,
  API_EVENTS_PROVIDER,
  API_STORE_PROVIDER,
  AUTH_CORE_PROVIDER,
  LOGO_STORAGE_PROVIDER,
  DISH_PHOTO_STORAGE_PROVIDER,
} from './api-core.provider.ts';
import { ApiExceptionFilter } from './api-exception.filter.ts';
import { AuthGuard, RolesGuard } from './auth.ts';
import { DevicesController } from './devices.controller.ts';
import { MenuController } from './menu.controller.ts';
import { OrdersController } from './orders.controller.ts';
import { SessionsController } from './sessions.controller.ts';
import { StatsController } from './stats.controller.ts';
import { UsersController } from './users.controller.ts';

@Module({
  controllers: [
    AuthController,
    AdminController,
    UsersController,
    MenuController,
    SessionsController,
    OrdersController,
    AlertsController,
    DevicesController,
    StatsController,
  ],
  providers: [
    API_EVENTS_PROVIDER,
    API_STORE_PROVIDER,
    API_CORE_PROVIDER,
    AUTH_CORE_PROVIDER,
    LOGO_STORAGE_PROVIDER,
    DISH_PHOTO_STORAGE_PROVIDER,
    AuthGuard,
    RolesGuard,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
