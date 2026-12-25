import Link from 'next/link';
import { CheckCircle2, Play, Sparkles } from 'lucide-react';
import { formatDuration, VideoCardData } from '@/lib/api';
import { getDemoPoster, getDemoStill } from '@/lib/demo-art';

export function VideoCard({
  video,
  index = 0,
  progressPercent,
}: {
  video: VideoCardData;
  index?: number;
  progressPercent?: number;
}) {
  const stillUrl = getDemoStill(video, index);
  const isYoungTalent = video.lane === 'YOUNG_TALENT';
  const director = video.talentCredits?.find((c) => c.roleType === 'DIRECTOR')?.talent;
  const primaryCategory = video.categories?.[0]?.category.name;

  return (
    <div className="group flex flex-col">
      <Link
        href={`/watch/${video.slug}`}
        className="relative block aspect-video overflow-hidden rounded-lg border border-[#2e2e32] bg-[#18181b]"
      >
        <img
          src={stillUrl}
          alt={video.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

        {/* Badges: Sponsored ✓ (amber check-marked) and/or Young Talent (teal) */}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
          {video.isSponsored && (
            <span
              title={video.sponsoredByName ? `Sponsored by ${video.sponsoredByName}` : 'Sponsored'}
              className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/60 bg-[#0f0f0f]/90 px-2.5 py-0.5 text-[10px] font-bold text-[#f59e0b] backdrop-blur"
            >
              <CheckCircle2 className="h-3 w-3 text-[#22c55e]" />
              Sponsored
            </span>
          )}
          {isYoungTalent && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#14b8a6]/50 bg-[#0f0f0f]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#14b8a6] backdrop-blur">
              <Sparkles className="h-2.5 w-2.5" />
              Young Talent
            </span>
          )}
        </div>

        {/* Duration pill */}
        <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#f9fafb]">
          {formatDuration(video.durationSeconds)}
        </span>

        {/* Hover play mark */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {/* Continue Watching red progress bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
            <div
              className="h-full bg-[#e50914]"
              style={{ width: `${Math.min(100, Math.max(8, progressPercent))}%` }}
            />
          </div>
        )}
      </Link>

      <div className="mt-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={`/title/${video.slug}`}
            className="block truncate text-sm font-semibold text-[#f9fafb] transition hover:text-[#e50914]"
          >
            {video.title}
          </Link>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#a1a1aa]">
            {isYoungTalent && director ? (
              <Link
                href={`/talent/${director.slug}`}
                className="inline-flex items-center gap-1 truncate text-[#14b8a6] hover:underline"
              >
                {director.name}
                {director.status === 'VERIFIED' && (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-[#22c55e]" />
                )}
              </Link>
            ) : (
              <span className="truncate">
                {video.releaseYear || 2025} • {video.language}
              </span>
            )}
          </div>
        </div>

        {primaryCategory && (
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isYoungTalent
                ? 'bg-[#14b8a6]/15 text-[#14b8a6]'
                : 'bg-[#27272a] text-[#a1a1aa]'
            }`}
          >
            {primaryCategory}
          </span>
        )}
      </div>
    </div>
  );
}

export function PosterCard({ video, index = 0 }: { video: VideoCardData; index?: number }) {
  const posterUrl = getDemoPoster(video, index);
  const primaryCategory = video.categories?.[0]?.category.name;

  return (
    <div className="group flex flex-col">
      <Link
        href={`/watch/${video.slug}`}
        className="relative block aspect-[2/3] overflow-hidden rounded-lg border border-[#2e2e32] bg-[#18181b]"
      >
        <img
          src={posterUrl}
          alt={video.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />
        {video.isSponsored && (
          <span
            title={video.sponsoredByName ? `Sponsored by ${video.sponsoredByName}` : 'Sponsored'}
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/60 bg-[#0f0f0f]/90 px-2.5 py-0.5 text-[10px] font-bold text-[#f59e0b] backdrop-blur"
          >
            <CheckCircle2 className="h-3 w-3 text-[#22c55e]" />
            Sponsored
          </span>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>
        <span className="absolute bottom-2.5 left-2.5 rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f9fafb]">
          {video.type.replace('_', ' ')}
        </span>
      </Link>

      <div className="mt-2">
        <Link
          href={`/title/${video.slug}`}
          className="block truncate text-sm font-semibold text-[#f9fafb] hover:text-[#e50914]"
        >
          {video.title}
        </Link>
        <p className="mt-0.5 truncate text-xs text-[#a1a1aa]">
          {primaryCategory || video.language} • {video.releaseYear || 2025}
        </p>
      </div>
    </div>
  );
}
