export const DEMO_ART = {
  heroBillboard: '/images/demo/imgFlagshipBillboard-06b6ac17d941d2dc.png',
  stills: [
    '/images/demo/imgEpisodeStill-cde52f909b36bc20.png',
    '/images/demo/imgRaatKaGawahThumbnail-1252a84c2bec4c6a.png',
    '/images/demo/imgKinareKaSachThumbnail-b449661072f4bb00.png',
    '/images/demo/imgFlagshipBillboard-06b6ac17d941d2dc.png',
  ],
  posters: [
    '/images/demo/imgPortraitPoster-150c6c3046109f1f.png',
    '/images/demo/imgEpisodeStill-cde52f909b36bc20.png',
    '/images/demo/imgRaatKaGawahThumbnail-1252a84c2bec4c6a.png',
    '/images/demo/imgKinareKaSachThumbnail-b449661072f4bb00.png',
  ],
  shortFilmStill: '/images/demo/imgShortFilmStill-350b1258cdf12bde.png',
  sponsorChai: '/images/demo/imgMehrChaiProductPhotography-9674543d3bd9b457.png',
  channelAvatar: '/images/demo/imgIndusOriginalsChannelAvatar-1096a5b943362b1a.png',
  viewerAvatar: '/images/demo/imgViewerAvatar-47c697112cde5171.png',
} as const;

export function getDemoStill(video: {
  thumbnailUrl?: string | null;
  posterUrl?: string | null;
  lane?: string;
}, index = 0): string {
  if (video.thumbnailUrl) return video.thumbnailUrl;
  if (video.posterUrl) return video.posterUrl;
  if (video.lane === 'YOUNG_TALENT') return DEMO_ART.shortFilmStill;
  return DEMO_ART.stills[index % DEMO_ART.stills.length]!;
}

export function getDemoPoster(video: {
  posterUrl?: string | null;
  thumbnailUrl?: string | null;
}, index = 0): string {
  if (video.posterUrl) return video.posterUrl;
  if (video.thumbnailUrl) return video.thumbnailUrl;
  return DEMO_ART.posters[index % DEMO_ART.posters.length]!;
}
