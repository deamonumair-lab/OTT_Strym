import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdEngineModule } from './modules/ad-engine/ad-engine.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ChannelsModule } from './modules/channels/channels.module';
import { MediaModule } from './modules/media/media.module';
import { TalentModule } from './modules/talent/talent.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';

@ApiTags('Health')
@Controller('health')
class HealthController {
  @Get()
  @ApiOperation({ summary: 'API liveness check' })
  check() {
    return {
      status: 'ok',
      service: 'pak-ott-api',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    ChannelsModule,
    MediaModule,
    CatalogModule,
    TalentModule,
    AdEngineModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
