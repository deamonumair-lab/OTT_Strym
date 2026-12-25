import 'dotenv/config';
import {
  AdCreativeFormat,
  AdInventoryTier,
  CampaignScope,
  CampaignStatus,
  ContentDealType,
  PrismaClient,
  RatingType,
  UserRole,
  VideoStatus,
  ViewerTier,
} from '@prisma/client';

const prisma = new PrismaClient();
const PKR_PER_CREDIT = 100;

async function main() {
  console.log('=== Task 1 Seed: Campaigns, Tier Floors, Deal Types & Viewer Ratings ===\n');

  // 1. Update GlobalAdConfig with finalized Ad & Skip Matrix + Tier CPM Floors
  const config = await prisma.globalAdConfig.upsert({
    where: { id: 'default' },
    update: {
      freeMaxMidRolls: 3,
      goldMaxMidRolls: 3,
      tierAMinCpmCredits: 15,
      tierABMinCpmCredits: 12,
      tierBMinCpmCredits: 8,
      tierCMinCpmCredits: 5,
      goldSkipAfterSeconds: 30,
      platinumPreRollSkipAfterSeconds: 30,
      postRollSkipAfterSeconds: 15,
    },
    create: {
      id: 'default',
      platinumBumperEnabled: true,
      defaultFallbackVastUrl:
        'https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&impl=s&correlator=',
      freeMaxMidRolls: 3,
      goldMaxMidRolls: 3,
      lBandDurationSeconds: 12,
      autoBreakpointIntervalSec: 480,
      tierAMinCpmCredits: 15,
      tierABMinCpmCredits: 12,
      tierBMinCpmCredits: 8,
      tierCMinCpmCredits: 5,
      goldSkipAfterSeconds: 30,
      platinumPreRollSkipAfterSeconds: 30,
      postRollSkipAfterSeconds: 15,
    },
  });
  console.log(
    `[GlobalAdConfig] Free/Gold maxMidRolls=${config.freeMaxMidRolls}/${config.goldMaxMidRolls}, ` +
      `Tier floors (Cr CPM): A=${config.tierAMinCpmCredits}, AB=${config.tierABMinCpmCredits}, ` +
      `B=${config.tierBMinCpmCredits}, C=${config.tierCMinCpmCredits}`,
  );

  // 2. Assign LICENSED vs REV_SHARE deal types cleanly across Channels & Videos
  const channels = await prisma.channel.findMany({ orderBy: { createdAt: 'asc' } });
  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i]!;
    const isLicensed = i === 0; // First flagship/archive channel is Strym-licensed (100% platform)
    await prisma.channel.update({
      where: { id: ch.id },
      data: {
        dealType: isLicensed ? ContentDealType.LICENSED : ContentDealType.REV_SHARE,
        revenueSharePercent: isLicensed ? 0 : 70,
      },
    });
    await prisma.video.updateMany({
      where: { channelId: ch.id },
      data: {
        dealType: isLicensed ? ContentDealType.LICENSED : ContentDealType.REV_SHARE,
        revenueSharePercent: isLicensed ? 0 : 70,
      },
    });
  }
  console.log(
    `[DealTypes] Configured ${channels.length} channel(s): first channel LICENSED (100% Strym), partner channels REV_SHARE (70% Channel / 30% Strym).`,
  );

  // 3. Load Advertisers & ensure all 3 have real MinIO creatives + active wallets
  const advertisers = await prisma.advertiserProfile.findMany({
    include: { user: { select: { email: true } }, wallet: true },
    orderBy: { createdAt: 'asc' },
  });

  if (advertisers.length === 0) {
    throw new Error('No AdvertiserProfile records found. Run `pnpm.cmd db:seed` first.');
  }

  const jazz =
    advertisers.find((a) => a.user.email.includes('jazz') || a.companyName.toLowerCase().includes('jazz')) ??
    advertisers[0]!;
  const tapal =
    advertisers.find((a) => a.user.email.includes('tapal') || a.companyName.toLowerCase().includes('tapal')) ??
    advertisers[1] ??
    jazz;
  const shan =
    advertisers.find((a) => a.user.email.includes('shan') || a.companyName.toLowerCase().includes('shan')) ??
    advertisers[2] ??
    tapal;

  // Ensure each advertiser wallet exists with at least 1,500 available credits (Rs 150,000) for testing
  for (const adv of [jazz, tapal, shan]) {
    if (!adv.wallet) {
      await prisma.advertiserWallet.create({
        data: { advertiserId: adv.id, balancePkr: 250000, escrowedPkr: 0 },
      });
    } else if (adv.wallet.balancePkr < 100000) {
      await prisma.advertiserWallet.update({
        where: { id: adv.wallet.id },
        data: { balancePkr: 250000 },
      });
    }
  }

  // Fetch existing real MinIO creatives (DO NOT wipe or overwrite mediaUrl!)
  const allCreatives = await prisma.adCreative.findMany({ orderBy: { createdAt: 'asc' } });
  const beforeAfterCreatives = allCreatives.filter(
    (c) => c.format === AdCreativeFormat.VIDEO && c.mediaUrl.includes('before-after'),
  );
  const inbetweenerCreatives = allCreatives.filter(
    (c) => c.format === AdCreativeFormat.VIDEO && c.mediaUrl.includes('inbetweener'),
  );
  const fallbackVideoCreatives = allCreatives.filter((c) => c.format === AdCreativeFormat.VIDEO);
  const lBandCreatives = allCreatives.filter((c) => c.format === AdCreativeFormat.L_BAND_BANNER);

  const prePool = beforeAfterCreatives.length > 0 ? beforeAfterCreatives : fallbackVideoCreatives;
  const midPool = inbetweenerCreatives.length > 0 ? inbetweenerCreatives : fallbackVideoCreatives;

  if (prePool.length === 0 || midPool.length === 0) {
    console.warn('[WARN] No video creatives found in DB; skipping AdCampaign seed.');
  } else {
    // Re-attribute brand-matching creatives cleanly so Shan owns Shan video ads, etc.
    for (const c of allCreatives) {
      const lower = c.title.toLowerCase();
      if (lower.includes('shan') && c.advertiserId !== shan.id) {
        await prisma.adCreative.update({ where: { id: c.id }, data: { advertiserId: shan.id } });
      }
    }

    // Helper: ensure an advertiser has a creative pointing to a real MinIO asset
    async function ensureCreativeForAdvertiser(
      advertiserId: string,
      template: (typeof allCreatives)[number],
      labelSuffix: string,
    ) {
      const existing = await prisma.adCreative.findFirst({
        where: {
          advertiserId,
          format: template.format,
          mediaUrl: template.mediaUrl,
        },
      });
      if (existing) return existing;
      return prisma.adCreative.create({
        data: {
          advertiserId,
          title: `${template.title} (${labelSuffix})`,
          format: template.format,
          mediaUrl: template.mediaUrl,
          verticalBannerUrl: template.verticalBannerUrl,
          clickThroughUrl: template.clickThroughUrl ?? 'https://strym.pk',
          durationSeconds: template.durationSeconds,
          isApproved: true,
        },
      });
    }

    const jazzPre = await ensureCreativeForAdvertiser(jazz.id, prePool[0]!, 'Jazz Pre-Roll');
    const tapalPre = await ensureCreativeForAdvertiser(
      tapal.id,
      prePool[1 % prePool.length]!,
      'Tapal Pre-Roll',
    );
    const shanPre = await ensureCreativeForAdvertiser(shan.id, prePool[0]!, 'Shan Pre-Roll');

    const tapalMid = await ensureCreativeForAdvertiser(tapal.id, midPool[0]!, 'Tapal Mid-Roll');
    const shanMidTemplate =
      midPool.find((c) => c.title.toLowerCase().includes('shan')) ?? midPool[1 % midPool.length]!;
    const shanMid = await ensureCreativeForAdvertiser(shan.id, shanMidTemplate, 'Shan Mid-Roll');
    const jazzMid = await ensureCreativeForAdvertiser(
      jazz.id,
      midPool[2 % midPool.length]!,
      'Jazz Mid-Roll',
    );

    const jazzLBand =
      lBandCreatives.length > 0
        ? await ensureCreativeForAdvertiser(jazz.id, lBandCreatives[0]!, 'Jazz L-Band')
        : null;
    const tapalLBand =
      lBandCreatives.length > 0
        ? await ensureCreativeForAdvertiser(
            tapal.id,
            lBandCreatives[1 % lBandCreatives.length]!,
            'Tapal L-Band',
          )
        : null;
    const shanLBand =
      lBandCreatives.length > 0
        ? await ensureCreativeForAdvertiser(
            shan.id,
            lBandCreatives[2 % lBandCreatives.length]!,
            'Shan L-Band',
          )
        : null;

    // Resolve sample target Series & Category
    const seriesList = await prisma.series.findMany({ orderBy: { createdAt: 'asc' } });
    const parizaadSeries =
      seriesList.find((s) => s.title.toLowerCase().includes('parizaad')) ?? seriesList[0] ?? null;

    const categories = await prisma.category.findMany({ orderBy: { sortOrder: 'asc' } });
    const dramaCategory =
      categories.find((c) => c.name.toLowerCase().includes('drama')) ?? categories[0] ?? null;

    const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const seedCampaigns: Array<{
      advertiserId: string;
      creativeId: string;
      name: string;
      inventoryTier: AdInventoryTier;
      scope: CampaignScope;
      targetCategoryId?: string;
      targetSeriesId?: string;
      cpmCredits: number;
      budgetCredits: number;
      deliveredImpressions: number;
    }> = [
      // TIER A — Pre-Roll (floor 15 Cr CPM)
      {
        advertiserId: jazz.id,
        creativeId: jazzPre.id,
        name: 'Jazz 4G — Smart Platform Pre-Roll',
        inventoryTier: AdInventoryTier.TIER_A,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 22,
        budgetCredits: 220,
        deliveredImpressions: 2450,
      },
      ...(parizaadSeries
        ? [
            {
              advertiserId: tapal.id,
              creativeId: tapalPre.id,
              name: `Tapal Danedar — ${parizaadSeries.title} Prime Pre-Roll`,
              inventoryTier: AdInventoryTier.TIER_A,
              scope: CampaignScope.SERIES,
              targetSeriesId: parizaadSeries.id,
              cpmCredits: 28,
              budgetCredits: 140,
              deliveredImpressions: 1120,
            },
          ]
        : []),
      {
        advertiserId: shan.id,
        creativeId: shanPre.id,
        name: 'Shan Foods — Family Prime Pre-Roll',
        inventoryTier: AdInventoryTier.TIER_A,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 18,
        budgetCredits: 180,
        deliveredImpressions: 900,
      },

      // TIER AB — Mid-Roll #1 (floor 12 Cr CPM)
      {
        advertiserId: tapal.id,
        creativeId: tapalMid.id,
        name: 'Tapal Tea — Smart Mid-Roll #1',
        inventoryTier: AdInventoryTier.TIER_AB,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 18,
        budgetCredits: 180,
        deliveredImpressions: 3100,
      },
      ...(dramaCategory
        ? [
            {
              advertiserId: shan.id,
              creativeId: shanMid.id,
              name: `Shan Masala — ${dramaCategory.name} Mid-Roll #1`,
              inventoryTier: AdInventoryTier.TIER_AB,
              scope: CampaignScope.CATEGORY,
              targetCategoryId: dramaCategory.id,
              cpmCredits: 21,
              budgetCredits: 105,
              deliveredImpressions: 1450,
            },
          ]
        : []),

      // TIER B — Mid-Roll #2 & #3 (Video, floor 8 Cr CPM)
      {
        advertiserId: jazz.id,
        creativeId: jazzMid.id,
        name: 'JazzCash — Nationwide Mid-Roll Video',
        inventoryTier: AdInventoryTier.TIER_B,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 14,
        budgetCredits: 140,
        deliveredImpressions: 2800,
      },
      {
        advertiserId: shan.id,
        creativeId: shanMid.id,
        name: 'Shan Recipes — Nationwide Mid-Roll Video',
        inventoryTier: AdInventoryTier.TIER_B,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 11,
        budgetCredits: 110,
        deliveredImpressions: 4200,
      },

      // TIER B — L-Band Squeeze-Back (floor 8 Cr CPM)
      ...(jazzLBand
        ? [
            {
              advertiserId: jazz.id,
              creativeId: jazzLBand.id,
              name: 'Jazz Super 4G — Nationwide L-Band',
              inventoryTier: AdInventoryTier.TIER_B,
              scope: CampaignScope.PLATFORM,
              cpmCredits: 13,
              budgetCredits: 130,
              deliveredImpressions: 5100,
            },
          ]
        : []),
      ...(tapalLBand
        ? [
            {
              advertiserId: tapal.id,
              creativeId: tapalLBand.id,
              name: 'Tapal Danedar — Squeeze-Back L-Band',
              inventoryTier: AdInventoryTier.TIER_B,
              scope: CampaignScope.PLATFORM,
              cpmCredits: 10,
              budgetCredits: 100,
              deliveredImpressions: 1900,
            },
          ]
        : []),
      ...(shanLBand
        ? [
            {
              advertiserId: shan.id,
              creativeId: shanLBand.id,
              name: 'Shan Spices — L-Band Awareness',
              inventoryTier: AdInventoryTier.TIER_B,
              scope: CampaignScope.PLATFORM,
              cpmCredits: 9,
              budgetCredits: 90,
              deliveredImpressions: 850,
            },
          ]
        : []),

      // TIER C — Post-Roll (floor 5 Cr CPM)
      {
        advertiserId: shan.id,
        creativeId: shanPre.id,
        name: 'Shan — Post-Roll Brand Recall',
        inventoryTier: AdInventoryTier.TIER_C,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 8,
        budgetCredits: 80,
        deliveredImpressions: 1600,
      },
      {
        advertiserId: jazz.id,
        creativeId: jazzPre.id,
        name: 'Jazz — Post-Roll Reach Saver',
        inventoryTier: AdInventoryTier.TIER_C,
        scope: CampaignScope.PLATFORM,
        cpmCredits: 6,
        budgetCredits: 60,
        deliveredImpressions: 600,
      },
    ];

    let createdCount = 0;
    let skippedCount = 0;

    for (const c of seedCampaigns) {
      const existing = await prisma.adCampaign.findFirst({
        where: { advertiserId: c.advertiserId, name: c.name },
      });
      if (existing) {
        skippedCount++;
        continue;
      }

      const budgetPkr = c.budgetCredits * PKR_PER_CREDIT;
      const maxImpressions = Math.floor((c.budgetCredits / c.cpmCredits) * 1000);
      const spentPkr = Number(((c.deliveredImpressions * c.cpmCredits * PKR_PER_CREDIT) / 1000).toFixed(2));

      await prisma.adCampaign.create({
        data: {
          advertiserId: c.advertiserId,
          creativeId: c.creativeId,
          name: c.name,
          inventoryTier: c.inventoryTier,
          scope: c.scope,
          targetCategoryId: c.targetCategoryId ?? null,
          targetSeriesId: c.targetSeriesId ?? null,
          cpmCredits: c.cpmCredits,
          budgetCredits: c.budgetCredits,
          budgetPkr,
          spentPkr,
          maxImpressions,
          deliveredImpressions: c.deliveredImpressions,
          status: CampaignStatus.ACTIVE,
          endsAt: in30Days,
        },
      });
      createdCount++;
    }
    console.log(`[AdCampaigns] Created ${createdCount} new campaign(s), skipped ${skippedCount} existing.`);
  }

  // 4. Seed Viewer Ratings (Thumbs Down / Thumbs Up / Double Thumbs Up) for "What's Hot"
  const syntheticViewers = [
    { email: 'viewer.ayesha@strym.pk', fullName: 'Ayesha Siddiqui', tier: ViewerTier.GOLD },
    { email: 'viewer.bilal@strym.pk', fullName: 'Bilal Qureshi', tier: ViewerTier.FREE },
    { email: 'viewer.zainab@strym.pk', fullName: 'Zainab Tariq', tier: ViewerTier.PLATINUM },
    { email: 'viewer.hamza@strym.pk', fullName: 'Hamza Raza', tier: ViewerTier.FREE },
    { email: 'viewer.fatima@strym.pk', fullName: 'Fatima Noor', tier: ViewerTier.GOLD },
    { email: 'viewer.usman@strym.pk', fullName: 'Usman Farooq', tier: ViewerTier.FREE },
    { email: 'viewer.hira@strym.pk', fullName: 'Hira Mahmood', tier: ViewerTier.GOLD },
    { email: 'viewer.saad@strym.pk', fullName: 'Saad Iqbal', tier: ViewerTier.PLATINUM },
    { email: 'viewer.maha@strym.pk', fullName: 'Maha Khalid', tier: ViewerTier.FREE },
    { email: 'viewer.danish@strym.pk', fullName: 'Danish Rehman', tier: ViewerTier.GOLD },
  ];

  // Borrow an existing password hash from any user so accounts remain schema-valid
  const sampleUser = await prisma.user.findFirst();
  const fallbackHash = sampleUser?.passwordHash ?? '$2b$10$placeholderhashforseedvieweronly000000000000000000000';

  const raterUsers: string[] = [];
  for (const sv of syntheticViewers) {
    const u = await prisma.user.upsert({
      where: { email: sv.email },
      update: {},
      create: {
        email: sv.email,
        passwordHash: fallbackHash,
        fullName: sv.fullName,
        role: UserRole.VIEWER,
        viewerTier: sv.tier,
      },
    });
    raterUsers.push(u.id);
  }

  const publishedVideos = await prisma.video.findMany({
    where: { status: VideoStatus.PUBLISHED },
    orderBy: { createdAt: 'asc' },
  });

  let ratingUpserts = 0;
  for (let vIdx = 0; vIdx < publishedVideos.length; vIdx++) {
    const video = publishedVideos[vIdx]!;

    // Give published videos realistic baseline view counts if currently very low
    if (video.viewCount < 100) {
      const seededViews = 18500 - vIdx * 1650 + ((vIdx * 733) % 1200);
      await prisma.video.update({
        where: { id: video.id },
        data: { viewCount: Math.max(1200, seededViews) },
      });
    }

    // Deterministic sentiment mix: top shows get heavy DOUBLE_THUMBS_UP + THUMBS_UP
    for (let uIdx = 0; uIdx < raterUsers.length; uIdx++) {
      const userId = raterUsers[uIdx]!;
      const roll = (vIdx * 3 + uIdx * 7) % 10;
      let rating: RatingType;
      if (vIdx < 3) {
        // Hot flagship dramas
        rating =
          roll < 5
            ? RatingType.DOUBLE_THUMBS_UP
            : roll < 9
              ? RatingType.THUMBS_UP
              : RatingType.THUMBS_DOWN;
      } else {
        rating =
          roll < 3
            ? RatingType.DOUBLE_THUMBS_UP
            : roll < 8
              ? RatingType.THUMBS_UP
              : RatingType.THUMBS_DOWN;
      }

      await prisma.videoRating.upsert({
        where: { videoId_userId: { videoId: video.id, userId } },
        update: {},
        create: { videoId: video.id, userId, rating },
      });
      ratingUpserts++;
    }
  }

  console.log(
    `[VideoRatings] Seeded ${ratingUpserts} viewer ratings across ${publishedVideos.length} published video(s).`,
  );
  console.log('\n=== Task 1 Seed Complete! ===');
}

main()
  .catch((err) => {
    console.error('seed-campaigns-ratings failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
