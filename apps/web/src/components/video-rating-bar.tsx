'use client';

import { useCallback, useEffect, useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { apiFetch, RatingTypeValue, VideoRatingSummary } from '@/lib/api';

export function VideoRatingBar({
  videoIdOrSlug,
  compact = false,
}: {
  videoIdOrSlug: string;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [summary, setSummary] = useState<VideoRatingSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const loadRatings = useCallback(async () => {
    if (!videoIdOrSlug) return;
    try {
      const data = await apiFetch<VideoRatingSummary>(`/catalog/videos/${videoIdOrSlug}/ratings`);
      setSummary(data);
    } catch {
      // non-blocking
    }
  }, [videoIdOrSlug]);

  useEffect(() => {
    void loadRatings();
  }, [loadRatings, user?.id]);

  const handleRate = async (rating: RatingTypeValue) => {
    if (!user) {
      setHint('Sign in or pick a viewer tier in the Dev Role Switcher to rate this title.');
      window.setTimeout(() => setHint(null), 3500);
      return;
    }
    setSubmitting(true);
    setHint(null);
    try {
      const updated = await apiFetch<VideoRatingSummary>(
        `/catalog/videos/${videoIdOrSlug}/ratings`,
        {
          method: 'POST',
          body: JSON.stringify({ rating }),
        },
      );
      setSummary(updated);
    } catch (err) {
      setHint((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const myRating = summary?.myRating ?? null;
  const counts = summary?.counts ?? {
    THUMBS_DOWN: 0,
    THUMBS_UP: 0,
    DOUBLE_THUMBS_UP: 0,
    total: 0,
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Thumbs Down */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleRate('THUMBS_DOWN')}
          title="Not for me (Thumbs Down)"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            myRating === 'THUMBS_DOWN'
              ? 'border-[#ef4444] bg-[#ef4444]/20 text-[#fca5a5]'
              : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa] hover:border-[#52525b] hover:text-white'
          }`}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          {!compact && <span>Not for me</span>}
          <span className="font-mono text-[11px] opacity-80">{counts.THUMBS_DOWN}</span>
        </button>

        {/* Thumbs Up */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleRate('THUMBS_UP')}
          title="I like this (Thumbs Up)"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            myRating === 'THUMBS_UP'
              ? 'border-[#22c55e] bg-[#22c55e]/20 text-[#86efac]'
              : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa] hover:border-[#22c55e]/60 hover:text-white'
          }`}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          {!compact && <span>Like</span>}
          <span className="font-mono text-[11px] opacity-80">{counts.THUMBS_UP}</span>
        </button>

        {/* Double Thumbs Up */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleRate('DOUBLE_THUMBS_UP')}
          title="Love this! (Double Thumbs Up)"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            myRating === 'DOUBLE_THUMBS_UP'
              ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-[#fde68a]'
              : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa] hover:border-[#f59e0b]/60 hover:text-white'
          }`}
        >
          <span className="flex items-center">
            <ThumbsUp className="h-3.5 w-3.5" />
            <ThumbsUp className="-ml-1.5 h-3.5 w-3.5" />
          </span>
          {!compact && <span>Love this!</span>}
          <span className="font-mono text-[11px] opacity-80">{counts.DOUBLE_THUMBS_UP}</span>
        </button>

        {summary && counts.total > 0 && (
          <span className="rounded-full bg-[#22c55e]/15 px-2.5 py-1 text-[11px] font-bold text-[#22c55e]">
            {summary.approvalRate}% Positive
          </span>
        )}
      </div>

      {hint && <p className="text-[11px] text-[#f59e0b]">{hint}</p>}
    </div>
  );
}
