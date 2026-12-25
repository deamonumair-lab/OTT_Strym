import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChannelRole, ContentLane, TalentRoleType, VideoStatus, VideoType } from '@prisma/client';
import { z } from 'zod';
import { AuthUser, ChannelRoles, CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChannelRoleGuard } from './channel-role.guard';
import { ChannelsService } from './channels.service';

const CreateChannelSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(1000).optional(),
  payoutAccountIban: z.string().max(40).optional(),
});

const UpsertMemberSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(ChannelRole),
});

const CreateSeriesSchema = z.object({
  title: z.string().min(2).max(200),
  synopsis: z.string().min(10).max(4000),
  posterUrl: z.string().url().optional().or(z.literal('')),
  backdropUrl: z.string().url().optional().or(z.literal('')),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
  language: z.string().min(2).max(50).default('Urdu'),
  maturityRating: z.enum(['Family', 'PG-13', '16+', '18+']).default('PG-13'),
  lane: z.nativeEnum(ContentLane).default(ContentLane.PREMIUM_CATALOG),
  categoryIds: z.array(z.string()).min(1),
  tagIds: z.array(z.string()).default([]),
});

const UpdateSeriesSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  synopsis: z.string().min(10).max(4000).optional(),
  posterUrl: z.string().url().nullable().optional().or(z.literal('')),
  backdropUrl: z.string().url().nullable().optional().or(z.literal('')),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
  language: z.string().min(2).max(50).optional(),
  maturityRating: z.enum(['Family', 'PG-13', '16+', '18+']).optional(),
  status: z.nativeEnum(VideoStatus).optional(),
  categoryIds: z.array(z.string()).min(1).optional(),
  tagIds: z.array(z.string()).optional(),
});

const CreateSeasonSchema = z.object({
  seasonNumber: z.number().int().positive(),
  title: z.string().max(160).optional(),
  synopsis: z.string().max(2000).optional(),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
});

const CreateDraftSchema = z.object({
  title: z.string().min(2).max(200),
  synopsis: z.string().min(10).max(4000),
  lane: z.nativeEnum(ContentLane),
  type: z.nativeEnum(VideoType),
  seasonId: z.string().optional(),
  episodeNumber: z.number().int().positive().optional(),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
  language: z.string().min(2).max(50).default('Urdu'),
  maturityRating: z.string().min(1).max(20).default('PG-13'),
  posterUrl: z.string().url().optional().or(z.literal('')),
  thumbnailUrl: z.string().url().optional().or(z.literal('')),
  categoryIds: z.array(z.string()).min(1),
  tagIds: z.array(z.string()).default([]),
  talentCredits: z
    .array(
      z.object({
        talentId: z.string(),
        roleType: z.nativeEnum(TalentRoleType),
        characterName: z.string().max(120).optional(),
        billingOrder: z.number().int().min(0).default(0),
      }),
    )
    .default([]),
});

const UpdateVideoSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  synopsis: z.string().min(10).max(4000).optional(),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
  language: z.string().min(2).max(50).optional(),
  maturityRating: z.string().min(1).max(20).optional(),
  posterUrl: z.string().url().optional(),
  categoryIds: z.array(z.string()).min(1).optional(),
  tagIds: z.array(z.string()).optional(),
});

@ApiTags('Channels (Multi-Account RBAC)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ChannelRoleGuard)
@Controller('channels')
export class ChannelsController {
  constructor(private readonly channelsService: ChannelsService) {}

  @Get('my')
  @ApiOperation({ summary: 'List channels the authenticated user belongs to (or all channels for ADMIN)' })
  listMyChannels(@CurrentUser() user: AuthUser) {
    return this.channelsService.listUserChannels(user.id, user.role);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new channel (creator becomes OWNER)' })
  createChannel(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateChannelSchema)) body: z.infer<typeof CreateChannelSchema>,
  ) {
    return this.channelsService.createChannel(user.id, body);
  }

  @Get(':channelId')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER, ChannelRole.UPLOADER)
  @ApiOperation({ summary: 'Get channel studio overview, team, and videos' })
  getChannel(@Param('channelId') channelId: string) {
    return this.channelsService.getChannelDetail(channelId);
  }

  @Get(':channelId/members')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'List channel team members (OWNER / MANAGER)' })
  listMembers(@Param('channelId') channelId: string) {
    return this.channelsService.listMembers(channelId);
  }

  @Post(':channelId/members')
  @ChannelRoles(ChannelRole.OWNER)
  @ApiOperation({ summary: 'Add or update a channel member role (OWNER only)' })
  upsertMember(
    @Param('channelId') channelId: string,
    @Body(new ZodValidationPipe(UpsertMemberSchema)) body: z.infer<typeof UpsertMemberSchema>,
  ) {
    return this.channelsService.upsertMember(channelId, body.email, body.role);
  }

  @Delete(':channelId/members/:userId')
  @ChannelRoles(ChannelRole.OWNER)
  @ApiOperation({ summary: 'Remove a member from the channel (OWNER only)' })
  removeMember(@Param('channelId') channelId: string, @Param('userId') userId: string) {
    return this.channelsService.removeMember(channelId, userId);
  }

  @Get(':channelId/payouts')
  @ChannelRoles(ChannelRole.OWNER)
  @ApiOperation({ summary: 'View PKR ad revenue & payout summary (OWNER only)' })
  getPayouts(@Param('channelId') channelId: string) {
    return this.channelsService.getPayoutSummary(channelId);
  }

  // --- Dramas / Series & Seasons Management ---

  @Post(':channelId/series')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Create a Drama / Series with poster, curated category, maturity rating & Season 1' })
  createSeries(
    @Param('channelId') channelId: string,
    @Body(new ZodValidationPipe(CreateSeriesSchema)) body: z.infer<typeof CreateSeriesSchema>,
  ) {
    return this.channelsService.createSeries(channelId, body);
  }

  @Patch(':channelId/series/:seriesId')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Update Drama / Series poster, category, rating, tags, or publish status' })
  updateSeries(
    @Param('channelId') channelId: string,
    @Param('seriesId') seriesId: string,
    @Body(new ZodValidationPipe(UpdateSeriesSchema)) body: z.infer<typeof UpdateSeriesSchema>,
  ) {
    return this.channelsService.updateSeries(channelId, seriesId, body);
  }

  @Post(':channelId/series/:seriesId/seasons')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Add a new Season to a Drama / Series' })
  createSeason(
    @Param('channelId') channelId: string,
    @Param('seriesId') seriesId: string,
    @Body(new ZodValidationPipe(CreateSeasonSchema)) body: z.infer<typeof CreateSeasonSchema>,
  ) {
    return this.channelsService.createSeason(channelId, seriesId, body);
  }

  @Post(':channelId/videos')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER, ChannelRole.UPLOADER)
  @ApiOperation({ summary: 'Create a DRAFT video using strict curated categories/tags (UPLOADER+)' })
  createDraft(
    @Param('channelId') channelId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateDraftSchema)) body: z.infer<typeof CreateDraftSchema>,
  ) {
    return this.channelsService.createVideoDraft(channelId, user.id, body);
  }

  @Patch(':channelId/videos/:videoId')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Update video metadata & curated taxonomy (OWNER / MANAGER)' })
  updateVideo(
    @Param('channelId') channelId: string,
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(UpdateVideoSchema)) body: z.infer<typeof UpdateVideoSchema>,
  ) {
    return this.channelsService.updateVideoMetadata(channelId, videoId, body);
  }

  @Post(':channelId/videos/:videoId/publish')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({
    summary: 'Publish video (PREMIUM_CATALOG goes live; YOUNG_TALENT enters Admin review queue)',
  })
  publishVideo(@Param('channelId') channelId: string, @Param('videoId') videoId: string) {
    return this.channelsService.publishVideo(channelId, videoId);
  }

  @Post(':channelId/videos/:videoId/unpublish')
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER)
  @ApiOperation({ summary: 'Unpublish video back to DRAFT (OWNER / MANAGER)' })
  unpublishVideo(@Param('channelId') channelId: string, @Param('videoId') videoId: string) {
    return this.channelsService.unpublishVideo(channelId, videoId);
  }
}
