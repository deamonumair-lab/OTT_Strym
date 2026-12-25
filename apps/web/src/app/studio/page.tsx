'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Info,
  Lock,
  Plus,
  Scissors,
  Search,
  Shield,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import {
  API_BASE_URL,
  apiFetch,
  CategoryItem,
  formatDuration,
  getStoredAccessToken,
  TagItem,
  TalentSummary,
} from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

type ChannelRole = 'OWNER' | 'MANAGER' | 'UPLOADER';
type StudioTab = 'upload' | 'content' | 'breakpoints' | 'team';

interface ChannelListItem {
  id: string;
  name: string;
  slug: string;
  role: ChannelRole;
  _count?: { videos: number; members: number };
}

interface ChannelVideo {
  id: string;
  title: string;
  slug: string;
  lane: 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
  type: 'MOVIE' | 'EPISODE' | 'SHORT_FILM';
  status: string;
  transcodeStatus: string;
  hlsManifestUrl?: string | null;
  durationSeconds: number;
  breakpointMode: 'AUTO' | 'CUSTOM';
  adBreakpoints: Array<{
    id: string;
    timestampSeconds: number;
    adType: 'MID_ROLL' | 'L_BAND_STATIC';
  }>;
}

interface ChannelMemberRow {
  id: string;
  role: ChannelRole;
  user: { id: string; email: string; fullName: string };
}

interface ChannelDetail {
  id: string;
  name: string;
  slug: string;
  members: ChannelMemberRow[];
  videos: ChannelVideo[];
}

interface PayoutSummary {
  grossAdRevenuePkr: number;
  channelSharePkr: number;
  platformFeePkr: number;
  revenueSplitPercent: number;
  activeWinningBidsCount: number;
}

function formatMmSs(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ChannelStudioPage() {
  const { user } = useAuth();
  const [channels, setChannels] = useState<ChannelListItem[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [channelDetail, setChannelDetail] = useState<ChannelDetail | null>(null);
  const [payouts, setPayouts] = useState<PayoutSummary | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('upload');

  // Curated taxonomy & verified talent
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [talents, setTalents] = useState<TalentSummary[]>([]);
  const [talentQuery, setTalentQuery] = useState('');

  // Upload & Draft form
  const [title, setTitle] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [lane, setLane] = useState<'PREMIUM_CATALOG' | 'YOUNG_TALENT'>('PREMIUM_CATALOG');
  const [videoType, setVideoType] = useState<'MOVIE' | 'EPISODE' | 'SHORT_FILM'>('EPISODE');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedCredits, setSelectedCredits] = useState<
    Array<{ talentId: string; name: string; roleType: TalentSummary['roleType']; verified: boolean }>
  >([]);
  const [mp4File, setMp4File] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [transcodeStatusLabel, setTranscodeStatusLabel] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Nominate Talent modal (Figma 2:71)
  const [nominateOpen, setNominateOpen] = useState(false);
  const [nomName, setNomName] = useState('');
  const [nomRole, setNomRole] = useState<TalentSummary['roleType']>('DIRECTOR');
  const [nomBio, setNomBio] = useState('');

  // Breakpoint editor state (Figma 2:61)
  const [bpVideoId, setBpVideoId] = useState('');
  const [bpMode, setBpMode] = useState<'AUTO' | 'CUSTOM'>('CUSTOM');
  const [bpList, setBpList] = useState<
    Array<{ timestampSeconds: number; adType: 'MID_ROLL' | 'L_BAND_STATIC' }>
  >([]);
  const [scrubTime, setScrubTime] = useState(45);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Invite Member modal (Figma 2:76)
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<ChannelRole>('UPLOADER');
  const [memberSearch, setMemberSearch] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeChannelMeta = channels.find((c) => c.id === selectedChannelId);
  const myRole: ChannelRole | 'ADMIN' | null =
    user?.role === 'ADMIN' ? 'ADMIN' : (activeChannelMeta?.role ?? null);
  const canManage = myRole === 'OWNER' || myRole === 'MANAGER' || myRole === 'ADMIN';
  const isOwner = myRole === 'OWNER' || myRole === 'ADMIN';

  const loadChannels = useCallback(async () => {
    if (!user) return;
    try {
      const list = await apiFetch<ChannelListItem[]>('/channels/my');
      setChannels(list);
      if (list.length > 0 && !selectedChannelId) {
        setSelectedChannelId(list[0]!.id);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [user, selectedChannelId]);

  const loadChannelDetail = useCallback(async () => {
    if (!selectedChannelId) return;
    try {
      const detail = await apiFetch<ChannelDetail>(`/channels/${selectedChannelId}`);
      setChannelDetail(detail);
      if (detail.videos.length > 0 && !bpVideoId) {
        const first = detail.videos[0]!;
        setBpVideoId(first.id);
        setBpMode(first.breakpointMode);
        setBpList(
          first.adBreakpoints.map((b) => ({
            timestampSeconds: b.timestampSeconds,
            adType: b.adType,
          })),
        );
      }
      if (isOwner) {
        apiFetch<PayoutSummary>(`/channels/${selectedChannelId}/payouts`)
          .then(setPayouts)
          .catch(() => setPayouts(null));
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [selectedChannelId, bpVideoId, isOwner]);

  useEffect(() => {
    void loadChannels();
    Promise.all([
      apiFetch<{ categories: CategoryItem[]; tags: TagItem[] }>('/catalog/taxonomy'),
      apiFetch<TalentSummary[]>('/talent?includePending=true'),
    ])
      .then(([tax, tList]) => {
        setCategories(tax.categories);
        setTags(tax.tags);
        setTalents(tList);
      })
      .catch(() => {});
  }, [loadChannels]);

  useEffect(() => {
    void loadChannelDetail();
  }, [loadChannelDetail]);

  const pollTranscodeStatus = (videoId: string) => {
    const interval = window.setInterval(async () => {
      try {
        const status = await apiFetch<{
          transcodeStatus: string;
          durationSeconds: number;
          transcodeError?: string;
        }>(`/media/videos/${videoId}/status`);
        setTranscodeStatusLabel(status.transcodeStatus);
        if (status.transcodeStatus === 'READY' || status.transcodeStatus === 'FAILED') {
          window.clearInterval(interval);
          if (status.transcodeStatus === 'FAILED') {
            setError(`FFmpeg transcode failed: ${status.transcodeError || 'Check FFmpeg'}`);
          } else {
            setNotice('HLS transcode complete and ready in MinIO!');
          }
          void loadChannelDetail();
        }
      } catch {
        window.clearInterval(interval);
      }
    }, 3000);
  };

  const uploadFileWithProgress = (videoId: string, file: File): Promise<void> =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/media/videos/${videoId}/upload`);
      const token = getStoredAccessToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.withCredentials = true;

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload failed (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(formData);
    });

  const handleSubmitVideo = async (publishImmediately: boolean) => {
    if (!selectedChannelId) return;
    if (!title.trim() || !synopsis.trim()) {
      setError('Enter both Title and Synopsis.');
      return;
    }
    if (selectedCategoryIds.length === 0) {
      setError('Select at least one curated Category (no free-text metadata allowed).');
      return;
    }

    setError(null);
    setNotice(null);
    setSubmitting(true);
    setUploadProgress(0);

    try {
      const created = await apiFetch<{ id: string; title: string }>(
        `/channels/${selectedChannelId}/videos`,
        {
          method: 'POST',
          body: JSON.stringify({
            title,
            synopsis,
            lane,
            type: lane === 'YOUNG_TALENT' ? 'SHORT_FILM' : videoType,
            categoryIds: selectedCategoryIds,
            tagIds: selectedTagIds,
            talentCredits: selectedCredits.map((c, idx) => ({
              talentId: c.talentId,
              roleType: c.roleType,
              billingOrder: idx + 1,
            })),
          }),
        },
      );

      if (mp4File) {
        setTranscodeStatusLabel('PROCESSING');
        await uploadFileWithProgress(created.id, mp4File);
        pollTranscodeStatus(created.id);
      }

      if (publishImmediately && canManage) {
        await apiFetch(`/channels/${selectedChannelId}/videos/${created.id}/publish`, {
          method: 'POST',
        });
        setNotice(`"${created.title}" created & published!`);
      } else {
        setNotice(`Draft "${created.title}" saved.`);
      }

      setTitle('');
      setSynopsis('');
      setSelectedCategoryIds([]);
      setSelectedTagIds([]);
      setSelectedCredits([]);
      setMp4File(null);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleNominateTalent = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiFetch<TalentSummary>('/talent/nominate', {
        method: 'POST',
        body: JSON.stringify({ name: nomName, roleType: nomRole, bio: nomBio || undefined }),
      });
      setTalents((prev) => [created, ...prev]);
      setSelectedCredits((prev) => [
        ...prev,
        { talentId: created.id, name: created.name, roleType: created.roleType, verified: false },
      ]);
      setNomName('');
      setNomBio('');
      setNominateOpen(false);
      setNotice(`Nominated "${created.name}" (PENDING_VERIFICATION) and linked to draft.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handlePublishToggle = async (videoId: string, action: 'publish' | 'unpublish') => {
    if (!selectedChannelId) return;
    setError(null);
    try {
      const res = await apiFetch<{ status: string }>(
        `/channels/${selectedChannelId}/videos/${videoId}/${action}`,
        { method: 'POST' },
      );
      setNotice(`Video status updated to ${res.status}.`);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveBreakpoints = async () => {
    if (!bpVideoId) return;
    setError(null);
    try {
      await apiFetch(`/ads/videos/${bpVideoId}/breakpoints`, {
        method: 'PUT',
        body: JSON.stringify({ mode: bpMode, breakpoints: bpList }),
      });
      setNotice(`Saved ${bpMode} breakpoints and synced AdSlot inventory.`);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedChannelId) return;
    setError(null);
    try {
      await apiFetch(`/channels/${selectedChannelId}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: memberEmail, role: memberRole }),
      });
      setMemberEmail('');
      setInviteOpen(false);
      setNotice('Channel member added.');
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!selectedChannelId) return;
    setError(null);
    try {
      await apiFetch(`/channels/${selectedChannelId}/members/${userId}`, { method: 'DELETE' });
      setNotice('Member removed.');
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user) {
    return (
      <div className="m-8 rounded-xl border border-[#2e2e32] bg-[#18181b] p-8 text-center">
        <p className="text-sm text-[#a1a1aa]">
          Switch to <strong className="text-[#f9fafb]">Owner</strong>,{' '}
          <strong className="text-[#f9fafb]">Manager</strong>, or{' '}
          <strong className="text-[#f9fafb]">Uploader</strong> in the Dev Role Switcher to access
          Strym Channel Studio.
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

  const filteredTalents = talents.filter((t) =>
    t.name.toLowerCase().includes(talentQuery.toLowerCase()),
  );
  const activeBpVideo = channelDetail?.videos.find((v) => v.id === bpVideoId);
  const bpDuration = Math.max(60, activeBpVideo?.durationSeconds || 1800);
  const filteredMembers = (channelDetail?.members ?? []).filter(
    (m) =>
      m.user.fullName.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.user.email.toLowerCase().includes(memberSearch.toLowerCase()),
  );

  return (
    <div className="space-y-6 px-6 py-7 sm:px-8">
      {/* Studio Top Bar (Figma 2:56 / 2:61 / 2:66 / 2:4765) */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2e2e32] pb-5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-[#a1a1aa]">
            STUDIO • {channelDetail?.name || 'CHANNEL'} • ROLE:{' '}
            <span className="text-[#f9fafb]">{myRole || 'NONE'}</span>
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-[#f9fafb] sm:text-3xl">
            {activeTab === 'upload' && 'Upload a video'}
            {activeTab === 'content' && 'Channel content'}
            {activeTab === 'breakpoints' && 'Ad breakpoint editor'}
            {activeTab === 'team' && 'Team & access'}
          </h1>
          <p className="mt-1 text-xs text-[#a1a1aa]">
            {activeTab === 'upload' &&
              `Set up a new release for ${channelDetail?.name || 'your channel'}.`}
            {activeTab === 'content' &&
              'Manage drafts, HLS transcoding status, and live publishing.'}
            {activeTab === 'breakpoints' &&
              'Set ad opportunities without interrupting the story.'}
            {activeTab === 'team' &&
              `Manage the people who can work on ${channelDetail?.name || 'this channel'}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {channels.length > 1 && (
            <select
              value={selectedChannelId}
              onChange={(e) => setSelectedChannelId(e.target.value)}
              className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-2 text-xs text-[#f9fafb]"
            >
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role})
                </option>
              ))}
            </select>
          )}

          {activeTab === 'upload' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitVideo(false)}
                className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-4 py-2 text-xs font-semibold text-[#f9fafb] hover:bg-[#27272a]"
              >
                Save draft
              </button>
              {canManage ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitVideo(true)}
                  className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d] disabled:opacity-50"
                >
                  Publish
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3.5 py-2 text-xs font-medium text-[#a1a1aa]">
                  <Lock className="h-3.5 w-3.5" />
                  Publish restricted
                </span>
              )}
            </>
          )}

          {activeTab === 'breakpoints' && canManage && (
            <button
              type="button"
              onClick={() => void handleSaveBreakpoints()}
              className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              Save breakpoints
            </button>
          )}

          {activeTab === 'team' && isOwner && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              <Plus className="h-4 w-4" />
              Invite Member
            </button>
          )}
        </div>
      </div>

      {/* Studio Sub-Navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'upload'
              ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
              : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <UploadCloud className="h-3.5 w-3.5" />
          Upload
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('content')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'content'
              ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
              : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <Film className="h-3.5 w-3.5" />
          Content ({channelDetail?.videos.length || 0})
        </button>

        {canManage && (
          <button
            type="button"
            onClick={() => setActiveTab('breakpoints')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'breakpoints'
                ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
                : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Scissors className="h-3.5 w-3.5" />
            Ad breakpoints
          </button>
        )}

        {isOwner && (
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'team'
                ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
                : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Team &amp; access
          </button>
        )}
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

      {/* TAB 1: UPLOAD A VIDEO (Figma 2:56) */}
      {activeTab === 'upload' && (
        <div className="space-y-6">
          {/* 4-Step Progress Indicator */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {[
              ['01', 'Video file', true],
              ['02', 'Title details', Boolean(title)],
              ['03', 'Cast & crew', selectedCredits.length > 0],
              ['04', 'Review & publish', false],
            ].map(([num, label, active]) => (
              <div key={String(num)} className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    active ? 'bg-[#e50914] text-white' : 'bg-[#27272a] text-[#a1a1aa]'
                  }`}
                >
                  {num}
                </span>
                <span className={active ? 'font-semibold text-[#f9fafb]' : 'text-[#a1a1aa]'}>
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* Video File Dropzone Card */}
          <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
            <div>
              <h2 className="text-sm font-bold text-[#f9fafb]">Video file</h2>
              <p className="text-xs text-[#a1a1aa]">
                Upload an MP4, WebM, MOV, or AVI to generate an adaptive HLS stream in MinIO.
              </p>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#2e2e32] bg-[#0f0f0f] px-6 py-8 text-center transition hover:border-[#e50914]/60">
              <UploadCloud className="h-6 w-6 text-[#a1a1aa]" />
              <p className="mt-2 text-xs font-semibold text-[#f9fafb]">
                {mp4File ? mp4File.name : 'Drag and drop video, or browse files'}
              </p>
              <p className="mt-1 text-[11px] text-[#a1a1aa]">
                MP4, WebM, MOV, AVI • Auto-transcodes to H.264 HLS
              </p>
              <input
                type="file"
                accept="video/*"
                onChange={(e) => setMp4File(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            {(uploadProgress > 0 || transcodeStatusLabel) && (
              <div className="space-y-1.5 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#f9fafb]">{mp4File?.name || 'Transcoding job'}</span>
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      transcodeStatusLabel === 'READY' ? 'text-[#22c55e]' : 'text-[#f59e0b]'
                    }`}
                  >
                    {transcodeStatusLabel || `UPLOADING ${uploadProgress}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#27272a]">
                  <div
                    className={`h-full transition-all ${
                      transcodeStatusLabel === 'READY' ? 'bg-[#22c55e]' : 'bg-[#f59e0b]'
                    }`}
                    style={{ width: `${Math.max(15, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Two-Column Metadata + Verified Cast & Crew */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Title Details */}
            <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">Title details</h2>
                <p className="text-xs text-[#a1a1aa]">
                  Catalog information and curated classification (no free-text tags).
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#a1a1aa]">Episode / Film Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dastaan-e-Karachi — Episode 2"
                  className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#a1a1aa]">Lane</label>
                  <select
                    value={lane}
                    onChange={(e) => {
                      const v = e.target.value as 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
                      setLane(v);
                      if (v === 'YOUNG_TALENT') setVideoType('SHORT_FILM');
                    }}
                    className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                  >
                    <option value="PREMIUM_CATALOG">Premium Catalog</option>
                    <option value="YOUNG_TALENT">Young Talent (Short Film)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#a1a1aa]">Format</label>
                  <select
                    value={lane === 'YOUNG_TALENT' ? 'SHORT_FILM' : videoType}
                    disabled={lane === 'YOUNG_TALENT'}
                    onChange={(e) =>
                      setVideoType(e.target.value as 'MOVIE' | 'EPISODE' | 'SHORT_FILM')
                    }
                    className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] disabled:opacity-60"
                  >
                    <option value="EPISODE">Drama Episode</option>
                    <option value="MOVIE">Feature Movie</option>
                    <option value="SHORT_FILM">Short Video</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#a1a1aa]">Synopsis</label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Write a concise editorial synopsis..."
                  className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[#a1a1aa]">Curated Categories</label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => {
                    const active = selectedCategoryIds.includes(c.id);
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() =>
                          setSelectedCategoryIds((prev) =>
                            active ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                          )
                        }
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-[#e50914] text-white'
                            : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[#a1a1aa]">Curated Tags</label>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = selectedTagIds.includes(t.id);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() =>
                          setSelectedTagIds((prev) =>
                            active ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                          )
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                          active
                            ? 'bg-[#f9fafb] font-semibold text-[#0f0f0f]'
                            : 'border border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                        }`}
                      >
                        #{t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Verified Cast & Crew */}
            <div className="flex flex-col justify-between space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div className="space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-[#f9fafb]">Verified cast &amp; crew</h2>
                  <p className="text-xs text-[#a1a1aa]">
                    Find and link a verified actor or director, or nominate a new profile.
                  </p>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#a1a1aa]" />
                  <input
                    type="text"
                    value={talentQuery}
                    onChange={(e) => setTalentQuery(e.target.value)}
                    placeholder="Search actor or director..."
                    className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] py-2 pl-8 pr-3 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
                  />
                </div>

                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {filteredTalents.slice(0, 12).map((t) => {
                    const added = selectedCredits.some((c) => c.talentId === t.id);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        disabled={added}
                        onClick={() =>
                          setSelectedCredits((prev) => [
                            ...prev,
                            {
                              talentId: t.id,
                              name: t.name,
                              roleType: t.roleType,
                              verified: t.status === 'VERIFIED',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] text-[#f9fafb] hover:border-[#e50914] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3 text-[#e50914]" />
                        {t.name}
                        <span className="text-[#a1a1aa]">({t.roleType})</span>
                      </button>
                    );
                  })}
                </div>

                {/* Linked Credits */}
                <div className="space-y-2 pt-2">
                  {selectedCredits.map((c) => (
                    <div
                      key={c.talentId}
                      className="flex items-center justify-between rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#f9fafb]">
                        {c.name}
                        {c.verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#22c55e]" />
                        ) : (
                          <span className="font-mono text-[10px] text-[#f59e0b]">PENDING</span>
                        )}
                      </span>
                      <div className="flex items-center gap-2 text-[#a1a1aa]">
                        <span>{c.roleType}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCredits((prev) =>
                              prev.filter((x) => x.talentId !== c.talentId),
                            )
                          }
                          className="hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setNominateOpen(true)}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3.5 py-2 text-xs font-semibold text-[#f9fafb] hover:bg-[#3f3f46]"
              >
                <UserPlus className="h-3.5 w-3.5" />+ Nominate New Actor/Director
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHANNEL CONTENT */}
      {activeTab === 'content' && (
        <div className="space-y-3 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
          {channelDetail?.videos.map((v) => (
            <div
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[#f9fafb]">{v.title}</p>
                  <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[10px] text-[#22c55e]">
                    {v.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {v.lane} • {v.type} • {formatDuration(v.durationSeconds)} • HLS:{' '}
                  <strong>{v.transcodeStatus}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canManage ? (
                  v.status !== 'PUBLISHED' ? (
                    <button
                      type="button"
                      onClick={() => void handlePublishToggle(v.id, 'publish')}
                      className="rounded-lg bg-[#e50914] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {v.lane === 'YOUNG_TALENT' ? 'Submit for Review' : 'Publish'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handlePublishToggle(v.id, 'unpublish')}
                      className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-xs font-semibold text-[#a1a1aa] hover:text-white"
                    >
                      Unpublish
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-[#f59e0b]">Publish restricted</span>
                )}
                <Link
                  href={`/watch/${v.slug}`}
                  className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#f9fafb] hover:bg-[#27272a]"
                >
                  Preview
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: AD BREAKPOINT EDITOR (Figma 2:61) */}
      {activeTab === 'breakpoints' && canManage && (
        <div className="space-y-5">
          {/* Video selector + AUTO / CUSTOM toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={bpVideoId}
                onChange={(e) => {
                  const vid = channelDetail?.videos.find((v) => v.id === e.target.value);
                  setBpVideoId(e.target.value);
                  if (vid) {
                    setBpMode(vid.breakpointMode);
                    setBpList(
                      vid.adBreakpoints.map((b) => ({
                        timestampSeconds: b.timestampSeconds,
                        adType: b.adType,
                      })),
                    );
                  }
                }}
                className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                {channelDetail?.videos.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title}
                  </option>
                ))}
              </select>
              <span className="rounded bg-[#22c55e]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#22c55e]">
                • HLS {activeBpVideo?.transcodeStatus || 'READY'}
              </span>
            </div>

            <div className="flex rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-0.5">
              {(['AUTO', 'CUSTOM'] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setBpMode(m)}
                  className={`rounded-md px-3.5 py-1 text-xs font-semibold transition ${
                    bpMode === m ? 'bg-[#27272a] text-[#f9fafb]' : 'text-[#a1a1aa]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Video Preview + Scrubber Timeline */}
            <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-8">
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">Video preview</h2>
                <p className="text-xs text-[#a1a1aa]">Scrub to a moment to set a breakpoint.</p>
              </div>

              <div className="relative aspect-video overflow-hidden rounded-lg bg-[#050607]">
                <img
                  src={DEMO_ART.heroBillboard}
                  alt="Preview"
                  className="h-full w-full object-cover opacity-80"
                />
                <video
                  ref={previewVideoRef}
                  className="hidden"
                  onTimeUpdate={(e) =>
                    setScrubTime(Math.max(1, Math.floor((e.target as HTMLVideoElement).currentTime)))
                  }
                />
                <span className="absolute bottom-3 left-3 rounded bg-black/80 px-2.5 py-1 font-mono text-xs text-white">
                  {formatMmSs(scrubTime)} / {formatMmSs(bpDuration)}
                </span>
              </div>

              {/* Timeline with Marker Dots */}
              <div className="space-y-2">
                <div className="relative">
                  <input
                    type="range"
                    min={5}
                    max={bpDuration}
                    value={scrubTime}
                    onChange={(e) => setScrubTime(Number(e.target.value))}
                    className="w-full accent-[#e50914]"
                  />
                  <div className="relative h-2 w-full">
                    {bpList.map((bp, idx) => (
                      <span
                        key={idx}
                        title={`${bp.adType} @ ${formatMmSs(bp.timestampSeconds)}`}
                        className={`absolute top-0 h-2 w-2 -translate-x-1/2 rounded-full ${
                          bp.adType === 'L_BAND_STATIC' ? 'bg-[#f59e0b]' : 'bg-[#e50914]'
                        }`}
                        style={{ left: `${Math.min(100, (bp.timestampSeconds / bpDuration) * 100)}%` }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={bpMode === 'AUTO'}
                    onClick={() =>
                      setBpList((prev) =>
                        [...prev, { timestampSeconds: scrubTime, adType: 'MID_ROLL' as const }].sort(
                          (a, b) => a.timestampSeconds - b.timestampSeconds,
                        ),
                      )
                    }
                    className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-3.5 py-1.5 text-xs font-semibold text-[#f9fafb] hover:border-[#e50914] disabled:opacity-40"
                  >
                    + Add Mid-Roll ({formatMmSs(scrubTime)})
                  </button>
                  <button
                    type="button"
                    disabled={bpMode === 'AUTO'}
                    onClick={() =>
                      setBpList((prev) =>
                        [
                          ...prev,
                          { timestampSeconds: scrubTime, adType: 'L_BAND_STATIC' as const },
                        ].sort((a, b) => a.timestampSeconds - b.timestampSeconds),
                      )
                    }
                    className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-3.5 py-1.5 text-xs font-semibold text-[#f59e0b] hover:border-[#f59e0b] disabled:opacity-40"
                  >
                    + Add L-Band ({formatMmSs(scrubTime)})
                  </button>
                </div>
              </div>
            </div>

            {/* Breakpoints Sidebar List */}
            <div className="space-y-3 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-4">
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">Breakpoints</h2>
                <p className="text-xs text-[#a1a1aa]">
                  {bpList.length} scheduled placement{bpList.length !== 1 ? 's' : ''}
                </p>
              </div>

              <div className="space-y-2">
                {bpList.map((bp, idx) => (
                  <div
                    key={`${bp.timestampSeconds}-${bp.adType}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          bp.adType === 'L_BAND_STATIC'
                            ? 'bg-[#f59e0b]/20 text-[#f59e0b]'
                            : 'bg-[#e50914]/20 text-[#e50914]'
                        }`}
                      >
                        {formatMmSs(bp.timestampSeconds)}
                      </span>
                      <div>
                        <p className="font-semibold text-[#f9fafb]">
                          {bp.adType === 'L_BAND_STATIC' ? 'L-band' : 'Mid-roll'}
                        </p>
                        <p className="text-[10px] text-[#a1a1aa]">
                          {bp.adType === 'L_BAND_STATIC' ? 'Squeeze-back 12s' : 'Video ad'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBpList((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#a1a1aa] hover:text-[#e50914]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <p className="pt-2 text-[11px] leading-relaxed text-[#a1a1aa]">
                Custom placements replace the automatic schedule for this episode and immediately
                create biddable PKR AdSlots.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TEAM & ACCESS (Figma 2:66) */}
      {activeTab === 'team' && isOwner && (
        <div className="space-y-6">
          {/* 3 Role Explanation Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              ['Owner', 'Full control, including team permissions and PKR payouts.'],
              ['Manager', 'Publish content and manage ad placements & breakpoints.'],
              ['Uploader', 'Upload and edit video drafts; requires approval to publish.'],
            ].map(([roleName, desc]) => (
              <div
                key={roleName}
                className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#f9fafb]">
                  <Shield className="h-4 w-4 text-[#e50914]" />
                  {roleName}
                </div>
                <p className="text-xs text-[#a1a1aa]">{desc}</p>
              </div>
            ))}
          </div>

          {/* Channel Members Table */}
          <div className="overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e32] p-5">
              <div>
                <h2 className="text-sm font-bold text-[#f9fafb]">Channel members</h2>
                <p className="text-xs text-[#a1a1aa]">
                  {channelDetail?.members.length || 0} active member
                  {channelDetail?.members.length !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="relative w-60">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#a1a1aa]" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] py-1.5 pl-8 pr-3 text-xs text-[#f9fafb]"
                />
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2e2e32] text-[11px] text-[#a1a1aa]">
                <tr>
                  <th className="px-5 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e2e32]">
                {filteredMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#f9fafb]">{m.user.fullName}</p>
                      <p className="text-[11px] text-[#a1a1aa]">{m.user.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[10px] font-bold text-[#f9fafb]">
                        {m.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#22c55e]">
                        • Active
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(m.user.id)}
                        className="rounded p-1.5 text-[#a1a1aa] hover:bg-[#e50914]/15 hover:text-[#e50914]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* PKR Payouts Card */}
          {payouts && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div className="flex items-center gap-3">
                <Wallet className="h-5 w-5 text-[#f59e0b]" />
                <div>
                  <p className="text-sm font-bold text-[#f9fafb]">Channel PKR Ad Payouts</p>
                  <p className="text-xs text-[#a1a1aa]">
                    {payouts.revenueSplitPercent}% creator share across{' '}
                    {payouts.activeWinningBidsCount} winning ad bids
                  </p>
                </div>
              </div>
              <div className="flex gap-6 font-mono">
                <div>
                  <p className="text-[10px] text-[#a1a1aa]">GROSS BIDS</p>
                  <p className="text-base font-bold text-[#f9fafb]">
                    PKR {payouts.grossAdRevenuePkr.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#22c55e]">CHANNEL SHARE</p>
                  <p className="text-base font-bold text-[#22c55e]">
                    PKR {payouts.channelSharePkr.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* NOMINATE NEW TALENT MODAL (Figma 2:71) */}
      {nominateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleNominateTalent}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                  Nominate new talent
                </h3>
                <p className="text-xs text-[#a1a1aa]">
                  Submit a new actor or director for Admin verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNominateOpen(false)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Full name</label>
              <input
                required
                value={nomName}
                onChange={(e) => setNomName(e.target.value)}
                placeholder="Enter full name"
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Credit role</label>
              <select
                value={nomRole}
                onChange={(e) => setNomRole(e.target.value as TalentSummary['roleType'])}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="DIRECTOR">Director</option>
                <option value="ACTOR">Actor</option>
                <option value="WRITER">Writer</option>
                <option value="PRODUCER">Producer</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Bio / Public profile note</label>
              <textarea
                rows={2}
                value={nomBio}
                onChange={(e) => setNomBio(e.target.value)}
                placeholder="Notable work or portfolio link..."
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-3 py-2 text-[11px] text-[#ffe8ba]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
              Nominations are reviewed before credits can be published publicly.
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNominateOpen(false)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Submit nomination
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVITE MEMBER MODAL (Figma 2:76) */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleInviteMember}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f9fafb]">Invite member</h3>
                <p className="text-xs text-[#a1a1aa]">
                  Give a teammate role-based access to {channelDetail?.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Email address</label>
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Enter work email (e.g. uploader@humclassic.pk)"
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Channel role</label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as ChannelRole)}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="UPLOADER">Uploader</option>
                <option value="MANAGER">Manager</option>
                <option value="OWNER">Owner</option>
              </select>
              <p className="mt-1.5 text-[11px] text-[#a1a1aa]">
                Uploaders can upload and edit drafts, but cannot publish.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Send invite
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
