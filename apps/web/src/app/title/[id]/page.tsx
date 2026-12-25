'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2, Play } from 'lucide-react';
import { VideoRatingBar } from '@/components/video-rating-bar';
import { apiFetch, formatDuration, SeriesDetailData, VideoCardData } from '@/lib/api';
import { DEMO_ART, getDemoStill } from '@/lib/demo-art';

export default function TitleDetailPage() {
  const params = useParams<{ id: string }>();
  const [video, setVideo] = useState<VideoCardData | null>(null);
  const [series, setSeries] = useState<SeriesDetailData | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    setLoading(true);
    apiFetch<VideoCardData>(`/catalog/videos/${params.id}`)
      .then(async (v) => {
        setVideo(v);
        if (v.season?.series?.slug) {
          try {
            const s = await apiFetch<SeriesDetailData>(`/catalog/series/${v.season.series.slug}`);
            setSeries(s);
            setSelectedSeason(v.season.seasonNumber || 1);
          } catch {
            // ignore
          }
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="m-8 h-80 animate-pulse rounded-xl bg-[#18181b]" />;
  if (error || !video) {
    return (
      <div className="m-8 rounded-xl border border-[#e50914]/40 bg-[#e50914]/10 p-6 text-sm text-red-200">
        {error || 'Title not found.'}
      </div>
    );
  }

  const activeSeason = series?.seasons.find((s) => s.seasonNumber === selectedSeason);

  return (
    <div className="pb-16">
      {/* Editorial Hero (Figma 3:15) */}
      <section className="relative h-[400px] w-full overflow-hidden border-b border-[#2e2e32] bg-[#050607]">
        <img
          src={getDemoStill(video, 0) || DEMO_ART.heroBillboard}
          alt={video.title}
          className="h-full w-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/85 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f0f] via-transparent to-transparent" />

        <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-10">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#a1a1aa]">
              {video.lane === 'YOUNG_TALENT' ? (
                <span className="text-[#14b8a6]">YOUNG TALENT</span>
              ) : (
                <span className="text-[#e50914]">STRYM ORIGINAL</span>
              )}{' '}
              • {video.type.replace('_', ' ')} • {video.releaseYear || 2025}
            </p>

            <h1 className="font-display text-3xl font-extrabold text-[#f9fafb] sm:text-5xl">
              {video.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
              {video.categories?.map(({ category }) => (
                <Link
                  key={category.id}
                  href={`/browse?categoryId=${category.id}`}
                  className="rounded bg-[#27272a] px-2.5 py-0.5 text-[11px] font-medium text-[#f9fafb] hover:bg-[#3f3f46]"
                >
                  {category.name}
                </Link>
              ))}
              <span className="rounded border border-[#2e2e32] px-1.5 py-0.5 text-[11px]">
                {video.maturityRating}
              </span>
              <span>{formatDuration(video.durationSeconds)}</span>
              <span>• {video.language}</span>
            </div>

            <p className="text-sm leading-relaxed text-[#a1a1aa]">{video.synopsis}</p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/watch/${video.slug}`}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#f6121d]"
              >
                <Play className="h-4 w-4 fill-current" />
                Play Now
              </Link>
              <VideoRatingBar videoIdOrSlug={video.slug} />
              {video.tags?.map(({ tag }) => (
                <Link
                  key={tag.id}
                  href={`/browse?tagId=${tag.id}`}
                  className="rounded-full border border-[#2e2e32] bg-[#18181b] px-3 py-1 text-xs text-[#a1a1aa] hover:text-white"
                >
                  #{tag.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-10 px-6 pt-8 sm:px-10">
        {/* Verified Cast & Crew */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#f9fafb]">Verified Cast &amp; Crew</h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#22c55e]">
              VERIFIED PROFILES
            </span>
          </div>

          {video.talentCredits && video.talentCredits.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {video.talentCredits.map((credit) => (
                <Link
                  key={`${credit.talent.id}-${credit.roleType}`}
                  href={`/talent/${credit.talent.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-[#2e2e32] bg-[#18181b] p-3.5 transition hover:border-[#e50914]/60"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#27272a] font-display text-xs font-bold text-[#f9fafb]">
                    {credit.talent.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="truncate text-sm font-semibold text-[#f9fafb]">
                        {credit.talent.name}
                      </p>
                      {credit.talent.status === 'VERIFIED' && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
                      )}
                    </div>
                    <p className="truncate text-xs text-[#a1a1aa]">
                      {credit.roleType}
                      {credit.characterName ? ` • ${credit.characterName}` : ''}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#a1a1aa]">No verified cast or crew linked yet.</p>
          )}
        </section>

        {/* Episodes List (Figma 5:559) */}
        {series && series.seasons.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                Episodes{' '}
                <span className="font-mono text-xs font-normal text-[#a1a1aa]">
                  SEASON {selectedSeason} • {activeSeason?.episodes.length || 0} EPISODES
                </span>
              </h2>
              <select
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(Number(e.target.value))}
                className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs font-semibold text-[#f9fafb]"
              >
                {series.seasons.map((s) => (
                  <option key={s.id} value={s.seasonNumber}>
                    Season {s.seasonNumber}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              {activeSeason?.episodes.map((ep, idx) => (
                <Link
                  key={ep.id}
                  href={`/watch/${ep.slug}`}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-3 transition hover:border-[#e50914]/50"
                >
                  <div className="flex items-center gap-4">
                    <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md bg-[#0f0f0f]">
                      <img
                        src={getDemoStill(ep, idx)}
                        alt={ep.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#f9fafb] group-hover:text-[#e50914]">
                        {ep.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-[#a1a1aa]">{ep.synopsis}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs text-[#a1a1aa]">
                      {formatDuration(ep.durationSeconds)}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e50914] text-white">
                      <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
