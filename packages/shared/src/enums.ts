export enum UserRole {
  VIEWER = 'VIEWER',
  CHANNEL_USER = 'CHANNEL_USER',
  ADVERTISER = 'ADVERTISER',
  ADMIN = 'ADMIN',
}

export enum ViewerTier {
  FREE = 'FREE',
  GOLD = 'GOLD',
  PLATINUM = 'PLATINUM',
}

export enum ChannelRole {
  OWNER = 'OWNER',
  MANAGER = 'MANAGER',
  UPLOADER = 'UPLOADER',
}

export enum ContentLane {
  PREMIUM_CATALOG = 'PREMIUM_CATALOG',
  YOUNG_TALENT = 'YOUNG_TALENT',
}

export enum VideoType {
  MOVIE = 'MOVIE',
  EPISODE = 'EPISODE',
  SHORT_FILM = 'SHORT_FILM',
}

export enum VideoStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  PUBLISHED = 'PUBLISHED',
  REJECTED = 'REJECTED',
  ARCHIVED = 'ARCHIVED',
}

export enum TranscodeStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  READY = 'READY',
  FAILED = 'FAILED',
}

export enum TalentRoleType {
  ACTOR = 'ACTOR',
  DIRECTOR = 'DIRECTOR',
  WRITER = 'WRITER',
  PRODUCER = 'PRODUCER',
}

export enum VerificationStatus {
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum AdType {
  PRE_ROLL = 'PRE_ROLL',
  MID_ROLL = 'MID_ROLL',
  POST_ROLL = 'POST_ROLL',
  L_BAND_STATIC = 'L_BAND_STATIC',
}

export enum BreakpointMode {
  AUTO = 'AUTO',
  CUSTOM = 'CUSTOM',
}

export enum AdCreativeFormat {
  VIDEO = 'VIDEO',
  L_BAND_BANNER = 'L_BAND_BANNER',
}

export enum BidStatus {
  ACTIVE = 'ACTIVE',
  WON = 'WON',
  OUTBID = 'OUTBID',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export enum AdEventType {
  IMPRESSION = 'IMPRESSION',
  COMPLETE = 'COMPLETE',
  SKIP = 'SKIP',
  CLICK = 'CLICK',
}
