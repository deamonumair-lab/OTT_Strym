import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TranscodeStatus } from '@prisma/client';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { PrismaService } from '../../prisma/prisma.module';
import { S3StorageService } from './s3-storage.service';

const execFileAsync = promisify(execFile);

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly ffmpegPath: string;
  private readonly ffprobePath: string;
  private readonly tmpDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    config: ConfigService,
  ) {
    this.ffmpegPath = config.get<string>('FFMPEG_PATH', 'ffmpeg');
    this.ffprobePath = config.get<string>('FFPROBE_PATH', 'ffprobe');
    this.tmpDir = resolve(process.cwd(), 'tmp', 'transcode');
  }

  async createPresignedUpload(videoId: string, filename: string, contentType = 'video/mp4') {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    const safeExt = extname(filename).toLowerCase() || '.mp4';
    const sourceKey = `uploads/${video.slug}-${Date.now()}${safeExt}`;
    const uploadUrl = await this.s3.getPresignedPutUrl(sourceKey, contentType);

    await this.prisma.video.update({
      where: { id: videoId },
      data: { sourceKey, transcodeStatus: TranscodeStatus.PENDING },
    });

    return {
      videoId,
      sourceKey,
      uploadUrl,
      contentType,
      nextStep: `PUT binary MP4 to uploadUrl, then POST /api/media/videos/${videoId}/transcode`,
    };
  }

  async uploadMp4AndTriggerTranscode(videoId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('MP4 file is required');
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');

    const sourceKey = `uploads/${video.slug}-${Date.now()}.mp4`;
    await this.s3.uploadBuffer(sourceKey, file.buffer, file.mimetype || 'video/mp4');

    await this.prisma.video.update({
      where: { id: videoId },
      data: {
        sourceKey,
        transcodeStatus: TranscodeStatus.PROCESSING,
        transcodeError: null,
      },
    });

    // Fire-and-forget async HLS transcoding job
    void this.runHlsTranscodeJob(videoId, video.slug, sourceKey, file.buffer);

    return {
      videoId,
      sourceKey,
      transcodeStatus: TranscodeStatus.PROCESSING,
      pollUrl: `/api/media/videos/${videoId}/status`,
    };
  }

  async triggerTranscodeFromS3(videoId: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new NotFoundException('Video not found');
    if (!video.sourceKey) {
      throw new BadRequestException('No uploaded source MP4 found for this video');
    }

    await this.prisma.video.update({
      where: { id: videoId },
      data: { transcodeStatus: TranscodeStatus.PROCESSING, transcodeError: null },
    });

    void this.runHlsTranscodeJob(videoId, video.slug, video.sourceKey);

    return {
      videoId,
      sourceKey: video.sourceKey,
      transcodeStatus: TranscodeStatus.PROCESSING,
      pollUrl: `/api/media/videos/${videoId}/status`,
    };
  }

  async getTranscodeStatus(videoId: string) {
    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      select: {
        id: true,
        title: true,
        slug: true,
        sourceKey: true,
        hlsPrefix: true,
        hlsManifestUrl: true,
        durationSeconds: true,
        transcodeStatus: true,
        transcodeError: true,
        status: true,
      },
    });
    if (!video) throw new NotFoundException('Video not found');
    return video;
  }

  private async probeDurationSeconds(filePath: string): Promise<number> {
    try {
      const { stdout } = await execFileAsync(this.ffprobePath, [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ]);
      const parsed = Math.round(parseFloat(stdout.trim()));
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (err) {
      this.logger.warn(`ffprobe duration extraction failed: ${(err as Error).message}`);
      return 0;
    }
  }

  private async runHlsTranscodeJob(
    videoId: string,
    slug: string,
    sourceKey: string,
    inMemoryBuffer?: Buffer,
  ): Promise<void> {
    const jobDir = join(this.tmpDir, `${slug}-${Date.now()}`);
    const inputPath = join(jobDir, 'input.mp4');
    const hlsOutDir = join(jobDir, 'hls');

    try {
      mkdirSync(hlsOutDir, { recursive: true });

      if (inMemoryBuffer) {
        writeFileSync(inputPath, inMemoryBuffer);
      } else {
        await this.s3.downloadToFile(sourceKey, inputPath);
      }

      const durationSeconds = await this.probeDurationSeconds(inputPath);
      const manifestPath = join(hlsOutDir, 'index.m3u8');
      const segmentPattern = join(hlsOutDir, 'segment_%04d.ts');

      await execFileAsync(this.ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        '-hls_segment_filename',
        segmentPattern,
        manifestPath,
      ]);

      const hlsPrefix = `hls/${slug}`;
      const files = readdirSync(hlsOutDir);
      for (const file of files) {
        const ext = extname(file).toLowerCase();
        const contentType =
          ext === '.m3u8'
            ? 'application/vnd.apple.mpegurl'
            : ext === '.ts'
              ? 'video/MP2T'
              : 'application/octet-stream';
        const cacheControl =
          ext === '.ts' ? 'public, max-age=31536000, immutable' : 'public, max-age=60';

        await this.s3.uploadFile(
          `${hlsPrefix}/${file}`,
          join(hlsOutDir, file),
          contentType,
          cacheControl,
        );
      }

      const hlsManifestUrl = `${this.s3.publicBaseUrl}/${hlsPrefix}/index.m3u8`;

      await this.prisma.video.update({
        where: { id: videoId },
        data: {
          hlsPrefix,
          hlsManifestUrl,
          durationSeconds,
          transcodeStatus: TranscodeStatus.READY,
          transcodeError: null,
        },
      });
      this.logger.log(`HLS transcode complete for video ${videoId}: ${hlsManifestUrl}`);
    } catch (err) {
      const msg = (err as Error).message || 'Unknown FFmpeg transcode error';
      this.logger.error(`HLS transcode failed for video ${videoId}: ${msg}`);
      await this.prisma.video.update({
        where: { id: videoId },
        data: {
          transcodeStatus: TranscodeStatus.FAILED,
          transcodeError: msg.slice(0, 500),
        },
      });
    } finally {
      if (existsSync(jobDir)) {
        rmSync(jobDir, { recursive: true, force: true });
      }
    }
  }
}
