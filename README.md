# OTT_Strym — Strym (Pakistani Hybrid OTT Platform)

A **pnpm + Turborepo** monorepo for **Strym**, a hybrid Pakistani OTT streaming platform combining curated **Movies & Episodic Dramas**, **Short Videos** (with `Young Talent` badges for emerging filmmakers), **Coming Soon** premiere reminders, a **Verified Talent Directory**, and a pre-paid **Strym Credits (`1 Credit = Rs 100`) Hybrid Ad-Bidding Engine** (Pre-Roll, Mid-Roll, Post-Roll, and static 16:9 L-Band squeeze-back overlays with VAST fallback).

---

## Architecture

```text
OTT_Strym/
├── apps/
│   ├── api/              # NestJS 11 API, Prisma ORM, PostgreSQL, Redis, S3/MinIO + FFmpeg HLS
│   │   ├── Dockerfile
│   │   └── prisma/       # schema.prisma & idempotent seed.ts
│   └── web/              # Next.js 15 (App Router), Tailwind CSS, Video.js HLS Ad Player
│       ├── Dockerfile
│       └── public/images/demo/
├── packages/
│   └── shared/           # Shared TypeScript enums, constants, Zod schemas & manifest types
├── scripts/
│   ├── seed-videos.ts    # Google Drive / local Videos -> FFmpeg HLS -> MinIO (w/ public HLS fallback)
│   ├── seed-ads.ts       # Before&After, Inbetweener & LBands -> MinIO & DB ad slots
│   └── seed-media.json   # Optional filename -> curated metadata overrides
├── docker-compose.yml    # Postgres 16, Redis 7, MinIO + optional `full` profile (api + web)
├── .env.example          # Environment configuration template
└── CREDENTIALS.md        # Local dev accounts & URLs (never use in production)
```

---

## Quick Start — Option 1: Docker Infrastructure + Local Dev (Recommended)

1. **Copy environment template**:
   ```powershell
   Copy-Item .env.example .env
   ```
2. **Start PostgreSQL 16, Redis 7, and MinIO**:
   ```powershell
   docker compose up -d
   ```
3. **Install dependencies, push schema & seed database**:
   ```powershell
   pnpm install
   pnpm db:push
   pnpm db:seed
   ```
4. **Seed playable videos** (uses public HLS fallback streams if Google Drive / local `Videos/` isn't configured):
   ```powershell
   pnpm seed:videos
   ```
   *(Optional: place real ads under `Videos/ADs/{Before&After,Inbetweener,LBands}` and run `pnpm seed:ads`.)*
5. **Run API & Web dev servers**:
   ```powershell
   pnpm dev
   ```

---

## Quick Start — Option 2: Run the Entire Stack in Docker

Runs **PostgreSQL 16**, **Redis 7**, **MinIO**, **NestJS API (with FFmpeg)**, and **Next.js Web** together in containers:

```powershell
Copy-Item .env.example .env
# First run (pushes Prisma schema & seeds demo accounts/catalog/credits):
$env:SEED_DB="true"; docker compose --profile full up -d --build
```

Subsequent starts:
```powershell
docker compose --profile full up -d
```

Stop containers (preserving all database & MinIO volumes):
```powershell
docker compose --profile full stop
```

---

## URLs & Services

| Service | URL |
|---|---|
| **Web App (Viewer Portal)** | http://localhost:3000 |
| **Coming Soon & Reminders** | http://localhost:3000/coming-soon |
| **Short Videos (`Young Talent` pill)** | http://localhost:3000/short-videos |
| **Verified Talent Directory** | http://localhost:3000/talent |
| **Channel Studio (RBAC)** | http://localhost:3000/studio |
| **Advertiser Portal (Strym Credits)** | http://localhost:3000/advertiser |
| **System Admin Dashboard** | http://localhost:3000/admin |
| **NestJS API Base** | http://localhost:4000/api |
| **Swagger API Docs** | http://localhost:4000/api/docs |
| **MinIO Console UI** | http://localhost:9001 |

See [CREDENTIALS.md](./CREDENTIALS.md) for all local development login accounts (Viewer tiers, Channel `OWNER`/`MANAGER`/`UPLOADER`, Advertisers, and System Admin) and local infra credentials.
