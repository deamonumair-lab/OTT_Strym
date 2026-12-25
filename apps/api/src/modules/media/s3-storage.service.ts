import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createWriteStream, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

@Injectable()
export class S3StorageService implements OnModuleInit {
  private readonly logger = new Logger(S3StorageService.name);
  public readonly client: S3Client;
  public readonly bucket: string;
  public readonly publicBaseUrl: string;

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureBucket();
    } catch (err) {
      this.logger.warn(
        `S3/MinIO bucket check skipped at startup (${(err as Error).message}). Will retry on first upload.`,
      );
    }
  }

  constructor(config: ConfigService) {
    const endpoint = config.get<string>('S3_ENDPOINT', 'http://localhost:9000');
    const region = config.get<string>('S3_REGION', 'us-east-1');
    const accessKeyId = config.get<string>('S3_ACCESS_KEY', 'minioadmin');
    const secretAccessKey = config.get<string>('S3_SECRET_KEY', 'minioadmin123');
    const forcePathStyle = config.get<string>('S3_FORCE_PATH_STYLE', 'true') !== 'false';

    this.bucket = config.get<string>('S3_BUCKET', 'ott-media');
    this.publicBaseUrl = config
      .get<string>('S3_PUBLIC_URL', `${endpoint}/${this.bucket}`)
      .replace(/\/$/, '');

    this.client = new S3Client({
      endpoint,
      region,
      forcePathStyle,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created S3 bucket ${this.bucket}`);
    }
    try {
      // Security: ONLY posters & static L-Band images are public-read.
      // All HLS manifests & .ts video segments (hls/*) and raw uploads (raw/*) remain PRIVATE
      // and are served exclusively via HMAC-signed streaming proxy URLs.
      const restrictedPublicPolicy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: ['*'] },
            Action: ['s3:GetObject'],
            Resource: [
              `arn:aws:s3:::${this.bucket}/posters/*`,
              `arn:aws:s3:::${this.bucket}/ads/lbands/*`,
            ],
          },
        ],
      });
      await this.client.send(
        new PutBucketPolicyCommand({ Bucket: this.bucket, Policy: restrictedPublicPolicy }),
      );
    } catch {
      // Ignore if bucket policy is managed externally (e.g. R2 custom domain)
    }
  }

  async getPresignedPutUrl(key: string, contentType: string, expiresInSeconds = 900): Promise<string> {
    await this.ensureBucket();
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async uploadBuffer(key: string, body: Buffer, contentType: string, cacheControl?: string): Promise<string> {
    await this.ensureBucket();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: cacheControl,
      }),
    );
    return `${this.publicBaseUrl}/${key}`;
  }

  async uploadFile(key: string, localPath: string, contentType: string, cacheControl?: string): Promise<string> {
    return this.uploadBuffer(key, readFileSync(localPath), contentType, cacheControl);
  }

  async downloadToFile(key: string, destinationPath: string): Promise<void> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!res.Body) {
      throw new Error(`Empty S3 object body for key ${key}`);
    }
    await pipeline(res.Body as Readable, createWriteStream(destinationPath));
  }

  /**
   * Maps a stored MinIO/S3 URL (e.g. http://localhost:9000/ott-media/hls/foo/index.m3u8)
   * back to its internal S3 object key ("hls/foo/index.m3u8"). Returns null for external URLs.
   */
  extractKeyFromUrl(url?: string | null): string | null {
    if (!url) return null;
    const prefix = `${this.publicBaseUrl}/`;
    if (url.startsWith(prefix)) {
      return url.slice(prefix.length).replace(/^\/+/, '');
    }
    return null;
  }

  async getObjectText(key: string): Promise<string> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!res.Body) {
      throw new Error(`Empty S3 object body for key ${key}`);
    }
    return res.Body.transformToString('utf-8');
  }

  async getObjectStream(
    key: string,
  ): Promise<{ stream: Readable; contentType?: string; contentLength?: number }> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!res.Body) {
      throw new Error(`Empty S3 object body for key ${key}`);
    }
    return {
      stream: res.Body as Readable,
      contentType: res.ContentType,
      contentLength: res.ContentLength,
    };
  }
}
