import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ContentDealType, ContentLane, UserRole } from '@prisma/client';
import { z } from 'zod';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminService } from './admin.service';

const CategoryCreateSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(400).optional(),
  lane: z.nativeEnum(ContentLane).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const CategoryUpdateSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  description: z.string().max(400).optional(),
  lane: z.nativeEnum(ContentLane).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const TagCreateSchema = z.object({
  name: z.string().min(2).max(50),
});

const TagUpdateSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  isActive: z.boolean().optional(),
});

const VideoModerationSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().max(500).optional(),
});

const TalentModerationSchema = z.object({
  decision: z.enum(['VERIFY', 'REJECT']),
  notes: z.string().max(500).optional(),
});

const GlobalAdConfigSchema = z.object({
  platinumSponsorBumperUrl: z.string().url().nullable().optional(),
  platinumBumperEnabled: z.boolean().optional(),
  defaultFallbackVastUrl: z.string().url().optional(),
  freeMaxMidRolls: z.number().int().min(0).max(10).optional(),
  goldMaxMidRolls: z.number().int().min(0).max(5).optional(),
  lBandDurationSeconds: z.number().int().min(10).max(15).optional(),
  autoBreakpointIntervalSec: z.number().int().min(60).max(3600).optional(),
  tierAMinCpmCredits: z.number().int().min(1).max(1000).optional(),
  tierABMinCpmCredits: z.number().int().min(1).max(1000).optional(),
  tierBMinCpmCredits: z.number().int().min(1).max(1000).optional(),
  tierCMinCpmCredits: z.number().int().min(1).max(1000).optional(),
  goldSkipAfterSeconds: z.number().int().min(5).max(120).optional(),
  platinumPreRollSkipAfterSeconds: z.number().int().min(5).max(120).optional(),
  postRollSkipAfterSeconds: z.number().int().min(5).max(60).optional(),
});

const ContentDealSchema = z.object({
  dealType: z.nativeEnum(ContentDealType),
  revenueSharePercent: z.number().int().min(0).max(100).optional(),
  applyToVideos: z.boolean().optional(),
});

@ApiTags('Admin (Curated Taxonomy, Moderation & Global Ad Rules)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // --- Categories ---
  @Get('categories')
  @ApiOperation({ summary: 'List all curated categories (including inactive)' })
  listCategories() {
    return this.adminService.listCategories();
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a curated Category' })
  createCategory(
    @Body(new ZodValidationPipe(CategoryCreateSchema)) body: z.infer<typeof CategoryCreateSchema>,
  ) {
    return this.adminService.createCategory(body);
  }

  @Patch('categories/:id')
  @ApiOperation({ summary: 'Update a curated Category' })
  updateCategory(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CategoryUpdateSchema)) body: z.infer<typeof CategoryUpdateSchema>,
  ) {
    return this.adminService.updateCategory(id, body);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete a curated Category' })
  deleteCategory(@Param('id') id: string) {
    return this.adminService.deleteCategory(id);
  }

  // --- Tags ---
  @Get('tags')
  @ApiOperation({ summary: 'List all curated tags (including inactive)' })
  listTags() {
    return this.adminService.listTags();
  }

  @Post('tags')
  @ApiOperation({ summary: 'Create a curated Tag' })
  createTag(@Body(new ZodValidationPipe(TagCreateSchema)) body: z.infer<typeof TagCreateSchema>) {
    return this.adminService.createTag(body.name);
  }

  @Patch('tags/:id')
  @ApiOperation({ summary: 'Update a curated Tag' })
  updateTag(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(TagUpdateSchema)) body: z.infer<typeof TagUpdateSchema>,
  ) {
    return this.adminService.updateTag(id, body);
  }

  @Delete('tags/:id')
  @ApiOperation({ summary: 'Delete a curated Tag' })
  deleteTag(@Param('id') id: string) {
    return this.adminService.deleteTag(id);
  }

  // --- Moderation Queue ---
  @Get('moderation/queue')
  @ApiOperation({ summary: 'List pending YOUNG_TALENT short films & nominated TalentProfiles' })
  getModerationQueue() {
    return this.adminService.getModerationQueue();
  }

  @Post('moderation/videos/:videoId')
  @ApiOperation({ summary: 'Approve or Reject a YOUNG_TALENT short film submission' })
  moderateVideo(
    @CurrentUser() admin: AuthUser,
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(VideoModerationSchema)) body: z.infer<typeof VideoModerationSchema>,
  ) {
    return this.adminService.moderateVideo(admin.id, videoId, body.decision, body.notes);
  }

  @Post('moderation/talent/:talentId')
  @ApiOperation({ summary: 'Verify or Reject a nominated Actor/Director TalentProfile' })
  moderateTalent(
    @CurrentUser() admin: AuthUser,
    @Param('talentId') talentId: string,
    @Body(new ZodValidationPipe(TalentModerationSchema)) body: z.infer<typeof TalentModerationSchema>,
  ) {
    return this.adminService.moderateTalent(admin.id, talentId, body.decision, body.notes);
  }

  // --- Global Ad Config ---
  @Get('ad-config')
  @ApiOperation({ summary: 'Get global ad rules (Platinum bumper, fallback VAST URL, tier caps)' })
  getAdConfig() {
    return this.adminService.getGlobalAdConfig();
  }

  @Put('ad-config')
  @ApiOperation({ summary: 'Update global ad rules, tier CPM floors & skip thresholds' })
  updateAdConfig(
    @Body(new ZodValidationPipe(GlobalAdConfigSchema)) body: z.infer<typeof GlobalAdConfigSchema>,
  ) {
    return this.adminService.updateGlobalAdConfig(body);
  }

  // --- Content Deal Types (LICENSED vs REV_SHARE) ---
  @Get('deals')
  @ApiOperation({ summary: 'List channels and videos with their LICENSED vs REV_SHARE revenue split' })
  listDeals() {
    return this.adminService.listContentDeals();
  }

  @Patch('channels/:channelId/deal')
  @ApiOperation({ summary: 'Update a Channel dealType (LICENSED vs REV_SHARE) and revenueSharePercent' })
  updateChannelDeal(
    @Param('channelId') channelId: string,
    @Body(new ZodValidationPipe(ContentDealSchema)) body: z.infer<typeof ContentDealSchema>,
  ) {
    return this.adminService.updateChannelDeal(channelId, body);
  }

  @Patch('videos/:videoId/deal')
  @ApiOperation({ summary: 'Update a Video dealType (LICENSED vs REV_SHARE) and revenueSharePercent' })
  updateVideoDeal(
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(ContentDealSchema)) body: z.infer<typeof ContentDealSchema>,
  ) {
    return this.adminService.updateVideoDeal(videoId, body);
  }
}
