'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight, Info, Play } from 'lucide-react';
import { ComingSoonSection } from '@/components/coming-soon-section';
import { PosterCard, VideoCard } from '@/components/video-card';
import { apiFetch, CategoryItem, SeriesDetailData, VideoCardData } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

interface PremiumResponse {
  lane: 'PREMIUM_CATALOG';
  movies: VideoCardData[];
  series: SeriesDetailData[];
  featuredEpisodes: VideoCardData[];
}

interface YoungTalentResponse {
  lane: 'YOUNG_TALENT';
  shortFilms: VideoCardData[];
}

export default function HomePage() {
  const [premium, setPremium] = useState<PremiumResponse | null>(null);
  const [youngTalent, setYoungTalent] = useState<YoungTalentResponse | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedChip, setSelectedChip] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<PremiumResponse>('/catalog/premium'),
      apiFetch<YoungTalentResponse>('/catalog/young-talent'),
      apiFetch<{ categories: CategoryItem[] }>('/catalog/taxonomy'),
    ])
      .then(([p, yt, tax]) => {
        setPremium(p);
        setYoungTalent(yt);
        setCategories(tax.categories);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const allPremiumVideos = [
    ...(premium?.featuredEpisodes ?? []),
    ...(premium?.movies ?? []),
  ];

  const filteredPremium =
    selectedChip === 'ALL'
      ? allPremiumVideos
      : allPremiumVideos.filter((v) =>
          v.categories?.some((c) => c.category.id === selectedChip),
        );

  const hero = premium?.featuredEpisodes[0] || premium?.movies[0] || null;

  return (
    <div className="pb-16">
      {/* Flagship Billboard Hero (Figma 3:2062) */}
      <section className="relative h-[440px] w-full overflow-hidden border-b border-[#2e2e32] bg-[#050607] sm:h-[480px]">
        <img
          src={DEMO_ART.heroBillboard}
          alt={hero?.title || 'Strym Flagship'}
          className="h-full w-full object-cover object-center opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f0f] via-transparent to-transparent" />

        <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-10">
          <div className="max-w-xl space-y-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a1a1aa]">
              <span className="text-[#e50914]">STRYM</span> • PREMIUM ORIGINAL •{' '}
              {hero?.releaseYear || 2025}
            </p>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#f9fafb] sm:text-5xl">
              {hero ? hero.title : 'Pakistani Cinema & Iconic Dramas'}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
              {hero?.categories?.map(({ category }) => (
                <span
                  key={category.id}
                  className="rounded bg-[#27272a]/90 px-2 py-0.5 text-[11px] font-medium text-[#f9fafb]"
                >
                  {category.name}
                </span>
              ))}
              <span className="rounded border border-[#2e2e32] px-1.5 py-0.5 text-[11px]">
                {hero?.maturityRating || 'PG-13'}
              </span>
              <span>{hero?.language || 'Urdu'}</span>
            </div>

            <p className="line-clamp-3 text-sm leading-relaxed text-[#a1a1aa] sm:text-[15px]">
              {hero?.synopsis ||
                'Stream timeless Pakistani dramas, contemporary Urdu & Punjabi cinema, and festival-selected short films.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {hero && (
                <>
                  <Link
                    href={`/watch/${hero.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#e50914]/25 transition hover:bg-[#f6121d]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Play Now
                  </Link>
                  <Link
                    href={`/title/${hero.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#2e2e32] bg-[#27272a]/90 px-5 py-2.5 text-sm font-semibold text-[#f9fafb] transition hover:bg-[#3f3f46]"
                  >
                    <Info className="h-4 w-4" />
                    More Info
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Scrollable Curated Filter Chip Row (Figma 3:2087) */}
      <div className="sticky top-16 z-20 flex items-center gap-2 overflow-x-auto border-b border-[#2e2e32] bg-[#0f0f0f]/95 px-6 py-3.5 backdrop-blur sm:px-8">
        <button
          type="button"
          onClick={() => setSelectedChip('ALL')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            selectedChip === 'ALL'
              ? 'bg-[#f9fafb] text-[#0f0f0f]'
              : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            type="button"
            key={cat.id}
            onClick={() => setSelectedChip(cat.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedChip === cat.id
                ? 'bg-[#f9fafb] text-[#0f0f0f]'
                : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Main Shelves */}
      <div className="space-y-12 px-6 pt-8 sm:px-8">
        {error && (
          <div className="rounded-lg border border-[#e50914]/40 bg-[#e50914]/10 p-4 text-sm text-red-200">
            Unable to load catalog from API: {error}.
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-video animate-pulse rounded-lg bg-[#18181b]" />
            ))}
          </div>
        ) : (
          <>
            {/* Continue Watching (16:9 cards with crimson progress bar) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                  Continue Watching
                </h2>
                <Link
                  href="/browse?lane=PREMIUM_CATALOG"
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
                >
                  Explore catalog <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredPremium.slice(0, 4).map((video, idx) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    index={idx}
                    progressPercent={[35, 62, 18, 48][idx % 4]}
                  />
                ))}
              </div>
            </section>

            {/* Trending Dramas (16:9 Drama Stills — Figma 2:91) */}
            {premium && premium.featuredEpisodes.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                    Trending Dramas
                  </h2>
                  <Link
                    href="/browse?type=EPISODE"
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
                  >
                    View all <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {premium.featuredEpisodes.slice(0, 4).map((ep, idx) => (
                    <VideoCard key={ep.id} video={ep} index={idx + 1} />
                  ))}
                </div>
              </section>
            )}

            {/* Featured Movies (2:3 Vertical Posters — Figma 2:91) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
                    CINEMA
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                    Featured Movies
                  </h2>
                </div>
                <Link
                  href="/browse?type=MOVIE"
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
                >
                  View all <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                {(premium?.movies.length ? premium.movies : allPremiumVideos)
                  .slice(0, 4)
                  .map((video, idx) => (
                    <PosterCard key={video.id} video={video} index={idx} />
                  ))}
              </div>
            </section>

            {/* Short Videos Shelf (with Young Talent pill on emerging-filmmaker shorts) */}
            <section className="space-y-4 border-t border-[#2e2e32] pt-8">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
                    CURATED SHORTS • YOUNG TALENT &amp; ACCLAIMED DIRECTORS
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                    Short Videos
                  </h2>
                </div>
                <Link
                  href="/short-videos"
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#14b8a6] hover:underline"
                >
                  Explore Short Videos <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {youngTalent && youngTalent.shortFilms.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {youngTalent.shortFilms.map((film, idx) => (
                    <VideoCard key={film.id} video={film} index={idx} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#a1a1aa]">No approved short films yet.</p>
              )}
            </section>
            {/* Coming Soon Section with Reminder Modal */}
            <ComingSoonSection filterType="ALL" heading="Coming Soon on Strym" />
          </>
        )}
      </div>
    </div>
  );
}
