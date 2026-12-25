import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChannelRole } from '@prisma/client';
import { z } from 'zod';
import { ChannelRoles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChannelRoleGuard } from '../channels/channel-role.guard';
import { MediaService } from './media.service';
import { S3StorageService } from './s3-storage.service';
import { StreamSecurityService } from './stream-security.service';

const PresignSchema = z.object({
  filename: z.string().min(1).max(200),
  contentType: z.string().default('video/mp4'),
});

@ApiTags('Media (MinIO S3 + FFmpeg HLS + Signed Stream Proxy)')
@Controller('media')
export class MediaController {
  constructor(
    private readonly mediaService: MediaService,
    private readonly s3: S3StorageService,
    private readonly streamSecurity: StreamSecurityService,
  ) {}

  private extractClient(req: Request) {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    return {
      ip: this.streamSecurity.normalizeIp(rawIp),
      userAgent: String(req.headers['user-agent'] || ''),
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      referer: typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
      secFetchMode:
        typeof req.headers['sec-fetch-mode'] === 'string'
          ? req.headers['sec-fetch-mode']
          : undefined,
    };
  }

  @Get('stream/:token/index.m3u8')
  @ApiOperation({
    summary: 'Signed private HLS manifest proxy (anti-downloader gate + 2m HMAC token bound to IP/UA/session)',
  })
  async streamManifest(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const client = this.extractClient(req);
    this.streamSecurity.assertLegitimateStreamClient(client);
    const payload = this.streamSecurity.verifyToken(token, client);
    if (payload.seg) {
      throw new ForbiddenException('Segment token cannot fetch manifest');
    }
    await this.streamSecurity.assertAndRefreshSession(payload.sid);

    let rawPlaylist: string;
    try {
      rawPlaylist = await this.s3.getObjectText(`${payload.pfx}/index.m3u8`);
    } catch {
      throw new NotFoundException('HLS manifest not found in private storage');
    }

    const signedPlaylist = this.streamSecurity.rewritePlaylistWithSignedSegments(
      rawPlaylist,
      payload,
    );

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(signedPlaylist);
  }

  @Get('stream/seg/:token/:filename')
  @ApiOperation({
    summary: 'Signed private HLS segment proxy (locked to exact .ts filename, IP, User-Agent & active session)',
  })
  async streamSegment(
    @Param('token') token: string,
    @Param('filename') filename: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!/^[a-zA-Z0-9._-]+\.(ts|m4s|mp4)$/.test(filename)) {
      throw new BadRequestException('Invalid segment filename');
    }

    const client = this.extractClient(req);
    this.streamSecurity.assertLegitimateStreamClient(client);
    const payload = this.streamSecurity.verifyToken(token, client);
    if (!payload.seg || payload.seg !== filename) {
      throw new ForbiddenException('Token is not authorized for this segment');
    }
    await this.streamSecurity.assertAndRefreshSession(payload.sid);
    await this.streamSecurity.enforceSegmentPacing(payload.sid);

    try {
      const obj = await this.s3.getObjectStream(`${payload.pfx}/${filename}`);
      res.setHeader('Content-Type', obj.contentType || 'video/MP2T');
      if (obj.contentLength) {
        res.setHeader('Content-Length', String(obj.contentLength));
      }
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      obj.stream.on('error', () => {
        if (!res.headersSent) res.status(404).end();
      });
      obj.stream.pipe(res);
    } catch {
      throw new NotFoundException('HLS segment not found');
    }
  }

  @Post('videos/:videoId/presign')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, ChannelRoleGuard)
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER, ChannelRole.UPLOADER)
  @ApiOperation({ summary: 'Generate a presigned S3/MinIO PUT URL for uploading an MP4' })
  presignUpload(
    @Param('videoId') videoId: string,
    @Body(new ZodValidationPipe(PresignSchema)) body: z.infer<typeof PresignSchema>,
  ) {
    return this.mediaService.createPresignedUpload(videoId, body.filename, body.contentType);
  }

  @Post('videos/:videoId/upload')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, ChannelRoleGuard)
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER, ChannelRole.UPLOADER)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload MP4 directly and start async FFmpeg HLS transcoding' })
  uploadMp4(
    @Param('videoId') videoId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.mediaService.uploadMp4AndTriggerTranscode(videoId, file);
  }

  @Post('videos/:videoId/transcode')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, ChannelRoleGuard)
  @ChannelRoles(ChannelRole.OWNER, ChannelRole.MANAGER, ChannelRole.UPLOADER)
  @ApiOperation({ summary: 'Trigger async FFmpeg HLS transcoding for a presigned-uploaded MP4' })
  triggerTranscode(@Param('videoId') videoId: string) {
    return this.mediaService.triggerTranscodeFromS3(videoId);
  }

  @Get('videos/:videoId/status')
  @ApiOperation({ summary: 'Poll FFmpeg transcode status, durationSeconds, and HLS manifest URL' })
  getStatus(@Param('videoId') videoId: string) {
    return this.mediaService.getTranscodeStatus(videoId);
  }
}
