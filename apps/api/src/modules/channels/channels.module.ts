import { Module } from '@nestjs/common';
import { ChannelRoleGuard } from './channel-role.guard';
import { ChannelsController } from './channels.controller';
import { ChannelsService } from './channels.service';

@Module({
  controllers: [ChannelsController],
  providers: [ChannelsService, ChannelRoleGuard],
  exports: [ChannelsService, ChannelRoleGuard],
})
export class ChannelsModule {}
