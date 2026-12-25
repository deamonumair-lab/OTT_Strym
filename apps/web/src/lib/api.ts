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
  episodeNumber?: number | null;
  isSponsored?: boolean;
  sponsoredByName?: string | null;
  sponsoredCredits?: number;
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
  timestampSeconds: number | null;
  source: 'LOCAL_BID' | 'VAST_FALLBACK' | 'SPONSOR_BUMPER';
  bidId?: string;
  creativeId?: string;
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
  ads: {
    preRoll: ResolvedAdBreak | null;
    midRolls: ResolvedAdBreak[];
    lBands: ResolvedAdBreak[];
    postRoll: ResolvedAdBreak | null;
  };
}

const TOKEN_STORAGE_KEY = 'pak_ott_access_token';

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

  const mergedHeaders: Record<string, string> = {
    ...(rest.body && !(rest.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(headers as Record<string, string>),
  };

  if (authToken) {
    mergedHeaders.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'include',
    cache: 'no-store',
  });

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
