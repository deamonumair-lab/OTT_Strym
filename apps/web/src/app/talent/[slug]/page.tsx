'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { VideoCard } from '@/components/video-card';
import { apiFetch, TalentSummary, VideoCardData } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

interface FilmographyResponse extends TalentSummary {
  filmography: Array<{
    roleType: string;
    characterName?: string | null;
    video: VideoCardData;
  }>;
}

export default function TalentFilmographyPage() {
  const params = useParams<{ slug: string }>();
  const [talent, setTalent] = useState<FilmographyResponse | null>(null);
  const [filterType, setFilterType] = useState<'ALL' | 'EPISODE' | 'MOVIE' | 'SHORT_FILM'>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params.slug) return;
    apiFetch<FilmographyResponse>(`/talent/${params.slug}`)
      .then(setTalent)
      .catch(() => setTalent(null))
      .finally(() => setLoading(false));
  }, [params.slug]);

  if (loading) return <div className="m-8 h-64 animate-pulse rounded-xl bg-[#18181b]" />;
  if (!talent) {
    return (
      <div className="m-8 rounded-xl border border-[#e50914]/40 bg-[#e50914]/10 p-6 text-sm text-red-200">
        Talent profile not found.
      </div>
    );
  }

  const filtered =
    filterType === 'ALL'
      ? talent.filmography
      : talent.filmography.filter((f) => f.video.type === filterType);

  return (
    <div className="space-y-8 px-6 py-8 sm:px-8">
      {/* Artist Header (Figma 3:21) */}
      <section className="flex flex-col justify-between gap-6 rounded-xl border border-[#2e2e32] bg-[#18181b] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-5">
          <img
            src={talent.avatarUrl || DEMO_ART.viewerAvatar}
            alt={talent.name}
            className="h-20 w-20 rounded-full border border-[#2e2e32] object-cover"
          />
          <div className="space-y-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#a1a1aa]">
              VERIFIED TALENT • {talent.roleType}
            </p>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-3xl font-extrabold text-[#f9fafb]">{talent.name}</h1>
              {talent.status === 'VERIFIED' && <CheckCircle2 className="h-5 w-5 text-[#22c55e]" />}
            </div>
            <p className="max-w-2xl text-sm text-[#a1a1aa]">
              {talent.bio || 'Verified Pakistani artist featured on Strym.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-5 py-3 text-center">
          <p className="font-display text-2xl font-extrabold text-[#f9fafb]">
            {String(talent.filmography.length).padStart(2, '0')}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">
            TOTAL CREDITS
          </p>
        </div>
      </section>

      {/* Filmography Tabs */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[#f9fafb]">Filmography</h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', 'All Credits'],
                ['EPISODE', 'Dramas'],
                ['MOVIE', 'Movies'],
                ['SHORT_FILM', 'Short Films'],
              ] as const
            ).map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => setFilterType(key)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  filterType === key
                    ? 'bg-[#f9fafb] text-[#0f0f0f]'
                    : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[#a1a1aa]">No titles in this category yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((entry, idx) => (
              <VideoCard
                key={`${entry.video.id}-${entry.roleType}`}
                video={entry.video}
                index={idx}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
