import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TalentRoleType } from '@prisma/client';
import { z } from 'zod';
import { AuthUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TalentService } from './talent.service';

const NominateTalentBodySchema = z.object({
  name: z.string().min(2).max(120),
  roleType: z.nativeEnum(TalentRoleType),
  bio: z.string().max(2000).optional(),
  avatarUrl: z.string().url().optional(),
  videoId: z.string().optional(),
  characterName: z.string().max(120).optional(),
});

@ApiTags('Verified Talent Directory')
@Controller('talent')
export class TalentController {
  constructor(private readonly talentService: TalentService) {}

  @Get()
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'roleType', required: false, enum: TalentRoleType })
  @ApiQuery({ name: 'includePending', required: false, type: Boolean })
  @ApiOperation({ summary: 'Searchable dropdown of verified Actors, Directors, Writers & Producers' })
  search(
    @Query('q') q?: string,
    @Query('roleType') roleType?: TalentRoleType,
    @Query('includePending') includePending?: string,
  ) {
    return this.talentService.searchTalent({
      q,
      roleType,
      includePending: includePending === 'true',
    });
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Public Filmography page for a verified Actor/Director' })
  getFilmography(@Param('slug') slug: string) {
    return this.talentService.getFilmographyBySlug(slug);
  }

  @Post('nominate')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Nominate a new Actor/Director (PENDING_VERIFICATION) & optionally link to a draft video' })
  nominate(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(NominateTalentBodySchema)) body: z.infer<typeof NominateTalentBodySchema>,
  ) {
    return this.talentService.nominateTalent(user.id, body);
  }
}
