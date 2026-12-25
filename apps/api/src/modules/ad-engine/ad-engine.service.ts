import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdCreativeFormat,
  AdEventType,
  AdType,
  BidStatus,
  BreakpointMode,
  UserRole,
  ViewerTier,
  WalletTransactionType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { RedisService } from '../../redis/redis.module';

export interface ResolvedAdBreak {
  slotId: string | null;
  adType: AdType;
  timestampSeconds: number | null;
  source: 'LOCAL_BID' | 'VAST_FALLBACK' | 'SPONSOR_BUMPER';
  bidId?: string;
  creativeId?: string;
  title?: string;
  mediaUrl?: string;
  verticalBannerUrl?: string | null;
  clickThroughUrl?: string | null;
  durationSeconds?: number;
  vastTagUrl?: string;
}

interface CachedWinningBid {
  bidId: string;
  creativeId: string;
  title: string;
  mediaUrl: string;
  verticalBannerUrl: string | null;
  clickThroughUrl: string | null;
  durationSeconds: number;
  bidAmountPkr: number;
  endsAt: string;
}

const DEFAULT_FALLBACK_VAST =
  process.env.DEFAULT_FALLBACK_VAST_URL ||
  'https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&impl=s&correlator=';

const PKR_PER_CREDIT = 100;

@Injectable()
export class AdEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private slotCacheKey(slotId: string): string {
    return `ad:slot:${slotId}:winner`;
  }

  private async ensureAdvertiserProfile(userId: string) {
    const profile = await this.prisma.advertiserProfile.findUnique({
      where: { userId },
      include: { wallet: true },
    });
    if (!profile) {
      throw new ForbiddenException('Advertiser profile required for this action');
    }
    if (!profile.wallet) {
      const wallet = await this.prisma.advertiserWallet.create({
        data: { advertiserId: profile.id, balancePkr: 0, escrowedPkr: 0 },
      });
      return { ...profile, wallet };
    }
    return { ...profile, wallet: profile.wallet };
  }

  async getWallet(userId: string) {
    const profile = await this.ensureAdvertiserProfile(userId);
    const transactions = await this.prisma.walletTransaction.findMany({
      where: { walletId: profile.wallet.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return {
      advertiserId: profile.id,
      companyName: profile.companyName,
      currency: 'PKR',
      pkrPerCredit: PKR_PER_CREDIT,
      balancePkr: profile.wallet.balancePkr,
      escrowedPkr: profile.wallet.escrowedPkr,
      creditsBalance: Math.floor(profile.wallet.balancePkr / PKR_PER_CREDIT),
      escrowedCredits: Math.floor(profile.wallet.escrowedPkr / PKR_PER_CREDIT),
      transactions,
    };
  }

  async topUpWallet(
    userId: string,
    input: {
      creditsAmount?: number;
      amountPkr?: number;
      paymentMethod?: string;
      paymentReference?: string;
      note?: string;
    },
  ) {
    const credits =
      input.creditsAmount ?? (input.amountPkr ? Math.floor(input.amountPkr / PKR_PER_CREDIT) : 0);
    const amountPkr = input.creditsAmount ? input.creditsAmount * PKR_PER_CREDIT : (input.amountPkr ?? 0);

    if (amountPkr <= 0 || credits <= 0) {
      throw new BadRequestException('Purchase must be at least 1 Strym Credit (Rs 100)');
    }
    const profile = await this.ensureAdvertiserProfile(userId);

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.advertiserWallet.update({
        where: { id: profile.wallet.id },
        data: { balancePkr: { increment: amountPkr } },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: WalletTransactionType.DEPOSIT,
          amountPkr,
          creditsAmount: credits,
          paymentMethod: input.paymentMethod || 'RAAST_IBFT',
          paymentReference: input.paymentReference || `TXN-${Date.now().toString(36).toUpperCase()}`,
          note:
            input.note ||
            `Purchased ${credits.toLocaleString()} Strym Credits via ${input.paymentMethod || 'Online Transfer'} (Rs ${amountPkr.toLocaleString()})`,
        },
      });
      return {
        currency: 'PKR',
        pkrPerCredit: PKR_PER_CREDIT,
        balancePkr: wallet.balancePkr,
        escrowedPkr: wallet.escrowedPkr,
        creditsBalance: Math.floor(wallet.balancePkr / PKR_PER_CREDIT),
        escrowedCredits: Math.floor(wallet.escrowedPkr / PKR_PER_CREDIT),
      };
    });
  }

  async sponsorVideoOnHome(userId: string, videoId: string, creditsAmount: number) {
    if (creditsAmount < 50) {
      throw new BadRequestException('Minimum Home Page sponsorship is 50 Strym Credits (Rs 5,000)');
    }
    const profile = await this.ensureAdvertiserProfile(userId);
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    if (video.isSponsored && creditsAmount <= video.sponsoredCredits) {
      throw new BadRequestException(
        `Video is already sponsored for ${video.sponsoredCredits} Credits. Bid at least ${video.sponsoredCredits + 10} Credits to take over sponsorship.`,
      );
    }

    const costPkr = creditsAmount * PKR_PER_CREDIT;

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.advertiserWallet.findUnique({
        where: { advertiserId: profile.id },
      });
      if (!wallet || wallet.balancePkr < costPkr) {
        throw new BadRequestException(
          `Insufficient Strym Credits (available: ${Math.floor((wallet?.balancePkr ?? 0) / PKR_PER_CREDIT)} Credits). Buy credits via Online Transfer first.`,
        );
      }

      await tx.advertiserWallet.update({
        where: { id: wallet.id },
        data: { balancePkr: { decrement: costPkr } },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: WalletTransactionType.SETTLEMENT,
          amountPkr: costPkr,
          creditsAmount,
          referenceId: video.id,
          note: `Home Page Sponsorship: ${video.title} (${creditsAmount} Strym Credits)`,
        },
      });

      const sponsoredUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      return tx.video.update({
        where: { id: video.id },
        data: {
          isSponsored: true,
          sponsoredByName: profile.companyName,
          sponsoredCredits: creditsAmount,
          sponsoredUntil,
        },
      });
    });
  }

  async listCreatives(userId: string) {
    const profile = await this.ensureAdvertiserProfile(userId);
    return this.prisma.adCreative.findMany({
      where: { advertiserId: profile.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCreative(
    userId: string,
    input: {
      title: string;
      format: AdCreativeFormat;
      mediaUrl: string;
      verticalBannerUrl?: string;
      clickThroughUrl?: string;
      durationSeconds: number;
    },
  ) {
    const profile = await this.ensureAdvertiserProfile(userId);

    if (input.format === AdCreativeFormat.L_BAND_BANNER) {
      if (input.durationSeconds < 10 || input.durationSeconds > 15) {
        throw new BadRequestException('L-Band static banners must have duration between 10 and 15 seconds');
      }
    } else if (input.durationSeconds > 120) {
      throw new BadRequestException('Video ad creatives must be under 120 seconds');
    }

    return this.prisma.adCreative.create({
      data: {
        advertiserId: profile.id,
        title: input.title,
        format: input.format,
        mediaUrl: input.mediaUrl,
        verticalBannerUrl: input.verticalBannerUrl,
        clickThroughUrl: input.clickThroughUrl,
        durationSeconds: input.durationSeconds,
        isApproved: true,
      },
    });
  }

  async listAvailableSlots(params: { videoId?: string; adType?: AdType }) {
    const now = new Date();
    const slots = await this.prisma.adSlot.findMany({
      where: {
        isActive: true,
        ...(params.videoId ? { videoId: params.videoId } : {}),
        ...(params.adType ? { adType: params.adType } : {}),
      },
      include: {
        video: {
          select: {
            id: true,
            title: true,
            slug: true,
            lane: true,
            durationSeconds: true,
            channel: { select: { id: true, name: true } },
          },
        },
        bids: {
          where: { status: { in: [BidStatus.WON, BidStatus.ACTIVE] }, endsAt: { gt: now } },
          orderBy: { bidAmountPkr: 'desc' },
          take: 1,
          include: {
            advertiser: { select: { id: true, companyName: true } },
            creative: { select: { id: true, title: true, format: true } },
          },
        },
      },
      orderBy: [{ videoId: 'asc' }, { adType: 'asc' }, { slotIndex: 'asc' }],
    });

    return slots.map((s) => ({
      id: s.id,
      videoId: s.videoId,
      video: s.video,
      adType: s.adType,
      slotIndex: s.slotIndex,
      timestampSeconds: s.timestampSeconds,
      baseBidPkr: s.baseBidPkr,
      currentHighestBid: s.bids[0] ?? null,
      minimumNextBidPkr: s.bids[0] ? s.bids[0].bidAmountPkr + 1000 : s.baseBidPkr,
    }));
  }

  async placeBid(
    userId: string,
    input: {
      slotId: string;
      creativeId: string;
      bidAmountPkr: number;
      endsAt: string;
    },
  ) {
    const profile = await this.ensureAdvertiserProfile(userId);
    const endsAtDate = new Date(input.endsAt);
    if (endsAtDate <= new Date()) {
      throw new BadRequestException('Bid end time must be in the future');
    }

    const [slot, creative] = await Promise.all([
      this.prisma.adSlot.findUnique({ where: { id: input.slotId } }),
      this.prisma.adCreative.findFirst({
        where: { id: input.creativeId, advertiserId: profile.id },
      }),
    ]);

    if (!slot || !slot.isActive) throw new NotFoundException('Ad slot not found or inactive');
    if (!creative) throw new NotFoundException('Ad creative not found for your advertiser account');

    // Enforce ad format & duration rules per slot type
    if (slot.adType === AdType.L_BAND_STATIC && creative.format !== AdCreativeFormat.L_BAND_BANNER) {
      throw new BadRequestException('L_BAND_STATIC slots require an L_BAND_BANNER creative');
    }
    if (slot.adType !== AdType.L_BAND_STATIC && creative.format !== AdCreativeFormat.VIDEO) {
      throw new BadRequestException(`${slot.adType} slots require a VIDEO creative`);
    }
    if (slot.adType === AdType.MID_ROLL && creative.durationSeconds > 60) {
      throw new BadRequestException('MID_ROLL ads must be under 60 seconds');
    }

    if (input.bidAmountPkr < slot.baseBidPkr) {
      throw new BadRequestException(`Bid must be at least floor price PKR ${slot.baseBidPkr}`);
    }

    const winningBid = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const currentTop = await tx.adBid.findFirst({
        where: {
          slotId: slot.id,
          status: { in: [BidStatus.WON, BidStatus.ACTIVE] },
          endsAt: { gt: now },
        },
        orderBy: { bidAmountPkr: 'desc' },
      });

      if (currentTop && input.bidAmountPkr <= currentTop.bidAmountPkr) {
        throw new BadRequestException(
          `Bid must exceed current highest bid of PKR ${currentTop.bidAmountPkr}`,
        );
      }

      const bidderWallet = await tx.advertiserWallet.findUnique({
        where: { advertiserId: profile.id },
      });
      if (!bidderWallet || bidderWallet.balancePkr < input.bidAmountPkr) {
        throw new BadRequestException(
          `Insufficient PKR wallet balance (available: PKR ${bidderWallet?.balancePkr ?? 0})`,
        );
      }

      // Refund previous winning bidder's escrowed PKR
      if (currentTop) {
        await tx.adBid.update({
          where: { id: currentTop.id },
          data: { status: BidStatus.OUTBID },
        });
        const prevWallet = await tx.advertiserWallet.findUnique({
          where: { advertiserId: currentTop.advertiserId },
        });
        if (prevWallet) {
          await tx.advertiserWallet.update({
            where: { id: prevWallet.id },
            data: {
              balancePkr: { increment: currentTop.bidAmountPkr },
              escrowedPkr: { decrement: Math.min(prevWallet.escrowedPkr, currentTop.bidAmountPkr) },
            },
          });
          await tx.walletTransaction.create({
            data: {
              walletId: prevWallet.id,
              type: WalletTransactionType.ESCROW_RELEASE,
              amountPkr: currentTop.bidAmountPkr,
              referenceId: currentTop.id,
              note: `Outbid refund on slot ${slot.id}`,
            },
          });
        }
      }

      // Escrow new bidder's PKR funds
      await tx.advertiserWallet.update({
        where: { id: bidderWallet.id },
        data: {
          balancePkr: { decrement: input.bidAmountPkr },
          escrowedPkr: { increment: input.bidAmountPkr },
        },
      });

      const createdBid = await tx.adBid.create({
        data: {
          slotId: slot.id,
          advertiserId: profile.id,
          creativeId: creative.id,
          bidAmountPkr: input.bidAmountPkr,
          status: BidStatus.WON,
          endsAt: endsAtDate,
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: bidderWallet.id,
          type: WalletTransactionType.ESCROW_HOLD,
          amountPkr: input.bidAmountPkr,
          referenceId: createdBid.id,
          note: `Escrow hold for winning bid on slot ${slot.id}`,
        },
      });

      return createdBid;
    });

    // Cache winning ad in Redis for low-latency manifest resolution
    const cached: CachedWinningBid = {
      bidId: winningBid.id,
      creativeId: creative.id,
      title: creative.title,
      mediaUrl: creative.mediaUrl,
      verticalBannerUrl: creative.verticalBannerUrl,
      clickThroughUrl: creative.clickThroughUrl,
      durationSeconds: creative.durationSeconds,
      bidAmountPkr: winningBid.bidAmountPkr,
      endsAt: winningBid.endsAt.toISOString(),
    };
    const ttl = Math.max(60, Math.min(3600, Math.floor((endsAtDate.getTime() - Date.now()) / 1000)));
    await this.redis.setJson(this.slotCacheKey(slot.id), cached, ttl);

    return winningBid;
  }

  async updateVideoBreakpoints(
    videoId: string,
    input: {
      mode: BreakpointMode;
      breakpoints: Array<{ timestampSeconds: number; adType: AdType }>;
    },
  ) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    const config = await this.getOrCreateGlobalConfig();

    const targetBreakpoints =
      input.mode === BreakpointMode.CUSTOM
        ? input.breakpoints.filter(
            (b) => b.adType === AdType.MID_ROLL || b.adType === AdType.L_BAND_STATIC,
          )
        : this.generateAutoBreakpoints(video.durationSeconds || 1800, config.autoBreakpointIntervalSec);

    return this.prisma.$transaction(async (tx) => {
      await tx.video.update({
        where: { id: videoId },
        data: { breakpointMode: input.mode },
      });

      await tx.adBreakpoint.deleteMany({ where: { videoId } });
      if (targetBreakpoints.length > 0) {
        await tx.adBreakpoint.createMany({
          data: targetBreakpoints.map((bp) => ({
            videoId,
            timestampSeconds: bp.timestampSeconds,
            adType: bp.adType,
          })),
          skipDuplicates: true,
        });
      }

      // Ensure AdSlot inventory exists for PRE_ROLL, POST_ROLL, and each mid-roll/L-band breakpoint
      await tx.adSlot.upsert({
        where: { videoId_adType_slotIndex: { videoId, adType: AdType.PRE_ROLL, slotIndex: 0 } },
        update: { isActive: true },
        create: { videoId, adType: AdType.PRE_ROLL, slotIndex: 0, baseBidPkr: 25000 },
      });
      await tx.adSlot.upsert({
        where: { videoId_adType_slotIndex: { videoId, adType: AdType.POST_ROLL, slotIndex: 0 } },
        update: { isActive: true },
        create: { videoId, adType: AdType.POST_ROLL, slotIndex: 0, baseBidPkr: 10000 },
      });

      let midIdx = 0;
      let lBandIdx = 0;
      for (const bp of targetBreakpoints) {
        const slotIndex = bp.adType === AdType.MID_ROLL ? midIdx++ : lBandIdx++;
        const baseBidPkr = bp.adType === AdType.MID_ROLL ? 20000 : 15000;
        await tx.adSlot.upsert({
          where: { videoId_adType_slotIndex: { videoId, adType: bp.adType, slotIndex } },
          update: { timestampSeconds: bp.timestampSeconds, isActive: true },
          create: {
            videoId,
            adType: bp.adType,
            slotIndex,
            timestampSeconds: bp.timestampSeconds,
            baseBidPkr,
          },
        });
      }

      return {
        videoId,
        mode: input.mode,
        breakpoints: targetBreakpoints,
      };
    });
  }

  private generateAutoBreakpoints(durationSeconds: number, intervalSec: number) {
    const safeDuration = Math.max(120, durationSeconds);
    const step = Math.min(intervalSec, Math.max(60, Math.floor(safeDuration / 6)));
    const result: Array<{ timestampSeconds: number; adType: AdType }> = [];

    // Early L-band squeeze-back + evenly spaced mid-rolls
    result.push({ timestampSeconds: Math.min(30, Math.floor(safeDuration * 0.1)), adType: AdType.L_BAND_STATIC });
    for (let t = step; t < safeDuration - 30 && result.length < 7; t += step) {
      result.push({ timestampSeconds: t, adType: AdType.MID_ROLL });
    }
    return result;
  }

  private async getOrCreateGlobalConfig() {
    const existing = await this.prisma.globalAdConfig.findUnique({ where: { id: 'default' } });
    if (existing) return existing;
    return this.prisma.globalAdConfig.create({
      data: {
        id: 'default',
        defaultFallbackVastUrl: DEFAULT_FALLBACK_VAST,
        platinumSponsorBumperUrl: process.env.PLATINUM_SPONSOR_BUMPER_URL || null,
        platinumBumperEnabled: true,
        freeMaxMidRolls: 5,
        goldMaxMidRolls: 2,
        lBandDurationSeconds: 12,
        autoBreakpointIntervalSec: 480,
      },
    });
  }

  private async resolveWinningBidForSlot(slotId: string): Promise<CachedWinningBid | null> {
    const now = new Date();
    const cached = await this.redis.getJson<CachedWinningBid>(this.slotCacheKey(slotId));
    if (cached && new Date(cached.endsAt) > now) {
      return cached;
    }

    const bid = await this.prisma.adBid.findFirst({
      where: {
        slotId,
        status: { in: [BidStatus.WON, BidStatus.ACTIVE] },
        endsAt: { gt: now },
      },
      orderBy: { bidAmountPkr: 'desc' },
      include: { creative: true },
    });

    if (!bid || !bid.creative.isApproved) return null;

    const payload: CachedWinningBid = {
      bidId: bid.id,
      creativeId: bid.creative.id,
      title: bid.creative.title,
      mediaUrl: bid.creative.mediaUrl,
      verticalBannerUrl: bid.creative.verticalBannerUrl,
      clickThroughUrl: bid.creative.clickThroughUrl,
      durationSeconds: bid.creative.durationSeconds,
      bidAmountPkr: bid.bidAmountPkr,
      endsAt: bid.endsAt.toISOString(),
    };
    await this.redis.setJson(this.slotCacheKey(slotId), payload, 300);
    return payload;
  }

  private async resolveSlotBreak(
    slot: { id: string; adType: AdType; timestampSeconds: number | null; fallbackVastUrl: string | null } | undefined,
    adType: AdType,
    timestampSeconds: number | null,
    defaultFallbackVastUrl: string,
    lBandDurationSeconds: number,
  ): Promise<ResolvedAdBreak> {
    if (slot) {
      const winner = await this.resolveWinningBidForSlot(slot.id);
      if (winner) {
        return {
          slotId: slot.id,
          adType,
          timestampSeconds: timestampSeconds ?? slot.timestampSeconds,
          source: 'LOCAL_BID',
          bidId: winner.bidId,
          creativeId: winner.creativeId,
          title: winner.title,
          mediaUrl: winner.mediaUrl,
          verticalBannerUrl: winner.verticalBannerUrl,
          clickThroughUrl: winner.clickThroughUrl,
          durationSeconds: winner.durationSeconds,
        };
      }
    }

    // Fallback waterfall: VAST tag URL (Google Ad Manager / IMA)
    return {
      slotId: slot?.id ?? null,
      adType,
      timestampSeconds,
      source: 'VAST_FALLBACK',
      durationSeconds: adType === AdType.L_BAND_STATIC ? lBandDurationSeconds : 15,
      vastTagUrl: slot?.fallbackVastUrl || defaultFallbackVastUrl,
    };
  }

  async generatePlaybackManifest(videoId: string, viewerTier: ViewerTier) {
    const video = await this.prisma.video.findFirst({
      where: { OR: [{ id: videoId }, { slug: videoId }] },
      include: {
        adBreakpoints: { orderBy: { timestampSeconds: 'asc' } },
        adSlots: { where: { isActive: true }, orderBy: [{ adType: 'asc' }, { slotIndex: 'asc' }] },
      },
    });
    if (!video) throw new NotFoundException('Video not found');
    if (!video.hlsManifestUrl) {
      throw new BadRequestException('Video HLS stream is not ready yet');
    }

    const config = await this.getOrCreateGlobalConfig();

    // PLATINUM tier: 0 mid-rolls, 0 L-band ads, optional short sponsor bumper on pre-roll
    if (viewerTier === ViewerTier.PLATINUM) {
      const bumper: ResolvedAdBreak | null =
        config.platinumBumperEnabled && config.platinumSponsorBumperUrl
          ? {
              slotId: null,
              adType: AdType.PRE_ROLL,
              timestampSeconds: 0,
              source: 'SPONSOR_BUMPER',
              title: 'Platinum Sponsor Bumper',
              mediaUrl: config.platinumSponsorBumperUrl,
              durationSeconds: 5,
            }
          : null;

      return {
        videoId: video.id,
        title: video.title,
        hlsManifestUrl: video.hlsManifestUrl,
        durationSeconds: video.durationSeconds,
        viewerTier,
        ads: {
          preRoll: bumper,
          midRolls: [],
          lBands: [],
          postRoll: null,
        },
      };
    }

    const preSlot = video.adSlots.find((s) => s.adType === AdType.PRE_ROLL);
    const postSlot = video.adSlots.find((s) => s.adType === AdType.POST_ROLL);
    const midSlots = video.adSlots.filter((s) => s.adType === AdType.MID_ROLL);
    const lBandSlots = video.adSlots.filter((s) => s.adType === AdType.L_BAND_STATIC);

    // Determine timestamps from CUSTOM breakpoints or AUTO generation
    const breakpoints =
      video.adBreakpoints.length > 0
        ? video.adBreakpoints
        : this.generateAutoBreakpoints(video.durationSeconds || 1800, config.autoBreakpointIntervalSec);

    const maxMidRolls = viewerTier === ViewerTier.GOLD ? config.goldMaxMidRolls : config.freeMaxMidRolls;
    const midBreakpoints = breakpoints
      .filter((b) => b.adType === AdType.MID_ROLL)
      .slice(0, maxMidRolls);
    const lBandBreakpoints = breakpoints.filter((b) => b.adType === AdType.L_BAND_STATIC);

    const [preRoll, postRoll, midRolls, lBands] = await Promise.all([
      this.resolveSlotBreak(preSlot, AdType.PRE_ROLL, 0, config.defaultFallbackVastUrl, config.lBandDurationSeconds),
      this.resolveSlotBreak(
        postSlot,
        AdType.POST_ROLL,
        video.durationSeconds || null,
        config.defaultFallbackVastUrl,
        config.lBandDurationSeconds,
      ),
      Promise.all(
        midBreakpoints.map((bp, i) =>
          this.resolveSlotBreak(
            midSlots[i],
            AdType.MID_ROLL,
            bp.timestampSeconds,
            config.defaultFallbackVastUrl,
            config.lBandDurationSeconds,
          ),
        ),
      ),
      Promise.all(
        lBandBreakpoints.map((bp, i) =>
          this.resolveSlotBreak(
            lBandSlots[i],
            AdType.L_BAND_STATIC,
            bp.timestampSeconds,
            config.defaultFallbackVastUrl,
            config.lBandDurationSeconds,
          ),
        ),
      ),
    ]);

    return {
      videoId: video.id,
      title: video.title,
      hlsManifestUrl: video.hlsManifestUrl,
      durationSeconds: video.durationSeconds,
      viewerTier,
      ads: {
        preRoll,
        midRolls,
        lBands,
        postRoll,
      },
    };
  }

  async trackAdEvent(
    input: {
      videoId: string;
      slotId?: string;
      bidId?: string;
      creativeId?: string;
      sessionId: string;
      eventType: AdEventType;
    },
    user?: { id: string; viewerTier: ViewerTier },
  ) {
    const actorKey = user?.id ?? input.sessionId;
    const adUnitKey = input.bidId ?? input.creativeId ?? input.slotId ?? 'vast-fallback';
    const dedupeKey = `${input.eventType}:${input.videoId}:${adUnitKey}:${actorKey}`;

    const isFreshInRedis = await this.redis.markDedupe(`ad:dedupe:${dedupeKey}`, 86400);
    if (!isFreshInRedis) {
      return { recorded: false, deduplicated: true, dedupeKey };
    }

    try {
      await this.prisma.adEvent.create({
        data: {
          videoId: input.videoId,
          slotId: input.slotId,
          bidId: input.bidId,
          creativeId: input.creativeId,
          userId: user?.id,
          sessionId: input.sessionId,
          eventType: input.eventType,
          viewerTier: user?.viewerTier ?? ViewerTier.FREE,
          dedupeKey,
        },
      });
      return { recorded: true, deduplicated: false, dedupeKey };
    } catch {
      // Unique constraint collision in DB means already recorded
      return { recorded: false, deduplicated: true, dedupeKey };
    }
  }

  async getAdvertiserAnalytics(user: { id: string; role: UserRole }) {
    let advertiserId: string | undefined;
    if (user.role !== UserRole.ADMIN) {
      const profile = await this.ensureAdvertiserProfile(user.id);
      advertiserId = profile.id;
    }

    const creatives = await this.prisma.adCreative.findMany({
      where: advertiserId ? { advertiserId } : {},
      include: {
        advertiser: { select: { companyName: true } },
        events: { select: { eventType: true, userId: true, sessionId: true } },
        bids: {
          where: { status: { in: [BidStatus.WON, BidStatus.ACTIVE] } },
          select: { bidAmountPkr: true, status: true },
        },
      },
    });

    const creativeStats = creatives.map((c) => {
      const impressions = c.events.filter((e) => e.eventType === AdEventType.IMPRESSION);
      const completes = c.events.filter((e) => e.eventType === AdEventType.COMPLETE).length;
      const skips = c.events.filter((e) => e.eventType === AdEventType.SKIP).length;
      const clicks = c.events.filter((e) => e.eventType === AdEventType.CLICK).length;
      const uniqueReach = new Set(impressions.map((e) => e.userId ?? e.sessionId)).size;
      const vtrPercent =
        impressions.length > 0 ? Number(((completes / impressions.length) * 100).toFixed(2)) : 0;
      const activeSpendPkr = c.bids.reduce((sum, b) => sum + b.bidAmountPkr, 0);

      return {
        creativeId: c.id,
        title: c.title,
        format: c.format,
        advertiser: c.advertiser.companyName,
        impressions: impressions.length,
        uniqueReach,
        completes,
        skips,
        clicks,
        vtrPercent,
        activeSpendPkr,
      };
    });

    const totals = creativeStats.reduce(
      (acc, s) => ({
        impressions: acc.impressions + s.impressions,
        uniqueReach: acc.uniqueReach + s.uniqueReach,
        completes: acc.completes + s.completes,
        skips: acc.skips + s.skips,
        clicks: acc.clicks + s.clicks,
        activeSpendPkr: acc.activeSpendPkr + s.activeSpendPkr,
      }),
      { impressions: 0, uniqueReach: 0, completes: 0, skips: 0, clicks: 0, activeSpendPkr: 0 },
    );

    return {
      currency: 'PKR',
      summary: {
        ...totals,
        overallVtrPercent:
          totals.impressions > 0
            ? Number(((totals.completes / totals.impressions) * 100).toFixed(2))
            : 0,
      },
      creatives: creativeStats,
    };
  }
}
