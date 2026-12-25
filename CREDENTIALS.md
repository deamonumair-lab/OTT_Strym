# Strym (Pakistani Hybrid OTT Platform) — Local Credentials & URLs

> **Note**: These are local development credentials seeded by `apps/api/prisma/seed.ts`, `scripts/seed-campaigns-ratings.ts`, and `scripts/seed-studios-library.ts`. Do **not** reuse these passwords in production.

---

## 1. Application URLs

| Portal / Service | URL |
|---|---|
| **Viewer Home (Strym)** | http://localhost:3000 |
| **Short Videos / Young Talent** | http://localhost:3000/short-videos |
| **Coming Soon & Reminders** | http://localhost:3000/coming-soon |
| **Browse & Categories** | http://localhost:3000/browse |
| **Sample Video Player (Parizaad Ep 17)** | http://localhost:3000/watch/parizaad-episode-17 |
| **Standalone Channel Portal (Dramas > Episodes, Users)** | http://localhost:3000/studio |
| **Standalone Advertiser Portal (CPM Campaigns & What's Hot)** | http://localhost:3000/advertiser |
| **System Admin Dashboard** | http://localhost:3000/admin |
| **Login Page** | http://localhost:3000/login |
| **NestJS API Base** | http://localhost:4000/api |
| **Swagger API Docs** | http://localhost:4000/api/docs |
| **MinIO Console UI (Local S3)** | http://localhost:9001 |

---

## 2. Seeded User Accounts

**Password for ALL seeded accounts:** `Password123!`

> **Tip:** In development mode, you can switch between accounts in one click using the **DEV ROLE SWITCHER** (in the Viewer sidebar, or the compact studio/brand switcher in the Channel Portal & Advertiser Portal top headers).

### System Admin
| Name | Email | Password | Role | Access |
|---|---|---|---|---|
| Zainab Qureshi (System Admin) | `admin@pakott.pk` | `Password123!` | `ADMIN` | Full access: `/admin`, `/studio` (all channels), `/advertiser`, moderation queues, deal types (`LICENSED`/`REV_SHARE`), CPM floors & skip rules |

### Viewers (Finalized Ad & Skip Matrix Testing)
| Name | Email | Password | Viewer Tier | Ad Experience |
|---|---|---|---|---|
| Ali Raza | `free@pakott.pk` | `Password123!` | `FREE` | Pre-Roll (`TIER_A`, no skip) + **3 Mid-Rolls** (`#1 TIER_AB`, `#2–#3 TIER_B`, no skip) + L-Band (no skip) + Post-Roll (skip after 15s) |
| Ayesha Siddiqui | `gold@pakott.pk` | `Password123!` | `GOLD` | Pre-Roll (`TIER_A`, no skip) + **3 Mid-Rolls** (skip unlocks **only after 30s**; ≤30s ads have no skip) + L-Band (no skip) + Post-Roll (skip after 15s) |
| Usman Tariq | `platinum@pakott.pk` | `Password123!` | `PLATINUM` | Pre-Roll (`TIER_A`, skip unlocks after 30s if >30s) + **0 Mid-Rolls** + **L-Band shown** (no skip) + **0 Post-Rolls** |

### Broadcast Network Studios (Channel Portal — `/studio`)

#### 1. ARY Digital (`ary-digital` • `REV_SHARE 70/30`)
| Name | Email | Password | Channel Role | Permissions |
|---|---|---|---|---|
| Salman Iqbal | `owner@arydigital.pk` | `Password123!` | `OWNER` | Full control, team users, PKR payouts, dramas, breakpoints, publish |
| Jerjees Seja | `manager@arydigital.pk` | `Password123!` | `MANAGER` | Create/edit dramas, posters, ratings, breakpoints, publish/unpublish |
| Usman Tariq | `uploader@arydigital.pk` | `Password123!` | `UPLOADER` | Upload episode/movie drafts & nominate cast/crew (cannot publish) |

#### 2. Hum TV (`hum-tv` • `LICENSED 100% Strym`)
| Name | Email | Password | Channel Role | Permissions |
|---|---|---|---|---|
| Momina Duraid | `owner@humtv.pk` | `Password123!` | `OWNER` | Full control, team users, dramas, breakpoints, publish |
| Sultana Siddiqui | `manager@humtv.pk` | `Password123!` | `MANAGER` | Create/edit dramas, posters, ratings, breakpoints, publish/unpublish |
| Zohaib Hassan | `uploader@humtv.pk` | `Password123!` | `UPLOADER` | Upload episode drafts & nominate cast/crew (cannot publish) |

*(Legacy accounts `owner@humclassic.pk`, `manager@humclassic.pk`, and `uploader@humclassic.pk` also remain linked to **Hum TV**.)*

#### 3. GEO Entertainment (`geo` • `REV_SHARE 70/30`)
| Name | Email | Password | Channel Role | Permissions |
|---|---|---|---|---|
| Abdullah Kadwani | `owner@geo.pk` | `Password123!` | `OWNER` | Full control, team users, PKR payouts, dramas, breakpoints, publish |
| Asad Qureshi | `manager@geo.pk` | `Password123!` | `MANAGER` | Create/edit dramas, posters, ratings, breakpoints, publish/unpublish |
| Bilal Siddiqui | `uploader@geo.pk` | `Password123!` | `UPLOADER` | Upload episode/film drafts & nominate cast/crew (cannot publish) |

### Independent Studios (Short Films & Indie Content — `/studio`)

#### 4. Indus Indie Films (`indus-indie-films` • `REV_SHARE 70/30`)
| Name | Email | Password | Channel Role | Titles |
|---|---|---|---|---|
| Sarmad Niazi | `owner@indusindie.pk` | `Password123!` | `OWNER` | *Aakhri Train*, *Omelette* |
| Nadia Kamal | `manager@indusindie.pk` | `Password123!` | `MANAGER` | Metadata, breakpoints, submissions |
| Ali Hamza | `uploader@indusindie.pk` | `Password123!` | `UPLOADER` | Draft uploads & cast nominations |

#### 5. Lahore Frame Collective (`lahore-frame-collective` • `REV_SHARE 70/30`)
| Name | Email | Password | Channel Role | Titles |
|---|---|---|---|---|
| Zoya Malik | `owner@lahoreframe.pk` | `Password123!` | `OWNER` | *HER CHILD*, *THE ENDLESS FIELDS* |
| Tariq Mahmood | `manager@lahoreframe.pk` | `Password123!` | `MANAGER` | Metadata, breakpoints, submissions |
| Hina Raza | `uploader@lahoreframe.pk` | `Password123!` | `UPLOADER` | Draft uploads & cast nominations |

#### 6. Karachi New Wave (`karachi-new-wave` • `REV_SHARE 70/30`)
| Name | Email | Password | Channel Role | Titles |
|---|---|---|---|---|
| Fawad Shah | `owner@karachinewwave.pk` | `Password123!` | `OWNER` | *UNWELCOME* |
| Sana Mirza | `manager@karachinewwave.pk` | `Password123!` | `MANAGER` | Metadata, breakpoints, submissions |
| Kamran Ali | `uploader@karachinewwave.pk` | `Password123!` | `UPLOADER` | Draft uploads & cast nominations |

### Advertisers (Advertiser Portal — `/advertiser`, 1 Strym Credit = Rs 100)
| Brand / Name | Email | Password | Notes |
|---|---|---|---|
| Jazz Digital Pakistan | `ads@jazz.pk` | `Password123!` | Active Smart Platform Pre-Roll (`22 Cr`), Mid-Roll (`14 Cr`), L-Band (`13 Cr`), Post-Roll (`6 Cr`) |
| Tapal Tea (Pvt.) Ltd. | `ads@tapal.pk` | `Password123!` | Active *Parizaad* Series Pre-Roll (`28 Cr`), Mid-Roll #1 (`18 Cr`), L-Band (`10 Cr`) |
| Shan Foods (Pvt.) Ltd. | `ads@shanfoods.pk` | `Password123!` | Active Drama Category Mid-Roll #1 (`21 Cr`), Platform Pre-Roll (`18 Cr`), Mid-Roll (`11 Cr`), Post-Roll (`8 Cr`) |

---

## 3. Local Infrastructure Credentials (`docker-compose.yml`)

| Service | Host / Port | Username | Password | Details |
|---|---|---|---|---|
| **PostgreSQL 16** | `localhost:5432` | `ott_user` | `ott_password` | Database: `pak_ott` |
| **Redis 7** | `localhost:6379` | *(none)* | *(none)* | URL: `redis://localhost:6379` |
| **MinIO (S3 API)** | `localhost:9000` | `minioadmin` | `minioadmin123` | Bucket: `ott-media` (public read for HLS & posters) |
| **MinIO Console UI** | http://localhost:9001 | `minioadmin` | `minioadmin123` | Web UI for inspecting uploaded MP4/HLS/poster files |
