/**
 * Alertes : appel serveur, demande d'addition, demande de paiement.
 * Routes : `packages/api-client/src/http.ts` (alerts).
 */
import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import type { Alert, CreateAlertPayload } from '@resto-qr/types';
import type { ApiCore } from '../core/index.ts';
import { API_CORE } from './api-core.provider.ts';

@Controller('api')
export class AlertsController {
  constructor(@Inject(API_CORE) private readonly core: ApiCore) {}

  @Post('alerts')
  createAlert(@Body() payload: CreateAlertPayload): Promise<Alert> {
    return this.core.createAlert(payload);
  }

  @Get('restaurants/:restaurantId/alerts')
  listAlerts(@Param('restaurantId') restaurantId: string): Promise<Alert[]> {
    return this.core.listAlerts(restaurantId);
  }

  @Post('alerts/:alertId/handle')
  async handleAlert(@Param('alertId') alertId: string): Promise<void> {
    await this.core.handleAlert(alertId);
  }
}
