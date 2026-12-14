/**
 * Alertes : appel serveur, demande d'addition, demande de paiement.
 * Routes : `packages/api-client/src/http.ts` (alerts).
 */
import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import type { Alert, CreateAlertPayload, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import type { ApiCore } from '../core/index.ts';
import { API_CORE, AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';

@Controller('api')
export class AlertsController {
  constructor(
    @Inject(API_CORE) private readonly core: ApiCore,
    @Inject(AUTH_CORE) private readonly auth: AuthCore
  ) {}

  @Post('alerts')
  createAlert(@Body() payload: CreateAlertPayload): Promise<Alert> {
    return this.core.createAlert(payload);
  }

  @Get('restaurants/:restaurantId/alerts')
  @UseGuards(AuthGuard, RolesGuard)
  // La cuisine voit les alertes (temps réel, lecture seule) mais ne peut pas les traiter :
  // le traitement reste réservé au service et au gérant (route `handle` ci-dessous).
  @Roles('manager', 'server', 'kitchen')
  listAlerts(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: User
  ): Promise<Alert[]> {
    this.auth.assertRestaurantAccess(user, restaurantId);
    return this.core.listAlerts(restaurantId);
  }

  @Post('alerts/:alertId/handle')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager', 'server')
  async handleAlert(
    @Param('alertId') alertId: string,
    @CurrentUser() user: User
  ): Promise<void> {
    await this.auth.assertAlertAccess(user, alertId);
    await this.core.handleAlert(alertId);
  }
}
