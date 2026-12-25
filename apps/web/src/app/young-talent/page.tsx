'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, Play } from 'lucide-react';
import { VideoCard } from '@/components/video-card';
import { apiFetch, VideoCardData } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

export default function YoungTalentPage() {
  const [shortFilms, setShortFilms] = useState<VideoCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ shortFilms: VideoCardData[] }>('/catalog/young-talent')
      .then((res) => setShortFilms(res.shortFilms))
      .catch(() => setShortFilms([]))
      .finally(() => setLoading(false));
  }, []);

  const spotlight = shortFilms[0];
  const spotlightDirector = spotlight?.talentCredits?.find((c) => c.roleType === 'DIRECTOR')?.talent;

  return (
    <div className="space-y-10 px-6 py-8 sm:px-8">
      {/* Festival Spotlight Hero (Figma 3:9) */}
      <section className="relative overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
        <div className="relative h-72 w-full sm:h-80">
          <img
            src={DEMO_ART.shortFilmStill}
            alt={spotlight?.title || 'Young Talent Spotlight'}
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/80 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center p-6 sm:p-10">
            <div className="max-w-xl space-y-3">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#14b8a6]">
                YOUNG TALENT • CURATED SHORT FILMS
              </p>
              <h1 className="font-display text-3xl font-extrabold text-[#f9fafb] sm:text-4xl">
                {spotlight?.title || 'Emerging Pakistani Filmmakers'}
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
                  'Every short film in the Strym Young Talent lane is reviewed and approved by our editorial team before going live.'}
              </p>
              {spotlight && (
                <div className="pt-1">
                  <Link
                    href={`/watch/${spotlight.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Watch Short
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#f9fafb]">Explore short films</h2>
          <span className="text-xs text-[#a1a1aa]">
            Showing {shortFilms.length} curated film{shortFilms.length !== 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-video animate-pulse rounded-lg bg-[#18181b]" />
            ))}
          </div>
        ) : shortFilms.length === 0 ? (
          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-10 text-center text-sm text-[#a1a1aa]">
            No approved short films yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {shortFilms.map((film, idx) => (
              <VideoCard key={film.id} video={film} index={idx} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
