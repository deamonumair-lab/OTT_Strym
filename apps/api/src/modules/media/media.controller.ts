import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChannelRole } from '@prisma/client';
import { z } from 'zod';
import { ChannelRoles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChannelRoleGuard } from '../channels/channel-role.guard';
import { MediaService } from './media.service';

const PresignSchema = z.object({
  filename: z.string().min(1).max(200),
  contentType: z.string().default('video/mp4'),
});

@ApiTags('Media (MinIO S3 + FFmpeg HLS)')
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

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
