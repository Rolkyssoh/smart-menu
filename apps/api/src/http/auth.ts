import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role, User } from '@resto-qr/types';
import { AuthCore } from '../core/auth.ts';
import { AUTH_CORE } from './api-core.provider.ts';

const REQUIRED_ROLES = 'required_roles';

export interface AuthenticatedRequest {
  headers: { authorization?: string };
  params: Record<string, string | undefined>;
  user?: User;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AUTH_CORE) private readonly auth: AuthCore) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match = typeof authorization === 'string' ? /^Bearer ([^\s]+)$/i.exec(authorization) : null;
    const user = await this.auth.authenticate(match?.[1]);
    if (!user) throw new UnauthorizedException('Authentification requise');
    request.user = user;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(REQUIRED_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || !roles.includes(request.user.role)) return false;
    return true;
  }
}

export const Roles = (...roles: Role[]) => SetMetadata(REQUIRED_ROLES, roles);

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): User => {
  const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
  if (!user) throw new UnauthorizedException('Authentification requise');
  return user;
});
