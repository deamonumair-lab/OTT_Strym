import 'dotenv/config';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { AdCreativeFormat, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://localhost:9000';
const S3_REGION = process.env.S3_REGION || 'us-east-1';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY || 'minioadmin';
const S3_SECRET_KEY = process.env.S3_SECRET_KEY || 'minioadmin123';
const S3_BUCKET = process.env.S3_BUCKET || 'ott-media';
const S3_PUBLIC_URL = (process.env.S3_PUBLIC_URL || `${S3_ENDPOINT}/${S3_BUCKET}`).replace(/\/$/, '');

const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
});

async function main() {
  const creatives = await prisma.adCreative.findMany({
    where: { format: AdCreativeFormat.VIDEO },
  });
  let updated = 0;
  for (const c of creatives) {
    if (!c.mediaUrl.startsWith(`${S3_PUBLIC_URL}/`) || !c.mediaUrl.endsWith('.m3u8')) continue;
    const key = c.mediaUrl.slice(S3_PUBLIC_URL.length + 1);
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      const txt = await obj.Body!.transformToString('utf-8');
      let sum = 0;
      for (const l of txt.split(/\r?\n/)) {
        const m = l.match(/#EXTINF:([\d.]+)/);
        if (m) sum += parseFloat(m[1]);
      }
      const realDur = Math.max(1, Math.round(sum));
      if (realDur !== c.durationSeconds) {
        await prisma.adCreative.update({
          where: { id: c.id },
          data: { durationSeconds: realDur },
        });
        console.log(`[UPDATED] "${c.title}": ${c.durationSeconds}s -> ${realDur}s`);
        updated++;
      } else {
        console.log(`[OK]      "${c.title}": ${realDur}s`);
      }
    } catch (err) {
      console.warn(`[SKIP]    "${c.title}": ${(err as Error).message}`);
    }
  }
  console.log(`\nDone! Synced ${updated} ad creative duration(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
