import 'dotenv/config';
import { execFile } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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
  ContentLane,
  PrismaClient,
  TranscodeStatus,
  VideoStatus,
  VideoType,
} from '@prisma/client';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { google } from 'googleapis';

const execFileAsync = promisify(execFile);
const prisma = new PrismaClient();

interface MediaMetadataOverride {
  slug?: string;
  title?: string;
  synopsis?: string;
  lane?: ContentLane;
  type?: VideoType;
  releaseYear?: number;
  language?: string;
  channelSlug?: string;
  categorySlugs?: string[];
  tagSlugs?: string[];
}

const S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://localhost:9000';
const S3_REGION = process.env.S3_REGION || 'us-east-1';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY || 'minioadmin';
const S3_SECRET_KEY = process.env.S3_SECRET_KEY || 'minioadmin123';
const S3_BUCKET = process.env.S3_BUCKET || 'ott-media';
const S3_PUBLIC_URL = (process.env.S3_PUBLIC_URL || `${S3_ENDPOINT}/${S3_BUCKET}`).replace(/\/$/, '');

const FFMPEG_PATH =
  process.env.FFMPEG_PATH && process.env.FFMPEG_PATH !== 'ffmpeg'
    ? process.env.FFMPEG_PATH
    : (ffmpegStatic as string) || 'ffmpeg';
const FFPROBE_PATH =
  process.env.FFPROBE_PATH && process.env.FFPROBE_PATH !== 'ffprobe'
    ? process.env.FFPROBE_PATH
    : ffprobeStatic.path || 'ffprobe';

const TMP_ROOT = resolve(process.cwd(), 'tmp');
const DOWNLOAD_DIR = join(TMP_ROOT, 'downloads');
const HLS_DIR = join(TMP_ROOT, 'hls');
const LOCAL_VIDEOS_DIR = resolve(process.cwd(), process.env.LOCAL_VIDEOS_DIR || 'Videos');
const METADATA_PATH = resolve(process.cwd(), 'scripts', 'seed-media.json');
const MAX_VIDEOS = Number(process.env.MAX_VIDEOS || 0);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v']);

const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
  credentials: {
    accessKeyId: S3_ACCESS_KEY,
    secretAccessKey: S3_SECRET_KEY,
  },
});

const FALLBACK_PUBLIC_STREAMS = [
  {
    slug: 'parizaad-episode-17',
    title: 'Parizaad — Episode 17',
    synopsis: 'Public HLS fallback stream for Parizaad Episode 17 while real media is pending.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    hlsManifestUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    durationSeconds: 596,
    channelSlug: 'karachi-classic-originals',
  },
  {
    slug: 'ankahi-episode-01',
    title: 'Ankahi — Episode 1',
    synopsis: 'Public HLS fallback stream for Ankahi Episode 1.',
    lane: ContentLane.PREMIUM_CATALOG,
    type: VideoType.EPISODE,
    hlsManifestUrl:
      'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    durationSeconds: 600,
    channelSlug: 'karachi-classic-originals',
  },
  {
    slug: 'chai-at-burns-road',
    title: 'Chai at Burns Road',
    synopsis: 'Public HLS fallback stream for the Young Talent short film showcase.',
    lane: ContentLane.YOUNG_TALENT,
    type: VideoType.SHORT_FILM,
    hlsManifestUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    durationSeconds: 596,
    channelSlug: 'indus-young-filmmakers',
  },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 75);
}

function cleanFilenameToTitle(filename: string): string {
  const base = filename
    .replace(/\.[^.]+$/, '')
    .replace(/^YTSave\.to_YouTube_Media_[A-Za-z0-9_-]+_/, '')
    .replace(/_001_\d+p$/i, '');
  return base
    .replace(/[｜|_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
}

function loadMetadataOverrides(): Record<string, MediaMetadataOverride> {
  if (!existsSync(METADATA_PATH)) return {};
  try {
    return JSON.parse(readFileSync(METADATA_PATH, 'utf-8')) as Record<string, MediaMetadataOverride>;
  } catch {
    return {};
  }
}

async function ensureBucketExists(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
    console.log(`Created S3/MinIO bucket: ${S3_BUCKET}`);
  }

  // Ensure public read policy so browser Video.js can stream HLS segments directly from MinIO
  const publicReadPolicy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${S3_BUCKET}/*`],
      },
    ],
  });
  await s3.send(new PutBucketPolicyCommand({ Bucket: S3_BUCKET, Policy: publicReadPolicy }));
}

async function objectExistsInMinio(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function probeMediaInfo(filePath: string): Promise<{ durationSeconds: number; videoCodec: string }> {
  try {
    const { stdout } = await execFileAsync(FFPROBE_PATH, [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=codec_name:format=duration',
      '-of',
      'json',
      filePath,
    ]);
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ codec_name?: string }>;
      format?: { duration?: string };
    };
    const durationSeconds = Math.round(parseFloat(parsed.format?.duration || '0')) || 0;
    const videoCodec = (parsed.streams?.[0]?.codec_name || '').toLowerCase();
    return { durationSeconds, videoCodec };
  } catch {
    return { durationSeconds: 0, videoCodec: '' };
  }
}

async function transcodeToHls(
  inputPath: string,
  outputDir: string,
  videoCodec: string,
): Promise<void> {
  mkdirSync(outputDir, { recursive: true });
  const manifestPath = join(outputDir, 'index.m3u8');
  const segmentPattern = join(outputDir, 'segment_%04d.ts');

  const isMp4H264 = extname(inputPath).toLowerCase() === '.mp4' && videoCodec === 'h264';

  const args = isMp4H264
    ? [
        '-y',
        '-i',
        inputPath,
        '-c',
        'copy',
        '-bsf:v',
        'h264_mp4toannexb',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        '-hls_segment_filename',
        segmentPattern,
        manifestPath,
      ]
    : [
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
        '25',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-threads',
        '0',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        '-hls_segment_filename',
        segmentPattern,
        manifestPath,
      ];

  await execFileAsync(FFMPEG_PATH, args, { maxBuffer: 20 * 1024 * 1024 });
}

async function uploadHlsDirectoryToMinio(localDir: string, s3Prefix: string): Promise<string> {
  const files = readdirSync(localDir);
  const concurrency = 8;
  for (let i = 0; i < files.length; i += concurrency) {
    const batch = files.slice(i, i + concurrency);
    await Promise.all(
      batch.map((file) => {
        const fullPath = join(localDir, file);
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
            Body: readFileSync(fullPath),
            ContentType: contentType,
            CacheControl:
              ext === '.ts' ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
          }),
        );
      }),
    );
  }
  return `${S3_PUBLIC_URL}/${s3Prefix}/index.m3u8`;
}

async function resolveDefaultChannelId(preferredSlug?: string): Promise<string> {
  if (preferredSlug) {
    const preferred = await prisma.channel.findUnique({ where: { slug: preferredSlug } });
    if (preferred) return preferred.id;
  }
  const existing = await prisma.channel.findFirst({ orderBy: { createdAt: 'asc' } });
  if (existing) return existing.id;

  const created = await prisma.channel.create({
    data: {
      name: 'Karachi Classic Originals',
      slug: 'karachi-classic-originals',
      description: 'Default channel auto-created by seed:videos.',
      isVerified: true,
    },
  });
  return created.id;
}

async function upsertVideoRecord(params: {
  slug: string;
  title: string;
  synopsis: string;
  lane: ContentLane;
  type: VideoType;
  hlsPrefix?: string;
  hlsManifestUrl: string;
  durationSeconds: number;
  releaseYear?: number;
  language?: string;
  channelSlug?: string;
  categorySlugs?: string[];
  tagSlugs?: string[];
}): Promise<void> {
  const channelId = await resolveDefaultChannelId(params.channelSlug);

  const video = await prisma.video.upsert({
    where: { slug: params.slug },
    update: {
      hlsPrefix: params.hlsPrefix,
      hlsManifestUrl: params.hlsManifestUrl,
      durationSeconds: params.durationSeconds > 0 ? params.durationSeconds : undefined,
      transcodeStatus: TranscodeStatus.READY,
      transcodeError: null,
    },
    create: {
      slug: params.slug,
      title: params.title,
      synopsis: params.synopsis,
      lane: params.lane,
      type: params.type,
      channelId,
      releaseYear: params.releaseYear ?? 2025,
      language: params.language ?? 'Urdu',
      hlsPrefix: params.hlsPrefix,
      hlsManifestUrl: params.hlsManifestUrl,
      durationSeconds: params.durationSeconds,
      transcodeStatus: TranscodeStatus.READY,
      status: VideoStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });

  if (params.categorySlugs?.length) {
    const cats = await prisma.category.findMany({ where: { slug: { in: params.categorySlugs } } });
    for (const c of cats) {
      await prisma.videoCategory.upsert({
        where: { videoId_categoryId: { videoId: video.id, categoryId: c.id } },
        update: {},
        create: { videoId: video.id, categoryId: c.id },
      });
    }
  }

  if (params.tagSlugs?.length) {
    const tagRecords = await prisma.tag.findMany({ where: { slug: { in: params.tagSlugs } } });
    for (const t of tagRecords) {
      await prisma.videoTag.upsert({
        where: { videoId_tagId: { videoId: video.id, tagId: t.id } },
        update: {},
        create: { videoId: video.id, tagId: t.id },
      });
    }
  }
}

async function ingestLocalFile(
  filePath: string,
  filename: string,
  metadataMap: Record<string, MediaMetadataOverride>,
  deleteSourceAfter = false,
): Promise<void> {
  const override = metadataMap[filename] ?? {};
  const isShort = /short\s*film/i.test(filename);
  const isMovie = /full\s*movie|telefilm|long\s*play/i.test(filename);

  const slug = override.slug || slugify(cleanFilenameToTitle(filename));
  const title = override.title || cleanFilenameToTitle(filename);
  const lane = override.lane || (isShort ? ContentLane.YOUNG_TALENT : ContentLane.PREMIUM_CATALOG);
  const type =
    override.type ||
    (isShort ? VideoType.SHORT_FILM : isMovie ? VideoType.MOVIE : VideoType.EPISODE);
  const channelSlug =
    override.channelSlug ||
    (lane === ContentLane.YOUNG_TALENT ? 'indus-young-filmmakers' : 'karachi-classic-originals');
  const categorySlugs =
    override.categorySlugs ||
    (isShort ? ['indie-short-films'] : isMovie ? ['pakistani-cinema'] : ['contemporary-dramas']);

  const hlsPrefix = `hls/${slug}`;
  const manifestKey = `${hlsPrefix}/index.m3u8`;
  const manifestUrl = `${S3_PUBLIC_URL}/${manifestKey}`;

  const alreadyInMinio = await objectExistsInMinio(manifestKey);
  if (alreadyInMinio) {
    console.log(`[SKIP] HLS already in MinIO: "${title}" -> ${manifestUrl}`);
    await upsertVideoRecord({
      slug,
      title,
      synopsis: override.synopsis || `Curated Pakistani streaming title: ${title}.`,
      lane,
      type,
      hlsPrefix,
      hlsManifestUrl: manifestUrl,
      durationSeconds: 0,
      releaseYear: override.releaseYear,
      language: override.language,
      channelSlug,
      categorySlugs,
      tagSlugs: override.tagSlugs || ['urdu'],
    });
    return;
  }

  const tempHlsDir = join(HLS_DIR, slug);
  try {
    const { durationSeconds, videoCodec } = await probeMediaInfo(filePath);
    console.log(
      `[TRANSCODE] "${title}" (${videoCodec || 'video'}, ${durationSeconds}s) -> HLS...`,
    );
    await transcodeToHls(filePath, tempHlsDir, videoCodec);

    console.log(`[UPLOAD] Uploading HLS segments to MinIO (${hlsPrefix}/)...`);
    const uploadedManifestUrl = await uploadHlsDirectoryToMinio(tempHlsDir, hlsPrefix);

    await upsertVideoRecord({
      slug,
      title,
      synopsis: override.synopsis || `Curated Pakistani streaming title: ${title}.`,
      lane,
      type,
      hlsPrefix,
      hlsManifestUrl: uploadedManifestUrl,
      durationSeconds,
      releaseYear: override.releaseYear,
      language: override.language,
      channelSlug,
      categorySlugs,
      tagSlugs: override.tagSlugs || ['urdu'],
    });
    console.log(`[READY] "${title}" -> ${uploadedManifestUrl}`);
  } finally {
    if (deleteSourceAfter && existsSync(filePath)) rmSync(filePath, { force: true });
    if (existsSync(tempHlsDir)) rmSync(tempHlsDir, { recursive: true, force: true });
  }
}

async function seedPublicHlsFallback(reason: string): Promise<void> {
  console.log(`\n[FALLBACK] ${reason}`);
  for (const item of FALLBACK_PUBLIC_STREAMS) {
    await upsertVideoRecord({
      slug: item.slug,
      title: item.title,
      synopsis: item.synopsis,
      lane: item.lane,
      type: item.type,
      hlsManifestUrl: item.hlsManifestUrl,
      durationSeconds: item.durationSeconds,
      channelSlug: item.channelSlug,
    });
    console.log(`  [FALLBACK] Upserted "${item.title}" -> ${item.hlsManifestUrl}`);
  }
}

async function downloadDriveFile(
  drive: ReturnType<typeof google.drive>,
  fileId: string,
  destinationPath: string,
): Promise<void> {
  mkdirSync(DOWNLOAD_DIR, { recursive: true });
  const response = await drive.files.get(
    { fileId, alt: 'media', supportsAllDrives: true },
    { responseType: 'stream' },
  );

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const writer = createWriteStream(destinationPath);
    response.data.on('error', rejectPromise);
    writer.on('error', rejectPromise);
    writer.on('finish', () => resolvePromise());
    response.data.pipe(writer);
  });
}

async function main(): Promise<void> {
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  const folderId = process.env.GDRIVE_FOLDER_ID?.trim();
  const metadataMap = loadMetadataOverrides();

  // Priority 1: Google Drive Service Account ingestion
  if (credentialsPath && folderId && existsSync(resolve(process.cwd(), credentialsPath))) {
    const auth = new google.auth.GoogleAuth({
      keyFile: resolve(process.cwd(), credentialsPath),
      scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    });
    const drive = google.drive({ version: 'v3', auth });

    console.log(`Listing video/* files in Google Drive folder: ${folderId}...`);
    const listRes = await drive.files.list({
      q: `'${folderId}' in parents and mimeType contains 'video/' and trashed = false`,
      fields: 'files(id, name, mimeType, size)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 100,
    });

    const files = listRes.data.files ?? [];
    if (files.length > 0) {
      await ensureBucketExists();
      mkdirSync(DOWNLOAD_DIR, { recursive: true });
      mkdirSync(HLS_DIR, { recursive: true });

      const subset = MAX_VIDEOS > 0 ? files.slice(0, MAX_VIDEOS) : files;
      for (const file of subset) {
        if (!file.id || !file.name) continue;
        const tempPath = join(DOWNLOAD_DIR, `${slugify(file.name)}${extname(file.name) || '.mp4'}`);
        console.log(`[GDRIVE] Downloading "${file.name}"...`);
        await downloadDriveFile(drive, file.id, tempPath);
        await ingestLocalFile(tempPath, file.name, metadataMap, true);
      }
      return;
    }
  }

  // Priority 2: Local ./Videos preview folder (MP4/WebM/MOV/AVI/MKV -> FFmpeg HLS -> MinIO)
  if (existsSync(LOCAL_VIDEOS_DIR)) {
    const localFiles = readdirSync(LOCAL_VIDEOS_DIR)
      .filter((name) => {
        const lower = name.toLowerCase();
        if (lower.endsWith('.part') || lower.endsWith('.ytdl')) return false;
        return VIDEO_EXTENSIONS.has(extname(lower));
      })
      // Process fast-remux H.264 MP4s first (skip AV1 .f401.mp4 until after H.264 MP4s)
      .sort((a, b) => {
        const score = (n: string) => {
          const low = n.toLowerCase();
          if (extname(low) === '.mp4' && !low.includes('.f401.')) return 0;
          if (low.includes('short film')) return 1;
          return 2;
        };
        return score(a) - score(b) || a.localeCompare(b);
      });

    if (localFiles.length > 0) {
      console.log(
        `GOOGLE_APPLICATION_CREDENTIALS not configured yet — ingesting local preview videos from ${LOCAL_VIDEOS_DIR} (${localFiles.length} found)...`,
      );
      await ensureBucketExists();
      mkdirSync(HLS_DIR, { recursive: true });

      const subset = MAX_VIDEOS > 0 ? localFiles.slice(0, MAX_VIDEOS) : localFiles;
      for (const filename of subset) {
        await ingestLocalFile(join(LOCAL_VIDEOS_DIR, filename), filename, metadataMap, false);
      }
      return;
    }
  }

  // Priority 3: Public HLS test streams fallback
  await seedPublicHlsFallback('No Google Drive credentials or local preview videos found.');
}

main()
  .catch((err) => {
    console.error('seed:videos failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
