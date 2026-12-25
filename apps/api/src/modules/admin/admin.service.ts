import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ContentDealType,
  ContentLane,
  ModerationStatus,
  VerificationStatus,
  VideoStatus,
} from '@prisma/client';
import { slugify } from '../../common/utils/slugify';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Curated Categories CRUD ---
  listCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategory(input: {
    name: string;
    description?: string;
    lane?: ContentLane;
    sortOrder?: number;
  }) {
    const slug = slugify(input.name);
    const exists = await this.prisma.category.findFirst({
      where: { OR: [{ slug }, { name: input.name }] },
    });
    if (exists) throw new ConflictException('Category already exists');

    return this.prisma.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        lane: input.lane,
        sortOrder: input.sortOrder ?? 0,
      },
    });
  }

  async updateCategory(
    id: string,
    input: { name?: string; description?: string; lane?: ContentLane; sortOrder?: number; isActive?: boolean },
  ) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    return this.prisma.category.update({
      where: { id },
      data: {
        ...input,
        ...(input.name ? { slug: slugify(input.name) } : {}),
      },
    });
  }

  async deleteCategory(id: string) {
    await this.prisma.category.delete({ where: { id } });
    return { deleted: true };
  }

  // --- Curated Tags CRUD ---
  listTags() {
    return this.prisma.tag.findMany({ orderBy: { name: 'asc' } });
  }

  async createTag(name: string) {
    const slug = slugify(name);
    const exists = await this.prisma.tag.findFirst({
      where: { OR: [{ slug }, { name }] },
    });
    if (exists) throw new ConflictException('Tag already exists');

    return this.prisma.tag.create({ data: { name, slug } });
  }

  async updateTag(id: string, input: { name?: string; isActive?: boolean }) {
    const existing = await this.prisma.tag.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Tag not found');

    return this.prisma.tag.update({
      where: { id },
      data: {
        ...input,
        ...(input.name ? { slug: slugify(input.name) } : {}),
      },
    });
  }

  async deleteTag(id: string) {
    await this.prisma.tag.delete({ where: { id } });
    return { deleted: true };
  }

  // --- Moderation Queues (Short Films & Nominated Talent) ---
  async getModerationQueue() {
    const [pendingShortFilms, pendingTalents] = await Promise.all([
      this.prisma.video.findMany({
        where: {
          lane: ContentLane.YOUNG_TALENT,
          status: VideoStatus.PENDING_REVIEW,
        },
        include: {
          channel: { select: { id: true, name: true, slug: true } },
          uploadedBy: { select: { id: true, fullName: true, email: true } },
          categories: { include: { category: true } },
          talentCredits: { include: { talent: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.talentProfile.findMany({
        where: { status: VerificationStatus.PENDING_VERIFICATION },
        include: {
          nominatedBy: { select: { id: true, fullName: true, email: true } },
          credits: { include: { video: { select: { id: true, title: true, slug: true } } } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return {
      pendingShortFilms,
      pendingTalents,
    };
  }

  async moderateVideo(
    adminId: string,
    videoId: string,
    decision: 'APPROVE' | 'REJECT',
    notes?: string,
  ) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    const approved = decision === 'APPROVE';

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.video.update({
        where: { id: videoId },
        data: {
          status: approved ? VideoStatus.PUBLISHED : VideoStatus.REJECTED,
          publishedAt: approved ? new Date() : null,
          rejectionReason: approved ? null : notes || 'Did not meet Young Talent editorial guidelines',
        },
      });

      await tx.moderationLog.create({
        data: {
          adminId,
          targetType: 'VIDEO',
          targetId: videoId,
          status: approved ? ModerationStatus.APPROVED : ModerationStatus.REJECTED,
          notes,
        },
      });

      return updated;
    });
  }

  async moderateTalent(
    adminId: string,
    talentId: string,
    decision: 'VERIFY' | 'REJECT',
    notes?: string,
  ) {
    const talent = await this.prisma.talentProfile.findUnique({ where: { id: talentId } });
    if (!talent) throw new NotFoundException('Talent profile not found');

    const verified = decision === 'VERIFY';

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.talentProfile.update({
        where: { id: talentId },
        data: {
          status: verified ? VerificationStatus.VERIFIED : VerificationStatus.REJECTED,
          verifiedById: verified ? adminId : null,
          verifiedAt: verified ? new Date() : null,
        },
      });

      await tx.moderationLog.create({
        data: {
          adminId,
          targetType: 'TALENT',
          targetId: talentId,
          status: verified ? ModerationStatus.APPROVED : ModerationStatus.REJECTED,
          notes,
        },
      });

      return updated;
    });
  }

  // --- Global Ad Rules ---
  async getGlobalAdConfig() {
    return this.prisma.globalAdConfig.findUnique({ where: { id: 'default' } });
  }

  async updateGlobalAdConfig(input: {
    platinumSponsorBumperUrl?: string | null;
    platinumBumperEnabled?: boolean;
    defaultFallbackVastUrl?: string;
    freeMaxMidRolls?: number;
    goldMaxMidRolls?: number;
    lBandDurationSeconds?: number;
    autoBreakpointIntervalSec?: number;
    tierAMinCpmCredits?: number;
    tierABMinCpmCredits?: number;
    tierBMinCpmCredits?: number;
    tierCMinCpmCredits?: number;
    goldSkipAfterSeconds?: number;
    platinumPreRollSkipAfterSeconds?: number;
    postRollSkipAfterSeconds?: number;
  }) {
    return this.prisma.globalAdConfig.upsert({
      where: { id: 'default' },
      update: input,
      create: {
        id: 'default',
        defaultFallbackVastUrl:
          input.defaultFallbackVastUrl ||
          process.env.DEFAULT_FALLBACK_VAST_URL ||
          'https://pubads.g.doubleclick.net/gampad/ads',
        platinumSponsorBumperUrl: input.platinumSponsorBumperUrl ?? null,
        platinumBumperEnabled: input.platinumBumperEnabled ?? true,
        freeMaxMidRolls: input.freeMaxMidRolls ?? 3,
        goldMaxMidRolls: input.goldMaxMidRolls ?? 3,
        lBandDurationSeconds: input.lBandDurationSeconds ?? 12,
        autoBreakpointIntervalSec: input.autoBreakpointIntervalSec ?? 480,
        tierAMinCpmCredits: input.tierAMinCpmCredits ?? 15,
        tierABMinCpmCredits: input.tierABMinCpmCredits ?? 12,
        tierBMinCpmCredits: input.tierBMinCpmCredits ?? 8,
        tierCMinCpmCredits: input.tierCMinCpmCredits ?? 5,
        goldSkipAfterSeconds: input.goldSkipAfterSeconds ?? 30,
        platinumPreRollSkipAfterSeconds: input.platinumPreRollSkipAfterSeconds ?? 30,
        postRollSkipAfterSeconds: input.postRollSkipAfterSeconds ?? 15,
      },
    });
  }

  // --- Content Deal Types (LICENSED vs REV_SHARE) ---
  async listContentDeals() {
    const [channels, videos] = await Promise.all([
      this.prisma.channel.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          dealType: true,
          revenueSharePercent: true,
          _count: { select: { videos: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.video.findMany({
        select: {
          id: true,
          title: true,
          slug: true,
          type: true,
          lane: true,
          status: true,
          dealType: true,
          revenueSharePercent: true,
          channel: { select: { id: true, name: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 60,
      }),
    ]);

    return { channels, videos };
  }

  async updateChannelDeal(
    channelId: string,
    input: { dealType: ContentDealType; revenueSharePercent?: number; applyToVideos?: boolean },
  ) {
    const channel = await this.prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) throw new NotFoundException('Channel not found');

    const sharePct =
      input.dealType === ContentDealType.LICENSED
        ? 0
        : (input.revenueSharePercent ?? channel.revenueSharePercent ?? 70);

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: {
        dealType: input.dealType,
        revenueSharePercent: sharePct,
      },
    });

    if (input.applyToVideos !== false) {
      await this.prisma.video.updateMany({
        where: { channelId },
        data: {
          dealType: input.dealType,
          revenueSharePercent: sharePct,
        },
      });
    }

    return updated;
  }

  async updateVideoDeal(
    videoId: string,
    input: { dealType: ContentDealType; revenueSharePercent?: number },
  ) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    const sharePct =
      input.dealType === ContentDealType.LICENSED
        ? 0
        : (input.revenueSharePercent ?? video.revenueSharePercent ?? 70);

    return this.prisma.video.update({
      where: { id: videoId },
      data: {
        dealType: input.dealType,
        revenueSharePercent: sharePct,
      },
    });
  }
}
