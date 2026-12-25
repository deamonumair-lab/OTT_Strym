import 'dotenv/config';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  AdType,
  BreakpointMode,
  ChannelRole,
  ContentDealType,
  ContentLane,
  PrismaClient,
  RatingType,
  TranscodeStatus,
  UserRole,
  VideoStatus,
  VideoType,
  ViewerTier,
} from '@prisma/client';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

const execFileAsync = promisify(execFile);
const prisma = new PrismaClient();

const S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://localhost:9000';
const S3_REGION = process.env.S3_REGION || 'us-east-1';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY || 'minioadmin';
const S3_SECRET_KEY = process.env.S3_SECRET_KEY || 'minioadmin123';
const S3_BUCKET = process.env.S3_BUCKET || 'ott-media';
const S3_PUBLIC_URL = (process.env.S3_PUBLIC_URL || `${S3_ENDPOINT}/${S3_BUCKET}`).replace(/\/$/, '');

const FFMPEG_PATH = (ffmpegStatic as string) || 'ffmpeg';
const FFPROBE_PATH = ffprobeStatic.path || 'ffprobe';

const VIDEOS_DIR = resolve(process.cwd(), 'Videos');
const TMP_HLS_DIR = resolve(process.cwd(), 'tmp', 'hls-studios');
const FULL_TRANSCODE = process.argv.includes('--full');
const PREVIEW_CLIP_SECONDS = 45;

const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
});

interface StudioSpec {
  slug: string;
  name: string;
  description: string;
  dealType: ContentDealType;
  revenueSharePercent: number;
  iban: string;
  users: Array<{ email: string; fullName: string; role: ChannelRole }>;
}

interface MediaSpec {
  studioSlug: string;
  fileMatch: string; // Substring match against local Videos/ filename
  slug: string;
  title: string;
  synopsis: string;
  lane: ContentLane;
  type: VideoType;
  maturityRating: 'Family' | 'PG-13' | '16+' | '18+';
  releaseYear: number;
  language: string;
  categoryHint: string; // Substring match against curated Category name
  series?: {
    slug: string;
    title: string;
    synopsis: string;
    seasonNumber: number;
    episodeNumber: number;
  };
  existingVideoSlugHints?: string[]; // Re-link existing DB video instead of duplicating
}

const STUDIOS: StudioSpec[] = [
  // 3 Broadcast Network Studios (from Drive/Dramas)
  {
    slug: 'ary-digital',
    name: 'ARY Digital',
    description:
      'Flagship Pakistani entertainment network delivering blockbuster dramas, telefilms, and ARY Films cinema releases.',
    dealType: ContentDealType.REV_SHARE,
    revenueSharePercent: 70,
    iban: 'PK36MEZN0001120102345678',
    users: [
      { email: 'owner@arydigital.pk', fullName: 'Salman Iqbal (ARY Owner)', role: ChannelRole.OWNER },
      { email: 'manager@arydigital.pk', fullName: 'Jerjees Seja (ARY Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@arydigital.pk', fullName: 'Usman Tariq (ARY Uploader)', role: ChannelRole.UPLOADER },
    ],
  },
  {
    slug: 'hum-tv',
    name: 'Hum TV',
    description:
      'Premier Pakistani drama network home to critically acclaimed serials including Parizaad, Hurmat, Khafa, and classic archives.',
    dealType: ContentDealType.LICENSED,
    revenueSharePercent: 0,
    iban: 'PK42HABB0002230109876543',
    users: [
      { email: 'owner@humtv.pk', fullName: 'Momina Duraid (Hum TV Owner)', role: ChannelRole.OWNER },
      { email: 'manager@humtv.pk', fullName: 'Sultana Siddiqui (Hum TV Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@humtv.pk', fullName: 'Zohaib Hassan (Hum TV Uploader)', role: ChannelRole.UPLOADER },
    ],
  },
  {
    slug: 'geo',
    name: 'GEO Entertainment',
    description:
      'Har Pal GEO — Pakistan’s leading prime-time drama & telefilm studio producing high-rating family and romantic serials.',
    dealType: ContentDealType.REV_SHARE,
    revenueSharePercent: 70,
    iban: 'PK58SCBL0000001122334455',
    users: [
      { email: 'owner@geo.pk', fullName: 'Abdullah Kadwani (GEO Owner)', role: ChannelRole.OWNER },
      { email: 'manager@geo.pk', fullName: 'Asad Qureshi (GEO Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@geo.pk', fullName: 'Bilal Siddiqui (GEO Uploader)', role: ChannelRole.UPLOADER },
    ],
  },

  // 3 Independent Studios (for Drive/Dramas/Independent Videos)
  {
    slug: 'indus-indie-films',
    name: 'Indus Indie Films',
    description:
      'Festival-selected Pakistani independent short films and award-winning emerging storytelling from Islamabad & Lahore.',
    dealType: ContentDealType.REV_SHARE,
    revenueSharePercent: 70,
    iban: 'PK19BAHL0004455667788990',
    users: [
      { email: 'owner@indusindie.pk', fullName: 'Sarmad Niazi (Indus Indie Owner)', role: ChannelRole.OWNER },
      { email: 'manager@indusindie.pk', fullName: 'Nadia Kamal (Indus Indie Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@indusindie.pk', fullName: 'Ali Hamza (Indus Indie Uploader)', role: ChannelRole.UPLOADER },
    ],
  },
  {
    slug: 'lahore-frame-collective',
    name: 'Lahore Frame Collective',
    description:
      'Independent genre cinema collective specializing in atmospheric Pakistani psychological thrillers and horror shorts.',
    dealType: ContentDealType.REV_SHARE,
    revenueSharePercent: 70,
    iban: 'PK71MCIB0009988776655443',
    users: [
      { email: 'owner@lahoreframe.pk', fullName: 'Zoya Malik (Lahore Frame Owner)', role: ChannelRole.OWNER },
      { email: 'manager@lahoreframe.pk', fullName: 'Tariq Mahmood (Lahore Frame Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@lahoreframe.pk', fullName: 'Hina Raza (Lahore Frame Uploader)', role: ChannelRole.UPLOADER },
    ],
  },
  {
    slug: 'karachi-new-wave',
    name: 'Karachi New Wave',
    description:
      'Bold independent filmmakers from Karachi crafting boundary-pushing suspense shorts and modern indie dramas.',
    dealType: ContentDealType.REV_SHARE,
    revenueSharePercent: 70,
    iban: 'PK88UNIL0109000554433221',
    users: [
      { email: 'owner@karachinewwave.pk', fullName: 'Fawad Shah (Karachi New Wave Owner)', role: ChannelRole.OWNER },
      { email: 'manager@karachinewwave.pk', fullName: 'Sana Mirza (Karachi New Wave Manager)', role: ChannelRole.MANAGER },
      { email: 'uploader@karachinewwave.pk', fullName: 'Kamran Ali (Karachi New Wave Uploader)', role: ChannelRole.UPLOADER },
    ],
  },
];

// Exact 1-to-1 mapping of the reorganized Google Drive "OTT Videos/Dramas" tree
const MEDIA_LIBRARY: MediaSpec[] = [
  // ================= ARY DIGITAL (4) =================
  {
    studioSlug: 'ary-digital',
    fileMatch: 'Dar-e-Nijaat',
    slug: 'dar-e-nijaat-episode-1',
    title: 'Dar-e-Nijaat — Episode 1',
    synopsis:
      'Starring Sheheryar Munawar and Dur-e-Fishan Saleem. A gripping tale of redemption, family secrets, and unexpected devotion.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'dar-e-nijaat',
      title: 'Dar-e-Nijaat',
      synopsis:
        'A high-stakes ARY Digital drama starring Sheheryar Munawar & Dur-e-Fishan Saleem exploring sacrifice and second chances.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },
  {
    studioSlug: 'ary-digital',
    fileMatch: 'Kahi Unkahi',
    slug: 'kahi-unkahi-episode-1',
    title: 'Kahi Unkahi — Episode 1',
    synopsis:
      'Ayeza Khan, Sheheryar Munawar, and Urwa Hocane star in a beloved story crossing class divides and unspoken love.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 2012,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'kahi-unkahi',
      title: 'Kahi Unkahi',
      synopsis:
        'A heartwarming family drama about ambition, pride, and unexpected bonds across generations.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },
  {
    studioSlug: 'ary-digital',
    fileMatch: 'Kuch Ankahi',
    slug: 'kuch-ankahi-full-movie',
    title: 'Kuch Ankahi — Full Movie',
    synopsis:
      'Sajal Aly, Bilal Abbas Khan, and Sheheryar Munawar headline ARY Films’ charming romantic comedy about family, property, and modern dreams.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.MOVIE,
    maturityRating: 'Family',
    releaseYear: 2023,
    language: 'Urdu',
    categoryHint: 'Cinema',
  },
  {
    studioSlug: 'ary-digital',
    fileMatch: 'Tanhaiyaan',
    slug: 'tanhaiyaan-episode-1',
    title: 'Tanhaiyaan — Episode 1',
    synopsis:
      'Two sisters fight to rebuild their family home and independence in one of Pakistan’s most treasured timeless classics.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 1985,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'tanhaiyaan',
      title: 'Tanhaiyaan',
      synopsis:
        'Haseena Moin’s iconic television classic celebrating resilience, sisterhood, and quiet grace.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },

  // ================= GEO ENTERTAINMENT (5) =================
  {
    studioSlug: 'geo',
    fileMatch: 'Beqadri',
    slug: 'beqadri-episode-1',
    title: 'Beqadri — Episode 1',
    synopsis:
      'Neelam Muneer and Danish Taimoor headline an emotional rollercoaster about trust, pride, and marital trials.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'beqadri',
      title: 'Beqadri',
      synopsis:
        'A blockbuster Har Pal GEO serial featuring Neelam Muneer and Danish Taimoor.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },
  {
    studioSlug: 'geo',
    fileMatch: 'Mohabbat Episode 25',
    slug: 'mohabbat-episode-25',
    title: 'Mohabbat — Episode 25',
    synopsis:
      'Feroze Khan and Nawal Saeed face a decisive confrontation in Episode 25 of Har Pal GEO’s prime-time hit.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: '16+',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'mohabbat',
      title: 'Mohabbat',
      synopsis:
        'Intense romantic drama from Har Pal GEO starring Feroze Khan and Nawal Saeed.',
      seasonNumber: 1,
      episodeNumber: 25,
    },
  },
  {
    studioSlug: 'geo',
    fileMatch: 'Munawwara Ka Khadim',
    slug: 'munawwara-ka-khadim-episode-1',
    title: 'Munawwara Ka Khadim — Episode 1',
    synopsis:
      'Hamza Sohail and Sehar Khan bring charm and sharp comedy in this lively family entertainer.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'munawwara-ka-khadim',
      title: 'Munawwara Ka Khadim',
      synopsis:
        'A feel-good romantic comedy serial starring Hamza Sohail and Sehar Khan.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },
  {
    studioSlug: 'geo',
    fileMatch: 'Eid Train',
    slug: 'eid-train-ptv-classic',
    title: 'Eid Train — Classic Long Play',
    synopsis:
      'Moin Akhter’s beloved Eid special teleplay set aboard a festive train journey filled with warmth and timeless Pakistani humour.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.MOVIE,
    maturityRating: 'Family',
    releaseYear: 1989,
    language: 'Urdu',
    categoryHint: 'Cinema',
    existingVideoSlugHints: ['eid-train'],
  },
  {
    studioSlug: 'geo',
    fileMatch: 'Mera Ghar Hai Kahan',
    slug: 'mera-ghar-hai-kahan',
    title: 'Mera Ghar Hai Kahan',
    synopsis:
      'Asad Mehmood and Ayesha Ghaffar star in a poignant 2026 Pakistani short film exploring belonging and home.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Short',
  },

  // ================= HUM TV (8) =================
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Parizaad Episode 1 ',
    slug: 'parizaad-episode-1',
    title: 'Parizaad — Episode 1',
    synopsis:
      'The unforgettable beginning of Parizaad’s journey—a soulful young poet navigating prejudice, heartbreak, and destiny.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2021,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'parizaad',
      title: 'Parizaad',
      synopsis:
        'Hashim Nadeem’s landmark Hum TV masterpiece starring Ahmed Ali Akbar.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Parizaad-Episode-17',
    slug: 'parizaad-episode-17',
    title: 'Parizaad — Episode 17',
    synopsis:
      'A pivotal chapter in Parizaad’s transformation as unexpected alliances reshape his future in Karachi.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2021,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'parizaad',
      title: 'Parizaad',
      synopsis:
        'Hashim Nadeem’s landmark Hum TV masterpiece starring Ahmed Ali Akbar.',
      seasonNumber: 1,
      episodeNumber: 17,
    },
    existingVideoSlugHints: ['parizaad-episode-17'],
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Hurmat - Episode 23',
    slug: 'hurmat-episode-23',
    title: 'Hurmat — Episode 23',
    synopsis:
      'Dananeer Mobeen and Shahveer Jafry star in Episode 23 of Hum TV’s emotionally charged family saga.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'hurmat',
      title: 'Hurmat',
      synopsis:
        'A compelling modern Hum TV drama featuring Dananeer Mobeen and Shahveer Jafry.',
      seasonNumber: 1,
      episodeNumber: 23,
    },
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Dil-Darwaish-Episode-05',
    slug: 'dil-darwaish-episode-05',
    title: 'Dil Darwaish — Episode 5',
    synopsis:
      'Madiha Imam and Aagha Ali navigate unspoken loyalties and emotional crossroads in Episode 5.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'dil-darwaish',
      title: 'Dil Darwaish',
      synopsis:
        'Starring Madiha Imam and Aagha Ali, Dil Darwaish blends spiritual grace with intense family drama.',
      seasonNumber: 1,
      episodeNumber: 5,
    },
    existingVideoSlugHints: ['dil-darwaish-episode-05', 'dil-darwaish'],
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Khafa-Episode-41',
    slug: 'khafa-episode-41',
    title: 'Khafa — Episode 41',
    synopsis:
      'Mikaal Zulfiqar and Hira Mani confront long-buried truths in the gripping 41st episode of Khafa.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: '16+',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'khafa',
      title: 'Khafa',
      synopsis:
        'Starring Mikaal Zulfiqar and Hira Mani—a dramatic exploration of forgiveness and pride.',
      seasonNumber: 1,
      episodeNumber: 41,
    },
    existingVideoSlugHints: ['khafa-episode-41', 'khafa'],
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'ANKAHI-Episode-1',
    slug: 'ankahi-episode-01',
    title: 'Ankahi — Episode 1',
    synopsis:
      'Sana Murad dreams big in Karachi in Haseena Moin’s iconic, witty, and heartfelt classic.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 1982,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'ankahi',
      title: 'Ankahi',
      synopsis:
        'A timeless Pakistani television gem starring Shehnaz Sheikh, Javed Sheikh, and Shakeel.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
    existingVideoSlugHints: ['ankahi-episode-01', 'ankahi'],
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Aangan-Tehra-09',
    slug: 'aangan-tehra-episode-09',
    title: 'Aangan Tehra — Episode 9',
    synopsis:
      'Anwar Maqsood’s sharp satire shines through Saleem, Jehan Ara, and Akbar in Episode 9.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 1984,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'aangan-tehra',
      title: 'Aangan Tehra',
      synopsis:
        'Pakistan’s greatest political & social comedy classic penned by Anwar Maqsood.',
      seasonNumber: 1,
      episodeNumber: 9,
    },
    existingVideoSlugHints: ['aangan-tehra'],
  },
  {
    studioSlug: 'hum-tv',
    fileMatch: 'Dhoop-Kinaray-Episode-01',
    slug: 'dhoop-kinaray-episode-01',
    title: 'Dhoop Kinaray — Episode 1',
    synopsis:
      'Dr. Zoya Ali Khan begins her residency under the stoic Dr. Ahmer Ansari in Karachi.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    maturityRating: 'Family',
    releaseYear: 1987,
    language: 'Urdu',
    categoryHint: 'Drama',
    series: {
      slug: 'dhoop-kinaray',
      title: 'Dhoop Kinaray',
      synopsis:
        'Beloved medical drama starring Marina Khan and Rahat Kazmi.',
      seasonNumber: 1,
      episodeNumber: 1,
    },
    existingVideoSlugHints: ['dhoop-kinaray'],
  },

  // ================= INDEPENDENT STUDIOS (5 from Drive/Dramas/Independent Videos) =================
  {
    studioSlug: 'indus-indie-films',
    fileMatch: 'Aakhri Train',
    slug: 'aakhri-train-short-film',
    title: 'Aakhri Train',
    synopsis:
      'An award-winning 2026 Pakistani short film capturing a fateful final night departure.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: 'PG-13',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Short',
  },
  {
    studioSlug: 'indus-indie-films',
    fileMatch: 'Omelette',
    slug: 'omelette-short-film',
    title: 'Omelette',
    synopsis:
      'International film festival select starring Fajr Sheikh & Najah Ali—an intimate slice-of-life Pakistani short.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: 'Family',
    releaseYear: 2025,
    language: 'Urdu',
    categoryHint: 'Short',
  },
  {
    studioSlug: 'lahore-frame-collective',
    fileMatch: 'HER CHILD',
    slug: 'her-child-horror-short',
    title: 'HER CHILD',
    synopsis:
      'A chilling Pakistani psychological horror short from Lahore Frame Collective.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: '16+',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Short',
  },
  {
    studioSlug: 'lahore-frame-collective',
    fileMatch: 'THE ENDLESS FIELDS',
    slug: 'the-endless-fields-horror-short',
    title: 'THE ENDLESS FIELDS',
    synopsis:
      'Atmospheric rural Pakistani horror short exploring eerie folklore beyond the fields.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: '16+',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Short',
  },
  {
    studioSlug: 'karachi-new-wave',
    fileMatch: 'UNWELCOME',
    slug: 'unwelcome-horror-short',
    title: 'UNWELCOME',
    synopsis:
      'An uninvited presence turns a quiet Karachi home into a night of relentless dread.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    maturityRating: '18+',
    releaseYear: 2026,
    language: 'Urdu',
    categoryHint: 'Short',
  },
];

async function ensureBucket(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
  }
  const policy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [
          `arn:aws:s3:::${S3_BUCKET}/posters/*`,
          `arn:aws:s3:::${S3_BUCKET}/ads/lbands/*`,
        ],
      },
    ],
  });
  await s3.send(new PutBucketPolicyCommand({ Bucket: S3_BUCKET, Policy: policy }));
}

async function existsInMinio(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function probeDuration(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync(FFPROBE_PATH, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const sec = Math.round(parseFloat(stdout.trim()));
    return Number.isFinite(sec) && sec > 0 ? sec : 600;
  } catch {
    return 600;
  }
}

async function extractAndUploadPoster(filePath: string, slug: string): Promise<string | null> {
  const posterKey = `posters/${slug}.jpg`;
  if (await existsInMinio(posterKey)) {
    return `${S3_PUBLIC_URL}/${posterKey}`;
  }
  mkdirSync(TMP_HLS_DIR, { recursive: true });
  const localJpg = join(TMP_HLS_DIR, `${slug}.jpg`);
  try {
    await execFileAsync(
      FFMPEG_PATH,
      ['-y', '-ss', '15', '-i', filePath, '-vframes', '1', '-vf', 'scale=640:-2', '-q:v', '4', localJpg],
      { maxBuffer: 10 * 1024 * 1024 },
    );
    if (!existsSync(localJpg)) return null;
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: posterKey,
        Body: readFileSync(localJpg),
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    return `${S3_PUBLIC_URL}/${posterKey}`;
  } catch {
    return null;
  } finally {
    if (existsSync(localJpg)) rmSync(localJpg, { force: true });
  }
}

async function transcodeAndUploadHls(
  filePath: string,
  slug: string,
): Promise<{ hlsPrefix: string; hlsManifestUrl: string; streamedDuration: number }> {
  const hlsPrefix = `hls/studios/${slug}`;
  const manifestKey = `${hlsPrefix}/index.m3u8`;
  const hlsManifestUrl = `${S3_PUBLIC_URL}/${manifestKey}`;

  if (await existsInMinio(manifestKey)) {
    console.log(`  [HLS SKIP] Already in MinIO: ${slug}`);
    return { hlsPrefix, hlsManifestUrl, streamedDuration: PREVIEW_CLIP_SECONDS };
  }

  const outDir = join(TMP_HLS_DIR, slug);
  mkdirSync(outDir, { recursive: true });
  try {
    const ext = extname(filePath).toLowerCase();
    const isMp4 = ext === '.mp4' && !filePath.includes('.f401.');
    const args = isMp4
      ? [
          '-y',
          '-i',
          filePath,
          '-c',
          'copy',
          '-f',
          'hls',
          '-hls_time',
          '6',
          '-hls_playlist_type',
          'vod',
          '-hls_segment_filename',
          join(outDir, 'seg_%03d.ts'),
          join(outDir, 'index.m3u8'),
        ]
      : [
          '-y',
          ...(FULL_TRANSCODE ? [] : ['-ss', '5', '-t', String(PREVIEW_CLIP_SECONDS)]),
          '-i',
          filePath,
          '-vf',
          'scale=-2:360',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-tune',
          'zerolatency',
          '-crf',
          '30',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-threads',
          '0',
          '-hls_time',
          '5',
          '-hls_playlist_type',
          'vod',
          '-hls_segment_filename',
          join(outDir, 'seg_%03d.ts'),
          join(outDir, 'index.m3u8'),
        ];

    console.log(`  [TRANSCODE] ${slug} (${isMp4 ? 'H.264 remux' : FULL_TRANSCODE ? 'full 480p' : `${PREVIEW_CLIP_SECONDS}s fast 480p preview`})...`);
    await execFileAsync(FFMPEG_PATH, args, { maxBuffer: 30 * 1024 * 1024 });

    const files = readdirSync(outDir);
    await Promise.all(
      files.map((file) => {
        const fExt = extname(file).toLowerCase();
        return s3.send(
          new PutObjectCommand({
            Bucket: S3_BUCKET,
            Key: `${hlsPrefix}/${file}`,
            Body: readFileSync(join(outDir, file)),
            ContentType:
              fExt === '.m3u8'
                ? 'application/vnd.apple.mpegurl'
                : fExt === '.ts'
                  ? 'video/MP2T'
                  : 'application/octet-stream',
            CacheControl:
              fExt === '.ts' ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
          }),
        );
      }),
    );

    return { hlsPrefix, hlsManifestUrl, streamedDuration: PREVIEW_CLIP_SECONDS };
  } finally {
    if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
  }
}

async function main() {
  console.log('=== Task 6 Seed: 3 Broadcast Studios + 3 Independent Studios & Reorganized Drive Library ===\n');
  await ensureBucket();

  // Borrow existing bcrypt hash for Password123! so every new studio user shares the exact same demo password
  const refUser = await prisma.user.findFirst({
    where: { email: { in: ['owner@humclassic.pk', 'admin@pakott.pk', 'free@pakott.pk'] } },
  });
  if (!refUser) {
    throw new Error('Base users not found. Run `pnpm.cmd db:seed` first.');
  }
  const passwordHash = refUser.passwordHash;

  // 1. Upsert all 6 Studios & 18 Role Users (OWNER, MANAGER, UPLOADER per studio)
  const channelMap = new Map<string, { id: string; ownerUserId: string; dealType: ContentDealType; revenueSharePercent: number }>();

  for (const studio of STUDIOS) {
    const channel = await prisma.channel.upsert({
      where: { slug: studio.slug },
      update: {
        name: studio.name,
        description: studio.description,
        isVerified: true,
        dealType: studio.dealType,
        revenueSharePercent: studio.revenueSharePercent,
        payoutAccountIban: studio.iban,
      },
      create: {
        name: studio.name,
        slug: studio.slug,
        description: studio.description,
        isVerified: true,
        dealType: studio.dealType,
        revenueSharePercent: studio.revenueSharePercent,
        payoutAccountIban: studio.iban,
      },
    });

    let ownerUserId = refUser.id;
    for (const u of studio.users) {
      const user = await prisma.user.upsert({
        where: { email: u.email.toLowerCase() },
        update: {
          fullName: u.fullName,
          role: UserRole.CHANNEL_USER,
          isActive: true,
        },
        create: {
          email: u.email.toLowerCase(),
          passwordHash,
          fullName: u.fullName,
          role: UserRole.CHANNEL_USER,
          viewerTier: ViewerTier.GOLD,
        },
      });
      if (u.role === ChannelRole.OWNER) ownerUserId = user.id;

      await prisma.channelMember.upsert({
        where: { channelId_userId: { channelId: channel.id, userId: user.id } },
        update: { role: u.role },
        create: { channelId: channel.id, userId: user.id, role: u.role },
      });
    }

    channelMap.set(studio.slug, {
      id: channel.id,
      ownerUserId,
      dealType: studio.dealType,
      revenueSharePercent: studio.revenueSharePercent,
    });
    console.log(`[STUDIO] ${studio.name} (${studio.slug}) — 3 role users (OWNER / MANAGER / UPLOADER)`);
  }

  // Keep legacy Hum Classic logins linked to Hum TV so older dev buttons work seamlessly
  const humTv = channelMap.get('hum-tv')!;
  for (const legacy of [
    { email: 'owner@humclassic.pk', role: ChannelRole.OWNER },
    { email: 'manager@humclassic.pk', role: ChannelRole.MANAGER },
    { email: 'uploader@humclassic.pk', role: ChannelRole.UPLOADER },
  ]) {
    const u = await prisma.user.findUnique({ where: { email: legacy.email } });
    if (u) {
      await prisma.channelMember.upsert({
        where: { channelId_userId: { channelId: humTv.id, userId: u.id } },
        update: { role: legacy.role },
        create: { channelId: humTv.id, userId: u.id, role: legacy.role },
      });
    }
  }

  // 2. Load curated categories & local video filenames
  const categories = await prisma.category.findMany({ where: { isActive: true } });
  const pickCategoryId = (hint: string) => {
    const match = categories.find((c) => c.name.toLowerCase().includes(hint.toLowerCase()));
    return match?.id ?? categories[0]!.id;
  };

  const localFiles = existsSync(VIDEOS_DIR)
    ? readdirSync(VIDEOS_DIR).filter((f) => ['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(extname(f).toLowerCase()))
    : [];

  // Existing videos in DB for smart re-linking
  const existingVideos = await prisma.video.findMany();

  // 3. Process all 22 Media Library items across the 6 Studios
  let processed = 0;
  for (const item of MEDIA_LIBRARY) {
    const studioInfo = channelMap.get(item.studioSlug);
    if (!studioInfo) continue;

    const categoryId = pickCategoryId(item.categoryHint);

    // Find matching local file
    const matchedFile = localFiles.find((f) =>
      f.toLowerCase().includes(item.fileMatch.toLowerCase()),
    );
    const fullPath = matchedFile ? join(VIDEOS_DIR, matchedFile) : null;

    // Extract real poster from video file (if present)
    const posterUrl = fullPath ? await extractAndUploadPoster(fullPath, item.slug) : null;

    // Check if an existing video with a ready MinIO HLS URL already matches
    const existingMatch = existingVideos.find(
      (v) =>
        v.slug === item.slug ||
        (item.existingVideoSlugHints ?? []).some((h) => v.slug.includes(h)),
    );

    let hlsManifestUrl = existingMatch?.hlsManifestUrl ?? null;
    let hlsPrefix = existingMatch?.hlsPrefix ?? null;
    let durationSeconds = existingMatch?.durationSeconds || 0;

    if (fullPath) {
      if (!durationSeconds || durationSeconds < 30) {
        durationSeconds = await probeDuration(fullPath);
      }
      // Transcode if no local MinIO HLS URL yet
      if (!hlsManifestUrl || !hlsManifestUrl.includes(S3_PUBLIC_URL)) {
        const transcoded = await transcodeAndUploadHls(fullPath, item.slug);
        hlsManifestUrl = transcoded.hlsManifestUrl;
        hlsPrefix = transcoded.hlsPrefix;
        if (!FULL_TRANSCODE && extname(fullPath).toLowerCase() !== '.mp4') {
          durationSeconds = Math.max(durationSeconds, transcoded.streamedDuration);
        }
      }
    }

    // Upsert Drama (Series) & Season if episodic
    let seasonId: string | null = null;
    if (item.series) {
      const series = await prisma.series.upsert({
        where: { slug: item.series.slug },
        update: {
          title: item.series.title,
          synopsis: item.series.synopsis,
          channelId: studioInfo.id,
          maturityRating: item.maturityRating,
          releaseYear: item.releaseYear,
          language: item.language,
          lane: item.lane,
          status: VideoStatus.PUBLISHED,
          ...(posterUrl ? { posterUrl, backdropUrl: posterUrl } : {}),
        },
        create: {
          title: item.series.title,
          slug: item.series.slug,
          synopsis: item.series.synopsis,
          channelId: studioInfo.id,
          maturityRating: item.maturityRating,
          releaseYear: item.releaseYear,
          language: item.language,
          lane: item.lane,
          status: VideoStatus.PUBLISHED,
          posterUrl,
          backdropUrl: posterUrl,
        },
      });

      await prisma.seriesCategory.upsert({
        where: { seriesId_categoryId: { seriesId: series.id, categoryId } },
        update: {},
        create: { seriesId: series.id, categoryId },
      });

      const season = await prisma.season.upsert({
        where: {
          seriesId_seasonNumber: {
            seriesId: series.id,
            seasonNumber: item.series.seasonNumber,
          },
        },
        update: {},
        create: {
          seriesId: series.id,
          seasonNumber: item.series.seasonNumber,
          title: `Season ${item.series.seasonNumber}`,
          releaseYear: item.releaseYear,
        },
      });
      seasonId = season.id;
    }

    // Upsert or re-link Video
    let videoId: string;
    if (existingMatch) {
      const updated = await prisma.video.update({
        where: { id: existingMatch.id },
        data: {
          title: item.title,
          synopsis: item.synopsis,
          lane: item.lane,
          type: item.type,
          channelId: studioInfo.id,
          seasonId,
          episodeNumber: item.series?.episodeNumber ?? null,
          releaseYear: item.releaseYear,
          language: item.language,
          maturityRating: item.maturityRating,
          dealType: studioInfo.dealType,
          revenueSharePercent: studioInfo.revenueSharePercent,
          ...(posterUrl ? { posterUrl, thumbnailUrl: posterUrl, backdropUrl: posterUrl } : {}),
          ...(hlsManifestUrl ? { hlsManifestUrl, hlsPrefix, transcodeStatus: TranscodeStatus.READY } : {}),
          durationSeconds: Math.max(90, durationSeconds),
          status: VideoStatus.PUBLISHED,
          publishedAt: existingMatch.publishedAt ?? new Date(),
        },
      });
      videoId = updated.id;
    } else {
      const created = await prisma.video.create({
        data: {
          title: item.title,
          slug: item.slug,
          synopsis: item.synopsis,
          lane: item.lane,
          type: item.type,
          channelId: studioInfo.id,
          uploadedById: studioInfo.ownerUserId,
          seasonId,
          episodeNumber: item.series?.episodeNumber ?? null,
          releaseYear: item.releaseYear,
          language: item.language,
          maturityRating: item.maturityRating,
          dealType: studioInfo.dealType,
          revenueSharePercent: studioInfo.revenueSharePercent,
          posterUrl,
          thumbnailUrl: posterUrl,
          backdropUrl: posterUrl,
          hlsManifestUrl,
          hlsPrefix,
          durationSeconds: Math.max(90, durationSeconds),
          transcodeStatus: hlsManifestUrl ? TranscodeStatus.READY : TranscodeStatus.PENDING,
          breakpointMode: BreakpointMode.AUTO,
          status: VideoStatus.PUBLISHED,
          publishedAt: new Date(),
          viewCount: 3500 + processed * 950,
        },
      });
      videoId = created.id;
    }

    await prisma.videoCategory.upsert({
      where: { videoId_categoryId: { videoId, categoryId } },
      update: {},
      create: { videoId, categoryId },
    });

    // Ensure 3 Mid-Rolls + 1 L-Band breakpoints exist on every video
    const safeDur = Math.max(90, durationSeconds);
    const desiredBps = [
      { timestampSeconds: Math.max(15, Math.min(25, Math.floor(safeDur * 0.1))), adType: AdType.L_BAND_STATIC },
      { timestampSeconds: Math.max(25, Math.floor(safeDur * 0.25)), adType: AdType.MID_ROLL },
      { timestampSeconds: Math.max(50, Math.floor(safeDur * 0.5)), adType: AdType.MID_ROLL },
      { timestampSeconds: Math.max(70, Math.floor(safeDur * 0.75)), adType: AdType.MID_ROLL },
    ];
    for (const bp of desiredBps) {
      await prisma.adBreakpoint.upsert({
        where: {
          videoId_timestampSeconds_adType: {
            videoId,
            timestampSeconds: bp.timestampSeconds,
            adType: bp.adType,
          },
        },
        update: {},
        create: { videoId, timestampSeconds: bp.timestampSeconds, adType: bp.adType },
      });
    }

    // Ensure Pre-Roll, Post-Roll, 3 Mid-Rolls & L-Band AdSlots exist
    await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId, adType: AdType.PRE_ROLL, slotIndex: 0 } },
      update: { isActive: true },
      create: { videoId, adType: AdType.PRE_ROLL, slotIndex: 0, baseBidPkr: 25000 },
    });
    await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId, adType: AdType.POST_ROLL, slotIndex: 0 } },
      update: { isActive: true },
      create: { videoId, adType: AdType.POST_ROLL, slotIndex: 0, baseBidPkr: 10000 },
    });
    await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId, adType: AdType.L_BAND_STATIC, slotIndex: 0 } },
      update: { isActive: true },
      create: { videoId, adType: AdType.L_BAND_STATIC, slotIndex: 0, timestampSeconds: 20, baseBidPkr: 15000 },
    });

    processed++;
    console.log(`[MEDIA ${processed}/${MEDIA_LIBRARY.length}] ${item.studioSlug} -> "${item.title}" (${item.maturityRating})`);
  }

  // 4. Seed baseline viewer ratings on any newly created videos so What's Hot stays rich
  const raterUsers = await prisma.user.findMany({
    where: { email: { startsWith: 'viewer.' } },
    select: { id: true },
  });
  const allPublished = await prisma.video.findMany({
    where: { status: VideoStatus.PUBLISHED },
    select: { id: true },
  });
  for (let vIdx = 0; vIdx < allPublished.length; vIdx++) {
    const v = allPublished[vIdx]!;
    for (let uIdx = 0; uIdx < raterUsers.length; uIdx++) {
      const roll = (vIdx * 5 + uIdx * 3) % 10;
      const rating =
        roll < 4
          ? RatingType.DOUBLE_THUMBS_UP
          : roll < 8
            ? RatingType.THUMBS_UP
            : RatingType.THUMBS_DOWN;
      await prisma.videoRating.upsert({
        where: { videoId_userId: { videoId: v.id, userId: raterUsers[uIdx]!.id } },
        update: {},
        create: { videoId: v.id, userId: raterUsers[uIdx]!.id, rating },
      });
    }
  }

  console.log(`\n=== Task 6 Complete: ${STUDIOS.length} Studios, ${STUDIOS.length * 3} Studio Accounts, ${processed} Library Videos Ready! ===`);
}

main()
  .catch((err) => {
    console.error('seed-studios-library failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
