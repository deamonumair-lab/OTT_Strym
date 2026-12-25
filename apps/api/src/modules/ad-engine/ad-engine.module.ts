import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module';
import { AdEngineController, PlaybackController } from './ad-engine.controller';
import { AdEngineService } from './ad-engine.service';

@Module({
  imports: [ChannelsModule],
  controllers: [AdEngineController, PlaybackController],
  providers: [AdEngineService],
  exports: [AdEngineService],
})
export class AdEngineModule {}
