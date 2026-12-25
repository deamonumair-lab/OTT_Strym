import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { ChannelRole, UserRole, ViewerTier } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  viewerTier: ViewerTier;
}

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const TIERS_KEY = 'viewer_tiers';
export const ViewerTiers = (...tiers: ViewerTier[]) => SetMetadata(TIERS_KEY, tiers);

export const CHANNEL_ROLES_KEY = 'channel_roles';
export const ChannelRoles = (...roles: ChannelRole[]) => SetMetadata(CHANNEL_ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    return request.user;
  },
);
