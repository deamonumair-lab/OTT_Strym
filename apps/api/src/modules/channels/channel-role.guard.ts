import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChannelRole, UserRole } from '@prisma/client';
import { AuthUser, CHANNEL_ROLES_KEY } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class ChannelRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<ChannelRole[]>(CHANNEL_ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const req = ctx.switchToHttp().getRequest<{
      user?: AuthUser;
      params: Record<string, string | undefined>;
      channelMemberRole?: ChannelRole;
    }>();

    const user = req.user;
    if (!user) throw new ForbiddenException('Authentication required');

    // System Admin bypasses channel-level RBAC for support/moderation
    if (user.role === UserRole.ADMIN) return true;

    let channelId = req.params.channelId;
    if (!channelId && req.params.videoId) {
      const video = await this.prisma.video.findUnique({
        where: { id: req.params.videoId },
        select: { channelId: true },
      });
      channelId = video?.channelId;
    }

    if (!channelId) {
      throw new BadRequestException('Channel context could not be resolved');
    }

    const membership = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: user.id } },
    });

    if (!membership || !requiredRoles.includes(membership.role)) {
      throw new ForbiddenException(
        `Requires channel role [${requiredRoles.join(', ')}] on this channel`,
      );
    }

    req.channelMemberRole = membership.role;
    return true;
  }
}
