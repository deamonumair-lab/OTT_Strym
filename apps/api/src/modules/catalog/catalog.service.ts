import { Injectable, NotFoundException } from '@nestjs/common';
import { ContentLane, Prisma, RatingType, VideoStatus, VideoType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';

const VIDEO_CARD_INCLUDE = {
  channel: { select: { id: true, name: true, slug: true, isVerified: true } },
  season: {
    select: {
      id: true,
      seasonNumber: true,
      series: { select: { id: true, title: true, slug: true } },
    },
  },
  categories: { include: { category: { select: { id: true, name: true, slug: true } } } },
  tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
  talentCredits: {
    orderBy: { billingOrder: 'asc' as const },
    include: {
      talent: { select: { id: true, name: true, slug: true, roleType: true, status: true, avatarUrl: true } },
    },
  },
};

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Security: NEVER leak raw S3/MinIO hlsManifestUrl, hlsPrefix, or sourceKey in public catalog APIs.
   * Playable streams are issued exclusively via short-lived HMAC-signed URLs from /api/playback/:id/manifest.
   */
  private sanitizeVideo<
    T extends {
      hlsManifestUrl?: string | null;
      hlsPrefix?: string | null;
      sourceKey?: string | null;
    },
  >(video: T) {
    const { hlsManifestUrl, hlsPrefix: _hlsPrefix, sourceKey: _sourceKey, ...safe } = video;
    return {
      ...safe,
      hlsManifestUrl: null,
      hasPlayableStream: Boolean(hlsManifestUrl),
    };
  }

  async getCuratedTaxonomy() {
    const [categories, tags] = await Promise.all([
      this.prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.tag.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { categories, tags };
  }

  async getPremiumCatalog() {
    const [movies, series, featuredEpisodes] = await Promise.all([
      this.prisma.video.findMany({
        where: {
          lane: ContentLane.PREMIUM_CATALOG,
          type: VideoType.MOVIE,
          status: VideoStatus.PUBLISHED,
        },
        include: VIDEO_CARD_INCLUDE,
        orderBy: { publishedAt: 'desc' },
      }),
      this.prisma.series.findMany({
        where: {
          lane: ContentLane.PREMIUM_CATALOG,
          status: VideoStatus.PUBLISHED,
        },
        include: {
          channel: { select: { id: true, name: true, slug: true } },
          categories: { include: { category: true } },
          tags: { include: { tag: true } },
          seasons: {
            orderBy: { seasonNumber: 'asc' },
            include: {
              episodes: {
                where: { status: VideoStatus.PUBLISHED },
                orderBy: { episodeNumber: 'asc' },
                include: VIDEO_CARD_INCLUDE,
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.video.findMany({
        where: {
          lane: ContentLane.PREMIUM_CATALOG,
          type: VideoType.EPISODE,
          status: VideoStatus.PUBLISHED,
        },
        include: VIDEO_CARD_INCLUDE,
        orderBy: { publishedAt: 'desc' },
        take: 12,
      }),
    ]);

    return {
      lane: ContentLane.PREMIUM_CATALOG,
      movies: movies.map((m) => this.sanitizeVideo(m)),
      series: series.map((s) => ({
        ...s,
        seasons: s.seasons.map((sn) => ({
          ...sn,
          episodes: sn.episodes.map((ep) => this.sanitizeVideo(ep)),
        })),
      })),
      featuredEpisodes: featuredEpisodes.map((ep) => this.sanitizeVideo(ep)),
    };
  }

  async getYoungTalentCatalog() {
    const shortFilms = await this.prisma.video.findMany({
      where: {
        lane: ContentLane.YOUNG_TALENT,
        type: VideoType.SHORT_FILM,
        status: VideoStatus.PUBLISHED,
      },
      include: VIDEO_CARD_INCLUDE,
      orderBy: { publishedAt: 'desc' },
    });

    return {
      lane: ContentLane.YOUNG_TALENT,
      shortFilms: shortFilms.map((sf) => this.sanitizeVideo(sf)),
    };
  }

  async searchCatalog(params: {
    q?: string;
    lane?: ContentLane;
    type?: VideoType;
    categoryId?: string;
    tagId?: string;
    talentId?: string;
  }) {
    const where: Prisma.VideoWhereInput = {
      status: VideoStatus.PUBLISHED,
      ...(params.lane ? { lane: params.lane } : {}),
      ...(params.type ? { type: params.type } : {}),
      ...(params.q
        ? {
            OR: [
              { title: { contains: params.q, mode: 'insensitive' } },
              { synopsis: { contains: params.q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(params.categoryId
        ? { categories: { some: { categoryId: params.categoryId } } }
        : {}),
      ...(params.tagId ? { tags: { some: { tagId: params.tagId } } } : {}),
      ...(params.talentId
        ? { talentCredits: { some: { talentId: params.talentId } } }
        : {}),
    };

    const items = await this.prisma.video.findMany({
      where,
      include: VIDEO_CARD_INCLUDE,
      orderBy: [{ viewCount: 'desc' }, { publishedAt: 'desc' }],
      take: 40,
    });

    return { total: items.length, items: items.map((v) => this.sanitizeVideo(v)) };
  }

  async getSeriesBySlug(slug: string) {
    const series = await this.prisma.series.findUnique({
      where: { slug },
      include: {
        channel: { select: { id: true, name: true, slug: true, isVerified: true } },
        categories: { include: { category: true } },
        tags: { include: { tag: true } },
        seasons: {
          orderBy: { seasonNumber: 'asc' },
          include: {
            episodes: {
              where: { status: VideoStatus.PUBLISHED },
              orderBy: { episodeNumber: 'asc' },
              include: VIDEO_CARD_INCLUDE,
            },
          },
        },
      },
    });
    if (!series) throw new NotFoundException('Series not found');
    return {
      ...series,
      seasons: series.seasons.map((sn) => ({
        ...sn,
        episodes: sn.episodes.map((ep) => this.sanitizeVideo(ep)),
      })),
    };
  }

  async getVideoDetail(idOrSlug: string) {
    const video = await this.prisma.video.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        ...VIDEO_CARD_INCLUDE,
        adBreakpoints: { orderBy: { timestampSeconds: 'asc' } },
        adSlots: {
          where: { isActive: true },
          orderBy: [{ adType: 'asc' }, { slotIndex: 'asc' }],
        },
      },
    });
    if (!video) throw new NotFoundException('Video not found');
    return this.sanitizeVideo(video);
  }

  async getVideoRatings(idOrSlug: string, userId?: string) {
    const video = await this.prisma.video.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: { id: true, title: true },
    });
    if (!video) throw new NotFoundException('Video not found');

    const ratings = await this.prisma.videoRating.findMany({
      where: { videoId: video.id },
      select: { userId: true, rating: true },
    });

    const doubleThumbsUp = ratings.filter((r) => r.rating === RatingType.DOUBLE_THUMBS_UP).length;
    const thumbsUp = ratings.filter((r) => r.rating === RatingType.THUMBS_UP).length;
    const thumbsDown = ratings.filter((r) => r.rating === RatingType.THUMBS_DOWN).length;
    const total = ratings.length;
    const approvalRate = total > 0 ? Math.round(((doubleThumbsUp + thumbsUp) / total) * 100) : 0;
    const myRating = userId ? (ratings.find((r) => r.userId === userId)?.rating ?? null) : null;

    return {
      videoId: video.id,
      counts: {
        THUMBS_DOWN: thumbsDown,
        THUMBS_UP: thumbsUp,
        DOUBLE_THUMBS_UP: doubleThumbsUp,
        total,
      },
      approvalRate,
      myRating,
    };
  }

  async rateVideo(idOrSlug: string, userId: string, rating: RatingType | null) {
    const video = await this.prisma.video.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: { id: true },
    });
    if (!video) throw new NotFoundException('Video not found');

    const existing = await this.prisma.videoRating.findUnique({
      where: { videoId_userId: { videoId: video.id, userId } },
    });

    if (rating === null || existing?.rating === rating) {
      if (existing) {
        await this.prisma.videoRating.delete({ where: { id: existing.id } });
      }
    } else {
      await this.prisma.videoRating.upsert({
        where: { videoId_userId: { videoId: video.id, userId } },
        update: { rating },
        create: { videoId: video.id, userId, rating },
      });
    }

    return this.getVideoRatings(video.id, userId);
  }
}
