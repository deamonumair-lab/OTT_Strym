import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole, ViewerTier } from '@prisma/client';
import { AuthUser, ROLES_KEY, TIERS_KEY } from '../decorators/auth.decorators';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const { user } = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!user) throw new ForbiddenException('Authentication required');
    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException(`Requires one of roles: ${requiredRoles.join(', ')}`);
    }
    return true;
  }
}

@Injectable()
export class ViewerTierGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const requiredTiers = this.reflector.getAllAndOverride<ViewerTier[]>(TIERS_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!requiredTiers || requiredTiers.length === 0) return true;

    const { user } = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!user) throw new ForbiddenException('Authentication required');
    if (!requiredTiers.includes(user.viewerTier)) {
      throw new ForbiddenException(`Requires viewer tier: ${requiredTiers.join(', ')}`);
    }
    return true;
  }
}
