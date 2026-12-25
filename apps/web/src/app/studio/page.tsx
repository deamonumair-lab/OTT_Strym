'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Edit3,
  Eye,
  Film,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Play,
  Plus,
  Scissors,
  Search,
  Shield,
  Trash2,
  Tv,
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
import { DEMO_ART, getDemoStill } from '@/lib/demo-art';

type ChannelRole = 'OWNER' | 'MANAGER' | 'UPLOADER';
type PortalTab = 'dashboard' | 'channel' | 'users';
type MaturityRatingOption = 'Family' | 'PG-13' | '16+' | '18+';

const MATURITY_RATINGS: MaturityRatingOption[] = ['Family', 'PG-13', '16+', '18+'];
const LANGUAGES = ['Urdu', 'Punjabi', 'Sindhi', 'Pashto', 'Balochi', 'English'];

const STUDIO_DEV_PRESETS = [
  { label: 'ARY', email: 'owner@arydigital.pk' },
  { label: 'Hum', email: 'owner@humtv.pk' },
  { label: 'GEO', email: 'owner@geo.pk' },
  { label: 'Indie', email: 'owner@indusindie.pk' },
  { label: 'Mgr', email: 'manager@humtv.pk' },
  { label: 'Upl', email: 'uploader@humtv.pk' },
] as const;

interface ChannelListItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  dealType?: 'LICENSED' | 'REV_SHARE';
  revenueSharePercent?: number;
  role: ChannelRole;
  _count?: { videos: number; series: number; members: number };
}

interface ChannelVideo {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  lane: 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
  type: 'MOVIE' | 'EPISODE' | 'SHORT_FILM';
  seasonId?: string | null;
  episodeNumber?: number | null;
  releaseYear?: number | null;
  language: string;
  maturityRating: string;
  posterUrl?: string | null;
  thumbnailUrl?: string | null;
  status: string;
  transcodeStatus: string;
  hlsManifestUrl?: string | null;
  durationSeconds: number;
  viewCount: number;
  breakpointMode: 'AUTO' | 'CUSTOM';
  categories: Array<{ category: CategoryItem }>;
  tags: Array<{ tag: TagItem }>;
  talentCredits: Array<{ roleType: string; talent: TalentSummary }>;
  adBreakpoints: Array<{
    id: string;
    timestampSeconds: number;
    adType: 'MID_ROLL' | 'L_BAND_STATIC';
  }>;
}

interface ChannelSeason {
  id: string;
  seasonNumber: number;
  title?: string | null;
  releaseYear?: number | null;
  episodes: ChannelVideo[];
}

interface ChannelSeries {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  releaseYear?: number | null;
  language: string;
  maturityRating: string;
  lane: 'PREMIUM_CATALOG' | 'YOUNG_TALENT';
  status: string;
  categories: Array<{ category: CategoryItem }>;
  tags: Array<{ tag: TagItem }>;
  seasons: ChannelSeason[];
}

interface ChannelMemberRow {
  id: string;
  role: ChannelRole;
  user: { id: string; email: string; fullName: string; role?: string };
}

interface ChannelDetail {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  dealType?: 'LICENSED' | 'REV_SHARE';
  revenueSharePercent?: number;
  members: ChannelMemberRow[];
  series: ChannelSeries[];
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

function ratingBadgeStyle(rating: string): string {
  if (rating === 'Family') return 'border-[#22c55e]/40 bg-[#22c55e]/15 text-[#86efac]';
  if (rating === '18+') return 'border-[#e50914]/50 bg-[#e50914]/20 text-[#fca5a5]';
  if (rating === '16+') return 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fde68a]';
  return 'border-[#3f3f46] bg-[#27272a] text-[#e4e4e7]';
}

export default function ChannelPortalPage() {
  const { user, loading: authLoading, logout, devSwitch } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');

  const [channels, setChannels] = useState<ChannelListItem[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [channelDetail, setChannelDetail] = useState<ChannelDetail | null>(null);
  const [payouts, setPayouts] = useState<PayoutSummary | null>(null);

  // Curated taxonomy & verified talent
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [talents, setTalents] = useState<TalentSummary[]>([]);
  const [talentQuery, setTalentQuery] = useState('');

  // Channel > Drama > Season drill-down state
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [channelSubView, setChannelSubView] = useState<'dramas' | 'standalone'>('dramas');
  const [dramaSearch, setDramaSearch] = useState('');

  // Drama Create/Edit Modal
  const [dramaModalOpen, setDramaModalOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<ChannelSeries | null>(null);
  const [sTitle, setSTitle] = useState('');
  const [sSynopsis, setSSynopsis] = useState('');
  const [sPosterUrl, setSPosterUrl] = useState('');
  const [sBackdropUrl, setSBackdropUrl] = useState('');
  const [sRating, setSRating] = useState<MaturityRatingOption>('PG-13');
  const [sLanguage, setSLanguage] = useState('Urdu');
  const [sYear, setSYear] = useState<number>(2026);
  const [sLane, setSLane] = useState<'PREMIUM_CATALOG' | 'YOUNG_TALENT'>('PREMIUM_CATALOG');
  const [sCategoryIds, setSCategoryIds] = useState<string[]>([]);
  const [sTagIds, setSTagIds] = useState<string[]>([]);

  // Episode / Standalone Video Upload Modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [vTitle, setVTitle] = useState('');
  const [vSynopsis, setVSynopsis] = useState('');
  const [vLane, setVLane] = useState<'PREMIUM_CATALOG' | 'YOUNG_TALENT'>('PREMIUM_CATALOG');
  const [vType, setVType] = useState<'MOVIE' | 'EPISODE' | 'SHORT_FILM'>('EPISODE');
  const [vSeasonId, setVSeasonId] = useState<string>('');
  const [vEpisodeNum, setVEpisodeNum] = useState<number>(1);
  const [vRating, setVRating] = useState<MaturityRatingOption>('PG-13');
  const [vLanguage, setVLanguage] = useState('Urdu');
  const [vPosterUrl, setVPosterUrl] = useState('');
  const [vCategoryIds, setVCategoryIds] = useState<string[]>([]);
  const [vTagIds, setVTagIds] = useState<string[]>([]);
  const [vCredits, setVCredits] = useState<
    Array<{ talentId: string; name: string; roleType: TalentSummary['roleType']; verified: boolean }>
  >([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [transcodeStatusLabel, setTranscodeStatusLabel] = useState<string | null>(null);
  const [submittingVideo, setSubmittingVideo] = useState(false);

  // Nominate Talent Modal
  const [nominateOpen, setNominateOpen] = useState(false);
  const [nomName, setNomName] = useState('');
  const [nomRole, setNomRole] = useState<TalentSummary['roleType']>('DIRECTOR');
  const [nomBio, setNomBio] = useState('');

  // Breakpoints Editor Modal (OWNER & MANAGER only)
  const [bpVideo, setBpVideo] = useState<ChannelVideo | null>(null);
  const [bpMode, setBpMode] = useState<'AUTO' | 'CUSTOM'>('CUSTOM');
  const [bpList, setBpList] = useState<
    Array<{ timestampSeconds: number; adType: 'MID_ROLL' | 'L_BAND_STATIC' }>
  >([]);
  const [scrubTime, setScrubTime] = useState(45);

  // Team Management (Users tab)
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<ChannelRole>('UPLOADER');
  const [memberSearch, setMemberSearch] = useState('');

  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeChannelMeta = channels.find((c) => c.id === selectedChannelId);
  const myRole: ChannelRole | 'ADMIN' | null =
    user?.role === 'ADMIN' ? 'ADMIN' : (activeChannelMeta?.role ?? null);
  const canManage = myRole === 'OWNER' || myRole === 'MANAGER' || myRole === 'ADMIN';
  const isOwner = myRole === 'OWNER' || myRole === 'ADMIN';
  const isAuthorized = Boolean(user && (channels.length > 0 || user.role === 'ADMIN'));

  const loadChannels = useCallback(async () => {
    if (!user) return;
    try {
      const list = await apiFetch<ChannelListItem[]>('/channels/my');
      setChannels(list);
      if (list.length > 0) {
        setSelectedChannelId((prev) =>
          list.some((c) => c.id === prev) ? prev : list[0]!.id,
        );
      } else {
        setSelectedChannelId('');
        setChannelDetail(null);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [user]);

  const loadChannelDetail = useCallback(async () => {
    if (!selectedChannelId) return;
    try {
      const detail = await apiFetch<ChannelDetail>(`/channels/${selectedChannelId}`);
      setChannelDetail(detail);
      if (isOwner) {
        apiFetch<PayoutSummary>(`/channels/${selectedChannelId}/payouts`)
          .then(setPayouts)
          .catch(() => setPayouts(null));
      } else {
        setPayouts(null);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [selectedChannelId, isOwner]);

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
    setSelectedSeriesId(null);
    void loadChannelDetail();
  }, [loadChannelDetail]);

  const selectedSeries = useMemo(
    () => channelDetail?.series.find((s) => s.id === selectedSeriesId) ?? null,
    [channelDetail?.series, selectedSeriesId],
  );

  useEffect(() => {
    if (selectedSeries && selectedSeries.seasons.length > 0) {
      setSelectedSeasonId((prev) =>
        selectedSeries.seasons.some((s) => s.id === prev) ? prev : selectedSeries.seasons[0]!.id,
      );
    } else {
      setSelectedSeasonId('');
    }
  }, [selectedSeries]);

  const standaloneVideos = useMemo(
    () => (channelDetail?.videos ?? []).filter((v) => !v.seasonId),
    [channelDetail?.videos],
  );

  const totalViews = useMemo(
    () => (channelDetail?.videos ?? []).reduce((sum, v) => sum + (v.viewCount || 0), 0),
    [channelDetail?.videos],
  );

  const publishedCount = useMemo(
    () => (channelDetail?.videos ?? []).filter((v) => v.status === 'PUBLISHED').length,
    [channelDetail?.videos],
  );

  // --- Handlers ---

  const handleSwitchPreset = async (email: string) => {
    setSwitchingAccount(true);
    setError(null);
    setNotice(null);
    try {
      await devSwitch({ email });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSwitchingAccount(false);
    }
  };

  const openDramaModal = (series?: ChannelSeries) => {
    if (series) {
      setEditingSeries(series);
      setSTitle(series.title);
      setSSynopsis(series.synopsis);
      setSPosterUrl(series.posterUrl || '');
      setSBackdropUrl(series.backdropUrl || '');
      setSRating(
        (MATURITY_RATINGS.includes(series.maturityRating as MaturityRatingOption)
          ? series.maturityRating
          : 'PG-13') as MaturityRatingOption,
      );
      setSLanguage(series.language || 'Urdu');
      setSYear(series.releaseYear || 2026);
      setSLane(series.lane);
      setSCategoryIds(series.categories.map((c) => c.category.id));
      setSTagIds(series.tags.map((t) => t.tag.id));
    } else {
      setEditingSeries(null);
      setSTitle('');
      setSSynopsis('');
      setSPosterUrl('');
      setSBackdropUrl('');
      setSRating('PG-13');
      setSLanguage('Urdu');
      setSYear(2026);
      setSLane('PREMIUM_CATALOG');
      setSCategoryIds(categories[0] ? [categories[0].id] : []);
      setSTagIds([]);
    }
    setDramaModalOpen(true);
  };

  const handleSaveDrama = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedChannelId) return;
    if (sCategoryIds.length === 0) {
      setError('Select at least one curated category.');
      return;
    }
    setError(null);
    try {
      const payload = {
        title: sTitle.trim(),
        synopsis: sSynopsis.trim(),
        posterUrl: sPosterUrl.trim() || undefined,
        backdropUrl: sBackdropUrl.trim() || undefined,
        releaseYear: Number(sYear),
        language: sLanguage,
        maturityRating: sRating,
        lane: sLane,
        categoryIds: sCategoryIds,
        tagIds: sTagIds,
      };
      if (editingSeries) {
        await apiFetch(`/channels/${selectedChannelId}/series/${editingSeries.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice(`Updated drama "${sTitle}" (${sRating}).`);
      } else {
        const created = await apiFetch<{ id: string }>(`/channels/${selectedChannelId}/series`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Created drama "${sTitle}" with Season 1 ready for episodes.`);
        setSelectedSeriesId(created.id);
      }
      setDramaModalOpen(false);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddSeason = async (series: ChannelSeries) => {
    if (!selectedChannelId) return;
    const nextNum =
      series.seasons.length > 0
        ? Math.max(...series.seasons.map((s) => s.seasonNumber)) + 1
        : 1;
    setError(null);
    try {
      const created = await apiFetch<{ id: string }>(
        `/channels/${selectedChannelId}/series/${series.id}/seasons`,
        {
          method: 'POST',
          body: JSON.stringify({
            seasonNumber: nextNum,
            title: `Season ${nextNum}`,
            releaseYear: new Date().getFullYear(),
          }),
        },
      );
      setNotice(`Added Season ${nextNum} to "${series.title}".`);
      setSelectedSeasonId(created.id);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openUploadModal = (opts?: {
    series?: ChannelSeries;
    season?: ChannelSeason;
    type?: 'MOVIE' | 'EPISODE' | 'SHORT_FILM';
  }) => {
    if (opts?.series && opts?.season) {
      const nextEp =
        opts.season.episodes.length > 0
          ? Math.max(...opts.season.episodes.map((e) => e.episodeNumber || 0)) + 1
          : 1;
      setVTitle(`${opts.series.title} — Episode ${nextEp}`);
      setVSynopsis(opts.series.synopsis);
      setVLane(opts.series.lane);
      setVType('EPISODE');
      setVSeasonId(opts.season.id);
      setVEpisodeNum(nextEp);
      setVRating(
        (MATURITY_RATINGS.includes(opts.series.maturityRating as MaturityRatingOption)
          ? opts.series.maturityRating
          : 'PG-13') as MaturityRatingOption,
      );
      setVLanguage(opts.series.language || 'Urdu');
      setVPosterUrl(opts.series.posterUrl || '');
      setVCategoryIds(opts.series.categories.map((c) => c.category.id));
      setVTagIds(opts.series.tags.map((t) => t.tag.id));
    } else {
      const t = opts?.type ?? 'MOVIE';
      setVTitle('');
      setVSynopsis('');
      setVLane(t === 'SHORT_FILM' ? 'YOUNG_TALENT' : 'PREMIUM_CATALOG');
      setVType(t);
      setVSeasonId('');
      setVEpisodeNum(1);
      setVRating('PG-13');
      setVLanguage('Urdu');
      setVPosterUrl('');
      setVCategoryIds(categories[0] ? [categories[0].id] : []);
      setVTagIds([]);
    }
    setVCredits([]);
    setVideoFile(null);
    setUploadProgress(0);
    setTranscodeStatusLabel(null);
    setUploadModalOpen(true);
  };

  const pollTranscodeStatus = (videoId: string) => {
    const interval = window.setInterval(async () => {
      try {
        const status = await apiFetch<{
          transcodeStatus: string;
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
    if (!vTitle.trim() || !vSynopsis.trim()) {
      setError('Enter both Title and Synopsis.');
      return;
    }
    if (vCategoryIds.length === 0) {
      setError('Select at least one curated Category.');
      return;
    }

    setError(null);
    setSubmittingVideo(true);
    setUploadProgress(0);

    try {
      const created = await apiFetch<{ id: string; title: string }>(
        `/channels/${selectedChannelId}/videos`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: vTitle.trim(),
            synopsis: vSynopsis.trim(),
            lane: vLane,
            type: vLane === 'YOUNG_TALENT' ? 'SHORT_FILM' : vType,
            seasonId: vSeasonId || undefined,
            episodeNumber: vSeasonId ? Number(vEpisodeNum) : undefined,
            releaseYear: new Date().getFullYear(),
            language: vLanguage,
            maturityRating: vRating,
            posterUrl: vPosterUrl.trim() || undefined,
            categoryIds: vCategoryIds,
            tagIds: vTagIds,
            talentCredits: vCredits.map((c, idx) => ({
              talentId: c.talentId,
              roleType: c.roleType,
              billingOrder: idx + 1,
            })),
          }),
        },
      );

      if (videoFile) {
        setTranscodeStatusLabel('PROCESSING');
        await uploadFileWithProgress(created.id, videoFile);
        pollTranscodeStatus(created.id);
      }

      if (publishImmediately && canManage) {
        await apiFetch(`/channels/${selectedChannelId}/videos/${created.id}/publish`, {
          method: 'POST',
        });
        setNotice(`"${created.title}" uploaded & published!`);
      } else {
        setNotice(`Saved draft "${created.title}"${!canManage ? ' (pending Manager/Owner approval)' : ''}.`);
      }

      setUploadModalOpen(false);
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmittingVideo(false);
    }
  };

  const handlePublishToggle = async (v: ChannelVideo) => {
    if (!selectedChannelId) return;
    setError(null);
    try {
      const action = v.status === 'PUBLISHED' ? 'unpublish' : 'publish';
      await apiFetch(`/channels/${selectedChannelId}/videos/${v.id}/${action}`, {
        method: 'POST',
      });
      setNotice(
        action === 'publish'
          ? v.lane === 'YOUNG_TALENT'
            ? `"${v.title}" submitted to Admin Moderation Queue.`
            : `"${v.title}" is now LIVE on Strym.`
          : `"${v.title}" unpublished back to DRAFT.`,
      );
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleNominateTalent = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiFetch<TalentSummary>('/talent/nominate', {
        method: 'POST',
        body: JSON.stringify({
          name: nomName.trim(),
          roleType: nomRole,
          bio: nomBio.trim() || undefined,
        }),
      });
      setTalents((prev) => [created, ...prev]);
      setVCredits((prev) => [
        ...prev,
        { talentId: created.id, name: created.name, roleType: created.roleType, verified: false },
      ]);
      setNomName('');
      setNomBio('');
      setNominateOpen(false);
      setNotice(`Nominated "${created.name}" (Pending Admin Verification).`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openBreakpointsModal = (v: ChannelVideo) => {
    setBpVideo(v);
    setBpMode(v.breakpointMode);
    setBpList(
      v.adBreakpoints.map((b) => ({
        timestampSeconds: b.timestampSeconds,
        adType: b.adType,
      })),
    );
    setScrubTime(Math.min(45, Math.max(15, Math.floor((v.durationSeconds || 600) * 0.1))));
  };

  const handleSaveBreakpoints = async () => {
    if (!bpVideo) return;
    setError(null);
    try {
      await apiFetch(`/ads/videos/${bpVideo.id}/breakpoints`, {
        method: 'PUT',
        body: JSON.stringify({ mode: bpMode, breakpoints: bpList }),
      });
      setNotice(`Saved ${bpMode} ad breakpoints for "${bpVideo.title}".`);
      setBpVideo(null);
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
        body: JSON.stringify({ email: memberEmail.trim(), role: memberRole }),
      });
      setNotice(`Updated ${memberEmail.trim()} as ${memberRole}.`);
      setMemberEmail('');
      setInviteOpen(false);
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
      setNotice('Member removed from channel.');
      await loadChannelDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const filteredSeries = useMemo(() => {
    const q = dramaSearch.trim().toLowerCase();
    return (channelDetail?.series ?? []).filter((s) =>
      q ? s.title.toLowerCase().includes(q) || s.synopsis.toLowerCase().includes(q) : true,
    );
  }, [channelDetail?.series, dramaSearch]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (channelDetail?.members ?? []).filter((m) =>
      q
        ? m.user.fullName.toLowerCase().includes(q) ||
          m.user.email.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q)
        : true,
    );
  }, [channelDetail?.members, memberSearch]);

  const headerTabs: Array<{
    id: PortalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'channel', label: 'Channel', icon: Tv },
    { id: 'users', label: 'Users', icon: Users },
  ];

  // Dedicated Channel Portal Top Header (NO Sidebar, "Channel Portal" under STRYM logo)
  const renderHeader = () => (
    <header className="sticky top-0 z-40 border-b border-[#2e2e32] bg-[#0f0f0f]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: STRYM Logo with "Channel Portal" underneath */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setSelectedSeriesId(null);
            }}
            className="group flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e50914] text-white shadow-md shadow-[#e50914]/30 transition group-hover:scale-105">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="font-display text-lg font-extrabold tracking-tight text-[#f9fafb]">
                STRYM
              </span>
              <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
                Channel Portal
              </span>
            </div>
          </button>

          {channels.length > 1 && (
            <select
              value={selectedChannelId}
              onChange={(e) => setSelectedChannelId(e.target.value)}
              className="hidden rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] outline-none sm:block"
            >
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} ({ch.role})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Center: Top Navigation Tabs (Dashboard, Channel, Users) */}
        {isAuthorized && (
          <nav className="hidden items-center gap-1 md:flex">
            {headerTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id !== 'channel') setSelectedSeriesId(null);
                  }}
                  className={`relative flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
                    active
                      ? 'bg-[#27272a] text-[#f9fafb]'
                      : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#f9fafb]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#e50914]' : 'text-[#a1a1aa]'}`} />
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-[#e50914]" />
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right: Role Badge + Dev Studio Switcher + Viewer Link + Profile */}
        <div className="flex items-center gap-2.5">
          {myRole && (
            <span className="hidden items-center gap-1 rounded-md border border-[#2e2e32] bg-[#18181b] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#14b8a6] sm:inline-flex">
              <Shield className="h-3 w-3" />
              {myRole}
            </span>
          )}

          {process.env.NODE_ENV !== 'production' && (
            <div className="hidden items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#18181b] p-1 xl:flex">
              {STUDIO_DEV_PRESETS.map((p) => {
                const active = user?.email === p.email;
                return (
                  <button
                    key={p.email}
                    type="button"
                    disabled={switchingAccount}
                    onClick={() => void handleSwitchPreset(p.email)}
                    className={`rounded px-2 py-1 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-[#e50914] text-white'
                        : 'text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}

          <Link
            href="/"
            className="hidden items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#18181b] px-2.5 py-1.5 text-[11px] font-medium text-[#a1a1aa] transition hover:bg-[#27272a] hover:text-white sm:inline-flex"
          >
            <Tv className="h-3.5 w-3.5" />
            Viewer
          </Link>

          {user ? (
            <div className="flex items-center gap-2 pl-1">
              <img
                src={DEMO_ART.channelAvatar}
                alt={user.fullName}
                title={`${user.fullName} (${user.email})`}
                className="h-8 w-8 rounded-full border border-[#2e2e32] object-cover"
              />
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                className="rounded-lg p-1.5 text-[#a1a1aa] transition hover:bg-[#27272a] hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-[#e50914] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Tabs */}
      {isAuthorized && (
        <div className="flex items-center gap-1 border-t border-[#2e2e32] px-4 py-2 md:hidden">
          {headerTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  active ? 'bg-[#e50914] text-white' : 'bg-[#18181b] text-[#a1a1aa]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );

  // Access gate
  if (!authLoading && !isAuthorized) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#f9fafb]">
        {renderHeader()}
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-8 shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#e50914]/15 text-[#e50914]">
              <Clapperboard className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-[#f9fafb]">
              Strym Channel Portal
            </h1>
            <p className="mt-2 text-sm text-[#a1a1aa]">
              Sign in with a Studio Owner, Manager, or Uploader account to manage Dramas, Episodes,
              posters, maturity ratings, ad breakpoints, and channel team roles.
            </p>

            {process.env.NODE_ENV !== 'production' && (
              <div className="mt-6 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                  Dev Quick Sign-In (Studio Accounts)
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {STUDIO_DEV_PRESETS.map((p) => (
                    <button
                      key={p.email}
                      type="button"
                      disabled={switchingAccount}
                      onClick={() => void handleSwitchPreset(p.email)}
                      className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3.5 py-2 text-xs font-semibold text-[#f9fafb] transition hover:border-[#e50914] hover:bg-[#27272a]"
                    >
                      {p.label} ({p.email.split('@')[0]})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                href="/login"
                className="rounded-lg bg-[#e50914] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Sign In with Credentials
              </Link>
              <Link
                href="/"
                className="rounded-lg border border-[#2e2e32] px-5 py-2.5 text-xs font-semibold text-[#a1a1aa] hover:text-white"
              >
                Back to Strym
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeSeason =
    selectedSeries?.seasons.find((s) => s.id === selectedSeasonId) ??
    selectedSeries?.seasons[0] ??
    null;

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-[#f9fafb]">
      {renderHeader()}

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Studio Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2e2e32] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
              <span className="text-[#e50914]">{channelDetail?.name || 'Channel Studio'}</span>
              <span>•</span>
              <span>Role: {myRole}</span>
              <span>•</span>
              <span>
                {channelDetail?.dealType === 'LICENSED'
                  ? 'Strym Licensed (100% Platform)'
                  : `Partner Rev-Share (${channelDetail?.revenueSharePercent ?? 70}% Channel)`}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#f9fafb] sm:text-3xl">
              {activeTab === 'dashboard' && 'Channel Dashboard'}
              {activeTab === 'channel' &&
                (selectedSeries ? `${selectedSeries.title}` : 'Channel Library (Dramas & Videos)')}
              {activeTab === 'users' && 'Channel Users & Roles'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canManage && activeTab !== 'users' && (
              <button
                type="button"
                onClick={() => openDramaModal()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#18181b] px-3.5 py-2.5 text-xs font-semibold text-[#f9fafb] transition hover:border-[#e50914]"
              >
                <Plus className="h-4 w-4 text-[#e50914]" />
                New Drama / Series
              </button>
            )}

            {activeTab === 'users' && isOwner ? (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                <UserPlus className="h-4 w-4" />
                Add Channel User
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  selectedSeries && activeSeason
                    ? openUploadModal({ series: selectedSeries, season: activeSeason })
                    : openUploadModal({ type: 'MOVIE' })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-[#e50914]/25 transition hover:bg-[#f6121d]"
              >
                <UploadCloud className="h-4 w-4" />
                {selectedSeries ? 'Upload Episode' : 'Upload Movie / Short'}
              </button>
            )}
          </div>
        </div>

        {/* Notices */}
        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#22c55e]/35 bg-[#22c55e]/10 px-4 py-3 text-xs text-[#86efac]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22c55e]" />
              <span>{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e50914]/45 bg-[#e50914]/10 px-4 py-3 text-xs text-[#fca5a5]">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1: DASHBOARD                                                  */}
        {/* ================================================================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                  <span>Dramas / Series</span>
                  <Layers className="h-4 w-4 text-[#e50914]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {channelDetail?.series.length ?? 0}
                </p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {standaloneVideos.length} standalone movies &amp; short films
                </p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                  <span>Published Videos</span>
                  <Film className="h-4 w-4 text-[#22c55e]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {publishedCount}{' '}
                  <span className="text-sm font-normal text-[#a1a1aa]">
                    / {channelDetail?.videos.length ?? 0}
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#22c55e]">Live HLS streams in MinIO</p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                  <span>Total Channel Views</span>
                  <Eye className="h-4 w-4 text-[#14b8a6]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {totalViews.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-[#14b8a6]">
                  Across all episodes, movies &amp; shorts
                </p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                  <span>{isOwner ? 'Estimated Ad Revenue Share' : 'Channel Team'}</span>
                  {isOwner ? (
                    <Wallet className="h-4 w-4 text-[#f59e0b]" />
                  ) : (
                    <Users className="h-4 w-4 text-[#f59e0b]" />
                  )}
                </div>
                {isOwner ? (
                  <>
                    <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                      Rs {(payouts?.channelSharePkr ?? 0).toLocaleString()}
                    </p>
                    <p className="mt-1 text-xs text-[#f59e0b]">
                      {channelDetail?.dealType === 'LICENSED'
                        ? 'Licensed deal (0% rev-share)'
                        : `${channelDetail?.revenueSharePercent ?? 70}% partner share`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                      {channelDetail?.members.length ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#a1a1aa]">Active studio team members</p>
                  </>
                )}
              </div>
            </div>

            {/* Dramas Overview + Recent Videos */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#f9fafb]">
                    Channel Dramas &amp; Series
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('channel')}
                    className="text-xs font-semibold text-[#e50914] hover:underline"
                  >
                    Open Channel Library →
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(channelDetail?.series ?? []).slice(0, 4).map((s, idx) => {
                    const epCount = s.seasons.reduce((acc, sn) => acc + sn.episodes.length, 0);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSeriesId(s.id);
                          setActiveTab('channel');
                        }}
                        className="group flex items-center gap-3 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-3 text-left transition hover:border-[#e50914]"
                      >
                        <img
                          src={getDemoStill({ posterUrl: s.posterUrl, lane: s.lane }, idx)}
                          alt={s.title}
                          className="h-16 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#f9fafb] group-hover:text-[#e50914]">
                            {s.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${ratingBadgeStyle(s.maturityRating)}`}
                            >
                              {s.maturityRating}
                            </span>
                            <span className="text-[11px] text-[#a1a1aa]">
                              {s.seasons.length} Season{s.seasons.length === 1 ? '' : 's'} •{' '}
                              {epCount} Ep{epCount === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-[#71717a]" />
                      </button>
                    );
                  })}

                  {(channelDetail?.series ?? []).length === 0 && (
                    <div className="col-span-full rounded-xl border border-dashed border-[#2e2e32] p-6 text-center text-xs text-[#a1a1aa]">
                      No dramas created under this studio yet.
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#f9fafb]">
                    Recent Uploads
                  </h2>
                  <span className="text-[11px] text-[#a1a1aa]">
                    {channelDetail?.videos.length ?? 0} total
                  </span>
                </div>
                <div className="mt-4 space-y-2.5">
                  {(channelDetail?.videos ?? []).slice(0, 5).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#f9fafb]">{v.title}</p>
                        <p className="mt-0.5 text-[10px] text-[#a1a1aa]">
                          {v.type.replace('_', ' ')} • {formatDuration(v.durationSeconds)} •{' '}
                          {v.viewCount.toLocaleString()} views
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          v.status === 'PUBLISHED'
                            ? 'bg-[#22c55e]/15 text-[#22c55e]'
                            : v.status === 'PENDING_REVIEW'
                              ? 'bg-[#f59e0b]/15 text-[#f59e0b]'
                              : 'bg-[#27272a] text-[#a1a1aa]'
                        }`}
                      >
                        {v.status === 'PUBLISHED' ? 'LIVE' : v.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: CHANNEL (Dramas > Episodes + Standalone Movies/Shorts)     */}
        {/* ================================================================= */}
        {activeTab === 'channel' && !selectedSeries && (
          <div className="space-y-5">
            {/* Sub-switch: Dramas (Series) vs Standalone Movies & Short Films */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChannelSubView('dramas')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    channelSubView === 'dramas'
                      ? 'bg-[#e50914] text-white'
                      : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  Dramas / Series ({channelDetail?.series.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setChannelSubView('standalone')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    channelSubView === 'standalone'
                      ? 'bg-[#e50914] text-white'
                      : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  Movies &amp; Short Films ({standaloneVideos.length})
                </button>
              </div>

              {channelSubView === 'dramas' && (
                <div className="flex items-center rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5">
                  <Search className="mr-2 h-3.5 w-3.5 text-[#a1a1aa]" />
                  <input
                    type="text"
                    value={dramaSearch}
                    onChange={(e) => setDramaSearch(e.target.value)}
                    placeholder="Search dramas..."
                    className="w-44 bg-transparent text-xs text-[#f9fafb] placeholder-[#71717a] outline-none"
                  />
                </div>
              )}
            </div>

            {/* DRAMAS GRID */}
            {channelSubView === 'dramas' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredSeries.map((s, idx) => {
                  const epCount = s.seasons.reduce((acc, sn) => acc + sn.episodes.length, 0);
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b] transition hover:border-[#3f3f46]"
                    >
                      <div>
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0f0f0f]">
                          <img
                            src={getDemoStill(
                              { posterUrl: s.posterUrl || s.backdropUrl, lane: s.lane },
                              idx,
                            )}
                            alt={s.title}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#18181b] via-transparent to-transparent" />
                          <div className="absolute left-3 top-3 flex items-center gap-1.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold backdrop-blur ${ratingBadgeStyle(s.maturityRating)}`}
                            >
                              {s.maturityRating}
                            </span>
                            <span className="rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-[#e4e4e7]">
                              {s.language} • {s.releaseYear || 2026}
                            </span>
                          </div>
                        </div>

                        <div className="p-4">
                          <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                            {s.title}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs text-[#a1a1aa]">{s.synopsis}</p>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {s.categories.map(({ category }) => (
                              <span
                                key={category.id}
                                className="rounded-md bg-[#27272a] px-2 py-0.5 text-[10px] font-semibold text-[#e4e4e7]"
                              >
                                {category.name}
                              </span>
                            ))}
                            {s.tags.slice(0, 3).map(({ tag }) => (
                              <span
                                key={tag.id}
                                className="rounded-md border border-[#2e2e32] px-2 py-0.5 text-[10px] text-[#a1a1aa]"
                              >
                                #{tag.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[#2e2e32] bg-[#0f0f0f]/60 px-4 py-3">
                        <span className="text-xs font-medium text-[#a1a1aa]">
                          {s.seasons.length} Season{s.seasons.length === 1 ? '' : 's'} •{' '}
                          <strong className="text-[#f9fafb]">{epCount}</strong> Episode
                          {epCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex items-center gap-2">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openDramaModal(s)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#18181b] px-2.5 py-1.5 text-[11px] font-semibold text-[#d4d4d8] hover:text-white"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedSeriesId(s.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#e50914] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#f6121d]"
                          >
                            Episodes
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredSeries.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-dashed border-[#2e2e32] bg-[#18181b] p-12 text-center text-xs text-[#a1a1aa]">
                    No dramas in this studio yet. Click{' '}
                    <strong className="text-[#f9fafb]">+ New Drama / Series</strong> to create one
                    with its poster, curated category, and maturity rating.
                  </div>
                )}
              </div>
            )}

            {/* STANDALONE MOVIES & SHORT FILMS */}
            {channelSubView === 'standalone' && (
              <div className="overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#2e2e32] bg-[#0f0f0f] text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                      <tr>
                        <th className="px-4 py-3.5">Title &amp; Metadata</th>
                        <th className="px-4 py-3.5">Type &amp; Rating</th>
                        <th className="px-4 py-3.5">HLS &amp; Duration</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2e2e32]">
                      {standaloneVideos.map((v) => (
                        <tr key={v.id} className="hover:bg-[#27272a]/30">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-[#f9fafb]">{v.title}</p>
                            <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                              {v.categories.map((c) => c.category.name).join(', ') || 'Uncategorized'}
                              {' • '}
                              {v.viewCount.toLocaleString()} views
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-[#27272a] px-2 py-0.5 text-[10px] font-semibold text-[#e4e4e7]">
                                {v.type.replace('_', ' ')}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${ratingBadgeStyle(v.maturityRating)}`}
                              >
                                {v.maturityRating}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[11px] text-[#a1a1aa]">
                            {v.transcodeStatus} • {formatDuration(v.durationSeconds)}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                v.status === 'PUBLISHED'
                                  ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                  : v.status === 'PENDING_REVIEW'
                                    ? 'bg-[#f59e0b]/15 text-[#f59e0b]'
                                    : 'bg-[#27272a] text-[#a1a1aa]'
                              }`}
                            >
                              {v.status}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Link
                                href={`/watch/${v.slug}`}
                                className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#d4d4d8] hover:text-white"
                              >
                                Watch
                              </Link>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openBreakpointsModal(v)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#f59e0b] hover:border-[#f59e0b]"
                                  >
                                    <Scissors className="h-3 w-3" />
                                    Ads ({v.adBreakpoints.length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handlePublishToggle(v)}
                                    className="rounded-lg bg-[#27272a] px-2.5 py-1 text-[11px] font-semibold text-[#f9fafb] hover:bg-[#e50914]"
                                  >
                                    {v.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {standaloneVideos.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#a1a1aa]">
                            No standalone movies or short films in this channel yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2 DRILL-DOWN: CHANNEL > DRAMA > SEASONS & EPISODES            */}
        {/* ================================================================= */}
        {activeTab === 'channel' && selectedSeries && (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => setSelectedSeriesId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a1a1aa] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to All Dramas
            </button>

            {/* Drama Header Card */}
            <div className="flex flex-col gap-5 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 md:flex-row">
              <img
                src={getDemoStill(
                  { posterUrl: selectedSeries.posterUrl || selectedSeries.backdropUrl, lane: selectedSeries.lane },
                  0,
                )}
                alt={selectedSeries.title}
                className="h-44 w-full shrink-0 rounded-xl border border-[#2e2e32] object-cover md:w-72"
              />
              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold ${ratingBadgeStyle(selectedSeries.maturityRating)}`}
                    >
                      {selectedSeries.maturityRating}
                    </span>
                    <span className="rounded bg-[#27272a] px-2 py-0.5 text-[10px] font-semibold text-[#d4d4d8]">
                      {selectedSeries.language} • {selectedSeries.releaseYear || 2026}
                    </span>
                    {selectedSeries.categories.map(({ category }) => (
                      <span
                        key={category.id}
                        className="rounded bg-[#e50914]/15 px-2 py-0.5 text-[10px] font-semibold text-[#fca5a5]"
                      >
                        {category.name}
                      </span>
                    ))}
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#f9fafb]">
                    {selectedSeries.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#a1a1aa]">
                    {selectedSeries.synopsis}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => openDramaModal(selectedSeries)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] hover:border-[#e50914]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Poster / Rating / Category
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAddSeason(selectedSeries)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 text-xs font-semibold text-[#14b8a6] hover:border-[#14b8a6]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Season
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Season Selector + Episodes Table */}
            <div className="overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e32] px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedSeries.seasons.map((sn) => (
                    <button
                      key={sn.id}
                      type="button"
                      onClick={() => setSelectedSeasonId(sn.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeSeason?.id === sn.id
                          ? 'bg-[#e50914] text-white'
                          : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      Season {sn.seasonNumber} ({sn.episodes.length} Ep)
                    </button>
                  ))}
                </div>

                {activeSeason && (
                  <button
                    type="button"
                    onClick={() =>
                      openUploadModal({ series: selectedSeries, season: activeSeason })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Episode to Season {activeSeason.seasonNumber}
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2e2e32] bg-[#0f0f0f] text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    <tr>
                      <th className="px-5 py-3">Ep #</th>
                      <th className="px-5 py-3">Episode Title</th>
                      <th className="px-5 py-3">Duration &amp; HLS</th>
                      <th className="px-5 py-3">Views</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2e2e32]">
                    {(activeSeason?.episodes ?? []).map((ep) => (
                      <tr key={ep.id} className="hover:bg-[#27272a]/30">
                        <td className="px-5 py-3.5 font-mono font-bold text-[#f59e0b]">
                          EP {ep.episodeNumber ?? '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#f9fafb]">{ep.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                            {ep.maturityRating} • Breakpoints: {ep.breakpointMode} (
                            {ep.adBreakpoints.length})
                          </p>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[11px] text-[#a1a1aa]">
                          {formatDuration(ep.durationSeconds)} •{' '}
                          <span
                            className={
                              ep.transcodeStatus === 'READY'
                                ? 'text-[#22c55e]'
                                : 'text-[#f59e0b]'
                            }
                          >
                            {ep.transcodeStatus}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[#e4e4e7]">
                          {ep.viewCount.toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              ep.status === 'PUBLISHED'
                                ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                : 'bg-[#27272a] text-[#a1a1aa]'
                            }`}
                          >
                            {ep.status === 'PUBLISHED' ? 'LIVE' : ep.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/watch/${ep.slug}`}
                              className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#d4d4d8] hover:text-white"
                            >
                              Watch
                            </Link>
                            {canManage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openBreakpointsModal(ep)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#f59e0b] hover:border-[#f59e0b]"
                                >
                                  <Scissors className="h-3 w-3" />
                                  Ad Breaks
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePublishToggle(ep)}
                                  className="rounded-lg bg-[#27272a] px-2.5 py-1 text-[11px] font-semibold text-[#f9fafb] hover:bg-[#e50914]"
                                >
                                  {ep.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                                </button>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-[#71717a]">
                                <Lock className="h-3 w-3" />
                                Uploader
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}

                    {(activeSeason?.episodes ?? []).length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#a1a1aa]">
                          No episodes uploaded in this season yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: USERS (Owner, Manager, Uploader RBAC Management)           */}
        {/* ================================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            {/* Role Permissions Overview Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[#e50914]/35 bg-[#18181b] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#e50914]">OWNER</p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Full studio control: manage team users, view PKR revenue payouts, create dramas,
                  set ad breakpoints, and publish/unpublish episodes.
                </p>
              </div>
              <div className="rounded-2xl border border-[#f59e0b]/35 bg-[#18181b] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#f59e0b]">MANAGER</p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Editorial control: create/edit dramas, posters, ratings &amp; categories, set
                  CUSTOM/AUTO ad breakpoints, and approve/publish Uploader drafts.
                </p>
              </div>
              <div className="rounded-2xl border border-[#14b8a6]/35 bg-[#18181b] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#14b8a6]">
                  UPLOADER
                </p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Ingestion role: upload episode video files as drafts and nominate cast/crew;
                  requires Manager or Owner approval to publish live.
                </p>
              </div>
            </div>

            {/* Members Table */}
            <div className="overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e32] px-5 py-4">
                <h2 className="font-display text-base font-bold text-[#f9fafb]">
                  Studio Team ({filteredMembers.length})
                </h2>
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5">
                    <Search className="mr-2 h-3.5 w-3.5 text-[#a1a1aa]" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Filter by name, email, role..."
                      className="w-48 bg-transparent text-xs text-[#f9fafb] placeholder-[#71717a] outline-none"
                    />
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setInviteOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Add User
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2e2e32] bg-[#0f0f0f] text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    <tr>
                      <th className="px-5 py-3">User</th>
                      <th className="px-5 py-3">Email</th>
                      <th className="px-5 py-3">Studio Role</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2e2e32]">
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="hover:bg-[#27272a]/30">
                        <td className="px-5 py-3.5 font-semibold text-[#f9fafb]">
                          {m.user.fullName}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[11px] text-[#a1a1aa]">
                          {m.user.email}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              m.role === 'OWNER'
                                ? 'bg-[#e50914]/15 text-[#ff6b72]'
                                : m.role === 'MANAGER'
                                  ? 'bg-[#f59e0b]/15 text-[#fbbf24]'
                                  : 'bg-[#14b8a6]/15 text-[#2dd4bf]'
                            }`}
                          >
                            {m.role}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isOwner ? (
                            <button
                              type="button"
                              onClick={() => void handleRemoveMember(m.user.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#a1a1aa] hover:border-[#e50914] hover:text-[#e50914]"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#71717a]">Owner only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =================================================================== */}
      {/* MODAL 1: CREATE / EDIT DRAMA (Poster, Category, Rating, Tags)       */}
      {/* =================================================================== */}
      {dramaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                {editingSeries ? `Edit Drama: ${editingSeries.title}` : 'Create New Drama / Series'}
              </h2>
              <button
                type="button"
                onClick={() => setDramaModalOpen(false)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDrama} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Drama Title</label>
                <input
                  required
                  value={sTitle}
                  onChange={(e) => setSTitle(e.target.value)}
                  placeholder="e.g. Dar-e-Nijaat"
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-sm text-[#f9fafb] outline-none focus:border-[#e50914]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Maturity Rating
                  </label>
                  <select
                    value={sRating}
                    onChange={(e) => setSRating(e.target.value as MaturityRatingOption)}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 text-xs font-bold text-[#f9fafb]"
                  >
                    {MATURITY_RATINGS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">Language</label>
                  <select
                    value={sLanguage}
                    onChange={(e) => setSLanguage(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 text-xs text-[#f9fafb]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">Release Year</label>
                  <input
                    type="number"
                    min={1960}
                    max={2035}
                    value={sYear}
                    onChange={(e) => setSYear(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 font-mono text-xs text-[#f9fafb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Poster Image URL
                  </label>
                  <input
                    type="url"
                    value={sPosterUrl}
                    onChange={(e) => setSPosterUrl(e.target.value)}
                    placeholder="https://... or http://localhost:9000/ott-media/..."
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Backdrop Banner URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={sBackdropUrl}
                    onChange={(e) => setSBackdropUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Synopsis</label>
                <textarea
                  required
                  rows={3}
                  value={sSynopsis}
                  onChange={(e) => setSSynopsis(e.target.value)}
                  placeholder="Write the storyline for this drama..."
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2 text-xs text-[#f9fafb] outline-none"
                />
              </div>

              {/* Strictly Curated Categories */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Curated Categories (Select at least 1 — Admin managed)
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const checked = sCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSCategoryIds((prev) =>
                            checked ? prev.filter((id) => id !== cat.id) : [...prev, cat.id],
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          checked
                            ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                            : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Strictly Curated Tags */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Curated Tags</label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const checked = sTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() =>
                          setSTagIds((prev) =>
                            checked ? prev.filter((id) => id !== tag.id) : [...prev, tag.id],
                          )
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                          checked
                            ? 'border-[#14b8a6] bg-[#14b8a6]/20 text-[#2dd4bf]'
                            : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                        }`}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDramaModalOpen(false)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  {editingSeries ? 'Save Drama Changes' : 'Create Drama'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: UPLOAD EPISODE / MOVIE / SHORT FILM                        */}
      {/* =================================================================== */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                {vSeasonId ? 'Upload New Episode' : 'Upload Movie / Short Film'}
              </h2>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#e4e4e7]">Title</label>
                  <input
                    value={vTitle}
                    onChange={(e) => setVTitle(e.target.value)}
                    placeholder="e.g. Episode 02 — The Turning Point"
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                  />
                </div>
                {vSeasonId ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#e4e4e7]">Episode #</label>
                    <input
                      type="number"
                      min={1}
                      value={vEpisodeNum}
                      onChange={(e) => setVEpisodeNum(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-xs text-[#f9fafb]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#e4e4e7]">Format</label>
                    <select
                      value={vType}
                      onChange={(e) => {
                        const t = e.target.value as 'MOVIE' | 'SHORT_FILM';
                        setVType(t);
                        setVLane(t === 'SHORT_FILM' ? 'YOUNG_TALENT' : 'PREMIUM_CATALOG');
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                    >
                      <option value="MOVIE">Feature Movie</option>
                      <option value="SHORT_FILM">Short Film (Young Talent)</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Maturity Rating
                  </label>
                  <select
                    value={vRating}
                    onChange={(e) => setVRating(e.target.value as MaturityRatingOption)}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs font-bold text-[#f9fafb]"
                  >
                    {MATURITY_RATINGS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Video File (MP4, MOV, WebM, AVI, MKV)
                  </label>
                  <input
                    type="file"
                    accept="video/*,.mp4,.mov,.webm,.avi,.mkv"
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 text-xs text-[#a1a1aa]"
                  />
                </div>
              </div>

              {uploadProgress > 0 && (
                <div className="rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-3 text-xs">
                  <div className="flex justify-between">
                    <span>Uploading to MinIO &amp; FFmpeg HLS...</span>
                    <span className="font-mono text-[#22c55e]">
                      {uploadProgress}% {transcodeStatusLabel ? `• ${transcodeStatusLabel}` : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#27272a]">
                    <div
                      className="h-full bg-[#e50914]"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Synopsis</label>
                <textarea
                  rows={2}
                  value={vSynopsis}
                  onChange={(e) => setVSynopsis(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                />
              </div>

              {/* Curated Categories */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Curated Categories
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const checked = vCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setVCategoryIds((prev) =>
                            checked ? prev.filter((id) => id !== cat.id) : [...prev, cat.id],
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          checked
                            ? 'border-[#e50914] bg-[#e50914]/20 text-white'
                            : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Verified Talent Credits + Nominate New */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#e4e4e7]">
                    Verified Cast &amp; Crew
                  </label>
                  <button
                    type="button"
                    onClick={() => setNominateOpen(true)}
                    className="text-[11px] font-semibold text-[#14b8a6] hover:underline"
                  >
                    + Nominate New Actor/Director
                  </button>
                </div>
                <input
                  value={talentQuery}
                  onChange={(e) => setTalentQuery(e.target.value)}
                  placeholder="Search verified actors or directors..."
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
                />
                {talentQuery.trim().length > 0 && (
                  <div className="mt-1.5 max-h-28 overflow-y-auto rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-1.5">
                    {talents
                      .filter((t) =>
                        t.name.toLowerCase().includes(talentQuery.trim().toLowerCase()),
                      )
                      .slice(0, 6)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (!vCredits.some((c) => c.talentId === t.id)) {
                              setVCredits((prev) => [
                                ...prev,
                                {
                                  talentId: t.id,
                                  name: t.name,
                                  roleType: t.roleType,
                                  verified: t.status === 'VERIFIED',
                                },
                              ]);
                            }
                            setTalentQuery('');
                          }}
                          className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs hover:bg-[#27272a]"
                        >
                          <span>
                            {t.name} <span className="text-[#a1a1aa]">({t.roleType})</span>
                          </span>
                          <span className="text-[10px] text-[#22c55e]">{t.status}</span>
                        </button>
                      ))}
                  </div>
                )}
                {vCredits.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {vCredits.map((c) => (
                      <span
                        key={c.talentId}
                        className="inline-flex items-center gap-1 rounded-full border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-0.5 text-[11px]"
                      >
                        {c.name} ({c.roleType})
                        <button
                          type="button"
                          onClick={() =>
                            setVCredits((prev) => prev.filter((x) => x.talentId !== c.talentId))
                          }
                        >
                          <X className="h-3 w-3 text-[#a1a1aa]" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#2e2e32] pt-4">
                <button
                  type="button"
                  disabled={submittingVideo}
                  onClick={() => void handleSubmitVideo(false)}
                  className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
                >
                  Save as Draft
                </button>
                {canManage && (
                  <button
                    type="button"
                    disabled={submittingVideo}
                    onClick={() => void handleSubmitVideo(true)}
                    className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                  >
                    {submittingVideo ? 'Uploading...' : 'Upload & Publish'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: NOMINATE NEW TALENT                                        */}
      {/* =================================================================== */}
      {nominateOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleNominateTalent}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                Nominate New Talent
              </h3>
              <button type="button" onClick={() => setNominateOpen(false)}>
                <X className="h-4 w-4 text-[#a1a1aa]" />
              </button>
            </div>
            <input
              required
              value={nomName}
              onChange={(e) => setNomName(e.target.value)}
              placeholder="Full Name (e.g. Dur-e-Fishan Saleem)"
              className="w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            />
            <select
              value={nomRole}
              onChange={(e) => setNomRole(e.target.value as TalentSummary['roleType'])}
              className="w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            >
              <option value="ACTOR">ACTOR</option>
              <option value="DIRECTOR">DIRECTOR</option>
              <option value="WRITER">WRITER</option>
              <option value="PRODUCER">PRODUCER</option>
            </select>
            <textarea
              rows={2}
              value={nomBio}
              onChange={(e) => setNomBio(e.target.value)}
              placeholder="Short bio (optional)"
              className="w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNominateOpen(false)}
                className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs text-[#a1a1aa]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#14b8a6] px-4 py-2 text-xs font-bold text-black"
              >
                Submit Nomination
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: VISUAL AD BREAKPOINT EDITOR (OWNER / MANAGER ONLY)         */}
      {/* =================================================================== */}
      {bpVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                  Ad Breakpoint Editor
                </h3>
                <p className="text-xs text-[#a1a1aa]">{bpVideo.title}</p>
              </div>
              <button type="button" onClick={() => setBpVideo(null)}>
                <X className="h-5 w-5 text-[#a1a1aa]" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {(['AUTO', 'CUSTOM'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setBpMode(m)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
                    bpMode === m ? 'bg-[#e50914] text-white' : 'bg-[#27272a] text-[#a1a1aa]'
                  }`}
                >
                  {m === 'AUTO' ? 'AUTO Spacing (3 Mid-Rolls + L-Band)' : 'CUSTOM Timestamps'}
                </button>
              ))}
            </div>

            {bpMode === 'CUSTOM' && (
              <div className="space-y-3 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#a1a1aa]">Scrub Timeline Position</span>
                  <span className="font-mono font-bold text-[#f59e0b]">
                    {formatMmSs(scrubTime)} / {formatMmSs(bpVideo.durationSeconds || 1800)}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={Math.max(60, (bpVideo.durationSeconds || 1800) - 10)}
                  value={scrubTime}
                  onChange={(e) => setScrubTime(Number(e.target.value))}
                  className="w-full accent-[#e50914]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setBpList((prev) =>
                        [...prev, { timestampSeconds: scrubTime, adType: 'MID_ROLL' as const }].sort(
                          (a, b) => a.timestampSeconds - b.timestampSeconds,
                        ),
                      )
                    }
                    className="rounded-lg bg-[#e50914]/20 px-3 py-1.5 text-xs font-semibold text-[#fca5a5] hover:bg-[#e50914] hover:text-white"
                  >
                    + Add Mid-Roll @ {formatMmSs(scrubTime)}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBpList((prev) =>
                        [
                          ...prev,
                          { timestampSeconds: scrubTime, adType: 'L_BAND_STATIC' as const },
                        ].sort((a, b) => a.timestampSeconds - b.timestampSeconds),
                      )
                    }
                    className="rounded-lg bg-[#f59e0b]/20 px-3 py-1.5 text-xs font-semibold text-[#fde68a] hover:bg-[#f59e0b] hover:text-black"
                  >
                    + Add L-Band @ {formatMmSs(scrubTime)}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2">
                  {bpList.map((bp, i) => (
                    <span
                      key={`${bp.adType}-${bp.timestampSeconds}-${i}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2e2e32] bg-[#18181b] px-2.5 py-1 font-mono text-[11px]"
                    >
                      {formatMmSs(bp.timestampSeconds)} • {bp.adType}
                      <button
                        type="button"
                        onClick={() => setBpList((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <X className="h-3 w-3 text-[#a1a1aa]" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBpVideo(null)}
                className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs text-[#a1a1aa]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveBreakpoints()}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Save Breakpoints
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 5: ADD / INVITE CHANNEL USER (OWNER ONLY)                     */}
      {/* =================================================================== */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleInviteMember}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#f9fafb]">
                Add / Update Channel User
              </h3>
              <button type="button" onClick={() => setInviteOpen(false)}>
                <X className="h-4 w-4 text-[#a1a1aa]" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#e4e4e7]">User Email</label>
              <input
                required
                type="email"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="manager@arydigital.pk"
                className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#e4e4e7]">Channel Role</label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as ChannelRole)}
                className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs font-bold text-[#f9fafb]"
              >
                <option value="OWNER">OWNER (Full Control &amp; Payouts)</option>
                <option value="MANAGER">MANAGER (Dramas, Breakpoints &amp; Publish)</option>
                <option value="UPLOADER">UPLOADER (Upload Drafts Only)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs text-[#a1a1aa]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Save User Role
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
