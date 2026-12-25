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
  VideoStatus,
  VideoType,
} from '@prisma/client';
import { slugify } from '../../common/utils/slugify';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class ChannelsService {
  constructor(private readonly prisma: PrismaService) {}

  async listUserChannels(userId: string) {
    const memberships = await this.prisma.channelMember.findMany({
      where: { userId },
      include: {
        channel: {
          include: {
            _count: { select: { videos: true, members: true } },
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
        },
        videos: {
          orderBy: { createdAt: 'desc' },
          include: {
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
