'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { ComingSoonSection } from '@/components/coming-soon-section';
import { VideoCard } from '@/components/video-card';
import { apiFetch, CategoryItem, TagItem, TalentSummary, VideoCardData } from '@/lib/api';

function BrowseContent() {
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [lane, setLane] = useState(searchParams.get('lane') || '');
  const [videoType, setVideoType] = useState(searchParams.get('type') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [tagId, setTagId] = useState(searchParams.get('tagId') || '');
  const [talentId, setTalentId] = useState(searchParams.get('talentId') || '');

  useEffect(() => {
    setQ(searchParams.get('q') || '');
    setLane(searchParams.get('lane') || '');
    setVideoType(searchParams.get('type') || '');
    setCategoryId(searchParams.get('categoryId') || '');
    setTagId(searchParams.get('tagId') || '');
    setTalentId(searchParams.get('talentId') || '');
  }, [searchParams]);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [talents, setTalents] = useState<TalentSummary[]>([]);
  const [results, setResults] = useState<VideoCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ categories: CategoryItem[]; tags: TagItem[] }>('/catalog/taxonomy'),
      apiFetch<TalentSummary[]>('/talent'),
    ])
      .then(([tax, tList]) => {
        setCategories(tax.categories);
        setTags(tax.tags);
        setTalents(tList);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (lane) qs.set('lane', lane);
    if (videoType) qs.set('type', videoType);
    if (categoryId) qs.set('categoryId', categoryId);
    if (tagId) qs.set('tagId', tagId);
    if (talentId) qs.set('talentId', talentId);

    setLoading(true);
    apiFetch<{ total: number; items: VideoCardData[] }>(`/catalog/search?${qs.toString()}`)
      .then((res) => setResults(res.items))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [q, lane, videoType, categoryId, tagId, talentId]);

  const clearAll = () => {
    setQ('');
    setLane('');
    setVideoType('');
    setCategoryId('');
    setTagId('');
    setTalentId('');
  };

  return (
    <div className="space-y-8 px-6 py-8 sm:px-8">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
          DISCOVER • CATALOG
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-[#f9fafb]">
          {videoType === 'EPISODE'
            ? 'Dramas'
            : videoType === 'MOVIE'
              ? 'Movies'
              : videoType === 'SHORT_FILM'
                ? 'Short Videos'
                : 'Categories'}
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Find your next Pakistani drama, feature film, or curated festival short.
        </p>
      </div>

      {/* Filter Bar (Figma 3:45) */}
      <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#a1a1aa]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search titles, dramas, short films..."
              className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] py-2 pl-9 pr-3 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
            />
          </div>

          <select
            value={lane}
            onChange={(e) => setLane(e.target.value)}
            className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
          >
            <option value="">Lane: All</option>
            <option value="PREMIUM_CATALOG">Cinema &amp; Dramas</option>
            <option value="YOUNG_TALENT">Young Talent Shorts</option>
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
          >
            <option value="">Category: All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={talentId}
            onChange={(e) => setTalentId(e.target.value)}
            className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
          >
            <option value="">Actor or Director: Any</option>
            {talents.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.roleType})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setTagId(tagId === t.id ? '' : t.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  tagId === t.id
                    ? 'bg-[#e50914] text-white'
                    : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                }`}
              >
                #{t.name}
              </button>
            ))}
          </div>

          {(q || lane || categoryId || tagId || talentId) && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 text-xs text-[#a1a1aa] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <p className="text-sm font-semibold text-[#f9fafb]">
          All titles <span className="font-normal text-[#a1a1aa]">({results.length})</span>
        </p>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-video animate-pulse rounded-lg bg-[#18181b]" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-10 text-center text-sm text-[#a1a1aa]">
            No matching titles found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {results.map((video, idx) => (
              <VideoCard key={video.id} video={video} index={idx} />
            ))}
          </div>
        )}
      </div>
      {/* Coming Soon Section tailored to Dramas / Movies / All */}
      <ComingSoonSection
        filterType={
          videoType === 'EPISODE'
            ? 'EPISODE'
            : videoType === 'MOVIE'
              ? 'MOVIE'
              : videoType === 'SHORT_FILM'
                ? 'SHORT_FILM'
                : 'ALL'
        }
        heading={
          videoType === 'EPISODE'
            ? 'Coming Soon — Dramas'
            : videoType === 'MOVIE'
              ? 'Coming Soon — Movies'
              : 'Coming Soon'
        }
      />
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#a1a1aa]">Loading browse catalog...</div>}>
      <BrowseContent />
    </Suspense>
  );
}
