# IndusStream (Pakistani Hybrid OTT Platform) — Local Credentials & URLs

> **Note**: These are local development credentials seeded by `apps/api/prisma/seed.ts` and configured in `docker-compose.yml` / `.env.example`. Do **not** reuse these passwords in production.

---

## 1. Application URLs

| Portal / Service | URL |
|---|---|
| **Viewer Home (Cinema & Dramas)** | http://localhost:3000 |
| **Young Talent Showcase** | http://localhost:3000/young-talent |
| **Browse & Search** | http://localhost:3000/browse |
| **Sample Video Player (Parizaad Ep 17)** | http://localhost:3000/watch/parizaad-episode-17 |
| **System Admin Dashboard** | http://localhost:3000/admin |
| **Channel Studio (Multi-Account RBAC)** | http://localhost:3000/studio |
| **Advertiser Portal (PKR Bidding)** | http://localhost:3000/advertiser |
| **Login Page** | http://localhost:3000/login |
| **NestJS API Base** | http://localhost:4000/api |
| **Swagger API Docs** | http://localhost:4000/api/docs |
| **MinIO Console UI (Local S3)** | http://localhost:9001 |

---

## 2. Seeded User Accounts

**Password for ALL seeded accounts:** `Password123!`

> **Tip:** In development mode, you can also switch between these accounts in one click using the floating **DEV ROLE SWITCHER** widget in the bottom-right corner of the web app.

### System Admin
| Name | Email | Password | Role | Access |
|---|---|---|---|---|
| Zainab Qureshi (System Admin) | `admin@pakott.pk` | `Password123!` | `ADMIN` | Full access: `/admin`, `/studio`, `/advertiser`, moderation queues, curated taxonomy & global ad rules |

### Viewers (Tier-Based Ad Testing)
| Name | Email | Password | Viewer Tier | Ad Experience |
|---|---|---|---|---|
| Ali Raza | `free@pakott.pk` | `Password123!` | `FREE` | Compulsory Pre/Post-roll + up to 5 Mid-rolls + L-Band squeeze-back |
| Ayesha Siddiqui | `gold@pakott.pk` | `Password123!` | `GOLD` | Compulsory Pre/Post-roll + max 2 Mid-rolls + L-Band squeeze-back |
| Usman Tariq | `platinum@pakott.pk` | `Password123!` | `PLATINUM` | 0 Mid-rolls, 0 L-Band ads, optional short Platinum sponsor bumper |

### Channel Users (Multi-Account RBAC)
| Name | Email | Password | Channel | Channel Role | Permissions |
|---|---|---|---|---|---|
| Sultana Siddiqui | `owner@humclassic.pk` | `Password123!` | Karachi Classic Originals | `OWNER` | Full control, team management, PKR payouts, publish, breakpoints |
| Bilal Sheikh | `manager@humclassic.pk` | `Password123!` | Karachi Classic Originals | `MANAGER` | Edit metadata, set `CUSTOM`/`AUTO` breakpoints, publish/unpublish |
| Saad Mahmood | `uploader@humclassic.pk` | `Password123!` | Karachi Classic Originals | `UPLOADER` | Upload drafts & nominate cast/crew (cannot directly publish) |
| Mahnoor Khan | `indie.owner@indusfilms.pk` | `Password123!` | Indus Young Filmmakers Collective | `OWNER` | Submit Young Talent short films (requires Admin review to go live) |

### Advertisers (Strym Credits Wallet — 1 Credit = Rs 100, Pre-Paid Online Transfer Only)
| Brand / Name | Email | Password | Seeded Strym Credits | Notes |
|---|---|---|---|---|
| Jazz Digital Pakistan | `ads@jazz.pk` | `Password123!` | 4,250 Credits available (750 escrowed) — Rs 500,000 | Sponsors *Parizaad — Ep 17* + Before&After ads |
| Tapal Tea (Pvt.) Ltd. | `ads@tapal.pk` | `Password123!` | 3,100 Credits available (400 escrowed) — Rs 350,000 | Holds winning In-Between Mid-Roll bids |
| Shan Foods (Pvt.) Ltd. | `ads@shanfoods.pk` | `Password123!` | 4,000 Credits available (0 escrowed) — Rs 400,000 | Ready to outbid Jazz & Tapal or sponsor Home videos |

---

## 3. Local Infrastructure Credentials (`docker-compose.yml`)

| Service | Host / Port | Username | Password | Details |
|---|---|---|---|---|
| **PostgreSQL 16** | `localhost:5432` | `ott_user` | `ott_password` | Database: `pak_ott` |
| **Redis 7** | `localhost:6379` | *(none)* | *(none)* | URL: `redis://localhost:6379` |
| **MinIO (S3 API)** | `localhost:9000` | `minioadmin` | `minioadmin123` | Bucket: `ott-media` (public read for HLS) |
| **MinIO Console UI** | http://localhost:9001 | `minioadmin` | `minioadmin123` | Web UI for inspecting uploaded MP4/HLS files |
