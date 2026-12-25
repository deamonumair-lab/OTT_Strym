import { z } from 'zod';
import {
  AdCreativeFormat,
  AdEventType,
  AdInventoryTier,
  AdType,
  BreakpointMode,
  CampaignScope,
  ChannelRole,
  ContentLane,
  RatingType,
  TalentRoleType,
  UserRole,
  VideoType,
  ViewerTier,
} from './enums.js';

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  role: z.nativeEnum(UserRole).default(UserRole.VIEWER),
  viewerTier: z.nativeEnum(ViewerTier).default(ViewerTier.FREE),
  companyName: z.string().min(2).max(120).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const NominateTalentSchema = z.object({
  name: z.string().min(2).max(120),
  roleType: z.nativeEnum(TalentRoleType),
  bio: z.string().max(2000).optional(),
  avatarUrl: z.string().url().optional(),
});

export const CreateVideoDraftSchema = z.object({
  title: z.string().min(2).max(200),
  synopsis: z.string().min(10).max(4000),
  lane: z.nativeEnum(ContentLane),
  type: z.nativeEnum(VideoType),
  seasonId: z.string().optional(),
  episodeNumber: z.number().int().positive().optional(),
  releaseYear: z.number().int().min(1950).max(2100).optional(),
  language: z.string().min(2).max(50).default('Urdu'),
  maturityRating: z.string().min(1).max(20).default('PG-13'),
  categoryIds: z.array(z.string()).min(1),
  tagIds: z.array(z.string()).default([]),
  talentCredits: z
    .array(
      z.object({
        talentId: z.string(),
        roleType: z.nativeEnum(TalentRoleType),
        characterName: z.string().max(120).optional(),
        billingOrder: z.number().int().min(0).default(0),
      }),
    )
    .default([]),
});

export const UpdateBreakpointsSchema = z.object({
  mode: z.nativeEnum(BreakpointMode),
  breakpoints: z
    .array(
      z.object({
        timestampSeconds: z.number().int().positive(),
        adType: z.enum([AdType.MID_ROLL, AdType.L_BAND_STATIC]),
      }),
    )
    .default([]),
});

export const CreateAdCreativeSchema = z.object({
  title: z.string().min(2).max(150),
  format: z.nativeEnum(AdCreativeFormat),
  mediaUrl: z.string().url(),
  verticalBannerUrl: z.string().url().optional(),
  clickThroughUrl: z.string().url().optional(),
  durationSeconds: z.number().int().positive().max(120),
});

export const PlaceBidSchema = z.object({
  slotId: z.string(),
  creativeId: z.string(),
  bidAmountPkr: z.number().int().positive(),
  endsAt: z.string().datetime(),
});

export const AdEventSchema = z.object({
  videoId: z.string(),
  slotId: z.string().optional(),
  bidId: z.string().optional(),
  campaignId: z.string().optional(),
  creativeId: z.string().optional(),
  sessionId: z.string().min(8).max(128),
  eventType: z.nativeEnum(AdEventType),
});

export const CreateAdCampaignSchema = z.object({
  name: z.string().min(2).max(150),
  creativeId: z.string(),
  inventoryTier: z.nativeEnum(AdInventoryTier),
  scope: z.nativeEnum(CampaignScope).default(CampaignScope.PLATFORM),
  targetCategoryId: z.string().optional(),
  targetSeriesId: z.string().optional(),
  cpmCredits: z.number().int().positive(),
  budgetCredits: z.number().int().positive(),
  endsAt: z.string().datetime().optional(),
});

export const RateVideoSchema = z.object({
  rating: z.nativeEnum(RatingType),
});

export const AddChannelMemberSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(ChannelRole),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type NominateTalentInput = z.infer<typeof NominateTalentSchema>;
export type CreateVideoDraftInput = z.infer<typeof CreateVideoDraftSchema>;
export type UpdateBreakpointsInput = z.infer<typeof UpdateBreakpointsSchema>;
export type CreateAdCreativeInput = z.infer<typeof CreateAdCreativeSchema>;
export type PlaceBidInput = z.infer<typeof PlaceBidSchema>;
export type AdEventInput = z.infer<typeof AdEventSchema>;
export type AddChannelMemberInput = z.infer<typeof AddChannelMemberSchema>;

export interface ResolvedAdBreak {
  slotId: string | null;
  adType: AdType;
  inventoryTier?: AdInventoryTier;
  timestampSeconds: number | null;
  skipAfterSeconds: number | null;
  source: 'CAMPAIGN_AUCTION' | 'LOCAL_BID' | 'VAST_FALLBACK' | 'SPONSOR_BUMPER';
  campaignId?: string;
  bidId?: string;
  creativeId?: string;
  advertiserName?: string;
  cpmCredits?: number;
  title?: string;
  mediaUrl?: string;
  verticalBannerUrl?: string;
  clickThroughUrl?: string;
  durationSeconds?: number;
  vastTagUrl?: string;
}

export interface PlaybackManifest {
  videoId: string;
  title: string;
  hlsManifestUrl: string;
  durationSeconds: number;
  viewerTier: ViewerTier;
  ads: {
    preRoll: ResolvedAdBreak | null;
    midRolls: ResolvedAdBreak[];
    lBands: ResolvedAdBreak[];
    postRoll: ResolvedAdBreak | null;
  };
}
