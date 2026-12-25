import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { S3StorageService } from './s3-storage.service';

@Module({
  imports: [ChannelsModule],
  controllers: [MediaController],
  providers: [S3StorageService, MediaService],
  exports: [S3StorageService, MediaService],
})
export class MediaModule {}
