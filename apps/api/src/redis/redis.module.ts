import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.client = new Redis(url, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });
    this.client.on('error', (err) => {
      this.logger.warn(`Redis connection warning: ${err.message}`);
    });
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Graceful fallback when Redis is unavailable
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch {
      // ignore
    }
  }

  /**
   * Returns true if the dedupe key was newly added (not previously seen).
   */
  async markDedupe(key: string, ttlSeconds = 86400): Promise<boolean> {
    try {
      const res = await this.client.set(key, '1', 'EX', ttlSeconds, 'NX');
      return res === 'OK';
    } catch {
      // Fallback to DB unique constraint if Redis is down
      return true;
    }
  }

  /**
   * Fixed-window atomic counter for rate limiting / pacing / velocity checks.
   */
  async incrementWindow(key: string, windowSeconds: number): Promise<number> {
    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      return count;
    } catch {
      return 1;
    }
  }

  private sessionOrderSeq = 0;

  /**
   * Tracks active session IDs in a Redis sorted set ordered strictly by creation time
   * (millisecond timestamp + monotonic sequence to avoid same-second lexicographic tie-breaking
   * that could accidentally evict a brand-new session) and returns evicted oldest session IDs.
   */
  async trackConcurrentSessions(
    key: string,
    sessionId: string,
    activeWindowSeconds: number,
    maxConcurrent: number,
  ): Promise<string[]> {
    try {
      const nowScore = Date.now() * 1000 + (this.sessionOrderSeq++ % 1000);
      const cutoffScore = (Date.now() - activeWindowSeconds * 1000) * 1000;
      await this.client.zremrangebyscore(key, '-inf', cutoffScore);
      await this.client.zadd(key, nowScore, sessionId);
      await this.client.expire(key, activeWindowSeconds + 60);

      const all = await this.client.zrange(key, 0, -1);
      if (all.length <= maxConcurrent) return [];

      const evicted = all.slice(0, all.length - maxConcurrent);
      if (evicted.length > 0) {
        await this.client.zrem(key, ...evicted);
      }
      return evicted;
    } catch {
      return [];
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
