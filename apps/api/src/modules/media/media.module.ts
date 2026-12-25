import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { S3StorageService } from './s3-storage.service';
import { StreamSecurityService } from './stream-security.service';

@Module({
  imports: [ChannelsModule],
  controllers: [MediaController],
  providers: [S3StorageService, MediaService, StreamSecurityService],
  exports: [S3StorageService, MediaService, StreamSecurityService],
})
export class MediaModule {}
