import {
  AdCreativeFormat,
  AdType,
  BidStatus,
  BreakpointMode,
  ChannelRole,
  ContentLane,
  PrismaClient,
  TalentRoleType,
  TranscodeStatus,
  UserRole,
  VerificationStatus,
  VideoStatus,
  VideoType,
  ViewerTier,
  WalletTransactionType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Password123!';
const PUBLIC_HLS_FALLBACK_A = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const PUBLIC_HLS_FALLBACK_B = 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8';
const DEFAULT_VAST_URL =
  process.env.DEFAULT_FALLBACK_VAST_URL ||
  'https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&impl=s&correlator=';

async function main() {
  console.log('Seeding Pakistani Hybrid OTT Platform database...');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Global Ad Config
  await prisma.globalAdConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      platinumSponsorBumperUrl:
        process.env.PLATINUM_SPONSOR_BUMPER_URL || PUBLIC_HLS_FALLBACK_A,
      platinumBumperEnabled: true,
      defaultFallbackVastUrl: DEFAULT_VAST_URL,
      freeMaxMidRolls: 5,
      goldMaxMidRolls: 2,
      lBandDurationSeconds: 12,
      autoBreakpointIntervalSec: 480,
    },
  });

  // 2. Users (Admin, Viewers across all 3 tiers, Channel team, Advertisers)
  const [
    adminUser,
    freeViewer,
    goldViewer,
    platinumViewer,
    channelOwner,
    channelManager,
    channelUploader,
    indieOwner,
    jazzUser,
    tapalUser,
    shanUser,
  ] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@pakott.pk' },
      update: {},
      create: {
        email: 'admin@pakott.pk',
        passwordHash,
        fullName: 'Zainab Qureshi (System Admin)',
        role: UserRole.ADMIN,
        viewerTier: ViewerTier.PLATINUM,
      },
    }),
    prisma.user.upsert({
      where: { email: 'free@pakott.pk' },
      update: {},
      create: {
        email: 'free@pakott.pk',
        passwordHash,
        fullName: 'Ali Raza (Free Viewer)',
        role: UserRole.VIEWER,
        viewerTier: ViewerTier.FREE,
      },
    }),
    prisma.user.upsert({
      where: { email: 'gold@pakott.pk' },
      update: {},
      create: {
        email: 'gold@pakott.pk',
        passwordHash,
        fullName: 'Ayesha Siddiqui (Gold Viewer)',
        role: UserRole.VIEWER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
    prisma.user.upsert({
      where: { email: 'platinum@pakott.pk' },
      update: {},
      create: {
        email: 'platinum@pakott.pk',
        passwordHash,
        fullName: 'Usman Tariq (Platinum Viewer)',
        role: UserRole.VIEWER,
        viewerTier: ViewerTier.PLATINUM,
      },
    }),
    prisma.user.upsert({
      where: { email: 'owner@humclassic.pk' },
      update: {},
      create: {
        email: 'owner@humclassic.pk',
        passwordHash,
        fullName: 'Sultana Siddiqui (Channel Owner)',
        role: UserRole.CHANNEL_USER,
        viewerTier: ViewerTier.PLATINUM,
      },
    }),
    prisma.user.upsert({
      where: { email: 'manager@humclassic.pk' },
      update: {},
      create: {
        email: 'manager@humclassic.pk',
        passwordHash,
        fullName: 'Bilal Sheikh (Channel Manager)',
        role: UserRole.CHANNEL_USER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
    prisma.user.upsert({
      where: { email: 'uploader@humclassic.pk' },
      update: {},
      create: {
        email: 'uploader@humclassic.pk',
        passwordHash,
        fullName: 'Saad Mahmood (Channel Uploader)',
        role: UserRole.CHANNEL_USER,
        viewerTier: ViewerTier.FREE,
      },
    }),
    prisma.user.upsert({
      where: { email: 'indie.owner@indusfilms.pk' },
      update: {},
      create: {
        email: 'indie.owner@indusfilms.pk',
        passwordHash,
        fullName: 'Mahnoor Khan (Indie Collective Owner)',
        role: UserRole.CHANNEL_USER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
    prisma.user.upsert({
      where: { email: 'ads@jazz.pk' },
      update: {},
      create: {
        email: 'ads@jazz.pk',
        passwordHash,
        fullName: 'Jazz Media Buying Team',
        role: UserRole.ADVERTISER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
    prisma.user.upsert({
      where: { email: 'ads@tapal.pk' },
      update: {},
      create: {
        email: 'ads@tapal.pk',
        passwordHash,
        fullName: 'Tapal Brand Desk',
        role: UserRole.ADVERTISER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
    prisma.user.upsert({
      where: { email: 'ads@shanfoods.pk' },
      update: {},
      create: {
        email: 'ads@shanfoods.pk',
        passwordHash,
        fullName: 'Shan Foods Media Desk',
        role: UserRole.ADVERTISER,
        viewerTier: ViewerTier.GOLD,
      },
    }),
  ]);

  // Suppress unused variable warnings for viewer accounts created for auth testing
  void freeViewer;
  void goldViewer;
  void platinumViewer;

  // 3. Channels & Multi-Account RBAC Hierarchy
  const flagshipChannel = await prisma.channel.upsert({
    where: { slug: 'karachi-classic-originals' },
    update: {},
    create: {
      name: 'Karachi Classic Originals',
      slug: 'karachi-classic-originals',
      description: 'Flagship Pakistani dramas, timeless PTV classics, and curated cinema.',
      isVerified: true,
      payoutAccountIban: 'PK36HABB0000123456789012',
    },
  });

  const indieChannel = await prisma.channel.upsert({
    where: { slug: 'indus-young-filmmakers' },
    update: {},
    create: {
      name: 'Indus Young Filmmakers Collective',
      slug: 'indus-young-filmmakers',
      description: 'Curated showcase for emerging Pakistani directors, film students, and indie shorts.',
      isVerified: true,
      payoutAccountIban: 'PK19MEZN0000987654321098',
    },
  });

  const memberships = [
    { channelId: flagshipChannel.id, userId: channelOwner.id, role: ChannelRole.OWNER },
    { channelId: flagshipChannel.id, userId: channelManager.id, role: ChannelRole.MANAGER },
    { channelId: flagshipChannel.id, userId: channelUploader.id, role: ChannelRole.UPLOADER },
    { channelId: indieChannel.id, userId: indieOwner.id, role: ChannelRole.OWNER },
  ];

  for (const m of memberships) {
    await prisma.channelMember.upsert({
      where: { channelId_userId: { channelId: m.channelId, userId: m.userId } },
      update: { role: m.role },
      create: m,
    });
  }

  // 4. Strict Curated Categories & Tags (Admin-Managed)
  const categoryDefs = [
    { name: 'Classic Pakistani Dramas', slug: 'classic-pakistani-dramas', lane: ContentLane.PREMIUM_CATALOG, sortOrder: 1 },
    { name: 'Contemporary Dramas', slug: 'contemporary-dramas', lane: ContentLane.PREMIUM_CATALOG, sortOrder: 2 },
    { name: 'Pakistani Cinema', slug: 'pakistani-cinema', lane: ContentLane.PREMIUM_CATALOG, sortOrder: 3 },
    { name: 'Comedy & Satire', slug: 'comedy-satire', lane: ContentLane.PREMIUM_CATALOG, sortOrder: 4 },
    { name: 'Indie Short Films', slug: 'indie-short-films', lane: ContentLane.YOUNG_TALENT, sortOrder: 5 },
    { name: 'Student Showcase', slug: 'student-showcase', lane: ContentLane.YOUNG_TALENT, sortOrder: 6 },
    { name: 'Documentary Shorts', slug: 'documentary-shorts', lane: ContentLane.YOUNG_TALENT, sortOrder: 7 },
  ];

  const categories: Record<string, string> = {};
  for (const c of categoryDefs) {
    const record = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
    categories[c.slug] = record.id;
  }

  const tagDefs = [
    { name: 'Urdu', slug: 'urdu' },
    { name: 'Punjabi', slug: 'punjabi' },
    { name: 'Karachi', slug: 'karachi' },
    { name: 'Lahore', slug: 'lahore' },
    { name: 'Social Drama', slug: 'social-drama' },
    { name: 'Romantic', slug: 'romantic' },
    { name: 'Award-Winning', slug: 'award-winning' },
    { name: 'Emerging Director', slug: 'emerging-director' },
    { name: 'Family Classic', slug: 'family-classic' },
  ];

  const tags: Record<string, string> = {};
  for (const t of tagDefs) {
    const record = await prisma.tag.upsert({
      where: { slug: t.slug },
      update: {},
      create: t,
    });
    tags[t.slug] = record.id;
  }

  // 5. Verified Talent Directory (+ 1 Pending Nomination for Admin Queue)
  const talentDefs = [
    {
      name: 'Ahmed Ali Akbar',
      slug: 'ahmed-ali-akbar',
      roleType: TalentRoleType.ACTOR,
      bio: 'Critically acclaimed Pakistani actor celebrated for Parizaad and Laal Kabootar.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Yumna Zaidi',
      slug: 'yumna-zaidi',
      roleType: TalentRoleType.ACTOR,
      bio: 'Lux Style Award-winning actress known for nuanced television performances.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Shehnaz Sheikh',
      slug: 'shehnaz-sheikh',
      roleType: TalentRoleType.ACTOR,
      bio: 'Iconic Pakistani television star of Ankahi and Tanhaiyaan.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Marina Khan',
      slug: 'marina-khan',
      roleType: TalentRoleType.ACTOR,
      bio: 'Beloved actress and director best remembered as Dr. Zoya in Dhoop Kinaray.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Bushra Ansari',
      slug: 'bushra-ansari',
      roleType: TalentRoleType.ACTOR,
      bio: 'Legendary actress and satirist renowned for Aangan Tehra.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Sarmad Khoosat',
      slug: 'sarmad-khoosat',
      roleType: TalentRoleType.DIRECTOR,
      bio: 'Acclaimed Pakistani filmmaker and director of Manto, Kamli, and Zindagi Tamasha.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Shahzad Kashmiri',
      slug: 'shahzad-kashmiri',
      roleType: TalentRoleType.DIRECTOR,
      bio: 'Award-winning television director behind Parizaad and Humsafar.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Haseena Moin',
      slug: 'haseena-moin',
      roleType: TalentRoleType.WRITER,
      bio: 'Pioneering Pakistani playwright who penned Ankahi and Dhoop Kinaray.',
      status: VerificationStatus.VERIFIED,
    },
    {
      name: 'Hamza Tariq',
      slug: 'hamza-tariq',
      roleType: TalentRoleType.DIRECTOR,
      bio: 'NCA Lahore graduate nominated for his debut short film Lahore Midnight Rickshaw.',
      status: VerificationStatus.PENDING_VERIFICATION,
    },
  ];

  const talents: Record<string, string> = {};
  for (const t of talentDefs) {
    const record = await prisma.talentProfile.upsert({
      where: { slug: t.slug },
      update: {},
      create: {
        ...t,
        verifiedById: t.status === VerificationStatus.VERIFIED ? adminUser.id : null,
        verifiedAt: t.status === VerificationStatus.VERIFIED ? new Date() : null,
        nominatedById: t.status === VerificationStatus.PENDING_VERIFICATION ? indieOwner.id : null,
      },
    });
    talents[t.slug] = record.id;
  }

  // 6. Content Catalog — PREMIUM_CATALOG (Series -> Season -> Episode + Movie)
  const parizaadSeries = await prisma.series.upsert({
    where: { slug: 'parizaad' },
    update: {},
    create: {
      title: 'Parizaad',
      slug: 'parizaad',
      synopsis:
        'A poetic journey of a humble, dark-skinned young man navigating society, love, and destiny in urban Pakistan.',
      releaseYear: 2021,
      language: 'Urdu',
      maturityRating: 'PG-13',
      lane: ContentLane.PREMIUM_CATALOG,
      channelId: flagshipChannel.id,
      status: VideoStatus.PUBLISHED,
    },
  });

  const parizaadS1 = await prisma.season.upsert({
    where: { seriesId_seasonNumber: { seriesId: parizaadSeries.id, seasonNumber: 1 } },
    update: {},
    create: {
      seriesId: parizaadSeries.id,
      seasonNumber: 1,
      title: 'Season 1',
      releaseYear: 2021,
    },
  });

  const ankahiSeries = await prisma.series.upsert({
    where: { slug: 'ankahi' },
    update: {},
    create: {
      title: 'Ankahi',
      slug: 'ankahi',
      synopsis:
        'Sana Murad, a spirited young woman in 1980s Karachi, chases ambition while caring for her family.',
      releaseYear: 1982,
      language: 'Urdu',
      maturityRating: 'G',
      lane: ContentLane.PREMIUM_CATALOG,
      channelId: flagshipChannel.id,
      status: VideoStatus.PUBLISHED,
    },
  });

  const ankahiS1 = await prisma.season.upsert({
    where: { seriesId_seasonNumber: { seriesId: ankahiSeries.id, seasonNumber: 1 } },
    update: {},
    create: {
      seriesId: ankahiSeries.id,
      seasonNumber: 1,
      title: 'Season 1',
      releaseYear: 1982,
    },
  });

  const dhoopKinaraySeries = await prisma.series.upsert({
    where: { slug: 'dhoop-kinaray' },
    update: {},
    create: {
      title: 'Dhoop Kinaray',
      slug: 'dhoop-kinaray',
      synopsis:
        'Inside a bustling Karachi hospital, vivacious Dr. Zoya crosses paths with reserved senior surgeon Dr. Ahmer.',
      releaseYear: 1987,
      language: 'Urdu',
      maturityRating: 'G',
      lane: ContentLane.PREMIUM_CATALOG,
      channelId: flagshipChannel.id,
      status: VideoStatus.PUBLISHED,
    },
  });

  const dhoopS1 = await prisma.season.upsert({
    where: { seriesId_seasonNumber: { seriesId: dhoopKinaraySeries.id, seasonNumber: 1 } },
    update: {},
    create: {
      seriesId: dhoopKinaraySeries.id,
      seasonNumber: 1,
      title: 'Season 1',
      releaseYear: 1987,
    },
  });

  // Seed Videos across PREMIUM_CATALOG and YOUNG_TALENT
  const parizaadEp17 = await prisma.video.upsert({
    where: { slug: 'parizaad-episode-17' },
    update: {
      isSponsored: true,
      sponsoredByName: 'Jazz Digital Pakistan',
      sponsoredCredits: 250,
    },
    create: {
      title: 'Parizaad — Episode 17',
      slug: 'parizaad-episode-17',
      synopsis:
        'Parizaad faces a turning point in Karachi as loyalty, ambition, and unspoken emotions collide.',
      lane: ContentLane.PREMIUM_CATALOG,
      type: VideoType.EPISODE,
      channelId: flagshipChannel.id,
      uploadedById: channelManager.id,
      seasonId: parizaadS1.id,
      episodeNumber: 17,
      releaseYear: 2021,
      language: 'Urdu',
      maturityRating: 'PG-13',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_A,
      durationSeconds: 2280,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.CUSTOM,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
      isSponsored: true,
      sponsoredByName: 'Jazz Digital Pakistan',
      sponsoredCredits: 250,
    },
  });

  const ankahiEp1 = await prisma.video.upsert({
    where: { slug: 'ankahi-episode-01' },
    update: {},
    create: {
      title: 'Ankahi — Episode 1',
      slug: 'ankahi-episode-01',
      synopsis: 'Sana interviews for her first job in Karachi and sparks an unforgettable rivalry.',
      lane: ContentLane.PREMIUM_CATALOG,
      type: VideoType.EPISODE,
      channelId: flagshipChannel.id,
      uploadedById: channelOwner.id,
      seasonId: ankahiS1.id,
      episodeNumber: 1,
      releaseYear: 1982,
      language: 'Urdu',
      maturityRating: 'G',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_B,
      durationSeconds: 2940,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.AUTO,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  const dhoopEp1 = await prisma.video.upsert({
    where: { slug: 'dhoop-kinaray-episode-01' },
    update: {},
    create: {
      title: 'Dhoop Kinaray — Episode 1',
      slug: 'dhoop-kinaray-episode-01',
      synopsis: 'Dr. Zoya joins the surgical ward and immediately shakes up Dr. Ahmer’s strict routine.',
      lane: ContentLane.PREMIUM_CATALOG,
      type: VideoType.EPISODE,
      channelId: flagshipChannel.id,
      uploadedById: channelOwner.id,
      seasonId: dhoopS1.id,
      episodeNumber: 1,
      releaseYear: 1987,
      language: 'Urdu',
      maturityRating: 'G',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_A,
      durationSeconds: 3120,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.AUTO,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  const zindagiMovie = await prisma.video.upsert({
    where: { slug: 'zindagi-tamasha-curated' },
    update: {},
    create: {
      title: 'Zindagi Tamasha',
      slug: 'zindagi-tamasha-curated',
      synopsis:
        'A deeply human Lahore drama following Rahat Khawaja after an unexpected viral moment upends his quiet life.',
      lane: ContentLane.PREMIUM_CATALOG,
      type: VideoType.MOVIE,
      channelId: flagshipChannel.id,
      uploadedById: channelOwner.id,
      releaseYear: 2020,
      language: 'Punjabi',
      maturityRating: 'PG-13',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_B,
      durationSeconds: 5520,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.AUTO,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  // YOUNG_TALENT lane (Curated Short Films)
  const burnsRoadShort = await prisma.video.upsert({
    where: { slug: 'chai-at-burns-road' },
    update: {},
    create: {
      title: 'Chai at Burns Road',
      slug: 'chai-at-burns-road',
      synopsis:
        'Over a midnight cup of doodh patti in old Karachi, two strangers trade stories that change both their futures.',
      lane: ContentLane.YOUNG_TALENT,
      type: VideoType.SHORT_FILM,
      channelId: indieChannel.id,
      uploadedById: indieOwner.id,
      releaseYear: 2025,
      language: 'Urdu',
      maturityRating: 'PG',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_A,
      durationSeconds: 780,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.AUTO,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  const pendingShort = await prisma.video.upsert({
    where: { slug: 'lahore-midnight-rickshaw' },
    update: {},
    create: {
      title: 'Lahore Midnight Rickshaw',
      slug: 'lahore-midnight-rickshaw',
      synopsis:
        'A student short film following a rickshaw driver navigating Walled City Lahore on Chand Raat.',
      lane: ContentLane.YOUNG_TALENT,
      type: VideoType.SHORT_FILM,
      channelId: indieChannel.id,
      uploadedById: indieOwner.id,
      releaseYear: 2026,
      language: 'Punjabi',
      maturityRating: 'G',
      hlsManifestUrl: PUBLIC_HLS_FALLBACK_B,
      durationSeconds: 640,
      transcodeStatus: TranscodeStatus.READY,
      breakpointMode: BreakpointMode.AUTO,
      status: VideoStatus.PENDING_REVIEW,
    },
  });

  // Attach curated categories, tags, and verified talent credits
  const videoCategoryLinks = [
    { videoId: parizaadEp17.id, categoryId: categories['contemporary-dramas']! },
    { videoId: ankahiEp1.id, categoryId: categories['classic-pakistani-dramas']! },
    { videoId: dhoopEp1.id, categoryId: categories['classic-pakistani-dramas']! },
    { videoId: zindagiMovie.id, categoryId: categories['pakistani-cinema']! },
    { videoId: burnsRoadShort.id, categoryId: categories['indie-short-films']! },
    { videoId: pendingShort.id, categoryId: categories['student-showcase']! },
  ];
  for (const link of videoCategoryLinks) {
    await prisma.videoCategory.upsert({
      where: { videoId_categoryId: link },
      update: {},
      create: link,
    });
  }

  const videoTagLinks = [
    { videoId: parizaadEp17.id, tagId: tags['urdu']! },
    { videoId: parizaadEp17.id, tagId: tags['social-drama']! },
    { videoId: parizaadEp17.id, tagId: tags['award-winning']! },
    { videoId: ankahiEp1.id, tagId: tags['karachi']! },
    { videoId: ankahiEp1.id, tagId: tags['family-classic']! },
    { videoId: dhoopEp1.id, tagId: tags['romantic']! },
    { videoId: zindagiMovie.id, tagId: tags['lahore']! },
    { videoId: zindagiMovie.id, tagId: tags['punjabi']! },
    { videoId: burnsRoadShort.id, tagId: tags['karachi']! },
    { videoId: burnsRoadShort.id, tagId: tags['emerging-director']! },
    { videoId: pendingShort.id, tagId: tags['lahore']! },
  ];
  for (const link of videoTagLinks) {
    await prisma.videoTag.upsert({
      where: { videoId_tagId: link },
      update: {},
      create: link,
    });
  }

  const talentCredits = [
    { videoId: parizaadEp17.id, talentId: talents['ahmed-ali-akbar']!, roleType: TalentRoleType.ACTOR, characterName: 'Parizaad', billingOrder: 1 },
    { videoId: parizaadEp17.id, talentId: talents['yumna-zaidi']!, roleType: TalentRoleType.ACTOR, characterName: 'RJ Annie', billingOrder: 2 },
    { videoId: parizaadEp17.id, talentId: talents['shahzad-kashmiri']!, roleType: TalentRoleType.DIRECTOR, billingOrder: 3 },
    { videoId: ankahiEp1.id, talentId: talents['shehnaz-sheikh']!, roleType: TalentRoleType.ACTOR, characterName: 'Sana Murad', billingOrder: 1 },
    { videoId: ankahiEp1.id, talentId: talents['haseena-moin']!, roleType: TalentRoleType.WRITER, billingOrder: 2 },
    { videoId: dhoopEp1.id, talentId: talents['marina-khan']!, roleType: TalentRoleType.ACTOR, characterName: 'Dr. Zoya Ali Khan', billingOrder: 1 },
    { videoId: zindagiMovie.id, talentId: talents['sarmad-khoosat']!, roleType: TalentRoleType.DIRECTOR, billingOrder: 1 },
    { videoId: pendingShort.id, talentId: talents['hamza-tariq']!, roleType: TalentRoleType.DIRECTOR, billingOrder: 1 },
  ];
  for (const credit of talentCredits) {
    await prisma.videoTalent.upsert({
      where: {
        videoId_talentId_roleType: {
          videoId: credit.videoId,
          talentId: credit.talentId,
          roleType: credit.roleType,
        },
      },
      update: {},
      create: credit,
    });
  }

  // 7. Custom Ad Breakpoints for Parizaad Ep 17 (demoing mid-rolls & L-band squeeze-back early for quick testing)
  const parizaadBreakpoints = [
    { videoId: parizaadEp17.id, timestampSeconds: 20, adType: AdType.L_BAND_STATIC },
    { videoId: parizaadEp17.id, timestampSeconds: 45, adType: AdType.MID_ROLL },
    { videoId: parizaadEp17.id, timestampSeconds: 120, adType: AdType.MID_ROLL },
    { videoId: parizaadEp17.id, timestampSeconds: 300, adType: AdType.L_BAND_STATIC },
  ];
  for (const bp of parizaadBreakpoints) {
    await prisma.adBreakpoint.upsert({
      where: {
        videoId_timestampSeconds_adType: bp,
      },
      update: {},
      create: bp,
    });
  }

  // 8. Advertisers, PKR Wallets, Creatives, Slots & Mock PKR Bids
  const jazzProfile = await prisma.advertiserProfile.upsert({
    where: { userId: jazzUser.id },
    update: {},
    create: {
      userId: jazzUser.id,
      companyName: 'Jazz Digital Pakistan',
      ntnNumber: '42101-9988776-1',
      contactPhone: '+92-300-1110001',
      isVerified: true,
    },
  });

  const tapalProfile = await prisma.advertiserProfile.upsert({
    where: { userId: tapalUser.id },
    update: {},
    create: {
      userId: tapalUser.id,
      companyName: 'Tapal Tea (Pvt.) Ltd.',
      ntnNumber: '42201-5544332-7',
      contactPhone: '+92-321-2220002',
      isVerified: true,
    },
  });

  const shanProfile = await prisma.advertiserProfile.upsert({
    where: { userId: shanUser.id },
    update: {},
    create: {
      userId: shanUser.id,
      companyName: 'Shan Foods (Pvt.) Ltd.',
      ntnNumber: '42301-7788990-3',
      contactPhone: '+92-300-3330003',
      isVerified: true,
    },
  });

  const jazzWallet = await prisma.advertiserWallet.upsert({
    where: { advertiserId: jazzProfile.id },
    update: {},
    create: {
      advertiserId: jazzProfile.id,
      balancePkr: 425000,
      escrowedPkr: 75000,
    },
  });

  const tapalWallet = await prisma.advertiserWallet.upsert({
    where: { advertiserId: tapalProfile.id },
    update: {},
    create: {
      advertiserId: tapalProfile.id,
      balancePkr: 310000,
      escrowedPkr: 40000,
    },
  });

  await prisma.advertiserWallet.upsert({
    where: { advertiserId: shanProfile.id },
    update: {},
    create: {
      advertiserId: shanProfile.id,
      balancePkr: 400000,
      escrowedPkr: 0,
    },
  });

  // Seed initial wallet deposit records once
  const existingTxCount = await prisma.walletTransaction.count({
    where: { walletId: jazzWallet.id },
  });
  if (existingTxCount === 0) {
    await prisma.walletTransaction.createMany({
      data: [
        { walletId: jazzWallet.id, type: WalletTransactionType.DEPOSIT, amountPkr: 500000, note: 'Initial PKR wallet top-up' },
        { walletId: jazzWallet.id, type: WalletTransactionType.ESCROW_HOLD, amountPkr: 75000, note: 'Escrow for Parizaad Ep 17 Pre-Roll & L-Band' },
        { walletId: tapalWallet.id, type: WalletTransactionType.DEPOSIT, amountPkr: 350000, note: 'Initial PKR wallet top-up' },
        { walletId: tapalWallet.id, type: WalletTransactionType.ESCROW_HOLD, amountPkr: 40000, note: 'Escrow for Parizaad Ep 17 Mid-Roll #1' },
      ],
    });
  }

  // Creatives
  let jazzPreRollCreative = await prisma.adCreative.findFirst({
    where: { advertiserId: jazzProfile.id, title: 'Jazz 4G Super Bundle — 15s Spot' },
  });
  if (!jazzPreRollCreative) {
    jazzPreRollCreative = await prisma.adCreative.create({
      data: {
        advertiserId: jazzProfile.id,
        title: 'Jazz 4G Super Bundle — 15s Spot',
        format: AdCreativeFormat.VIDEO,
        mediaUrl: PUBLIC_HLS_FALLBACK_A,
        clickThroughUrl: 'https://jazz.com.pk',
        durationSeconds: 15,
        isApproved: true,
      },
    });
  }

  let jazzLBandCreative = await prisma.adCreative.findFirst({
    where: { advertiserId: jazzProfile.id, title: 'JazzCash Raast — L-Band Squeeze-Back' },
  });
  if (!jazzLBandCreative) {
    jazzLBandCreative = await prisma.adCreative.create({
      data: {
        advertiserId: jazzProfile.id,
        title: 'JazzCash Raast — L-Band Squeeze-Back',
        format: AdCreativeFormat.L_BAND_BANNER,
        mediaUrl: 'https://placehold.co/1200x180/b91c1c/ffffff?text=JazzCash+Raast+-+Instant+Free+Transfers',
        verticalBannerUrl: 'https://placehold.co/320x720/991b1b/fde047?text=Scan+QR+JazzCash',
        clickThroughUrl: 'https://jazzcash.com.pk',
        durationSeconds: 12,
        isApproved: true,
      },
    });
  }

  let tapalMidRollCreative = await prisma.adCreative.findFirst({
    where: { advertiserId: tapalProfile.id, title: 'Tapal Danedar — Tum, Main aur Ek Cup Chai (20s)' },
  });
  if (!tapalMidRollCreative) {
    tapalMidRollCreative = await prisma.adCreative.create({
      data: {
        advertiserId: tapalProfile.id,
        title: 'Tapal Danedar — Tum, Main aur Ek Cup Chai (20s)',
        format: AdCreativeFormat.VIDEO,
        mediaUrl: PUBLIC_HLS_FALLBACK_B,
        clickThroughUrl: 'https://tapaltea.com',
        durationSeconds: 20,
        isApproved: true,
      },
    });
  }

  // Ad Slots on Parizaad Ep 17
  const preRollSlot = await prisma.adSlot.upsert({
    where: { videoId_adType_slotIndex: { videoId: parizaadEp17.id, adType: AdType.PRE_ROLL, slotIndex: 0 } },
    update: {},
    create: {
      videoId: parizaadEp17.id,
      adType: AdType.PRE_ROLL,
      slotIndex: 0,
      baseBidPkr: 25000,
    },
  });

  const lBandSlot = await prisma.adSlot.upsert({
    where: { videoId_adType_slotIndex: { videoId: parizaadEp17.id, adType: AdType.L_BAND_STATIC, slotIndex: 0 } },
    update: {},
    create: {
      videoId: parizaadEp17.id,
      adType: AdType.L_BAND_STATIC,
      slotIndex: 0,
      timestampSeconds: 20,
      baseBidPkr: 15000,
    },
  });

  const midRollSlot1 = await prisma.adSlot.upsert({
    where: { videoId_adType_slotIndex: { videoId: parizaadEp17.id, adType: AdType.MID_ROLL, slotIndex: 0 } },
    update: {},
    create: {
      videoId: parizaadEp17.id,
      adType: AdType.MID_ROLL,
      slotIndex: 0,
      timestampSeconds: 45,
      baseBidPkr: 20000,
    },
  });

  // Mid-roll #2 intentionally has NO local bid so the VAST fallback waterfall triggers!
  await prisma.adSlot.upsert({
    where: { videoId_adType_slotIndex: { videoId: parizaadEp17.id, adType: AdType.MID_ROLL, slotIndex: 1 } },
    update: {},
    create: {
      videoId: parizaadEp17.id,
      adType: AdType.MID_ROLL,
      slotIndex: 1,
      timestampSeconds: 120,
      baseBidPkr: 20000,
      fallbackVastUrl: DEFAULT_VAST_URL,
    },
  });

  await prisma.adSlot.upsert({
    where: { videoId_adType_slotIndex: { videoId: parizaadEp17.id, adType: AdType.POST_ROLL, slotIndex: 0 } },
    update: {},
    create: {
      videoId: parizaadEp17.id,
      adType: AdType.POST_ROLL,
      slotIndex: 0,
      baseBidPkr: 10000,
      fallbackVastUrl: DEFAULT_VAST_URL,
    },
  });

  // Active PKR Winning Bids
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const existingBidsCount = await prisma.adBid.count({
    where: { slotId: { in: [preRollSlot.id, lBandSlot.id, midRollSlot1.id] } },
  });

  if (existingBidsCount === 0) {
    await prisma.adBid.createMany({
      data: [
        {
          slotId: preRollSlot.id,
          advertiserId: jazzProfile.id,
          creativeId: jazzPreRollCreative.id,
          bidAmountPkr: 45000,
          status: BidStatus.WON,
          endsAt: nextMonth,
        },
        {
          slotId: lBandSlot.id,
          advertiserId: jazzProfile.id,
          creativeId: jazzLBandCreative.id,
          bidAmountPkr: 30000,
          status: BidStatus.WON,
          endsAt: nextMonth,
        },
        {
          slotId: midRollSlot1.id,
          advertiserId: tapalProfile.id,
          creativeId: tapalMidRollCreative.id,
          bidAmountPkr: 40000,
          status: BidStatus.WON,
          endsAt: nextMonth,
        },
      ],
    });
  }

  console.log('Database seed complete!');
  console.log('Demo credentials (password for all: Password123!):');
  console.log('  Admin:            admin@pakott.pk');
  console.log('  Viewers:          free@pakott.pk | gold@pakott.pk | platinum@pakott.pk');
  console.log('  Channel RBAC:     owner@humclassic.pk | manager@humclassic.pk | uploader@humclassic.pk');
  console.log('  Advertisers:      ads@jazz.pk | ads@tapal.pk | ads@shanfoods.pk');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
