/**
 * Sessions de table, convives et addition.
 * Routes : `packages/api-client/src/http.ts` (sessions, guests, close, bill).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { Bill, BillScope, Guest, Session, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import type { ApiCore } from '../core/index.ts';
import { notFound } from '../core/errors.ts';
import { API_CORE, AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, CurrentUser, Roles, RolesGuard } from './auth.ts';

@Controller()
export class SessionsController {
  constructor(
    @Inject(API_CORE) private readonly core: ApiCore,
    @Inject(AUTH_CORE) private readonly auth: AuthCore
  ) {}

  @Post('api/restaurants/:restaurantId/sessions')
  createSession(
    @Param('restaurantId') restaurantId: string,
    @Body() body: { tableId?: string }
  ): Promise<Session> {
    return this.core.createSession(restaurantId, body?.tableId);
  }

  @Get('api/sessions/:sessionId')
  async getSession(@Param('sessionId') sessionId: string): Promise<Session> {
    const session = await this.core.getSession(sessionId);
    if (!session) throw notFound('Session introuvable');
    return session;
  }

  @Post('api/sessions/:sessionId/guests')
  addGuest(@Param('sessionId') sessionId: string): Promise<Guest> {
    return this.core.addGuest(sessionId);
  }

  @Delete('api/sessions/:sessionId/guests/:guestId')
  async removeGuest(
    @Param('sessionId') sessionId: string,
    @Param('guestId') guestId: string
  ): Promise<void> {
    await this.core.removeGuest(sessionId, guestId);
  }

  @Post('api/sessions/:sessionId/close')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('manager', 'server')
  async closeSession(
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: User
  ): Promise<Session> {
    await this.auth.assertSessionAccess(user, sessionId);
    return this.core.closeSession(sessionId);
  }

  @Get('api/sessions/:sessionId/bill')
  getBill(
    @Param('sessionId') sessionId: string,
    @Query('scope') scope: BillScope = 'table',
    @Query('guestId') guestId?: string
  ): Promise<Bill> {
    return this.core.getBill(sessionId, scope, guestId);
  }
}
