'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Check,
  Film,
  Play,
  Plus,
  Search,
  Settings,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { apiFetch, CategoryItem, TagItem } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

type AdminTab = 'moderation' | 'talent' | 'taxonomy';

interface PendingFilm {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  channel?: { name: string };
  uploadedBy?: { fullName: string; email: string };
  categories?: Array<{ category: { name: string } }>;
  talentCredits?: Array<{ roleType: string; talent: { name: string } }>;
}

interface PendingTalent {
  id: string;
  name: string;
  slug: string;
  roleType: string;
  bio?: string | null;
  nominatedBy?: { fullName: string; email: string };
  credits?: Array<{ video: { id: string; title: string; slug: string } }>;
}

interface ModerationQueue {
  pendingShortFilms: PendingFilm[];
  pendingTalents: PendingTalent[];
}

interface GlobalAdConfig {
  platinumSponsorBumperUrl: string | null;
  platinumBumperEnabled: boolean;
  defaultFallbackVastUrl: string;
  freeMaxMidRolls: number;
  goldMaxMidRolls: number;
  lBandDurationSeconds: number;
  tierAMinCpmCredits: number;
  tierABMinCpmCredits: number;
  tierBMinCpmCredits: number;
  tierCMinCpmCredits: number;
  goldSkipAfterSeconds: number;
  platinumPreRollSkipAfterSeconds: number;
  postRollSkipAfterSeconds: number;
}

interface ContentDealsResponse {
  channels: Array<{
    id: string;
    name: string;
    slug: string;
    dealType: 'LICENSED' | 'REV_SHARE';
    revenueSharePercent: number;
    _count: { videos: number };
  }>;
  videos: Array<{
    id: string;
    title: string;
    slug: string;
    type: string;
    dealType: 'LICENSED' | 'REV_SHARE';
    revenueSharePercent: number;
    channel?: { id: string; name: string };
  }>;
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('moderation');

  const [queue, setQueue] = useState<ModerationQueue>({
    pendingShortFilms: [],
    pendingTalents: [],
  });
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [adConfig, setAdConfig] = useState<GlobalAdConfig | null>(null);
  const [deals, setDeals] = useState<ContentDealsResponse | null>(null);

  // Master-detail selections
  const [selectedFilmId, setSelectedFilmId] = useState<string>('');
  const [selectedTalentId, setSelectedTalentId] = useState<string>('');
  const [filmSearch, setFilmSearch] = useState('');
  const [talentSearch, setTalentSearch] = useState('');

  // Reject Submission modal (Figma 2:5773)
  const [rejectModalFilm, setRejectModalFilm] = useState<PendingFilm | null>(null);
  const [rejectReason, setRejectReason] = useState('Missing rights documentation');
  const [rejectNote, setRejectNote] = useState('');

  // Category Create/Edit modal (Figma 2:5778)
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catLane, setCatLane] = useState<'PREMIUM_CATALOG' | 'YOUNG_TALENT'>('PREMIUM_CATALOG');

  // New Tag inline
  const [newTagName, setNewTagName] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') return;
    try {
      const [q, cats, tgs, cfg, dl] = await Promise.all([
        apiFetch<ModerationQueue>('/admin/moderation/queue'),
        apiFetch<CategoryItem[]>('/admin/categories'),
        apiFetch<TagItem[]>('/admin/tags'),
        apiFetch<GlobalAdConfig>('/admin/ad-config'),
        apiFetch<ContentDealsResponse>('/admin/deals').catch(() => null),
      ]);
      setQueue(q);
      setCategories(cats);
      setTags(tgs);
      setAdConfig(cfg);
      setDeals(dl);
      if (q.pendingShortFilms.length > 0 && !selectedFilmId) {
        setSelectedFilmId(q.pendingShortFilms[0]!.id);
      }
      if (q.pendingTalents.length > 0 && !selectedTalentId) {
        setSelectedTalentId(q.pendingTalents[0]!.id);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [user, selectedFilmId, selectedTalentId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleApproveVideo = async (videoId: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/moderation/videos/${videoId}`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'APPROVE', notes: 'Approved for Strym Short Videos' }),
      });
      setNotice('Submission approved & published live!');
      setSelectedFilmId('');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRejectVideoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectModalFilm) return;
    setError(null);
    try {
      await apiFetch(`/admin/moderation/videos/${rejectModalFilm.id}`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          notes: `${rejectReason}${rejectNote ? ` — ${rejectNote}` : ''}`,
        }),
      });
      setNotice(`Submission "${rejectModalFilm.title}" rejected.`);
      setRejectModalFilm(null);
      setRejectNote('');
      setSelectedFilmId('');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleModerateTalent = async (talentId: string, decision: 'VERIFY' | 'REJECT') => {
    setError(null);
    try {
      await apiFetch(`/admin/moderation/talent/${talentId}`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setNotice(`Talent profile ${decision === 'VERIFY' ? 'verified' : 'rejected'}.`);
      setSelectedTalentId('');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openCategoryModal = (cat?: CategoryItem) => {
    if (cat) {
      setEditingCat(cat);
      setCatName(cat.name);
      setCatLane(cat.lane || 'PREMIUM_CATALOG');
    } else {
      setEditingCat(null);
      setCatName('');
      setCatLane('PREMIUM_CATALOG');
    }
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingCat) {
        await apiFetch(`/admin/categories/${editingCat.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: catName, lane: catLane }),
        });
        setNotice(`Category "${catName}" updated.`);
      } else {
        await apiFetch('/admin/categories', {
          method: 'POST',
          body: JSON.stringify({ name: catName, lane: catLane }),
        });
        setNotice(`Category "${catName}" created.`);
      }
      setCatModalOpen(false);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/categories/${id}`, { method: 'DELETE' });
      setNotice('Category deleted.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddTag = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    setError(null);
    try {
      await apiFetch('/admin/tags', {
        method: 'POST',
        body: JSON.stringify({ name: newTagName.trim() }),
      });
      setNewTagName('');
      setNotice('Curated tag created.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteTag = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/admin/tags/${id}`, { method: 'DELETE' });
      setNotice('Tag deleted.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveAdConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!adConfig) return;
    setError(null);
    try {
      await apiFetch('/admin/ad-config', {
        method: 'PUT',
        body: JSON.stringify({
          platinumBumperEnabled: adConfig.platinumBumperEnabled,
          platinumSponsorBumperUrl: adConfig.platinumSponsorBumperUrl,
          defaultFallbackVastUrl: adConfig.defaultFallbackVastUrl,
          freeMaxMidRolls: Number(adConfig.freeMaxMidRolls),
          goldMaxMidRolls: Number(adConfig.goldMaxMidRolls),
          lBandDurationSeconds: Number(adConfig.lBandDurationSeconds),
          tierAMinCpmCredits: Number(adConfig.tierAMinCpmCredits),
          tierABMinCpmCredits: Number(adConfig.tierABMinCpmCredits),
          tierBMinCpmCredits: Number(adConfig.tierBMinCpmCredits),
          tierCMinCpmCredits: Number(adConfig.tierCMinCpmCredits),
          goldSkipAfterSeconds: Number(adConfig.goldSkipAfterSeconds),
          platinumPreRollSkipAfterSeconds: Number(adConfig.platinumPreRollSkipAfterSeconds),
          postRollSkipAfterSeconds: Number(adConfig.postRollSkipAfterSeconds),
        }),
      });
      setNotice('Global ad rules, tier CPM floors & skip thresholds updated.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleChannelDeal = async (
    channelId: string,
    dealType: 'LICENSED' | 'REV_SHARE',
    revenueSharePercent = 70,
  ) => {
    setError(null);
    try {
      await apiFetch(`/admin/channels/${channelId}/deal`, {
        method: 'PATCH',
        body: JSON.stringify({ dealType, revenueSharePercent, applyToVideos: true }),
      });
      setNotice(
        `Updated channel deal to ${
          dealType === 'LICENSED' ? 'LICENSED (100% Strym)' : `REV_SHARE (${revenueSharePercent}% Channel)`
        } and synced all channel titles.`,
      );
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleVideoDeal = async (
    videoId: string,
    dealType: 'LICENSED' | 'REV_SHARE',
    revenueSharePercent = 70,
  ) => {
    setError(null);
    try {
      await apiFetch(`/admin/videos/${videoId}/deal`, {
        method: 'PATCH',
        body: JSON.stringify({ dealType, revenueSharePercent }),
      });
      setNotice(
        `Updated title deal to ${
          dealType === 'LICENSED' ? 'LICENSED (100% Strym)' : `REV_SHARE (${revenueSharePercent}% Channel)`
        }.`,
      );
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="m-8 rounded-xl border border-[#e50914]/40 bg-[#18181b] p-8 text-center">
        <p className="text-sm text-[#a1a1aa]">
          Switch to <strong className="text-[#f9fafb]">Admin</strong> in the bottom-left Dev Role
          Switcher to access the Strym System Admin Dashboard.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const filteredFilms = queue.pendingShortFilms.filter((f) =>
    f.title.toLowerCase().includes(filmSearch.toLowerCase()),
  );
  const selectedFilm =
    filteredFilms.find((f) => f.id === selectedFilmId) || filteredFilms[0] || null;

  const filteredTalents = queue.pendingTalents.filter((t) =>
    t.name.toLowerCase().includes(talentSearch.toLowerCase()),
  );
  const selectedTalent =
    filteredTalents.find((t) => t.id === selectedTalentId) || filteredTalents[0] || null;

  return (
    <div className="space-y-6 px-6 py-7 sm:px-8">
      {/* Top Header (Figma 2:5758 / 2:5763 / 2:5768) */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2e2e32] pb-5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-[#a1a1aa]">
            SYSTEM ADMIN •{' '}
            {activeTab === 'moderation'
              ? 'YOUNG TALENT'
              : activeTab === 'talent'
                ? 'PEOPLE'
                : 'PLATFORM SETTINGS'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-[#f9fafb] sm:text-3xl">
            {activeTab === 'moderation' && 'Moderation queue'}
            {activeTab === 'talent' && 'Talent verification'}
            {activeTab === 'taxonomy' && 'Taxonomy & ad controls'}
          </h1>
          <p className="mt-1 text-xs text-[#a1a1aa]">
            {activeTab === 'moderation' &&
              'Review Young Talent short film submissions before they appear in the catalog.'}
            {activeTab === 'talent' &&
              'Review actor and director nominations before linking verified credits.'}
            {activeTab === 'taxonomy' &&
              'Manage official search metadata and platform-wide sponsorship defaults.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'moderation' && (
            <span className="rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-3 py-1 font-mono text-[11px] font-semibold text-[#f59e0b]">
              {queue.pendingShortFilms.length} pending review
            </span>
          )}
          {activeTab === 'talent' && (
            <span className="rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-3 py-1 font-mono text-[11px] font-semibold text-[#f59e0b]">
              {queue.pendingTalents.length} pending verification
            </span>
          )}
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('moderation')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'moderation'
              ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
              : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <Film className="h-3.5 w-3.5" />
          Moderation queue ({queue.pendingShortFilms.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('talent')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'talent'
              ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
              : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          Talent verification ({queue.pendingTalents.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('taxonomy')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'taxonomy'
              ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
              : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          Taxonomy &amp; ad controls
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-[#22c55e]/40 bg-[#22c55e]/10 px-4 py-3 text-xs text-[#22c55e]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#e50914]/40 bg-[#e50914]/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* TAB 1: MODERATION QUEUE (Master-Detail — Figma 2:5758) */}
      {activeTab === 'moderation' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Submissions List */}
          <div className="space-y-3 rounded-xl border border-[#2e2e32] bg-[#18181b] p-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#f9fafb]">Submissions</h2>
              <span className="font-mono text-[10px] text-[#a1a1aa]">Oldest first</span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#a1a1aa]" />
              <input
                type="text"
                value={filmSearch}
                onChange={(e) => setFilmSearch(e.target.value)}
                placeholder="Find a submission..."
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] py-1.5 pl-8 pr-3 text-xs text-[#f9fafb]"
              />
            </div>

            {filteredFilms.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#a1a1aa]">
                All Young Talent submissions have been reviewed!
              </p>
            ) : (
              <div className="space-y-2">
                {filteredFilms.map((film) => {
                  const active = selectedFilm?.id === film.id;
                  return (
                    <button
                      type="button"
                      key={film.id}
                      onClick={() => setSelectedFilmId(film.id)}
                      className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition ${
                        active
                          ? 'border-[#e50914]/70 bg-[#27272a]'
                          : 'border-[#2e2e32] bg-[#0f0f0f] hover:bg-[#27272a]/50'
                      }`}
                    >
                      <img
                        src={DEMO_ART.shortFilmStill}
                        alt={film.title}
                        className="h-12 w-20 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#f9fafb]">{film.title}</p>
                        <p className="truncate text-[11px] text-[#a1a1aa]">
                          {film.channel?.name || film.uploadedBy?.fullName || 'Emerging Filmmaker'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Submission Preview Pane */}
          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-7">
            {selectedFilm ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">
                      SUBMISSION • {selectedFilm.id.slice(0, 8)}
                    </p>
                    <h2 className="mt-0.5 font-display text-xl font-extrabold text-[#f9fafb]">
                      {selectedFilm.title}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">
                      {selectedFilm.channel?.name} •{' '}
                      {selectedFilm.categories?.map((c) => c.category.name).join(', ') ||
                        'Short Film'}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f59e0b]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#f59e0b]">
                    Pending review
                  </span>
                </div>

                <Link
                  href={`/watch/${selectedFilm.slug}`}
                  className="group relative block aspect-video overflow-hidden rounded-xl border border-[#2e2e32] bg-[#050607]"
                >
                  <img
                    src={DEMO_ART.shortFilmStill}
                    alt={selectedFilm.title}
                    className="h-full w-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg transition group-hover:scale-105">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                </Link>

                <p className="text-xs leading-relaxed text-[#a1a1aa]">{selectedFilm.synopsis}</p>

                {selectedFilm.talentCredits && selectedFilm.talentCredits.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">
                      NOMINATED CAST &amp; CREW
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFilm.talentCredits.map((c, idx) => (
                        <span
                          key={idx}
                          className="rounded-full border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] text-[#f9fafb]"
                        >
                          {c.talent.name} • <span className="text-[#a1a1aa]">{c.roleType}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#2e2e32] pt-4">
                  <button
                    type="button"
                    onClick={() => setRejectModalFilm(selectedFilm)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e50914]/40 bg-[#e50914]/10 px-4 py-2 text-xs font-semibold text-[#e50914] hover:bg-[#e50914]/20"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject with reason
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApproveVideo(selectedFilm.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-64 items-center justify-center text-xs text-[#a1a1aa]">
                Select a pending submission on the left to review it.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TALENT VERIFICATION (Master-Detail — Figma 2:5763) */}
      {activeTab === 'talent' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#f9fafb]">People nominated</h2>
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#a1a1aa]" />
                <input
                  type="text"
                  value={talentSearch}
                  onChange={(e) => setTalentSearch(e.target.value)}
                  placeholder="Find a nominee..."
                  className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] py-1.5 pl-8 pr-3 text-xs text-[#f9fafb]"
                />
              </div>
            </div>

            {filteredTalents.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#a1a1aa]">
                No pending Actor/Director nominations!
              </p>
            ) : (
              <div className="space-y-2">
                {filteredTalents.map((t) => {
                  const active = selectedTalent?.id === t.id;
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setSelectedTalentId(t.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left text-xs transition ${
                        active
                          ? 'border-[#e50914]/70 bg-[#27272a]'
                          : 'border-[#2e2e32] bg-[#0f0f0f] hover:bg-[#27272a]/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={DEMO_ART.viewerAvatar}
                          alt={t.name}
                          className="h-8 w-8 rounded-full object-cover"
                        />
                        <div>
                          <p className="font-semibold text-[#f9fafb]">{t.name}</p>
                          <p className="text-[11px] text-[#a1a1aa]">{t.roleType}</p>
                        </div>
                      </div>
                      <span className="rounded bg-[#f59e0b]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#f59e0b]">
                        PENDING_VERIFICATION
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-5">
            {selectedTalent ? (
              <div className="space-y-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">
                  NOMINATION • {selectedTalent.id.slice(0, 8)}
                </p>
                <div className="flex items-center gap-3">
                  <img
                    src={DEMO_ART.viewerAvatar}
                    alt={selectedTalent.name}
                    className="h-12 w-12 rounded-full border border-[#2e2e32] object-cover"
                  />
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-[#f9fafb]">
                      {selectedTalent.name}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">{selectedTalent.roleType}</p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#a1a1aa]">
                  {selectedTalent.bio || 'No biography submitted.'}
                </p>

                {selectedTalent.nominatedBy && (
                  <div className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-3 text-xs">
                    <p className="font-mono text-[10px] uppercase text-[#a1a1aa]">NOMINATED BY</p>
                    <p className="mt-0.5 font-semibold text-[#f9fafb]">
                      {selectedTalent.nominatedBy.fullName}
                    </p>
                    <p className="text-[11px] text-[#a1a1aa]">{selectedTalent.nominatedBy.email}</p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#2e2e32] pt-4">
                  <button
                    type="button"
                    onClick={() => void handleModerateTalent(selectedTalent.id, 'REJECT')}
                    className="rounded-lg border border-[#e50914]/40 bg-[#e50914]/10 px-4 py-2 text-xs font-semibold text-[#e50914]"
                  >
                    × Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleModerateTalent(selectedTalent.id, 'VERIFY')}
                    className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    ✓ Verify talent
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-xs text-[#a1a1aa]">
                Select a nominee to inspect and verify.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TAXONOMY & AD CONTROLS (Figma 2:5768) */}
      {activeTab === 'taxonomy' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Categories Table */}
            <div className="overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b]">
              <div className="flex items-center justify-between border-b border-[#2e2e32] p-4">
                <h2 className="text-sm font-bold text-[#f9fafb]">Categories</h2>
                <button
                  type="button"
                  onClick={() => openCategoryModal()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] hover:bg-[#3f3f46]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New category
                </button>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2e2e32] text-[11px] text-[#a1a1aa]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Slug</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2e2e32]">
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-semibold text-[#f9fafb]">{c.name}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#a1a1aa]">{c.slug}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openCategoryModal(c)}
                          className="mr-3 text-xs font-medium text-[#f9fafb] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(c.id)}
                          className="text-xs font-medium text-[#e50914] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tags Table */}
            <div className="overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b]">
              <div className="flex items-center justify-between gap-2 border-b border-[#2e2e32] p-4">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#f9fafb]">
                  <Tag className="h-3.5 w-3.5 text-[#a1a1aa]" />
                  Tags
                </h2>
                <form onSubmit={handleAddTag} className="flex gap-2">
                  <input
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="New tag..."
                    className="w-36 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-xs text-[#f9fafb]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1 text-xs font-semibold text-[#f9fafb]"
                  >
                    <Plus className="h-3 w-3" />
                    New tag
                  </button>
                </form>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2e2e32] text-[11px] text-[#a1a1aa]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Slug</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2e2e32]">
                  {tags.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-semibold text-[#f9fafb]">{t.name}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#a1a1aa]">{t.slug}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTag(t.id)}
                          className="text-xs font-medium text-[#e50914] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Global Ad Controls Card */}
          {adConfig && (
            <form
              onSubmit={handleSaveAdConfig}
              className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5"
            >
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">Global ad controls</h2>
                <p className="text-xs text-[#a1a1aa]">
                  Defaults apply to all playback sessions unless overridden by an eligible winning
                  local PKR bid.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[#f9fafb]">Platinum sponsor bumper</p>
                  <p className="text-[11px] text-[#a1a1aa]">
                    Allow a short sponsor bumper before Platinum playback.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      adConfig.platinumBumperEnabled
                        ? 'bg-[#22c55e]/15 text-[#22c55e]'
                        : 'bg-[#27272a] text-[#a1a1aa]'
                    }`}
                  >
                    {adConfig.platinumBumperEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                  <input
                    type="checkbox"
                    checked={adConfig.platinumBumperEnabled}
                    onChange={(e) =>
                      setAdConfig({ ...adConfig, platinumBumperEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#e50914]"
                  />
                </label>
              </div>

              {/* Inventory Tier Minimum CPM Floors */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-[#f9fafb]">
                  Inventory Tier Minimum CPM Floors (Strym Credits per 1,000 impressions)
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Tier A (Pre-Roll)</label>
                    <input
                      type="number"
                      min={1}
                      value={adConfig.tierAMinCpmCredits ?? 15}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, tierAMinCpmCredits: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Tier AB (Mid #1)</label>
                    <input
                      type="number"
                      min={1}
                      value={adConfig.tierABMinCpmCredits ?? 12}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, tierABMinCpmCredits: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Tier B (Mid #2/#3 & L-Band)</label>
                    <input
                      type="number"
                      min={1}
                      value={adConfig.tierBMinCpmCredits ?? 8}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, tierBMinCpmCredits: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Tier C (Post-Roll)</label>
                    <input
                      type="number"
                      min={1}
                      value={adConfig.tierCMinCpmCredits ?? 5}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, tierCMinCpmCredits: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                </div>
              </div>

              {/* Mid-Roll Caps & Skip Thresholds */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-[#f9fafb]">
                  Mid-Roll Caps &amp; Skip Thresholds (Seconds)
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Free Mid-Rolls</label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={adConfig.freeMaxMidRolls ?? 3}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, freeMaxMidRolls: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Gold Mid-Rolls</label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={adConfig.goldMaxMidRolls ?? 3}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, goldMaxMidRolls: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Gold Mid Skip (s)</label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={adConfig.goldSkipAfterSeconds ?? 30}
                      onChange={(e) =>
                        setAdConfig({ ...adConfig, goldSkipAfterSeconds: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Platinum Pre Skip (s)</label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={adConfig.platinumPreRollSkipAfterSeconds ?? 30}
                      onChange={(e) =>
                        setAdConfig({
                          ...adConfig,
                          platinumPreRollSkipAfterSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a1a1aa]">Post-Roll Skip (s)</label>
                    <input
                      type="number"
                      min={5}
                      max={60}
                      value={adConfig.postRollSkipAfterSeconds ?? 15}
                      onChange={(e) =>
                        setAdConfig({
                          ...adConfig,
                          postRollSkipAfterSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#f9fafb]">
                  Default fallback VAST tag URL
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    required
                    type="url"
                    value={adConfig.defaultFallbackVastUrl}
                    onChange={(e) =>
                      setAdConfig({ ...adConfig, defaultFallbackVastUrl: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-xs text-[#f9fafb]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    Save changes
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Content Deal Types: LICENSED (100% Strym) vs REV_SHARE (Channel / Strym split) */}
          {deals && (
            <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">
                  Content Deal Types (Licensed vs Revenue-Share)
                </h2>
                <p className="text-xs text-[#a1a1aa]">
                  <strong>LICENSED</strong>: Strym owns playback rights (100% ad revenue to Strym).{' '}
                  <strong>REV_SHARE</strong>: Creator/channel partnership (default 70% Channel / 30%
                  Strym).
                </p>
              </div>

              {/* Channels */}
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                  CHANNELS
                </p>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {deals.channels.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#f9fafb]">{ch.name}</p>
                        <p className="text-[11px] text-[#a1a1aa]">
                          {ch._count.videos} titles •{' '}
                          {ch.dealType === 'LICENSED'
                            ? '100% Strym (Licensed)'
                            : `${ch.revenueSharePercent}% Channel / ${100 - ch.revenueSharePercent}% Strym`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleChannelDeal(ch.id, 'LICENSED', 0)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                            ch.dealType === 'LICENSED'
                              ? 'bg-[#e50914] text-white'
                              : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                          }`}
                        >
                          Licensed
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleChannelDeal(ch.id, 'REV_SHARE', 70)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                            ch.dealType === 'REV_SHARE'
                              ? 'bg-[#14b8a6] text-black'
                              : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                          }`}
                        >
                          Rev-Share 70/30
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Per-Title Deal Overrides */}
              <div className="space-y-2 pt-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                  TITLE-LEVEL OVERRIDES
                </p>
                <div className="max-h-64 overflow-y-auto rounded-lg border border-[#2e2e32] bg-[#0f0f0f]">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-[#2e2e32]">
                      {deals.videos.map((v) => (
                        <tr key={v.id}>
                          <td className="px-3.5 py-2.5 font-medium text-[#f9fafb]">
                            {v.title}{' '}
                            <span className="ml-1 text-[10px] text-[#71717a]">
                              ({v.channel?.name})
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleVideoDeal(v.id, 'LICENSED', 0)}
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                  v.dealType === 'LICENSED'
                                    ? 'bg-[#e50914] text-white'
                                    : 'bg-[#27272a] text-[#a1a1aa]'
                                }`}
                              >
                                Licensed
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleVideoDeal(v.id, 'REV_SHARE', 70)}
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                  v.dealType === 'REV_SHARE'
                                    ? 'bg-[#14b8a6] text-black'
                                    : 'bg-[#27272a] text-[#a1a1aa]'
                                }`}
                              >
                                Rev-Share (70%)
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* REJECT SUBMISSION MODAL (Figma 2:5773) */}
      {rejectModalFilm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleRejectVideoSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                  Reject submission
                </h3>
                <p className="text-xs text-[#a1a1aa]">
                  {rejectModalFilm.title} will be returned with your reason and reviewer note.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalFilm(null)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Rejection reason</label>
              <select
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="Missing rights documentation">Missing rights documentation</option>
                <option value="Audio / video quality below standard">
                  Audio / video quality below standard
                </option>
                <option value="Editorial / content guideline violation">
                  Editorial / content guideline violation
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Reviewer note</label>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Please attach the signed music rights release and resubmit..."
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalFilm(null)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Reject submission
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT / NEW CATEGORY MODAL (Figma 2:5778) */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCategory}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                  {editingCat ? 'Edit category' : 'New category'}
                </h3>
                <p className="text-xs text-[#a1a1aa]">
                  Manage the official curated category used in Strym catalog filters.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Category name</label>
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Documentary"
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Lane</label>
              <select
                value={catLane}
                onChange={(e) =>
                  setCatLane(e.target.value as 'PREMIUM_CATALOG' | 'YOUNG_TALENT')
                }
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="PREMIUM_CATALOG">Premium Catalog</option>
                <option value="YOUNG_TALENT">Young Talent</option>
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Save category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
