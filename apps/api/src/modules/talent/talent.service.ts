import { Injectable, NotFoundException } from '@nestjs/common';
import { TalentRoleType, VerificationStatus, VideoStatus } from '@prisma/client';
import { slugify } from '../../common/utils/slugify';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class TalentService {
  constructor(private readonly prisma: PrismaService) {}

  async searchTalent(params: { q?: string; roleType?: TalentRoleType; includePending?: boolean }) {
    return this.prisma.talentProfile.findMany({
      where: {
        status: params.includePending
          ? { in: [VerificationStatus.VERIFIED, VerificationStatus.PENDING_VERIFICATION] }
          : VerificationStatus.VERIFIED,
        ...(params.roleType ? { roleType: params.roleType } : {}),
        ...(params.q
          ? {
              name: { contains: params.q, mode: 'insensitive' },
            }
          : {}),
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      take: 50,
    });
  }

  async getFilmographyBySlug(slug: string) {
    const talent = await this.prisma.talentProfile.findUnique({
      where: { slug },
      include: {
        credits: {
          where: { video: { status: VideoStatus.PUBLISHED } },
          orderBy: { video: { releaseYear: 'desc' } },
          include: {
            video: {
              include: {
                channel: { select: { id: true, name: true, slug: true } },
                categories: { include: { category: { select: { id: true, name: true, slug: true } } } },
                season: {
                  select: {
                    seasonNumber: true,
                    series: { select: { id: true, title: true, slug: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!talent) throw new NotFoundException('Talent profile not found');

    return {
      ...talent,
      filmography: talent.credits.map((c) => ({
        roleType: c.roleType,
        characterName: c.characterName,
        video: c.video,
      })),
    };
  }

  async nominateTalent(
    userId: string,
    input: {
      name: string;
      roleType: TalentRoleType;
      bio?: string;
      avatarUrl?: string;
      videoId?: string;
      characterName?: string;
    },
  ) {
    const baseSlug = slugify(input.name);
    const existing = await this.prisma.talentProfile.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.talentProfile.create({
        data: {
          name: input.name,
          slug,
          roleType: input.roleType,
          bio: input.bio,
          avatarUrl: input.avatarUrl,
          status: VerificationStatus.PENDING_VERIFICATION,
          nominatedById: userId,
        },
      });

      if (input.videoId) {
        const video = await tx.video.findUnique({ where: { id: input.videoId } });
        if (!video) throw new NotFoundException('Linked draft video not found');

        await tx.videoTalent.create({
          data: {
            videoId: input.videoId,
            talentId: profile.id,
            roleType: input.roleType,
            characterName: input.characterName,
          },
        });
      }

      return profile;
    });
  }
}
