'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Maximize2, Play } from 'lucide-react';
import { HybridAdPlayer } from '@/components/hybrid-ad-player';
import { VideoRatingBar } from '@/components/video-rating-bar';
import { useAuth } from '@/context/auth-context';
import { apiFetch, formatDuration, PlaybackManifestResponse, VideoCardData } from '@/lib/api';
import { DEMO_ART, getDemoStill } from '@/lib/demo-art';

export default function WatchPage() {
  const params = useParams<{ videoId: string }>();
  const { user } = useAuth();
  const [manifest, setManifest] = useState<PlaybackManifestResponse | null>(null);
  const [video, setVideo] = useState<VideoCardData | null>(null);
  const [upNext, setUpNext] = useState<VideoCardData[]>([]);
  const [theaterMode, setTheaterMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!params.videoId) return;
    setLoading(true);
    setError(null);
    try {
      const [m, v, searchRes] = await Promise.all([
        apiFetch<PlaybackManifestResponse>(`/playback/${params.videoId}/manifest`),
        apiFetch<VideoCardData>(`/catalog/videos/${params.videoId}`),
        apiFetch<{ items: VideoCardData[] }>('/catalog/search'),
      ]);
      setManifest(m);
      setVideo(v);
      setUpNext(searchRes.items.filter((item) => item.id !== v.id).slice(0, 6));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [params.videoId]);

  useEffect(() => {
    void loadData();
  }, [loadData, user?.id, user?.viewerTier]);

  return (
    <div className={`mx-auto px-6 py-6 sm:px-8 ${theaterMode ? 'max-w-none' : 'max-w-6xl'}`}>
      {/* Top Watch Bar (Figma 2:41) */}
      <div className="mb-3 flex items-center justify-between">
        <Link
          href={video ? `/title/${video.slug}` : '/'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {video?.season?.series?.title || 'Catalog'}
        </Link>

        <button
          type="button"
          onClick={() => setTheaterMode((v) => !v)}
          className="hidden items-center gap-1.5 rounded-md border border-[#2e2e32] bg-[#18181b] px-2.5 py-1 text-xs font-medium text-[#a1a1aa] hover:text-white lg:inline-flex"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {theaterMode ? 'Default mode' : 'Theater mode'}
        </button>
      </div>

      {/* Full-Width Cinema Player (supports full 16:9 L-Band Squeeze-Back) */}
      {loading ? (
        <div className="aspect-video w-full animate-pulse rounded-xl bg-[#18181b]" />
      ) : error || !manifest ? (
        <div className="rounded-xl border border-[#e50914]/40 bg-[#e50914]/10 p-6 text-sm text-red-200">
          {error || 'Unable to load playback manifest.'}
        </div>
      ) : (
        <HybridAdPlayer manifest={manifest} onReloadManifest={() => void loadData()} />
      )}

      {/* Below Player: Metadata (8 cols) + Up Next Sidebar (4 cols) (Figma 2:41 / 2:47) */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {video && (
            <section className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#a1a1aa]">
                  {video.season?.series?.title || video.type.replace('_', ' ')} •{' '}
                  {video.releaseYear || 2025} • {video.language}
                </p>
                <h1 className="mt-1 font-display text-2xl font-extrabold text-[#f9fafb]">
                  {video.title}
                </h1>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <img
                    src={DEMO_ART.channelAvatar}
                    alt={video.channel?.name || 'Channel'}
                    className="h-8 w-8 rounded-full border border-[#2e2e32] object-cover"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#f9fafb]">
                      {video.channel?.name || 'Strym Originals'}
                    </p>
                    <p className="text-[11px] text-[#a1a1aa]">
                      {formatDuration(video.durationSeconds)} • {video.maturityRating}
                    </p>
                  </div>
                </div>

                <VideoRatingBar videoIdOrSlug={video.slug} />
              </div>

              <p className="text-sm leading-relaxed text-[#a1a1aa]">{video.synopsis}</p>

              {video.talentCredits && video.talentCredits.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#a1a1aa]">Verified cast:</span>
                  {video.talentCredits.map((credit) => (
                    <Link
                      key={`${credit.talent.id}-${credit.roleType}`}
                      href={`/talent/${credit.talent.slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1 text-xs font-medium text-[#f9fafb] hover:border-[#e50914]"
                    >
                      {credit.talent.name}
                      {credit.talent.status === 'VERIFIED' && (
                        <CheckCircle2 className="h-3 w-3 text-[#22c55e]" />
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Up Next Episode Queue */}
        <aside className="lg:col-span-4">
          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#f9fafb]">Up next</h2>
              <span className="font-mono text-[10px] text-[#a1a1aa]">{upNext.length} titles</span>
            </div>

            <div className="space-y-2.5">
              {upNext.map((item, idx) => (
                <Link
                  key={item.id}
                  href={`/watch/${item.slug}`}
                  className="group flex gap-3 rounded-lg p-1.5 transition hover:bg-[#27272a]"
                >
                  <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-md bg-[#0f0f0f]">
                    <img
                      src={getDemoStill(item, idx + 1)}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[9px] text-white">
                      {formatDuration(item.durationSeconds)}
                    </span>
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                      <Play className="h-3.5 w-3.5 fill-current text-[#e50914]" />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs font-semibold text-[#f9fafb] group-hover:text-[#e50914]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#a1a1aa]">
                      {item.channel?.name || item.language}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
