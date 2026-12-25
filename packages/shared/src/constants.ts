import { ViewerTier } from './enums.js';

export const TIER_AD_RULES = {
  [ViewerTier.FREE]: {
    compulsoryPreRoll: true,
    compulsoryPostRoll: true,
    maxMidRolls: 5,
    allowLBand: true,
    sponsorBumperOnly: false,
  },
  [ViewerTier.GOLD]: {
    compulsoryPreRoll: true,
    compulsoryPostRoll: true,
    maxMidRolls: 2,
    allowLBand: true,
    sponsorBumperOnly: false,
  },
  [ViewerTier.PLATINUM]: {
    compulsoryPreRoll: false,
    compulsoryPostRoll: false,
    maxMidRolls: 0,
    allowLBand: false,
    sponsorBumperOnly: true,
  },
} as const;

export const AD_DURATION_LIMITS_SECONDS = {
  PRE_ROLL_MAX: 120,
  POST_ROLL_MAX: 120,
  MID_ROLL_MAX: 60,
  L_BAND_MIN: 10,
  L_BAND_MAX: 15,
} as const;

export const CURRENCY = 'PKR' as const;
