import { AdInventoryTier, ViewerTier } from './enums.js';

export const PKR_PER_CREDIT = 100 as const;

export const TIER_AD_RULES = {
  [ViewerTier.FREE]: {
    compulsoryPreRoll: true,
    preRollSkipAfterSeconds: null,
    compulsoryPostRoll: true,
    postRollSkipAfterSeconds: 15,
    maxMidRolls: 3,
    midRollSkipAfterSeconds: null,
    allowLBand: true,
    lBandSkipAfterSeconds: null,
    sponsorBumperOnly: false,
  },
  [ViewerTier.GOLD]: {
    compulsoryPreRoll: true,
    preRollSkipAfterSeconds: null,
    compulsoryPostRoll: true,
    postRollSkipAfterSeconds: 15,
    maxMidRolls: 3,
    midRollSkipAfterSeconds: 30,
    allowLBand: true,
    lBandSkipAfterSeconds: null,
    sponsorBumperOnly: false,
  },
  [ViewerTier.PLATINUM]: {
    compulsoryPreRoll: true,
    preRollSkipAfterSeconds: 30,
    compulsoryPostRoll: false,
    postRollSkipAfterSeconds: null,
    maxMidRolls: 0,
    midRollSkipAfterSeconds: null,
    allowLBand: true,
    lBandSkipAfterSeconds: null,
    sponsorBumperOnly: false,
  },
} as const;

export const DEFAULT_INVENTORY_TIER_MIN_CPM_CREDITS: Record<AdInventoryTier, number> = {
  [AdInventoryTier.TIER_A]: 15,
  [AdInventoryTier.TIER_AB]: 12,
  [AdInventoryTier.TIER_B]: 8,
  [AdInventoryTier.TIER_C]: 5,
};

export const AD_DURATION_LIMITS_SECONDS = {
  PRE_ROLL_MAX: 120,
  POST_ROLL_MAX: 120,
  MID_ROLL_MAX: 60,
  L_BAND_MIN: 10,
  L_BAND_MAX: 15,
} as const;

export const CURRENCY = 'PKR' as const;
