import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole, ViewerTier } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.module';

export interface TokenBundle {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    viewerTier: ViewerTier;
  };
}

@Injectable()
export class AuthService {
  private readonly refreshTtlDays = 7;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private async issueTokens(user: Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'viewerTier'>): Promise<TokenBundle> {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      viewerTier: user.viewerTier,
    });

    const refreshToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        viewerTier: user.viewerTier,
      },
    };
  }

  async register(input: {
    email: string;
    password: string;
    fullName: string;
    role: UserRole;
    viewerTier: ViewerTier;
    companyName?: string;
  }): Promise<TokenBundle> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    if (input.role === UserRole.ADMIN) {
      throw new ForbiddenException('Admin accounts cannot be self-registered');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash,
          fullName: input.fullName,
          role: input.role,
          viewerTier: input.viewerTier,
        },
      });

      if (input.role === UserRole.ADVERTISER) {
        const profile = await tx.advertiserProfile.create({
          data: {
            userId: created.id,
            companyName: input.companyName || `${input.fullName} Media`,
          },
        });
        await tx.advertiserWallet.create({
          data: {
            advertiserId: profile.id,
            balancePkr: 0,
            escrowedPkr: 0,
          },
        });
      }

      return created;
    });

    return this.issueTokens(user);
  }

  async login(email: string, password: string): Promise<TokenBundle> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.issueTokens(user);
  }

  async refresh(rawRefreshToken: string | undefined): Promise<TokenBundle> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token missing');
    }
    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate refresh token
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(stored.user);
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        role: true,
        viewerTier: true,
        createdAt: true,
        channelMemberships: {
          include: {
            channel: { select: { id: true, name: true, slug: true, isVerified: true } },
          },
        },
        advertiserProfile: {
          include: {
            wallet: { select: { balancePkr: true, escrowedPkr: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async devSwitch(query: { email?: string; role?: UserRole; viewerTier?: ViewerTier }): Promise<TokenBundle> {
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ForbiddenException('Dev user switcher is disabled in production');
    }

    let user: User | null = null;
    if (query.email) {
      user = await this.prisma.user.findUnique({ where: { email: query.email.toLowerCase() } });
    } else if (query.role || query.viewerTier) {
      user = await this.prisma.user.findFirst({
        where: {
          ...(query.role ? { role: query.role } : {}),
          ...(query.viewerTier ? { viewerTier: query.viewerTier } : {}),
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });
    } else {
      throw new BadRequestException('Provide email, role, or viewerTier');
    }

    if (!user) {
      throw new NotFoundException('No matching seed user found');
    }
    return this.issueTokens(user);
  }

  async listDevUsers() {
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ForbiddenException('Dev user list is disabled in production');
    }
    return this.prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        viewerTier: true,
        channelMemberships: {
          select: { role: true, channel: { select: { id: true, name: true, slug: true } } },
        },
      },
      orderBy: [{ role: 'asc' }, { viewerTier: 'asc' }],
    });
  }
}
