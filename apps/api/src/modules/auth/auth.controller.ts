import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, ViewerTier } from '@prisma/client';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

const RegisterBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  role: z.nativeEnum(UserRole).default(UserRole.VIEWER),
  viewerTier: z.nativeEnum(ViewerTier).default(ViewerTier.FREE),
  companyName: z.string().min(2).max(120).optional(),
});

const LoginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const DevSwitchSchema = z.object({
  email: z.string().email().optional(),
  role: z.nativeEnum(UserRole).optional(),
  viewerTier: z.nativeEnum(ViewerTier).optional(),
});

const REFRESH_COOKIE = 'ott_refresh_token';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  @Post('register')
  @ApiOperation({ summary: 'Register a new Viewer, Channel User, or Advertiser' })
  async register(
    @Body(new ZodValidationPipe(RegisterBodySchema)) body: z.infer<typeof RegisterBodySchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const bundle = await this.authService.register(body);
    this.setRefreshCookie(res, bundle.refreshToken);
    return { accessToken: bundle.accessToken, user: bundle.user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email & password (sets HttpOnly refresh cookie)' })
  async login(
    @Body(new ZodValidationPipe(LoginBodySchema)) body: z.infer<typeof LoginBodySchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const bundle = await this.authService.login(body.email, body.password);
    this.setRefreshCookie(res, bundle.refreshToken);
    return { accessToken: bundle.accessToken, user: bundle.user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate HttpOnly refresh cookie and issue a fresh JWT access token' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = (req.cookies as Record<string, string | undefined>)?.[REFRESH_COOKIE];
    const bundle = await this.authService.refresh(rawCookie);
    this.setRefreshCookie(res, bundle.refreshToken);
    return { accessToken: bundle.accessToken, user: bundle.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token and clear HttpOnly cookie' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = (req.cookies as Record<string, string | undefined>)?.[REFRESH_COOKIE];
    await this.authService.logout(rawCookie);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return authenticated user profile, channel memberships & advertiser wallet' })
  async me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }

  @Get('dev-users')
  @ApiOperation({ summary: '[DEV ONLY] List seeded users across all roles & viewer tiers' })
  async devUsers() {
    return this.authService.listDevUsers();
  }

  @Post('dev-switch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[DEV ONLY] Instantly switch to any seeded user/role/tier' })
  async devSwitch(
    @Body(new ZodValidationPipe(DevSwitchSchema)) body: z.infer<typeof DevSwitchSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const bundle = await this.authService.devSwitch(body);
    this.setRefreshCookie(res, bundle.refreshToken);
    return { accessToken: bundle.accessToken, user: bundle.user };
  }
}
