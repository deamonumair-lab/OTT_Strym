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
  AdCreativeFormat,
  AdType,
  BidStatus,
  PrismaClient,
  VideoStatus,
} from '@prisma/client';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import Redis from 'ioredis';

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

const ADS_ROOT = resolve(process.cwd(), 'Videos', 'ADs');
const BEFORE_AFTER_DIR = join(ADS_ROOT, 'Before&After');
const INBETWEENER_DIR = join(ADS_ROOT, 'Inbetweener');
const LBANDS_DIR = join(ADS_ROOT, 'LBands');
const TMP_HLS_DIR = resolve(process.cwd(), 'tmp', 'hls-ads');
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

function cleanTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/\.wmv$/i, '')
    .replace(/[_|]+/g, ' — ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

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
    return Number.isFinite(sec) && sec > 0 ? sec : 15;
  } catch {
    return 15;
  }
}

async function transcodeAdToHls(inputPath: string, outDir: string): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  await execFileAsync(
    FFMPEG_PATH,
    [
      '-y',
      '-i',
      inputPath,
      '-vf',
      'scale=-2:min(720\\,ih)',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-hls_time',
      '4',
      '-hls_playlist_type',
      'vod',
      '-hls_segment_filename',
      join(outDir, 'segment_%03d.ts'),
      join(outDir, 'index.m3u8'),
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );
}

async function uploadHlsDir(localDir: string, s3Prefix: string): Promise<string> {
  const files = readdirSync(localDir);
  await Promise.all(
    files.map((file) => {
      const ext = extname(file).toLowerCase();
      const contentType =
        ext === '.m3u8'
          ? 'application/vnd.apple.mpegurl'
          : ext === '.ts'
            ? 'video/MP2T'
            : 'application/octet-stream';
      return s3.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: `${s3Prefix}/${file}`,
          Body: readFileSync(join(localDir, file)),
          ContentType: contentType,
          CacheControl:
            ext === '.ts' ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
        }),
      );
    }),
  );
  return `${S3_PUBLIC_URL}/${s3Prefix}/index.m3u8`;
}

async function ingestFolder(
  dirPath: string,
  s3SubFolder: 'before-after' | 'inbetweener',
  advertiserId: string,
): Promise<Array<{ id: string; title: string; mediaUrl: string; durationSeconds: number }>> {
  if (!existsSync(dirPath)) {
    console.warn(`Folder not found: ${dirPath}`);
    return [];
  }

  const files = readdirSync(dirPath)
    .filter((f) => VIDEO_EXTS.has(extname(f).toLowerCase()))
    .sort();

  const results: Array<{ id: string; title: string; mediaUrl: string; durationSeconds: number }> =
    [];

  for (const file of files) {
    const fullPath = join(dirPath, file);
    const slug = slugify(file);
    const title = cleanTitle(file);
    const s3Prefix = `hls/ads/${s3SubFolder}/${slug}`;
    const manifestKey = `${s3Prefix}/index.m3u8`;
    const durationSeconds = await probeDuration(fullPath);

    let mediaUrl = `${S3_PUBLIC_URL}/${manifestKey}`;
    if (await existsInMinio(manifestKey)) {
      console.log(`[SKIP] Ad HLS already in MinIO: "${title}"`);
    } else {
      const outDir = join(TMP_HLS_DIR, s3SubFolder, slug);
      try {
        console.log(`[TRANSCODE AD] (${s3SubFolder}) "${title}" (${durationSeconds}s)...`);
        await transcodeAdToHls(fullPath, outDir);
        mediaUrl = await uploadHlsDir(outDir, s3Prefix);
        console.log(`[READY AD] "${title}" -> ${mediaUrl}`);
      } finally {
        if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
      }
    }

    const creative = await prisma.adCreative.create({
      data: {
        advertiserId,
        title,
        format: AdCreativeFormat.VIDEO,
        mediaUrl,
        clickThroughUrl: 'https://strym.pk',
        durationSeconds: Math.min(120, Math.max(5, durationSeconds)),
        isApproved: true,
      },
    });
    results.push({
      id: creative.id,
      title: creative.title,
      mediaUrl: creative.mediaUrl,
      durationSeconds: creative.durationSeconds,
    });
  }

  return results;
}

async function ingestLBands(
  dirPath: string,
  advertiserIds: string[],
): Promise<Array<{ id: string; title: string; mediaUrl: string }>> {
  if (!existsSync(dirPath)) return [];
  const files = readdirSync(dirPath)
    .filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()))
    .sort();

  const results: Array<{ id: string; title: string; mediaUrl: string }> = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    const fullPath = join(dirPath, file);
    const ext = extname(file).toLowerCase();
    const slug = slugify(file);
    const title = cleanTitle(file).replace(/\s+[a-f0-9]{8}$/i, '');
    const key = `ads/lbands/${slug}${ext}`;
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    if (!(await existsInMinio(key))) {
      await s3.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: key,
          Body: readFileSync(fullPath),
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      console.log(`[UPLOAD L-BAND] "${title}" -> ${S3_PUBLIC_URL}/${key}`);
    } else {
      console.log(`[SKIP L-BAND] Already in MinIO: "${title}"`);
    }

    const mediaUrl = `${S3_PUBLIC_URL}/${key}`;
    const advId = advertiserIds[i % advertiserIds.length]!;
    const creative = await prisma.adCreative.create({
      data: {
        advertiserId: advId,
        title,
        format: AdCreativeFormat.L_BAND_BANNER,
        mediaUrl,
        verticalBannerUrl: mediaUrl,
        clickThroughUrl: 'https://strym.pk',
        durationSeconds: 12,
        isApproved: true,
      },
    });
    results.push({ id: creative.id, title: creative.title, mediaUrl });
  }
  return results;
}

async function main() {
  console.log('Seeding real Pakistani video & L-Band ads from Videos/ADs into MinIO & PostgreSQL...');
  await ensureBucket();

  const advertisers = await prisma.advertiserProfile.findMany({ orderBy: { createdAt: 'asc' } });
  if (advertisers.length === 0) {
    throw new Error('No AdvertiserProfile found. Run `pnpm.cmd db:seed` first.');
  }
  const primaryAdv = advertisers[0]!;
  const secondaryAdv = advertisers[1] || primaryAdv;
  const advIds = advertisers.map((a) => a.id);

  // 1. Remove ALL old placeholder ad bids & creatives so ONLY real Videos/ADs play
  await prisma.adBid.deleteMany({});
  await prisma.adCreative.deleteMany({});
  console.log('Cleared old placeholder ad bids & creatives.');

  // 2. Transcode & register real Before&After, Inbetweener, and LBands
  const beforeAfterCreatives = await ingestFolder(BEFORE_AFTER_DIR, 'before-after', primaryAdv.id);
  const inbetweenerCreatives = await ingestFolder(INBETWEENER_DIR, 'inbetweener', secondaryAdv.id);
  const lBandCreatives = await ingestLBands(LBANDS_DIR, advIds);

  if (beforeAfterCreatives.length === 0 || inbetweenerCreatives.length === 0) {
    throw new Error('Expected ads in both Videos/ADs/Before&After and Videos/ADs/Inbetweener.');
  }

  // 3. Update GlobalAdConfig Platinum bumper to first real Before&After ad (no Mux URL left)
  await prisma.globalAdConfig.updateMany({
    where: { id: 'default' },
    data: {
      platinumSponsorBumperUrl: beforeAfterCreatives[0]!.mediaUrl,
    },
  });

  // 4. Bind real Before&After ads to PRE_ROLL & POST_ROLL, Inbetweener ads to MID_ROLL, and real LBands to L_BAND_STATIC on EVERY published video
  const videos = await prisma.video.findMany({
    where: { status: VideoStatus.PUBLISHED },
    orderBy: { createdAt: 'asc' },
  });

  const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  for (let vIdx = 0; vIdx < videos.length; vIdx++) {
    const video = videos[vIdx]!;

    const preSlot = await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId: video.id, adType: AdType.PRE_ROLL, slotIndex: 0 } },
      update: { isActive: true },
      create: { videoId: video.id, adType: AdType.PRE_ROLL, slotIndex: 0, baseBidPkr: 25000 },
    });

    const postSlot = await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId: video.id, adType: AdType.POST_ROLL, slotIndex: 0 } },
      update: { isActive: true },
      create: { videoId: video.id, adType: AdType.POST_ROLL, slotIndex: 0, baseBidPkr: 15000 },
    });

    const midSlot0 = await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId: video.id, adType: AdType.MID_ROLL, slotIndex: 0 } },
      update: { isActive: true },
      create: {
        videoId: video.id,
        adType: AdType.MID_ROLL,
        slotIndex: 0,
        timestampSeconds: 45,
        baseBidPkr: 20000,
      },
    });

    const midSlot1 = await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId: video.id, adType: AdType.MID_ROLL, slotIndex: 1 } },
      update: { isActive: true },
      create: {
        videoId: video.id,
        adType: AdType.MID_ROLL,
        slotIndex: 1,
        timestampSeconds: 180,
        baseBidPkr: 20000,
      },
    });

    const lBandSlot = await prisma.adSlot.upsert({
      where: { videoId_adType_slotIndex: { videoId: video.id, adType: AdType.L_BAND_STATIC, slotIndex: 0 } },
      update: { isActive: true },
      create: {
        videoId: video.id,
        adType: AdType.L_BAND_STATIC,
        slotIndex: 0,
        timestampSeconds: 20,
        baseBidPkr: 15000,
      },
    });

    // Clear existing bids on these video slots so ONLY our real folder ads win
    await prisma.adBid.deleteMany({
      where: { slotId: { in: [preSlot.id, postSlot.id, midSlot0.id, midSlot1.id] } },
    });

    const preCreative = beforeAfterCreatives[vIdx % beforeAfterCreatives.length]!;
    const postCreative = beforeAfterCreatives[(vIdx + 1) % beforeAfterCreatives.length]!;
    const midCreative0 = inbetweenerCreatives[(vIdx * 2) % inbetweenerCreatives.length]!;
    const midCreative1 = inbetweenerCreatives[(vIdx * 2 + 1) % inbetweenerCreatives.length]!;

    await prisma.adBid.createMany({
      data: [
        {
          slotId: preSlot.id,
          advertiserId: primaryAdv.id,
          creativeId: preCreative.id,
          bidAmountPkr: 45000,
          status: BidStatus.WON,
          endsAt: nextYear,
        },
        {
          slotId: postSlot.id,
          advertiserId: primaryAdv.id,
          creativeId: postCreative.id,
          bidAmountPkr: 25000,
          status: BidStatus.WON,
          endsAt: nextYear,
        },
        {
          slotId: midSlot0.id,
          advertiserId: secondaryAdv.id,
          creativeId: midCreative0.id,
          bidAmountPkr: 40000,
          status: BidStatus.WON,
          endsAt: nextYear,
        },
        {
          slotId: midSlot1.id,
          advertiserId: secondaryAdv.id,
          creativeId: midCreative1.id,
          bidAmountPkr: 35000,
          status: BidStatus.WON,
          endsAt: nextYear,
        },
      ],
    });

    if (lBandCreatives.length > 0) {
      const chosenLBand = lBandCreatives[vIdx % lBandCreatives.length]!;
      await prisma.adBid.create({
        data: {
          slotId: lBandSlot.id,
          advertiserId: advIds[vIdx % advIds.length]!,
          creativeId: chosenLBand.id,
          bidAmountPkr: 30000,
          status: BidStatus.WON,
          endsAt: nextYear,
        },
      });
    }
  }

  // 5. Flush cached Redis winning ad keys so API serves the new real ads immediately
  try {
    const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
    const keys = await redis.keys('ad:slot:*:winner');
    if (keys.length > 0) await redis.del(...keys);
    await redis.quit();
    console.log(`Cleared ${keys.length} cached Redis ad slot key(s).`);
  } catch {
    // ignore if Redis unavailable
  }

  console.log('\nDone! Only real Videos/ADs creatives are now scheduled across all published videos:');
  console.log(`  Before&After (PRE_ROLL & POST_ROLL): ${beforeAfterCreatives.length} ads`);
  console.log(`  Inbetweener (MID_ROLL):              ${inbetweenerCreatives.length} ads`);
  console.log(`  LBands (L_BAND_STATIC):              ${lBandCreatives.length} ads`);
  console.log(`  Videos updated:                      ${videos.length}`);
}

main()
  .catch((err) => {
    console.error('seed:ads failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
