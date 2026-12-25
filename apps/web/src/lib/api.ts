export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: 'VIEWER' | 'CHANNEL_USER' | 'ADVERTISER' | 'ADMIN';
  viewerTier: 'FREE' | 'GOLD' | 'PLATINUM';
  channelMemberships?: Array<{
    role: 'OWNER' | 'MANAGER' | 'UPLOADER';
    channel: { id: string; name: string; slug: string; isVerified?: boolean };
  }>;
  advertiserProfile?: {
    id: string;
    companyName: string;
    wallet?: { balancePkr: number; escrowedPkr: number };
  } | null;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  lane?: 'PREMIUM_CATALOG' | 'YOUNG_TALENT' | null;
}

export interface TagItem {
  id: string;
  name: string;
  slug: string;
}

export interface TalentSummary {
  id: string;
  name: string;
  slug: string;
  roleType: 'ACTOR' | 'DIRECTOR' | 'WRITER' | 'PRODUCER';
  bio?: string | null;
  avatarUrl?: string | null;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
}

export interface VideoCardData {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  lane: 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
  type: 'MOVIE' | 'EPISODE' | 'SHORT_FILM';
  releaseYear?: number | null;
  language: string;
  maturityRating: string;
  posterUrl?: string | null;
  thumbnailUrl?: string | null;
  backdropUrl?: string | null;
  hlsManifestUrl?: string | null;
  durationSeconds: number;
  status: string;
  publishedAt?: string | null;
  viewCount?: number;
  episodeNumber?: number | null;
  isSponsored?: boolean;
  sponsoredByName?: string | null;
  sponsoredCredits?: number;
  sponsoredUntil?: string | null;
  channel?: { id: string; name: string; slug: string; isVerified?: boolean };
  season?: {
    id?: string;
    seasonNumber: number;
    series: { id: string; title: string; slug: string };
  } | null;
  categories?: Array<{ category: CategoryItem }>;
  tags?: Array<{ tag: TagItem }>;
  talentCredits?: Array<{
    roleType: string;
    characterName?: string | null;
    talent: TalentSummary;
  }>;
}

export interface SeriesDetailData {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  releaseYear?: number | null;
  language: string;
  maturityRating: string;
  channel?: { id: string; name: string; slug: string };
  categories?: Array<{ category: CategoryItem }>;
  tags?: Array<{ tag: TagItem }>;
  seasons: Array<{
    id: string;
    seasonNumber: number;
    title?: string | null;
    episodes: VideoCardData[];
  }>;
}

export interface ResolvedAdBreak {
  slotId: string | null;
  adType: 'PRE_ROLL' | 'MID_ROLL' | 'POST_ROLL' | 'L_BAND_STATIC';
  inventoryTier?: 'TIER_A' | 'TIER_AB' | 'TIER_B' | 'TIER_C';
  timestampSeconds: number | null;
  skipAfterSeconds?: number | null;
  source: 'CAMPAIGN_AUCTION' | 'LOCAL_BID' | 'VAST_FALLBACK' | 'SPONSOR_BUMPER';
  campaignId?: string;
  bidId?: string;
  creativeId?: string;
  advertiserName?: string;
  cpmCredits?: number;
  impressionToken?: string;
  title?: string;
  mediaUrl?: string;
  verticalBannerUrl?: string | null;
  clickThroughUrl?: string | null;
  durationSeconds?: number;
  vastTagUrl?: string;
}

export interface PlaybackManifestResponse {
  videoId: string;
  title: string;
  hlsManifestUrl: string;
  durationSeconds: number;
  viewerTier: 'FREE' | 'GOLD' | 'PLATINUM';
  dealType?: 'LICENSED' | 'REV_SHARE';
  watermark?: {
    code: string;
    sessionId: string;
  };
  ads: {
    preRoll: ResolvedAdBreak | null;
    midRolls: ResolvedAdBreak[];
    lBands: ResolvedAdBreak[];
    postRoll: ResolvedAdBreak | null;
  };
}

export type RatingTypeValue = 'THUMBS_DOWN' | 'THUMBS_UP' | 'DOUBLE_THUMBS_UP';

export interface VideoRatingSummary {
  videoId: string;
  counts: {
    THUMBS_DOWN: number;
    THUMBS_UP: number;
    DOUBLE_THUMBS_UP: number;
    total: number;
  };
  approvalRate: number;
  myRating: RatingTypeValue | null;
}

export interface AdCampaignItem {
  id: string;
  name: string;
  inventoryTier: 'TIER_A' | 'TIER_AB' | 'TIER_B' | 'TIER_C';
  scope: 'PLATFORM' | 'CATEGORY' | 'SERIES';
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  cpmCredits: number;
  cpmPkr: number;
  budgetCredits: number;
  budgetPkr: number;
  spentPkr: number;
  spentCredits: number;
  remainingPkr: number;
  remainingCredits: number;
  maxImpressions: number;
  deliveredImpressions: number;
  remainingImpressions: number;
  progressPercent: number;
  startsAt: string;
  endsAt?: string | null;
  createdAt: string;
  advertiser: { id: string; companyName: string };
  creative: {
    id: string;
    title: string;
    format: 'VIDEO' | 'L_BAND_BANNER';
    mediaUrl: string;
    durationSeconds: number;
  };
  targetCategory?: { id: string; name: string; slug: string } | null;
  targetSeries?: { id: string; title: string; slug: string } | null;
  auctionRank: number | null;
  totalCompetitors: number;
  isLeadingAuction: boolean;
  leadingCpmCredits: number | null;
  leadingCompanyName: string | null;
  metrics: {
    trackedImpressions: number;
    uniqueReach: number;
    completes: number;
    skips: number;
    clicks: number;
    vtrPercent: number;
  };
}

export interface WhatsHotItem {
  videoId: string;
  title: string;
  slug: string;
  type: 'MOVIE' | 'EPISODE' | 'SHORT_FILM';
  lane: 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
  posterUrl?: string | null;
  thumbnailUrl?: string | null;
  publishedAt?: string | null;
  viewCount: number;
  durationSeconds: number;
  dealType: 'LICENSED' | 'REV_SHARE';
  revenueSharePercent: number;
  isSponsored: boolean;
  sponsoredByName?: string | null;
  channel?: { id: string; name: string; slug: string };
  series?: { id: string; title: string; slug: string } | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  categories: Array<{ id: string; name: string; slug: string }>;
  ratings: {
    doubleThumbsUp: number;
    thumbsUp: number;
    thumbsDown: number;
    total: number;
    approvalRate: number;
    loveRate: number;
  };
  hotScore: number;
  activeCompetingCampaigns: number;
  topCpmCredits: number | null;
}

const TOKEN_STORAGE_KEY = 'pak_ott_access_token';

let inflightRefresh: Promise<string | null> | null = null;

async function refreshAccessTokenOnce(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { accessToken?: string };
        if (data.accessToken) {
          setStoredAccessToken(data.accessToken);
          return data.accessToken;
        }
        return null;
      } catch {
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
}

export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAccessToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const authToken = token !== undefined ? token : getStoredAccessToken();

  const buildHeaders = (bearer: string | null) => {
    const h: Record<string, string> = {
      ...(rest.body && !(rest.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(headers as Record<string, string>),
    };
    if (bearer) h.Authorization = `Bearer ${bearer}`;
    return h;
  };

  let res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: buildHeaders(authToken),
    credentials: 'include',
    cache: 'no-store',
  });

  // Automatically refresh an expired 15m JWT access token once on 401
  const canAutoRefresh =
    res.status === 401 &&
    token === undefined &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/dev-switch');

  if (canAutoRefresh) {
    const newToken = await refreshAccessTokenOnce();
    if (newToken) {
      res = await fetch(`${API_BASE_URL}${path}`, {
        ...rest,
        headers: buildHeaders(newToken),
        credentials: 'include',
        cache: 'no-store',
      });
    }
  }

  if (!res.ok) {
    let message = `API Error (${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) message = errBody.message.join(', ');
      else if (errBody.message) message = errBody.message;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs > 0 ? `${secs}s` : ''}`.trim();
  return `${secs}s`;
}
