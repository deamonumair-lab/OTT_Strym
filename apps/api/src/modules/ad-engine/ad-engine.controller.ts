import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  AdCreativeFormat,
  AdEventType,
  AdInventoryTier,
  AdType,
  BreakpointMode,
  CampaignScope,
  CampaignStatus,
  ChannelRole,
  UserRole,
  ViewerTier,
} from '@prisma/client';
import { Observable } from 'rxjs';
import { z } from 'zod';
import { AuthUser, ChannelRoles, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChannelRoleGuard } from '../channels/channel-role.guard';
import { AdEngineService } from './ad-engine.service';

const TopUpSchema = z.object({
  creditsAmount: z.number().int().positive().max(500_000).optional(),
  amountPkr: z.number().int().positive().max(50_000_000).optional(),
  paymentMethod: z.enum(['RAAST_IBFT', 'ONLINE_CARD', 'JAZZCASH_EASYPAISA']).default('RAAST_IBFT'),
  paymentReference: z.string().min(3).max(80).optional(),
  note: z.string().max(200).optional(),
});

const SponsorVideoSchema = z.object({
  videoId: z.string().min(1),
  creditsAmount: z.number().int().min(50).max(100_000),
});

const CreateCreativeSchema = z.object({
  title: z.string().min(2).max(150),
  format: z.nativeEnum(AdCreativeFormat),
  mediaUrl: z.string().url(),
  verticalBannerUrl: z.string().url().optional(),
  clickThroughUrl: z.string().url().optional(),
  durationSeconds: z.number().int().positive().max(120),
});

const CreateCampaignSchema = z.object({
  name: z.string().min(2).max(150),
  creativeId: z.string().min(1),
  inventoryTier: z.nativeEnum(AdInventoryTier),
  scope: z.nativeEnum(CampaignScope).default(CampaignScope.PLATFORM),
  targetCategoryId: z.string().min(1).optional(),
  targetSeriesId: z.string().min(1).optional(),
  cpmCredits: z.number().int().positive().max(10_000),
  budgetCredits: z.number().int().positive().max(500_000),
  endsAt: z.string().datetime().optional(),
});

const UpdateCampaignSchema = z.object({
  status: z.nativeEnum(CampaignStatus).optional(),
  cpmCredits: z.number().int().positive().max(10_000).optional(),
  addBudgetCredits: z.number().int().positive().max(500_000).optional(),
});

const PlaceBidBodySchema = z.object({
  slotId: z.string().min(1),
  creativeId: z.string().min(1),
  bidAmountPkr: z.number().int().positive(),
  endsAt: z.string().datetime(),
});

const BreakpointsBodySchema = z.object({
  mode: z.nativeEnum(BreakpointMode),
  breakpoints: z
    .array(
      z.object({
        timestampSeconds: z.number().int().positive(),
        adType: z.enum([AdType.MID_ROLL, AdType.L_BAND_STATIC]),
      }),
    )
    .default([]),
});

const AdEventBodySchema = z.object({
  videoId: z.string().min(1),
  slotId: z.string().optional(),
  bidId: z.string().optional(),
  campaignId: z.string().optional(),
  creativeId: z.string().optional(),
  impressionToken: z.string().min(10).optional(),
  sessionId: z.string().min(4).max(128),
  eventType: z.nativeEnum(AdEventType),
});

@ApiTags('Ad Engine (CPM Campaigns, PKR Bidding, Wallet & Analytics)')
@Controller('ads')
export class AdEngineController {
  constructor(private readonly adEngine: AdEngineService) {}

  @Get('wallet')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'View Advertiser Strym Credits wallet balance, escrow & ledger' })
  getWallet(@CurrentUser() user: AuthUser) {
    return this.adEngine.getWallet(user.id);
  }

  @Post('wallet/topup')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Buy pre-paid Strym Credits (1 Credit = Rs 100) via Online Payment / Bank Transfer' })
  topUp(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(TopUpSchema)) body: z.infer<typeof TopUpSchema>,
  ) {
    return this.adEngine.topUpWallet(user.id, body);
  }

  @Post('sponsor-video')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Spend Strym Credits to mark a video as Sponsored ✓ on the Home Page' })
  sponsorVideo(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(SponsorVideoSchema)) body: z.infer<typeof SponsorVideoSchema>,
  ) {
    return this.adEngine.sponsorVideoOnHome(user.id, body.videoId, body.creditsAmount);
  }

  @Get('creatives')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'List ad creatives owned by the authenticated advertiser' })
  listCreatives(@CurrentUser() user: AuthUser) {
    return this.adEngine.listCreatives(user.id);
  }

  @Post('creatives')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Upload/register a VIDEO or L_BAND_BANNER ad creative' })
  createCreative(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateCreativeSchema)) body: z.infer<typeof CreateCreativeSchema>,
  ) {
    return this.adEngine.createCreative(user.id, body);
  }

  // --- Campaign-First Unified CPM Auction ---

  @Get('campaigns')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'List CPM ad campaigns with live auction rank, quota burn & tier floors' })
  listCampaigns(@CurrentUser() user: AuthUser) {
    return this.adEngine.listCampaigns(user);
  }

  @Post('campaigns')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Launch a new CPM campaign (Smart Platform Run, Category, or Series targeting)' })
  createCampaign(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateCampaignSchema)) body: z.infer<typeof CreateCampaignSchema>,
  ) {
    return this.adEngine.createCampaign(user.id, body);
  }

  @Patch('campaigns/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Pause/resume, adjust CPM bid, add budget, or stop a campaign' })
  updateCampaign(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateCampaignSchema)) body: z.infer<typeof UpdateCampaignSchema>,
  ) {
    return this.adEngine.updateCampaign(user, id, body);
  }

  // --- What's Hot (Viewer Insights & Thumbs Sentiment) ---

  @Get('whats-hot')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Viewer-driven trending shows with Thumbs Up / Double Thumbs Up / Thumbs Down sentiment' })
  getWhatsHot() {
    return this.adEngine.getWhatsHot();
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Server-Sent Events stream for real-time campaign, bid, sponsorship, and wallet updates' })
  streamMarketEvents(): Observable<MessageEvent> {
    return this.adEngine.getMarketEventsStream();
  }

  @Get('slots')
  @ApiQuery({ name: 'videoId', required: false })
  @ApiQuery({ name: 'adType', required: false, enum: AdType })
  @ApiOperation({ summary: 'List active AdSlots with PKR floor prices and current highest bids' })
  listSlots(@Query('videoId') videoId?: string, @Query('adType') adType?: AdType) {
    return this.adEngine.listAvailableSlots({ videoId, adType });
  }

  @Post('bids')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Place a direct slot PKR bid (atomic escrow, outbid refund & Redis winning-ad cache)',
  })
  placeBid(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(PlaceBidBodySchema)) body: z.infer<typeof PlaceBidBodySchema>,
  ) {
    return this.adEngine.placeBid(user.id, body);
  }

  @Put('videos/:videoId/breakpoints')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, ChannelRoleGuard)
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Set CUSTOM ad breakpoints or toggle AUTO spacing (Channel OWNER / MANAGER)' })
  updateBreakpoints(
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(BreakpointsBodySchema)) body: z.infer<typeof BreakpointsBodySchema>,
  ) {
    return this.adEngine.updateVideoBreakpoints(videoId, body);
  }

  @Post('events')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Log anti-fraud verified IMPRESSION, COMPLETE, SKIP, or CLICK events with live CPM credit burn',
  })
  trackEvent(
    @Body(new ZodValidationPipe(AdEventBodySchema)) body: z.infer<typeof AdEventBodySchema>,
    @Req() req: Request,
    @CurrentUser() user?: AuthUser,
  ) {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    return this.adEngine.trackAdEvent(body, user, {
      ip: rawIp,
      userAgent: String(req.headers['user-agent'] || ''),
      userId: user?.id,
    });
  }

  @Get('analytics')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADVERTISER, UserRole.ADMIN)
  @ApiOperation({ summary: 'View deduplicated Unique Reach, VTR %, and per-ad campaign performance' })
  getAnalytics(@CurrentUser() user: AuthUser) {
    return this.adEngine.getAdvertiserAnalytics(user);
  }
}

const RefreshStreamBodySchema = z.object({
  creativeId: z.string().min(1).optional(),
});

@ApiTags('Playback Manifest (Tier-Based Hybrid Ad Schedule)')
@Controller('playback')
export class PlaybackController {
  constructor(private readonly adEngine: AdEngineService) {}

  @Post(':videoId/refresh-stream')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Issue a fresh short-lived signed HLS manifest URL on ad/content transitions (prevents 401 expiry after long pre-rolls or mid-rolls)',
  })
  refreshStream(
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(RefreshStreamBodySchema)) body: z.infer<typeof RefreshStreamBodySchema>,
    @Req() req: Request,
    @CurrentUser() user?: AuthUser,
  ) {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    return this.adEngine.refreshSignedStreamUrl(videoId, body.creativeId, {
      ip: rawIp,
      userAgent: String(req.headers['user-agent'] || ''),
      userId: user?.id,
    });
  }

  @Get(':videoId/manifest')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiQuery({ name: 'tierOverride', required: false, enum: ViewerTier, description: 'Dev-only tier preview' })
  @ApiOperation({
    summary: 'Resolve HLS stream URL + tier-based ad schedule (CPM Campaign Auction -> Local Bid -> VAST Fallback)',
  })
  getManifest(
    @Param('videoId') videoId: string,
    @Req() req: Request,
    @CurrentUser() user?: AuthUser,
    @Query('tierOverride') tierOverride?: ViewerTier,
  ) {
    const resolvedTier =
      process.env.NODE_ENV !== 'production' && tierOverride
        ? tierOverride
        : (user?.viewerTier ?? ViewerTier.FREE);
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    return this.adEngine.generatePlaybackManifest(videoId, resolvedTier, {
      ip: rawIp,
      userAgent: String(req.headers['user-agent'] || ''),
      userId: user?.id,
    });
  }
}
