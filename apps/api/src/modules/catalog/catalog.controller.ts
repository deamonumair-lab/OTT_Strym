import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ContentLane, RatingType, VideoType } from '@prisma/client';
import { z } from 'zod';
import { AuthUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { CatalogService } from './catalog.service';

const RateVideoBodySchema = z.object({
  rating: z.nativeEnum(RatingType).nullable(),
});

@ApiTags('Catalog (Hard-Partitioned Lanes & Discovery)')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('taxonomy')
  @ApiOperation({ summary: 'List Admin-curated Categories and Tags (no free-text metadata)' })
  getTaxonomy() {
    return this.catalogService.getCuratedTaxonomy();
  }

  @Get('premium')
  @ApiOperation({ summary: 'Hard-partitioned PREMIUM_CATALOG lane (Movies & Episodic Dramas)' })
  getPremium() {
    return this.catalogService.getPremiumCatalog();
  }

  @Get('young-talent')
  @ApiOperation({ summary: 'Hard-partitioned YOUNG_TALENT lane (Admin-approved Short Films only)' })
  getYoungTalent() {
    return this.catalogService.getYoungTalentCatalog();
  }

  @Get('search')
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'lane', required: false, enum: ContentLane })
  @ApiQuery({ name: 'type', required: false, enum: VideoType })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'tagId', required: false })
  @ApiQuery({ name: 'talentId', required: false })
  @ApiOperation({ summary: 'Search & filter published catalog by keyword, lane, type, category, tag, or talent' })
  search(
    @Query('q') q?: string,
    @Query('lane') lane?: ContentLane,
    @Query('type') type?: VideoType,
    @Query('categoryId') categoryId?: string,
    @Query('tagId') tagId?: string,
    @Query('talentId') talentId?: string,
  ) {
    return this.catalogService.searchCatalog({ q, lane, type, categoryId, tagId, talentId });
  }

  @Get('series/:slug')
  @ApiOperation({ summary: 'Get Series detail with Seasons and published Episodes' })
  getSeries(@Param('slug') slug: string) {
    return this.catalogService.getSeriesBySlug(slug);
  }

  @Get('videos/:idOrSlug')
  @ApiOperation({ summary: 'Get full Video detail including curated taxonomy and verified cast/crew' })
  getVideo(@Param('idOrSlug') idOrSlug: string) {
    return this.catalogService.getVideoDetail(idOrSlug);
  }

  @Get('videos/:idOrSlug/ratings')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Get viewer Thumbs Up / Double Thumbs Up / Thumbs Down counts & current user rating' })
  getVideoRatings(@Param('idOrSlug') idOrSlug: string, @CurrentUser() user?: AuthUser) {
    return this.catalogService.getVideoRatings(idOrSlug, user?.id);
  }

  @Post('videos/:idOrSlug/ratings')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Rate a video (THUMBS_DOWN, THUMBS_UP, DOUBLE_THUMBS_UP, or null to clear)' })
  rateVideo(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(RateVideoBodySchema)) body: z.infer<typeof RateVideoBodySchema>,
  ) {
    return this.catalogService.rateVideo(idOrSlug, user.id, body.rating);
  }
}
