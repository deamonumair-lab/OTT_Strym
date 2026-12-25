import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BidStatus,
  ChannelRole,
  ContentLane,
  TalentRoleType,
  UserRole,
  VideoStatus,
  VideoType,
} from '@prisma/client';
import { slugify } from '../../common/utils/slugify';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class ChannelsService {
  constructor(private readonly prisma: PrismaService) {}

  async listUserChannels(userId: string, userRole?: UserRole) {
    if (userRole === UserRole.ADMIN) {
      const all = await this.prisma.channel.findMany({
        include: {
          _count: { select: { videos: true, series: true, members: true } },
        },
        orderBy: { name: 'asc' },
      });
      return all.map((c) => ({
        role: ChannelRole.OWNER,
        ...c,
      }));
    }

    const memberships = await this.prisma.channelMember.findMany({
      where: { userId },
      include: {
        channel: {
          include: {
            _count: { select: { videos: true, series: true, members: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return memberships.map((m) => ({
      role: m.role,
      ...m.channel,
    }));
  }

  async createChannel(userId: string, input: { name: string; description?: string; payoutAccountIban?: string }) {
    const baseSlug = slugify(input.name);
    const existing = await this.prisma.channel.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return this.prisma.channel.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        payoutAccountIban: input.payoutAccountIban,
        members: {
          create: { userId, role: ChannelRole.OWNER },
        },
      },
      include: { members: true },
    });
  }

  async getChannelDetail(channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        members: {
          include: {
            user: { select: { id: true, email: true, fullName: true, role: true } },
          },
          orderBy: { role: 'asc' },
        },
        series: {
          orderBy: { createdAt: 'desc' },
          include: {
            categories: { include: { category: true } },
            tags: { include: { tag: true } },
            seasons: {
              orderBy: { seasonNumber: 'asc' },
              include: {
                episodes: {
                  orderBy: [{ episodeNumber: 'asc' }, { createdAt: 'asc' }],
                  include: {
                    categories: { include: { category: true } },
                    tags: { include: { tag: true } },
                    talentCredits: { include: { talent: true } },
                    adBreakpoints: { orderBy: { timestampSeconds: 'asc' } },
                  },
                },
              },
            },
          },
        },
        videos: {
          orderBy: { createdAt: 'desc' },
          include: {
            season: {
              select: {
                id: true,
                seasonNumber: true,
                series: { select: { id: true, title: true, slug: true } },
              },
            },
            categories: { include: { category: true } },
            tags: { include: { tag: true } },
            talentCredits: { include: { talent: true } },
            adBreakpoints: { orderBy: { timestampSeconds: 'asc' } },
          },
        },
      },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    return channel;
  }

  async listMembers(channelId: string) {
    return this.prisma.channelMember.findMany({
      where: { channelId },
      include: {
        user: { select: { id: true, email: true, fullName: true, role: true } },
      },
      orderBy: { role: 'asc' },
    });
  }

  async upsertMember(channelId: string, email: string, role: ChannelRole) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new NotFoundException(`No user found with email ${email}`);

    return this.prisma.channelMember.upsert({
      where: { channelId_userId: { channelId, userId: user.id } },
      update: { role },
      create: { channelId, userId: user.id, role },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });
  }

  async removeMember(channelId: string, targetUserId: string) {
    const membership = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: targetUserId } },
    });
    if (!membership) throw new NotFoundException('Channel member not found');

    if (membership.role === ChannelRole.OWNER) {
      const ownerCount = await this.prisma.channelMember.count({
        where: { channelId, role: ChannelRole.OWNER },
      });
      if (ownerCount <= 1) {
        throw new ConflictException('Cannot remove the last OWNER of a channel');
      }
    }

    await this.prisma.channelMember.delete({
      where: { channelId_userId: { channelId, userId: targetUserId } },
    });
    return { removed: true };
  }

  async getPayoutSummary(channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { id: true, name: true, payoutAccountIban: true },
    });
    if (!channel) throw new NotFoundException('Channel not found');

    const bids = await this.prisma.adBid.findMany({
      where: {
        status: { in: [BidStatus.WON, BidStatus.ACTIVE] },
        slot: { video: { channelId } },
      },
      include: {
        slot: { include: { video: { select: { id: true, title: true } } } },
        advertiser: { select: { companyName: true } },
      },
    });

    const grossAdRevenuePkr = bids.reduce((sum, b) => sum + b.bidAmountPkr, 0);
    const channelSharePkr = Math.round(grossAdRevenuePkr * 0.7);
    const platformFeePkr = grossAdRevenuePkr - channelSharePkr;

    return {
      channel,
      currency: 'PKR',
      grossAdRevenuePkr,
      channelSharePkr,
      platformFeePkr,
      revenueSplitPercent: 70,
      activeWinningBidsCount: bids.length,
      breakdown: bids.map((b) => ({
        bidId: b.id,
        videoTitle: b.slot.video.title,
        adType: b.slot.adType,
        advertiser: b.advertiser.companyName,
        bidAmountPkr: b.bidAmountPkr,
      })),
    };
  }

  /**
   * Validates curated Category & Tag IDs (NO free-text metadata permitted).
   */
  private async assertCuratedTaxonomy(categoryIds: string[], tagIds: string[]) {
    if (categoryIds.length > 0) {
      const validCats = await this.prisma.category.findMany({
        where: { id: { in: categoryIds }, isActive: true },
        select: { id: true },
      });
      if (validCats.length !== new Set(categoryIds).size) {
        throw new BadRequestException('One or more categoryIds are invalid or inactive (curated categories only)');
      }
    }

    if (tagIds.length > 0) {
      const validTags = await this.prisma.tag.findMany({
        where: { id: { in: tagIds }, isActive: true },
        select: { id: true },
      });
      if (validTags.length !== new Set(tagIds).size) {
        throw new BadRequestException('One or more tagIds are invalid or inactive (curated tags only)');
      }
    }
  }

  async createSeries(
    channelId: string,
    input: {
      title: string;
      synopsis: string;
      posterUrl?: string;
      backdropUrl?: string;
      releaseYear?: number;
      language: string;
      maturityRating: string;
      lane: ContentLane;
      categoryIds: string[];
      tagIds: string[];
    },
  ) {
    await this.assertCuratedTaxonomy(input.categoryIds, input.tagIds);

    const baseSlug = slugify(input.title);
    const exists = await this.prisma.series.findUnique({ where: { slug: baseSlug } });
    const slug = exists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return this.prisma.series.create({
      data: {
        title: input.title,
        slug,
        synopsis: input.synopsis,
        posterUrl: input.posterUrl || null,
        backdropUrl: input.backdropUrl || null,
        releaseYear: input.releaseYear ?? new Date().getFullYear(),
        language: input.language,
        maturityRating: input.maturityRating,
        lane: input.lane,
        channelId,
        status: VideoStatus.PUBLISHED,
        categories: {
          create: Array.from(new Set(input.categoryIds)).map((categoryId) => ({ categoryId })),
        },
        tags: {
          create: Array.from(new Set(input.tagIds)).map((tagId) => ({ tagId })),
        },
        seasons: {
          create: {
            seasonNumber: 1,
            title: 'Season 1',
            releaseYear: input.releaseYear ?? new Date().getFullYear(),
          },
        },
      },
      include: {
        categories: { include: { category: true } },
        tags: { include: { tag: true } },
        seasons: true,
      },
    });
  }

  async updateSeries(
    channelId: string,
    seriesId: string,
    input: {
      title?: string;
      synopsis?: string;
      posterUrl?: string | null;
      backdropUrl?: string | null;
      releaseYear?: number;
      language?: string;
      maturityRating?: string;
      status?: VideoStatus;
      categoryIds?: string[];
      tagIds?: string[];
    },
  ) {
    const series = await this.prisma.series.findFirst({ where: { id: seriesId, channelId } });
    if (!series) throw new NotFoundException('Drama / Series not found in this channel');

    await this.assertCuratedTaxonomy(input.categoryIds ?? [], input.tagIds ?? []);

    return this.prisma.$transaction(async (tx) => {
      if (input.categoryIds) {
        await tx.seriesCategory.deleteMany({ where: { seriesId } });
        await tx.seriesCategory.createMany({
          data: Array.from(new Set(input.categoryIds)).map((categoryId) => ({ seriesId, categoryId })),
        });
      }
      if (input.tagIds) {
        await tx.seriesTag.deleteMany({ where: { seriesId } });
        await tx.seriesTag.createMany({
          data: Array.from(new Set(input.tagIds)).map((tagId) => ({ seriesId, tagId })),
        });
      }

      return tx.series.update({
        where: { id: seriesId },
        data: {
          title: input.title,
          synopsis: input.synopsis,
          ...(input.posterUrl !== undefined ? { posterUrl: input.posterUrl || null } : {}),
          ...(input.backdropUrl !== undefined ? { backdropUrl: input.backdropUrl || null } : {}),
          releaseYear: input.releaseYear,
          language: input.language,
          maturityRating: input.maturityRating,
          status: input.status,
        },
        include: {
          categories: { include: { category: true } },
          tags: { include: { tag: true } },
          seasons: { orderBy: { seasonNumber: 'asc' } },
        },
      });
    });
  }

  async createSeason(
    channelId: string,
    seriesId: string,
    input: { seasonNumber: number; title?: string; synopsis?: string; releaseYear?: number },
  ) {
    const series = await this.prisma.series.findFirst({ where: { id: seriesId, channelId } });
    if (!series) throw new NotFoundException('Drama / Series not found in this channel');

    const exists = await this.prisma.season.findUnique({
      where: { seriesId_seasonNumber: { seriesId, seasonNumber: input.seasonNumber } },
    });
    if (exists) {
      throw new ConflictException(`Season ${input.seasonNumber} already exists for "${series.title}"`);
    }

    return this.prisma.season.create({
      data: {
        seriesId,
        seasonNumber: input.seasonNumber,
        title: input.title || `Season ${input.seasonNumber}`,
        synopsis: input.synopsis,
        releaseYear: input.releaseYear ?? series.releaseYear ?? new Date().getFullYear(),
      },
    });
  }

  async createVideoDraft(
    channelId: string,
    uploaderId: string,
    input: {
      title: string;
      synopsis: string;
      lane: ContentLane;
      type: VideoType;
      seasonId?: string;
      episodeNumber?: number;
      releaseYear?: number;
      language: string;
      maturityRating: string;
      posterUrl?: string;
      thumbnailUrl?: string;
      categoryIds: string[];
      tagIds: string[];
      talentCredits: Array<{
        talentId: string;
        roleType: TalentRoleType;
        characterName?: string;
        billingOrder: number;
      }>;
    },
  ) {
    if (input.lane === ContentLane.YOUNG_TALENT && input.type !== VideoType.SHORT_FILM) {
      throw new BadRequestException('YOUNG_TALENT lane only accepts SHORT_FILM content');
    }
    await this.assertCuratedTaxonomy(input.categoryIds, input.tagIds);

    const baseSlug = slugify(input.title);
    const exists = await this.prisma.video.findUnique({ where: { slug: baseSlug } });
    const slug = exists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return this.prisma.video.create({
      data: {
        title: input.title,
        slug,
        synopsis: input.synopsis,
        lane: input.lane,
        type: input.type,
        channelId,
        uploadedById: uploaderId,
        seasonId: input.seasonId,
        episodeNumber: input.episodeNumber,
        releaseYear: input.releaseYear,
        language: input.language,
        maturityRating: input.maturityRating,
        posterUrl: input.posterUrl || null,
        thumbnailUrl: input.thumbnailUrl || null,
        status: VideoStatus.DRAFT,
        categories: {
          create: Array.from(new Set(input.categoryIds)).map((categoryId) => ({ categoryId })),
        },
        tags: {
          create: Array.from(new Set(input.tagIds)).map((tagId) => ({ tagId })),
        },
        talentCredits: {
          create: input.talentCredits.map((c) => ({
            talentId: c.talentId,
            roleType: c.roleType,
            characterName: c.characterName,
            billingOrder: c.billingOrder,
          })),
        },
      },
      include: {
        categories: { include: { category: true } },
        tags: { include: { tag: true } },
        talentCredits: { include: { talent: true } },
      },
    });
  }

  async updateVideoMetadata(
    channelId: string,
    videoId: string,
    input: {
      title?: string;
      synopsis?: string;
      releaseYear?: number;
      language?: string;
      maturityRating?: string;
      posterUrl?: string;
      categoryIds?: string[];
      tagIds?: string[];
    },
  ) {
    const video = await this.prisma.video.findFirst({ where: { id: videoId, channelId } });
    if (!video) throw new NotFoundException('Video not found in this channel');

    await this.assertCuratedTaxonomy(input.categoryIds ?? [], input.tagIds ?? []);

    return this.prisma.$transaction(async (tx) => {
      if (input.categoryIds) {
        await tx.videoCategory.deleteMany({ where: { videoId } });
        await tx.videoCategory.createMany({
          data: Array.from(new Set(input.categoryIds)).map((categoryId) => ({ videoId, categoryId })),
        });
      }
      if (input.tagIds) {
        await tx.videoTag.deleteMany({ where: { videoId } });
        await tx.videoTag.createMany({
          data: Array.from(new Set(input.tagIds)).map((tagId) => ({ videoId, tagId })),
        });
      }

      return tx.video.update({
        where: { id: videoId },
        data: {
          title: input.title,
          synopsis: input.synopsis,
          releaseYear: input.releaseYear,
          language: input.language,
          maturityRating: input.maturityRating,
          posterUrl: input.posterUrl,
        },
        include: {
          categories: { include: { category: true } },
          tags: { include: { tag: true } },
        },
      });
    });
  }

  async publishVideo(channelId: string, videoId: string) {
    const video = await this.prisma.video.findFirst({ where: { id: videoId, channelId } });
    if (!video) throw new NotFoundException('Video not found in this channel');

    // YOUNG_TALENT short films MUST pass System Admin review before going live
    const nextStatus =
      video.lane === ContentLane.YOUNG_TALENT ? VideoStatus.PENDING_REVIEW : VideoStatus.PUBLISHED;

    return this.prisma.video.update({
      where: { id: videoId },
      data: {
        status: nextStatus,
        publishedAt: nextStatus === VideoStatus.PUBLISHED ? new Date() : null,
      },
    });
  }

  async unpublishVideo(channelId: string, videoId: string) {
    const video = await this.prisma.video.findFirst({ where: { id: videoId, channelId } });
    if (!video) throw new NotFoundException('Video not found in this channel');

    return this.prisma.video.update({
      where: { id: videoId },
      data: { status: VideoStatus.DRAFT },
    });
  }
}
