import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../redis/redis.module';

export interface StreamTokenPayload {
  sid: string; // Active playback session ID (stored in Redis for sliding expiry & revocation)
  pfx: string; // Private S3 HLS prefix (e.g. "hls/studios/parizaad-episode-17")
  vid: string; // Video ID or "ad:<creativeId>"
  uid: string; // User ID or "anon"
  ip: string; // Short SHA-256 fingerprint of client IP
  ua: string; // Short SHA-256 fingerprint of client User-Agent
  exp: number; // Unix timestamp (seconds)
  seg?: string; // Exact segment filename when token is scoped to a .ts segment
}

export interface StreamClientContext {
  ip: string;
  userAgent: string;
  userId?: string;
  origin?: string;
  referer?: string;
  secFetchMode?: string;
}

export interface AdImpressionTokenPayload {
  jti: string;
  vid: string;
  cid?: string;
  bid?: string;
  crid?: string;
  adType: string;
  dur: number;
  uid: string;
  ip: string;
  iat: number;
  exp: number;
}

interface AdTokenRedisState {
  impressionRecorded: boolean;
  impressionAt: number | null;
  completeRecorded: boolean;
  skipRecorded: boolean;
}

const BLOCKED_DOWNLOADER_UA_REGEX =
  /(yt-dlp|youtube-dl|ffmpeg|libavformat|lavf\/|vlc\/|mpv\/|curl\/|wget\/|aria2|internet download manager|\bidm\b|jdownloader|python-requests|python-urllib|aiohttp|httpx|scrapy|go-http-client|java\/|okhttp|axios\/|node-fetch|undici|headlesschrome|phantomjs|playwright|puppeteer|selenium|postmanruntime|insomnia|httpie|streamlink|hlsdl|n_m3u8dl)/i;

@Injectable()
export class StreamSecurityService {
  private readonly secret: string;
  private readonly apiPublicBaseUrl: string;
  private readonly allowedOrigins: string[];
  private readonly manifestTtlSeconds = 120; // Default 2-minute cold-start TTL on manifest URLs
  private readonly sessionIdleTtlSeconds = 600; // Sliding 10-minute active session window (covers long pre-rolls & pauses)
  private readonly maxSegmentsPer10Sec = 12; // Human playback fetches ~2-6 segs/10s; rippers burst >12
  private readonly maxConcurrentMainStreams = 2; // Max 2 simultaneous streams per account
  private readonly adTokenTtlSeconds = 3600; // 1h token validity covering full 45m episodes
  private readonly minImpressionDelaySeconds = 2; // MRC 2-second viewability minimum
  private readonly maxBillableImpressionsPerIpHour: number;

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.maxBillableImpressionsPerIpHour = Number(
      this.config.get<string>('MAX_BILLABLE_IMPRESSIONS_PER_IP_HOUR', '25'),
    );
    this.secret =
      this.config.get<string>('STREAM_SIGNING_SECRET') ||
      this.config.get<string>('JWT_ACCESS_SECRET') ||
      'strym-dev-stream-signing-secret-change-in-prod';

    const apiPort = this.config.get<string>('API_PORT', '4000');
    this.apiPublicBaseUrl = this.config
      .get<string>('API_PUBLIC_URL', `http://localhost:${apiPort}/api`)
      .replace(/\/$/, '');

    const rawOrigins = this.config.get<string>('CORS_ORIGIN', 'http://localhost:3000');
    this.allowedOrigins = rawOrigins
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean);
  }

  private hashFingerprint(value: string): string {
    return createHash('sha256').update(value || '').digest('hex').slice(0, 12);
  }

  normalizeIp(rawIp?: string): string {
    if (!rawIp) return 'unknown';
    const first = rawIp.split(',')[0]?.trim() || 'unknown';
    if (first === '::1' || first === '::ffff:127.0.0.1') return '127.0.0.1';
    return first.replace(/^::ffff:/, '');
  }

  /**
   * Anti-Downloader & Bot Gate:
   * - Rejects known stream downloaders, CLI tools, and headless scrapers
   * - Enforces Origin/Referer match against Strym web app origins
   * - Blocks direct browser address-bar navigation ("Save As" / Sec-Fetch-Mode: navigate)
   */
  assertLegitimateStreamClient(client: StreamClientContext): void {
    const ua = (client.userAgent || '').trim();
    if (ua.length < 10 || BLOCKED_DOWNLOADER_UA_REGEX.test(ua)) {
      throw new ForbiddenException(
        'Automated downloaders, CLI tools, and stream scrapers are blocked on Strym.',
      );
    }

    if (client.secFetchMode && client.secFetchMode.toLowerCase() === 'navigate') {
      throw new ForbiddenException(
        'Direct stream navigation is disabled. Stream exclusively inside the Strym player.',
      );
    }

    const origin = (client.origin || '').trim().replace(/\/$/, '');
    const referer = (client.referer || '').trim();

    const originMatches = origin
      ? this.allowedOrigins.some((allowed) => origin === allowed)
      : false;
    const refererMatches = referer
      ? this.allowedOrigins.some((allowed) => referer.startsWith(`${allowed}/`) || referer === allowed)
      : false;

    if (!originMatches && !refererMatches) {
      throw new ForbiddenException(
        'Hotlinking and unauthorized origin stream fetches are blocked.',
      );
    }
  }

  private signPayload(payload: StreamTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.secret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token: string, client: StreamClientContext): StreamTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Invalid stream token format');
    }
    const [encoded, sig] = parts as [string, string];
    const expectedSig = createHmac('sha256', this.secret).update(encoded).digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Stream token signature invalid');
    }

    let payload: StreamTokenPayload;
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StreamTokenPayload;
    } catch {
      throw new UnauthorizedException('Malformed stream token payload');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) {
      throw new UnauthorizedException('Stream token expired');
    }

    const reqIpHash = this.hashFingerprint(this.normalizeIp(client.ip));
    const reqUaHash = this.hashFingerprint(client.userAgent || '');

    if (payload.ip !== reqIpHash) {
      throw new ForbiddenException('Stream token is bound to a different IP address');
    }
    if (payload.ua !== reqUaHash) {
      throw new ForbiddenException('Stream token is bound to a different browser/client');
    }

    return payload;
  }

  private sessionKey(sid: string): string {
    return `stream:sess:${sid}`;
  }

  private paceKey(sid: string): string {
    return `stream:pace:${sid}`;
  }

  private userActiveStreamsKey(uid: string): string {
    return `stream:user:${uid}:active`;
  }

  /**
   * Generates a subtle, opaque forensic watermark code traceable by Strym backend
   * without exposing raw PII (email/phone) directly on screen.
   */
  buildForensicWatermark(userId: string | undefined, sessionId: string): {
    code: string;
    sessionId: string;
  } {
    const tag = createHmac('sha256', this.secret)
      .update(`${userId || 'guest'}:${sessionId}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    const formatted = `${tag.slice(0, 4)}-${tag.slice(4, 8)}`;
    return {
      code: `STRYM • ${formatted}`,
      sessionId,
    };
  }

  async createSignedManifestUrl(params: {
    hlsPrefix: string;
    videoId: string;
    client: StreamClientContext;
    durationSeconds?: number;
    ttlSeconds?: number;
  }): Promise<{ signedUrl: string; sessionId: string; evictedSessions: number }> {
    const cleanPrefix = params.hlsPrefix.replace(/^\/+|\/+$/g, '');
    const sid = randomBytes(10).toString('hex');
    const nowSec = Math.floor(Date.now() / 1000);
    const uid = params.client.userId || 'anon';
    const effectiveTtl = Math.max(this.manifestTtlSeconds, Math.min(3600, params.ttlSeconds ?? this.manifestTtlSeconds));

    const payload: StreamTokenPayload = {
      sid,
      pfx: cleanPrefix,
      vid: params.videoId,
      uid,
      ip: this.hashFingerprint(this.normalizeIp(params.client.ip)),
      ua: this.hashFingerprint(params.client.userAgent || ''),
      exp: nowSec + effectiveTtl,
    };

    // Register active stream session in Redis (sliding idle TTL; revocable on abuse)
    await this.redis.setJson(
      this.sessionKey(sid),
      {
        vid: params.videoId,
        uid,
        ip: payload.ip,
        createdAt: nowSec,
        durationSeconds: params.durationSeconds ?? 1800,
      },
      this.sessionIdleTtlSeconds,
    );

    // Enforce Single-Account Concurrent Stream Limit (max 2 main streams per account)
    let evictedSessions = 0;
    if (uid !== 'anon' && !params.videoId.startsWith('ad:')) {
      const evicted = await this.redis.trackConcurrentSessions(
        this.userActiveStreamsKey(uid),
        sid,
        this.sessionIdleTtlSeconds,
        this.maxConcurrentMainStreams,
      );
      for (const oldSid of evicted) {
        await this.revokeSession(oldSid);
        evictedSessions++;
      }
    }

    const token = this.signPayload(payload);
    return {
      signedUrl: `${this.apiPublicBaseUrl}/media/stream/${token}/index.m3u8`,
      sessionId: sid,
      evictedSessions,
    };
  }

  async assertAndRefreshSession(sid: string): Promise<void> {
    const sess = await this.redis.getJson<Record<string, unknown>>(this.sessionKey(sid));
    if (!sess) {
      throw new UnauthorizedException('Playback session expired or revoked');
    }
    await this.redis.setJson(this.sessionKey(sid), sess, this.sessionIdleTtlSeconds);
  }

  /**
   * Human Playback Pacing Limiter:
   * Blocks rapid burst harvesting of .ts chunks (>12 segments per 10 seconds)
   * and immediately revokes the offending stream session in Redis.
   */
  async enforceSegmentPacing(sid: string): Promise<void> {
    const count = await this.redis.incrementWindow(this.paceKey(sid), 10);
    if (count > this.maxSegmentsPer10Sec) {
      await this.revokeSession(sid);
      throw new HttpException(
        'Abnormal segment download speed detected — playback session revoked.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async revokeSession(sid: string): Promise<void> {
    await this.redis.del(this.sessionKey(sid));
  }

  // ---------------------------------------------------------------------------
  // Anti-View-Farm & Ad-Fraud Protection (One-Time Signed Impression Tokens)
  // ---------------------------------------------------------------------------

  assertNotBotUserAgent(userAgent?: string): void {
    const ua = (userAgent || '').trim();
    if (ua.length < 10 || BLOCKED_DOWNLOADER_UA_REGEX.test(ua)) {
      throw new ForbiddenException('Automated bot/script ad telemetry rejected.');
    }
  }

  private signAdToken(payload: AdImpressionTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.secret).update(`ad:${encoded}`).digest('base64url');
    return `${encoded}.${sig}`;
  }

  private adTokenKey(jti: string): string {
    return `ad:tok:${jti}`;
  }

  private ipVelocityKey(ipHash: string): string {
    return `ad:vel:ip:${ipHash}`;
  }

  async mintAdImpressionToken(params: {
    videoId: string;
    campaignId?: string;
    bidId?: string;
    creativeId?: string;
    adType: string;
    durationSeconds: number;
    client: StreamClientContext;
  }): Promise<string> {
    const jti = randomBytes(12).toString('hex');
    const nowSec = Math.floor(Date.now() / 1000);
    const payload: AdImpressionTokenPayload = {
      jti,
      vid: params.videoId,
      cid: params.campaignId,
      bid: params.bidId,
      crid: params.creativeId,
      adType: params.adType,
      dur: Math.max(5, params.durationSeconds || 15),
      uid: params.client.userId || 'anon',
      ip: this.hashFingerprint(this.normalizeIp(params.client.ip)),
      iat: nowSec,
      exp: nowSec + this.adTokenTtlSeconds,
    };

    const initialState: AdTokenRedisState = {
      impressionRecorded: false,
      impressionAt: null,
      completeRecorded: false,
      skipRecorded: false,
    };
    await this.redis.setJson(this.adTokenKey(jti), initialState, this.adTokenTtlSeconds);
    return this.signAdToken(payload);
  }

  async verifyAndTrackAdToken(params: {
    token?: string;
    eventType: 'IMPRESSION' | 'COMPLETE' | 'SKIP' | 'CLICK';
    videoId: string;
    campaignId?: string;
    client: StreamClientContext;
  }): Promise<{ payload: AdImpressionTokenPayload; replayed: boolean }> {
    if (!params.token) {
      throw new ForbiddenException('Missing cryptographic ad impressionToken.');
    }
    const parts = params.token.split('.');
    if (parts.length !== 2) {
      throw new ForbiddenException('Invalid ad impressionToken format.');
    }
    const [encoded, sig] = parts as [string, string];
    const expectedSig = createHmac('sha256', this.secret).update(`ad:${encoded}`).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new ForbiddenException('Ad impressionToken signature invalid.');
    }

    let payload: AdImpressionTokenPayload;
    try {
      payload = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as AdImpressionTokenPayload;
    } catch {
      throw new ForbiddenException('Malformed ad impressionToken.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) {
      throw new ForbiddenException('Ad impressionToken expired.');
    }
    if (payload.vid !== params.videoId) {
      throw new ForbiddenException('Ad impressionToken does not match videoId.');
    }
    if (params.campaignId && payload.cid && payload.cid !== params.campaignId) {
      throw new ForbiddenException('Ad impressionToken does not match campaignId.');
    }

    const reqIpHash = this.hashFingerprint(this.normalizeIp(params.client.ip));
    if (payload.ip !== reqIpHash) {
      throw new ForbiddenException('Ad impressionToken bound to a different IP address.');
    }

    const state = await this.redis.getJson<AdTokenRedisState>(this.adTokenKey(payload.jti));
    if (!state) {
      throw new ForbiddenException('Ad impressionToken is unknown, expired, or revoked.');
    }

    if (params.eventType === 'IMPRESSION') {
      if (state.impressionRecorded) {
        return { payload, replayed: true };
      }
      if (nowSec - payload.iat < this.minImpressionDelaySeconds) {
        throw new ForbiddenException(
          `Impression rejected: minimum ${this.minImpressionDelaySeconds}s viewability delay required.`,
        );
      }
      state.impressionRecorded = true;
      state.impressionAt = nowSec;
      await this.redis.setJson(this.adTokenKey(payload.jti), state, this.adTokenTtlSeconds);
      return { payload, replayed: false };
    }

    if (params.eventType === 'COMPLETE') {
      if (state.completeRecorded) {
        return { payload, replayed: true };
      }
      if (!state.impressionRecorded || !state.impressionAt) {
        throw new ForbiddenException('COMPLETE rejected before valid IMPRESSION.');
      }
      const minCompleteElapsed = Math.min(8, Math.max(3, Math.floor(payload.dur * 0.5)));
      if (nowSec - state.impressionAt < minCompleteElapsed) {
        throw new ForbiddenException(
          `COMPLETE rejected: ad finished impossibly fast (< ${minCompleteElapsed}s).`,
        );
      }
      state.completeRecorded = true;
      await this.redis.setJson(this.adTokenKey(payload.jti), state, this.adTokenTtlSeconds);
      return { payload, replayed: false };
    }

    if (params.eventType === 'SKIP') {
      if (state.skipRecorded) return { payload, replayed: true };
      if (!state.impressionRecorded) {
        throw new ForbiddenException('SKIP rejected before valid IMPRESSION.');
      }
      state.skipRecorded = true;
      await this.redis.setJson(this.adTokenKey(payload.jti), state, this.adTokenTtlSeconds);
      return { payload, replayed: false };
    }

    // CLICK
    return { payload, replayed: false };
  }

  /**
   * Returns true if the IP exceeded the hourly billable impression cap (view-farm ceiling).
   */
  async isIpVelocityExceeded(rawIp: string): Promise<{ exceeded: boolean; hourlyCount: number }> {
    const ipHash = this.hashFingerprint(this.normalizeIp(rawIp));
    const hourlyCount = await this.redis.incrementWindow(this.ipVelocityKey(ipHash), 3600);
    return {
      exceeded: hourlyCount > this.maxBillableImpressionsPerIpHour,
      hourlyCount,
    };
  }

  rewritePlaylistWithSignedSegments(
    playlistText: string,
    manifestPayload: StreamTokenPayload,
  ): string {
    const nowSec = Math.floor(Date.now() / 1000);
    const segExp = nowSec + 7200;

    return playlistText
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return line;

        const filename = trimmed.split('/').pop() || trimmed;
        if (!/^[a-zA-Z0-9._-]+\.(ts|m4s|mp4)$/.test(filename)) {
          return line;
        }

        const segPayload: StreamTokenPayload = {
          sid: manifestPayload.sid,
          pfx: manifestPayload.pfx,
          vid: manifestPayload.vid,
          uid: manifestPayload.uid,
          ip: manifestPayload.ip,
          ua: manifestPayload.ua,
          exp: segExp,
          seg: filename,
        };
        const segToken = this.signPayload(segPayload);
        return `${this.apiPublicBaseUrl}/media/stream/seg/${segToken}/${encodeURIComponent(filename)}`;
      })
      .join('\n');
  }
}
