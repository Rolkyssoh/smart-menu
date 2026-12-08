import { Body, Controller, Get, Inject, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthSession, LoginPayload, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { AUTH_CORE } from './api-core.provider.ts';
import { AuthGuard, type AuthenticatedRequest } from './auth.ts';

@Controller('api/auth')
export class AuthController {
  constructor(@Inject(AUTH_CORE) private readonly auth: AuthCore) {}

  @Post('login')
  login(@Body() payload: LoginPayload): Promise<AuthSession> {
    return this.auth.login(payload);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  currentUser(@Req() request: AuthenticatedRequest): User {
    return request.user!;
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  async logout(@Req() request: AuthenticatedRequest): Promise<{ success: true }> {
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (token) await this.auth.logout(token);
    return { success: true };
  }
}
