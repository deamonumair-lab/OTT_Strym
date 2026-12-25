'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Sparkles } from 'lucide-react';
import { ComingSoonSection } from '@/components/coming-soon-section';
import { VideoCard } from '@/components/video-card';
import { apiFetch, VideoCardData } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

export default function ShortVideosPage() {
  const [shortVideos, setShortVideos] = useState<VideoCardData[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'YOUNG_TALENT' | 'ESTABLISHED'>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: VideoCardData[] }>('/catalog/search?type=SHORT_FILM')
      .then((res) => setShortVideos(res.items))
      .catch(() => setShortVideos([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = shortVideos.filter((v) => {
    if (filter === 'YOUNG_TALENT') return v.lane === 'YOUNG_TALENT';
    if (filter === 'ESTABLISHED') return v.lane === 'PREMIUM_CATALOG';
    return true;
  });

  const spotlight = filtered[0] || shortVideos[0];
  const spotlightDirector = spotlight?.talentCredits?.find((c) => c.roleType === 'DIRECTOR')?.talent;

  return (
    <div className="space-y-8 px-6 py-8 sm:px-8">
      {/* Spotlight Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
        <div className="relative h-72 w-full sm:h-80">
          <img
            src={DEMO_ART.shortFilmStill}
            alt={spotlight?.title || 'Short Videos'}
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/80 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center p-6 sm:p-10">
            <div className="max-w-xl space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#a1a1aa]">
                  SHORT VIDEOS
                </span>
                {spotlight?.lane === 'YOUNG_TALENT' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#14b8a6]/50 bg-[#14b8a6]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#14b8a6]">
                    <Sparkles className="h-3 w-3" />
                    Young Talent
                  </span>
                )}
              </div>

              <h1 className="font-display text-3xl font-extrabold text-[#f9fafb] sm:text-4xl">
                {spotlight?.title || 'Curated Pakistani Short Videos'}
              </h1>

              {spotlightDirector && (
                <Link
                  href={`/talent/${spotlightDirector.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f9fafb] hover:underline"
                >
                  Directed by {spotlightDirector.name}
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#22c55e]" />
                </Link>
              )}

              <p className="line-clamp-2 text-sm text-[#a1a1aa]">
                {spotlight?.synopsis ||
                  'Short films by both acclaimed directors and emerging Young Talent filmmakers across Pakistan.'}
              </p>

              {spotlight && (
                <div className="pt-1">
                  <Link
                    href={`/watch/${spotlight.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Watch Now
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'All Short Videos'],
              ['YOUNG_TALENT', 'Young Talent'],
              ['ESTABLISHED', 'Acclaimed Filmmakers'],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => setFilter(key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? key === 'YOUNG_TALENT'
                    ? 'bg-[#14b8a6] text-[#0f0f0f]'
                    : 'bg-[#f9fafb] text-[#0f0f0f]'
                  : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
              }`}
            >
              {key === 'YOUNG_TALENT' && <Sparkles className="h-3 w-3" />}
              {label}
            </button>
          ))}
        </div>

        <span className="text-xs text-[#a1a1aa]">
          {filtered.length} short video{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-lg bg-[#18181b]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-10 text-center text-sm text-[#a1a1aa]">
          No short videos in this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((film, idx) => (
            <VideoCard key={film.id} video={film} index={idx} />
          ))}
        </div>
      )}
      {/* Coming Soon — Short Videos (with Young Talent pill on emerging shorts) */}
      <ComingSoonSection filterType="SHORT_FILM" heading="Coming Soon — Short Videos" />
    </div>
  );
}
