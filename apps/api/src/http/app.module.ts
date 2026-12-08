/**
 * Module Nest du serveur resto-qr.
 *
 * Les contrôleurs ne font que traduire HTTP → `ApiCore` (aucune règle métier ici) ;
 * toute la logique vit dans `apps/api/src/core` et est testée in-process.
 */
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AlertsController } from './alerts.controller.ts';
import { API_CORE_PROVIDER } from './api-core.provider.ts';
import { ApiExceptionFilter } from './api-exception.filter.ts';
import { MenuController } from './menu.controller.ts';
import { OrdersController } from './orders.controller.ts';
import { SessionsController } from './sessions.controller.ts';

@Module({
  controllers: [MenuController, SessionsController, OrdersController, AlertsController],
  providers: [API_CORE_PROVIDER, { provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
