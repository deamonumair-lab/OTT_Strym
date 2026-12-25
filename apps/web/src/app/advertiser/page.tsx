'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Coins,
  CreditCard,
  Eye,
  Film,
  Flame,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Pause,
  Play,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Square,
  Target,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  Tv,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import {
  AdCampaignItem,
  API_BASE_URL,
  apiFetch,
  CategoryItem,
  VideoCardData,
  WhatsHotItem,
} from '@/lib/api';
import { DEMO_ART, getDemoStill } from '@/lib/demo-art';

const PKR_PER_CREDIT = 100;

type AdvertiserTab = 'dashboard' | 'campaigns' | 'ads' | 'whats-hot' | 'credits';
type InventoryTier = 'TIER_A' | 'TIER_AB' | 'TIER_B' | 'TIER_C';
type CampaignScope = 'PLATFORM' | 'CATEGORY' | 'SERIES';

interface WalletData {
  advertiserId: string;
  companyName: string;
  currency: string;
  pkrPerCredit?: number;
  balancePkr: number;
  escrowedPkr: number;
  creditsBalance: number;
  escrowedCredits: number;
  activeCampaignsCount?: number;
  totalSpentPkr?: number;
  totalSpentCredits?: number;
  transactions: Array<{
    id: string;
    type: string;
    amountPkr: number;
    creditsAmount?: number;
    paymentMethod?: string | null;
    paymentReference?: string | null;
    note?: string | null;
    createdAt: string;
  }>;
}

interface CreativeItem {
  id: string;
  title: string;
  format: 'VIDEO' | 'L_BAND_BANNER';
  mediaUrl: string;
  verticalBannerUrl?: string | null;
  clickThroughUrl?: string | null;
  durationSeconds: number;
  createdAt?: string;
}

interface CampaignsResponse {
  pkrPerCredit: number;
  tierFloors: Record<InventoryTier, number>;
  benchmarks: Array<{
    tier: InventoryTier;
    format: 'VIDEO' | 'L_BAND_BANNER';
    label: string;
    minCpmCredits: number;
    activeCampaigns: number;
    highestCpmCredits: number | null;
    leaderCompanyName: string | null;
  }>;
  campaigns: AdCampaignItem[];
}

interface AnalyticsData {
  currency: string;
  pkrPerCredit?: number;
  summary: {
    impressions: number;
    uniqueReach: number;
    completes: number;
    skips: number;
    clicks: number;
    campaignSpentPkr?: number;
    activeSpendPkr: number;
    overallVtrPercent: number;
  };
  creatives: Array<{
    creativeId: string;
    title: string;
    format: 'VIDEO' | 'L_BAND_BANNER';
    mediaUrl?: string;
    verticalBannerUrl?: string | null;
    clickThroughUrl?: string | null;
    durationSeconds?: number;
    createdAt?: string;
    impressions: number;
    trackedImpressions?: number;
    uniqueReach: number;
    completes: number;
    skips: number;
    clicks: number;
    vtrPercent: number;
    campaignSpentPkr?: number;
    activeSpendPkr: number;
    activeCampaignsCount?: number;
  }>;
}

interface SeriesSummary {
  id: string;
  title: string;
  slug: string;
}

const TIER_META: Record<
  InventoryTier,
  { label: string; placement: string; badgeClass: string; skipSummary: string }
> = {
  TIER_A: {
    label: 'Tier A',
    placement: 'Pre-Roll (All Viewers)',
    badgeClass: 'border-[#e50914]/40 bg-[#e50914]/15 text-[#ff6b72]',
    skipSummary: 'Free & Gold: Non-skippable • Platinum: Skip after 30s',
  },
  TIER_AB: {
    label: 'Tier AB',
    placement: 'Mid-Roll #1 (Prime)',
    badgeClass: 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]',
    skipSummary: 'Free: Non-skippable • Gold: Skip after 30s (>30s ads only)',
  },
  TIER_B: {
    label: 'Tier B',
    placement: 'Mid-Roll #2/#3 & L-Band',
    badgeClass: 'border-[#14b8a6]/40 bg-[#14b8a6]/15 text-[#2dd4bf]',
    skipSummary: 'L-Band plays on Free, Gold & Platinum (non-skippable)',
  },
  TIER_C: {
    label: 'Tier C',
    placement: 'Post-Roll (End Credits)',
    badgeClass: 'border-[#3f3f46] bg-[#27272a] text-[#d4d4d8]',
    skipSummary: 'Free & Gold: Skip after 15s • Platinum: None',
  },
};

const ADVERTISER_DEV_ACCOUNTS = [
  { label: 'Adv: Jazz', email: 'ads@jazz.pk' },
  { label: 'Adv: Tapal', email: 'ads@tapal.pk' },
  { label: 'Adv: Shan', email: 'ads@shanfoods.pk' },
] as const;

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AdvertiserPortalPage() {
  const { user, loading: authLoading, logout, devSwitch } = useAuth();
  const [activeTab, setActiveTab] = useState<AdvertiserTab>('dashboard');

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [campaignsData, setCampaignsData] = useState<CampaignsResponse | null>(null);
  const [creatives, setCreatives] = useState<CreativeItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [whatsHot, setWhatsHot] = useState<WhatsHotItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [seriesList, setSeriesList] = useState<SeriesSummary[]>([]);
  const [catalogVideos, setCatalogVideos] = useState<VideoCardData[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  // Filters
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED' | 'COMPLETED'>('ALL');
  const [campaignTierFilter, setCampaignTierFilter] = useState<'ALL' | InventoryTier>('ALL');
  const [adFormatFilter, setAdFormatFilter] = useState<'ALL' | 'VIDEO' | 'L_BAND_BANNER'>('ALL');
  const [hotTypeFilter, setHotTypeFilter] = useState<'ALL' | 'EPISODE' | 'MOVIE' | 'SHORT_FILM'>('ALL');
  const [hotSort, setHotSort] = useState<'hotScore' | 'viewCount' | 'approvalRate' | 'doubleThumbsUp'>('hotScore');
  const [hotSearch, setHotSearch] = useState('');

  // Launch Campaign Modal
  const [launchOpen, setLaunchOpen] = useState(false);
  const [campName, setCampName] = useState('');
  const [campTier, setCampTier] = useState<InventoryTier>('TIER_A');
  const [campScope, setCampScope] = useState<CampaignScope>('PLATFORM');
  const [campCategoryId, setCampCategoryId] = useState('');
  const [campSeriesId, setCampSeriesId] = useState('');
  const [campCreativeId, setCampCreativeId] = useState('');
  const [campCpmCredits, setCampCpmCredits] = useState(20);
  const [campBudgetCredits, setCampBudgetCredits] = useState(200);
  const [submittingCampaign, setSubmittingCampaign] = useState(false);

  // Adjust Campaign Modal (Edit CPM / Top-Up Budget)
  const [editingCampaign, setEditingCampaign] = useState<AdCampaignItem | null>(null);
  const [editCpmCredits, setEditCpmCredits] = useState(20);
  const [editAddBudget, setEditAddBudget] = useState(0);

  // Upload New Ad Modal
  const [uploadAdOpen, setUploadAdOpen] = useState(false);
  const [adTitle, setAdTitle] = useState('');
  const [adFormat, setAdFormat] = useState<'VIDEO' | 'L_BAND_BANNER'>('VIDEO');
  const [adMediaUrl, setAdMediaUrl] = useState(
    'http://localhost:9000/ott-media/hls/ads/inbetweener/knorr-noodles-tummy-full-tiffin-chatt/index.m3u8',
  );
  const [adClickUrl, setAdClickUrl] = useState('https://strym.pk');
  const [adDuration, setAdDuration] = useState(30);

  // Buy Strym Credits Modal (Online Payment / Transfer Only)
  const [buyCreditsOpen, setBuyCreditsOpen] = useState(false);
  const [buyCreditsQty, setBuyCreditsQty] = useState(500);
  const [paymentMethod, setPaymentMethod] = useState<
    'RAAST_IBFT' | 'ONLINE_CARD' | 'JAZZCASH_EASYPAISA'
  >('RAAST_IBFT');
  const [paymentRef, setPaymentRef] = useState('');

  // Sponsor Home Video Modal
  const [sponsorTarget, setSponsorTarget] = useState<VideoCardData | null>(null);
  const [sponsorCredits, setSponsorCredits] = useState(100);

  const isAuthorized = Boolean(user && (user.role === 'ADVERTISER' || user.role === 'ADMIN'));

  const loadAll = useCallback(async () => {
    if (!isAuthorized) return;
    setLoadingData(true);
    try {
      const [w, camps, cr, an, hot, tax, prem, vids] = await Promise.all([
        apiFetch<WalletData>('/ads/wallet').catch((err) => {
          if (user?.role === 'ADVERTISER') throw err;
          return null;
        }),
        apiFetch<CampaignsResponse>('/ads/campaigns'),
        apiFetch<CreativeItem[]>('/ads/creatives').catch(() => []),
        apiFetch<AnalyticsData>('/ads/analytics'),
        apiFetch<{ items: WhatsHotItem[] }>('/ads/whats-hot'),
        apiFetch<{ categories: CategoryItem[] }>('/catalog/taxonomy').catch(() => ({ categories: [] })),
        apiFetch<{ series: SeriesSummary[] }>('/catalog/premium').catch(() => ({ series: [] })),
        apiFetch<{ items: VideoCardData[] }>('/catalog/search').catch(() => ({ items: [] })),
      ]);
      setWallet(w);
      setCampaignsData(camps);
      setCreatives(cr);
      setAnalytics(an);
      setWhatsHot(hot.items);
      setCategories(tax.categories);
      setSeriesList(prem.series);
      setCatalogVideos(vids.items);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingData(false);
    }
  }, [isAuthorized, user?.role]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live SSE cross-account sync
  useEffect(() => {
    if (!isAuthorized) return;
    const es = new EventSource(`${API_BASE_URL}/ads/stream`);
    es.onopen = () => setLiveConnected(true);
    es.onerror = () => setLiveConnected(false);
    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data) as {
          type: string;
          inventoryTier?: string;
          cpmCredits?: number;
          winnerAdvertiserId?: string;
          winnerCompanyName?: string;
          videoTitle?: string;
        };
        if (data.type === 'HEARTBEAT') {
          setLiveConnected(true);
          return;
        }
        if (
          data.type === 'CAMPAIGN_UPDATED' &&
          data.winnerAdvertiserId &&
          data.winnerAdvertiserId !== wallet?.advertiserId &&
          data.cpmCredits
        ) {
          setLiveAlert(
            `Live Auction Update: ${data.winnerCompanyName || 'Another advertiser'} updated ${data.inventoryTier || ''} to ${data.cpmCredits} Cr CPM.`,
          );
        } else if (
          data.type === 'VIDEO_SPONSORED' &&
          data.winnerAdvertiserId !== wallet?.advertiserId
        ) {
          setLiveAlert(
            `Live Update: ${data.winnerCompanyName || 'A brand'} sponsored "${data.videoTitle}" on the Home Page.`,
          );
        }
        void loadAll();
      } catch {
        // ignore malformed SSE chunk
      }
    };

    const onFocus = () => void loadAll();
    window.addEventListener('focus', onFocus);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadAll();
    }, 15000);

    return () => {
      es.close();
      setLiveConnected(false);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(poll);
    };
  }, [isAuthorized, wallet?.advertiserId, loadAll]);

  // Eligible creatives for the currently selected tier in Launch Campaign modal
  const eligibleCreativesForTier = useMemo(() => {
    if (campTier === 'TIER_B') return creatives; // Tier B supports both VIDEO (Mid #2/#3) and L_BAND_BANNER
    return creatives.filter((c) => c.format === 'VIDEO');
  }, [creatives, campTier]);

  useEffect(() => {
    if (!launchOpen) return;
    const currentValid = eligibleCreativesForTier.some((c) => c.id === campCreativeId);
    if (!currentValid && eligibleCreativesForTier[0]) {
      setCampCreativeId(eligibleCreativesForTier[0].id);
    }
  }, [launchOpen, eligibleCreativesForTier, campCreativeId]);

  const openLaunchModal = (preset?: {
    name?: string;
    tier?: InventoryTier;
    scope?: CampaignScope;
    seriesId?: string;
    categoryId?: string;
    creativeId?: string;
    cpmCredits?: number;
  }) => {
    const tier = preset?.tier ?? 'TIER_A';
    const floor = campaignsData?.tierFloors?.[tier] ?? 15;
    const topBench = campaignsData?.benchmarks.find((b) => b.tier === tier);
    const suggestedCpm = Math.max(
      floor,
      preset?.cpmCredits ?? (topBench?.highestCpmCredits ? topBench.highestCpmCredits + 2 : floor + 3),
    );
    setCampTier(tier);
    setCampScope(preset?.scope ?? 'PLATFORM');
    setCampSeriesId(preset?.seriesId ?? seriesList[0]?.id ?? '');
    setCampCategoryId(preset?.categoryId ?? categories[0]?.id ?? '');
    setCampName(
      preset?.name ??
        `${wallet?.companyName?.split(' ')[0] || 'Brand'} — ${TIER_META[tier].label} ${
          preset?.scope === 'SERIES' ? 'Series Run' : 'Smart Run'
        }`,
    );
    setCampCpmCredits(suggestedCpm);
    setCampBudgetCredits(suggestedCpm * 10);
    if (preset?.creativeId) setCampCreativeId(preset.creativeId);
    setLaunchOpen(true);
  };

  const handleLaunchCampaign = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittingCampaign(true);
    try {
      await apiFetch('/ads/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name: campName.trim(),
          creativeId: campCreativeId,
          inventoryTier: campTier,
          scope: campScope,
          ...(campScope === 'CATEGORY' ? { targetCategoryId: campCategoryId } : {}),
          ...(campScope === 'SERIES' ? { targetSeriesId: campSeriesId } : {}),
          cpmCredits: Number(campCpmCredits),
          budgetCredits: Number(campBudgetCredits),
        }),
      });
      setNotice(
        `Campaign "${campName}" launched! Escrowed ${Number(campBudgetCredits).toLocaleString()} Strym Credits at ${campCpmCredits} Cr CPM.`,
      );
      setLaunchOpen(false);
      setActiveTab('campaigns');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmittingCampaign(false);
    }
  };

  const handleToggleCampaignStatus = async (camp: AdCampaignItem) => {
    setError(null);
    const nextStatus = camp.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await apiFetch(`/ads/campaigns/${camp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Campaign "${camp.name}" is now ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleStopCampaign = async (camp: AdCampaignItem) => {
    setError(null);
    try {
      await apiFetch(`/ads/campaigns/${camp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'COMPLETED' }),
      });
      setNotice(`Stopped "${camp.name}". Any unspent escrowed credits were refunded to your wallet.`);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleEditCampaignSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    setError(null);
    try {
      await apiFetch(`/ads/campaigns/${editingCampaign.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          cpmCredits: Number(editCpmCredits),
          ...(editAddBudget > 0 ? { addBudgetCredits: Number(editAddBudget) } : {}),
        }),
      });
      setNotice(`Updated "${editingCampaign.name}" to ${editCpmCredits} Cr CPM.`);
      setEditingCampaign(null);
      setEditAddBudget(0);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUploadAd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/ads/creatives', {
        method: 'POST',
        body: JSON.stringify({
          title: adTitle.trim(),
          format: adFormat,
          mediaUrl: adMediaUrl.trim(),
          verticalBannerUrl: adFormat === 'L_BAND_BANNER' ? adMediaUrl.trim() : undefined,
          clickThroughUrl: adClickUrl.trim() || undefined,
          durationSeconds: Number(adDuration),
        }),
      });
      setNotice(`Uploaded "${adTitle}" to Our Advertisements.`);
      setAdTitle('');
      setUploadAdOpen(false);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleBuyCredits = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/ads/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({
          creditsAmount: Number(buyCreditsQty),
          paymentMethod,
          paymentReference: paymentRef.trim() || undefined,
        }),
      });
      setNotice(
        `Added ${Number(buyCreditsQty).toLocaleString()} Strym Credits (Rs ${(
          Number(buyCreditsQty) * PKR_PER_CREDIT
        ).toLocaleString()}) via ${paymentMethod.replace('_', ' ')}.`,
      );
      setBuyCreditsOpen(false);
      setPaymentRef('');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSponsorVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!sponsorTarget) return;
    setError(null);
    try {
      await apiFetch('/ads/sponsor-video', {
        method: 'POST',
        body: JSON.stringify({
          videoId: sponsorTarget.id,
          creditsAmount: Number(sponsorCredits),
        }),
      });
      setNotice(
        `"${sponsorTarget.title}" is now Sponsored ✓ on the Strym Home Page for ${sponsorCredits} Credits.`,
      );
      setSponsorTarget(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSwitchAdvertiser = async (email: string) => {
    setSwitchingAccount(true);
    setNotice(null);
    setError(null);
    setLiveAlert(null);
    try {
      await devSwitch({ email });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSwitchingAccount(false);
    }
  };

  // Filtered lists
  const filteredCampaigns = useMemo(() => {
    const list = campaignsData?.campaigns ?? [];
    return list.filter((c) => {
      if (campaignStatusFilter !== 'ALL' && c.status !== campaignStatusFilter) return false;
      if (campaignTierFilter !== 'ALL' && c.inventoryTier !== campaignTierFilter) return false;
      return true;
    });
  }, [campaignsData?.campaigns, campaignStatusFilter, campaignTierFilter]);

  const filteredAds = useMemo(() => {
    const list = analytics?.creatives ?? [];
    if (adFormatFilter === 'ALL') return list;
    return list.filter((c) => c.format === adFormatFilter);
  }, [analytics?.creatives, adFormatFilter]);

  const filteredWhatsHot = useMemo(() => {
    const q = hotSearch.trim().toLowerCase();
    return [...whatsHot]
      .filter((item) => {
        if (hotTypeFilter !== 'ALL' && item.type !== hotTypeFilter) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !(item.series?.title || '').toLowerCase().includes(q) &&
          !(item.channel?.name || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (hotSort === 'viewCount') return b.viewCount - a.viewCount;
        if (hotSort === 'approvalRate') return b.ratings.approvalRate - a.ratings.approvalRate;
        if (hotSort === 'doubleThumbsUp') return b.ratings.doubleThumbsUp - a.ratings.doubleThumbsUp;
        return b.hotScore - a.hotScore;
      });
  }, [whatsHot, hotTypeFilter, hotSearch, hotSort]);

  const estimatedImpressions = useMemo(() => {
    if (!campCpmCredits || campCpmCredits <= 0) return 0;
    return Math.floor((campBudgetCredits / campCpmCredits) * 1000);
  }, [campBudgetCredits, campCpmCredits]);

  const headerTabs: Array<{ id: AdvertiserTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'campaigns', label: 'Campaigns', icon: Rocket },
    { id: 'ads', label: 'Our Advertisements', icon: Film },
    { id: 'whats-hot', label: "What's Hot", icon: Flame },
    { id: 'credits', label: 'Strym Credits', icon: Wallet },
  ];

  // Dedicated Advertiser Portal Top Header (NO Sidebar, "Advertiser Portal" under STRYM logo)
  const renderHeader = () => (
    <header className="sticky top-0 z-40 border-b border-[#2e2e32] bg-[#0f0f0f]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: STRYM Logo with "Advertiser Portal" directly underneath */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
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
                Advertiser Portal
              </span>
            </div>
          </button>
        </div>

        {/* Center: Dedicated Advertiser Navigation Tabs */}
        {isAuthorized && (
          <nav className="hidden items-center gap-1 lg:flex">
            {headerTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${
                    active
                      ? 'bg-[#27272a] text-[#f9fafb]'
                      : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#f9fafb]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      active
                        ? tab.id === 'whats-hot'
                          ? 'text-[#f59e0b]'
                          : 'text-[#e50914]'
                        : 'text-[#a1a1aa]'
                    }`}
                  />
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-[#e50914]" />
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right: Live sync + Credits + Buy CTA + Dev Account Switcher + Profile */}
        <div className="flex items-center gap-2.5">
          {isAuthorized && (
            <>
              <span
                title={liveConnected ? 'Live auction sync connected' : 'Syncing...'}
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider xl:inline-flex ${
                  liveConnected
                    ? 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#22c55e]'
                    : 'border-[#2e2e32] bg-[#18181b] text-[#a1a1aa]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    liveConnected ? 'animate-pulse bg-[#22c55e]' : 'bg-[#71717a]'
                  }`}
                />
                LIVE
              </span>

              {wallet && (
                <button
                  type="button"
                  onClick={() => setActiveTab('credits')}
                  className="hidden items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] transition hover:border-[#f59e0b]/60 sm:inline-flex"
                >
                  <Coins className="h-3.5 w-3.5 text-[#f59e0b]" />
                  <span className="font-mono">{wallet.creditsBalance.toLocaleString()} Cr</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setBuyCreditsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#e50914]/30 transition hover:bg-[#f6121d]"
              >
                <Plus className="h-3.5 w-3.5" />
                Buy Credits
              </button>
            </>
          )}

          {/* Compact Dev Advertiser Switcher (dev mode only) */}
          {process.env.NODE_ENV !== 'production' && (
            <div className="hidden items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#18181b] p-1 md:flex">
              {ADVERTISER_DEV_ACCOUNTS.map((acc) => {
                const active = user?.email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={switchingAccount}
                    onClick={() => void handleSwitchAdvertiser(acc.email)}
                    className={`rounded px-2 py-1 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-[#e50914] text-white'
                        : 'text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
                    }`}
                  >
                    {acc.label.replace('Adv: ', '')}
                  </button>
                );
              })}
            </div>
          )}

          <Link
            href="/"
            title="Switch to Strym Viewer Site"
            className="hidden items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#18181b] px-2.5 py-1.5 text-[11px] font-medium text-[#a1a1aa] transition hover:bg-[#27272a] hover:text-white sm:inline-flex"
          >
            <Tv className="h-3.5 w-3.5" />
            Viewer
          </Link>

          {user ? (
            <div className="flex items-center gap-2 pl-1">
              <img
                src={DEMO_ART.viewerAvatar}
                alt={user.fullName}
                title={`${wallet?.companyName || user.fullName} (${user.email})`}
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

      {/* Responsive mobile/tablet tab row */}
      {isAuthorized && (
        <div className="flex items-center gap-1 overflow-x-auto border-t border-[#2e2e32] px-4 py-2 lg:hidden">
          {headerTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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

  // Access gate when not logged in as Advertiser or Admin
  if (!authLoading && !isAuthorized) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-[#f9fafb]">
        {renderHeader()}
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-8 shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#e50914]/15 text-[#e50914]">
              <Rocket className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-[#f9fafb]">
              Strym Advertiser Portal
            </h1>
            <p className="mt-2 text-sm text-[#a1a1aa]">
              Sign in with a verified Brand or Ad Agency account to launch CPM campaigns, inspect
              What&apos;s Hot viewer insights, and manage your pre-paid Strym Credits.
            </p>

            {process.env.NODE_ENV !== 'production' && (
              <div className="mt-6 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                  Dev Quick Sign-In (Demo Brands)
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {ADVERTISER_DEV_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={switchingAccount}
                      onClick={() => void handleSwitchAdvertiser(acc.email)}
                      className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-4 py-2 text-xs font-semibold text-[#f9fafb] transition hover:border-[#e50914] hover:bg-[#27272a]"
                    >
                      {acc.label}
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
                className="rounded-lg border border-[#2e2e32] px-5 py-2.5 text-xs font-semibold text-[#a1a1aa] hover:bg-[#27272a] hover:text-white"
              >
                Back to Strym
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-[#f9fafb]">
      {renderHeader()}

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Account Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2e2e32] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
              <span className="text-[#f59e0b]">{wallet?.companyName || user?.fullName || 'Advertiser'}</span>
              <span>•</span>
              <span>1 Strym Credit = Rs {PKR_PER_CREDIT}</span>
              <span>•</span>
              <span>Unified CPM Auction Engine</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#f9fafb] sm:text-3xl">
              {activeTab === 'dashboard' && 'Advertiser Dashboard'}
              {activeTab === 'campaigns' && 'CPM Campaigns & Sponsorships'}
              {activeTab === 'ads' && 'Our Advertisements'}
              {activeTab === 'whats-hot' && "What's Hot on Strym"}
              {activeTab === 'credits' && 'Strym Credits Wallet'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeTab === 'ads' ? (
              <button
                type="button"
                onClick={() => setUploadAdOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-[#e50914]/25 transition hover:bg-[#f6121d]"
              >
                <Plus className="h-4 w-4" />
                Upload New Ad
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openLaunchModal()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#e50914] px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-[#e50914]/25 transition hover:bg-[#f6121d]"
              >
                <Rocket className="h-4 w-4" />
                Launch New Campaign
              </button>
            )}
          </div>
        </div>

        {/* Alerts & Notices */}
        {liveAlert && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-4 py-3 text-xs text-[#fde68a]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#f59e0b]" />
              <span>{liveAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="rounded p-1 hover:bg-[#f59e0b]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#22c55e]/35 bg-[#22c55e]/10 px-4 py-3 text-xs text-[#86efac]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22c55e]" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded p-1 hover:bg-[#22c55e]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e50914]/45 bg-[#e50914]/10 px-4 py-3 text-xs text-[#fca5a5]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded p-1 hover:bg-[#e50914]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1: DASHBOARD (Executive Insights)                             */}
        {/* ================================================================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#a1a1aa]">
                  <span>Available Strym Credits</span>
                  <Coins className="h-4 w-4 text-[#f59e0b]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {(wallet?.creditsBalance ?? 0).toLocaleString()}{' '}
                  <span className="text-base font-semibold text-[#a1a1aa]">Cr</span>
                </p>
                <p className="mt-1 text-xs text-[#22c55e]">
                  Rs {(wallet?.balancePkr ?? 0).toLocaleString()} pre-paid ready to bid
                </p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#a1a1aa]">
                  <span>Escrowed in Campaigns</span>
                  <Layers className="h-4 w-4 text-[#e50914]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {(wallet?.escrowedCredits ?? 0).toLocaleString()}{' '}
                  <span className="text-base font-semibold text-[#a1a1aa]">Cr</span>
                </p>
                <p className="mt-1 text-xs text-[#f59e0b]">
                  Rs {(wallet?.escrowedPkr ?? 0).toLocaleString()} •{' '}
                  {(campaignsData?.campaigns.filter((c) => c.status === 'ACTIVE').length ?? 0)} active
                  campaigns
                </p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#a1a1aa]">
                  <span>Delivered Impressions</span>
                  <Eye className="h-4 w-4 text-[#14b8a6]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {(analytics?.summary.impressions ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-[#14b8a6]">
                  {(analytics?.summary.uniqueReach ?? 0).toLocaleString()} deduplicated unique reach
                </p>
              </div>

              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#a1a1aa]">
                  <span>Avg. View-Through Rate</span>
                  <TrendingUp className="h-4 w-4 text-[#22c55e]" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {analytics?.summary.overallVtrPercent ?? 0}%
                </p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Rs {(analytics?.summary.campaignSpentPkr ?? 0).toLocaleString()} spent across{' '}
                  {analytics?.creatives.length ?? 0} creatives
                </p>
              </div>
            </div>

            {/* Live CPM Auction Benchmarks across All 4 Inventory Tiers */}
            <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                    Live Platform Auction Benchmarks (CPM)
                  </h2>
                  <p className="text-xs text-[#a1a1aa]">
                    Highest CPM bid per tier wins playback until its impression quota completes —
                    then the next bidder in queue automatically rotates in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openLaunchModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] transition hover:border-[#e50914]"
                >
                  Beat a Tier Bid
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                {(campaignsData?.benchmarks ?? []).map((b) => {
                  const meta = TIER_META[b.tier];
                  const isMine =
                    b.leaderCompanyName && wallet?.companyName === b.leaderCompanyName;
                  return (
                    <div
                      key={`${b.tier}-${b.format}`}
                      className="flex flex-col justify-between rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[10px] text-[#a1a1aa]">
                            Floor: {b.minCpmCredits} Cr
                          </span>
                        </div>
                        <p className="mt-2.5 text-xs font-semibold text-[#f9fafb]">
                          {b.label.split('• ')[1] || b.label}
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold text-[#f9fafb]">
                          {b.highestCpmCredits ? `${b.highestCpmCredits} Cr` : `${b.minCpmCredits} Cr`}
                          <span className="ml-1 text-[11px] font-normal text-[#a1a1aa]">/ 1k</span>
                        </p>
                      </div>
                      <div className="mt-3 border-t border-[#2e2e32] pt-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate text-[#a1a1aa]">
                            {b.leaderCompanyName ? (
                              <span className={isMine ? 'font-semibold text-[#22c55e]' : ''}>
                                {isMine ? 'You lead' : b.leaderCompanyName}
                              </span>
                            ) : (
                              'Open tier'
                            )}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#71717a]">
                            {b.activeCampaigns} in queue
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openLaunchModal({
                              tier: b.tier,
                              cpmCredits: (b.highestCpmCredits ?? b.minCpmCredits) + 2,
                            })
                          }
                          className="mt-2.5 w-full rounded-lg bg-[#27272a] py-1.5 text-[11px] font-semibold text-[#f9fafb] transition hover:bg-[#e50914]"
                        >
                          Launch in {meta.label}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Bottom 2-Column Overview: Active Campaigns + What's Hot Snapshot */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Active Campaigns Snapshot */}
              <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#f9fafb]">
                    Your Active Campaigns
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('campaigns')}
                    className="text-xs font-semibold text-[#e50914] hover:underline"
                  >
                    Manage all →
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {(campaignsData?.campaigns ?? []).slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${TIER_META[c.inventoryTier].badgeClass}`}
                            >
                              {TIER_META[c.inventoryTier].label}
                            </span>
                            <p className="truncate text-sm font-semibold text-[#f9fafb]">
                              {c.name}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                            {c.scope === 'PLATFORM'
                              ? 'Smart Platform Run'
                              : c.scope === 'SERIES'
                                ? `Series: ${c.targetSeries?.title || 'Selected'}`
                                : `Category: ${c.targetCategory?.name || 'Selected'}`}{' '}
                            • {c.cpmCredits} Cr CPM (Rs {c.cpmPkr.toLocaleString()}/1k)
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            c.status !== 'ACTIVE'
                              ? 'bg-[#27272a] text-[#a1a1aa]'
                              : c.isLeadingAuction
                                ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                : 'bg-[#f59e0b]/15 text-[#f59e0b]'
                          }`}
                        >
                          {c.status !== 'ACTIVE'
                            ? c.status
                            : c.isLeadingAuction
                              ? '#1 Winning'
                              : `#${c.auctionRank ?? '?'} In Queue`}
                        </span>
                      </div>

                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] text-[#a1a1aa]">
                          <span>
                            {c.deliveredImpressions.toLocaleString()} /{' '}
                            {c.maxImpressions.toLocaleString()} impressions
                          </span>
                          <span className="font-mono text-[#f9fafb]">{c.progressPercent}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#27272a]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#e50914] to-[#f59e0b]"
                            style={{ width: `${Math.max(2, c.progressPercent)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {(campaignsData?.campaigns ?? []).length === 0 && !loadingData && (
                    <div className="rounded-xl border border-dashed border-[#2e2e32] p-8 text-center text-xs text-[#a1a1aa]">
                      No campaigns launched yet. Click{' '}
                      <strong className="text-[#f9fafb]">Launch New Campaign</strong> to start
                      bidding in Strym&apos;s CPM auction.
                    </div>
                  )}
                </div>
              </section>

              {/* What's Hot Snapshot */}
              <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#f59e0b]" />
                    <h2 className="font-display text-base font-bold text-[#f9fafb]">
                      What&apos;s Hot Right Now
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('whats-hot')}
                    className="text-xs font-semibold text-[#e50914] hover:underline"
                  >
                    Full insights →
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {whatsHot.slice(0, 4).map((item, idx) => (
                    <div
                      key={item.videoId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#27272a] font-mono text-xs font-bold text-[#f59e0b]">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#f9fafb]">
                            {item.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[#a1a1aa]">
                            <span>{item.viewCount.toLocaleString()} views</span>
                            <span className="text-[#f59e0b]">
                              👍👍 {item.ratings.doubleThumbsUp}
                            </span>
                            <span className="text-[#22c55e]">👍 {item.ratings.thumbsUp}</span>
                            <span className="text-[#71717a]">👎 {item.ratings.thumbsDown}</span>
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-bold text-[#22c55e]">
                        {item.ratings.approvalRate}%
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: CAMPAIGNS (Unified CPM Campaigns + Home Sponsorships)      */}
        {/* ================================================================= */}
        {activeTab === 'campaigns' && (
          <div className="space-y-6">
            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-4">
              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'ACTIVE', 'PAUSED', 'COMPLETED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCampaignStatusFilter(st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      campaignStatusFilter === st
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {st === 'ALL' ? 'All Statuses' : st}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'TIER_A', 'TIER_AB', 'TIER_B', 'TIER_C'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setCampaignTierFilter(tier)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      campaignTierFilter === tier
                        ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {tier === 'ALL' ? 'All Tiers' : TIER_META[tier].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Campaigns Table */}
            <div className="overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2e2e32] bg-[#0f0f0f] text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    <tr>
                      <th className="px-4 py-3.5">Campaign & Creative</th>
                      <th className="px-4 py-3.5">Inventory Tier</th>
                      <th className="px-4 py-3.5">Targeting Scope</th>
                      <th className="px-4 py-3.5">CPM Bid & Rank</th>
                      <th className="px-4 py-3.5">Impression Quota & Burn</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2e2e32]">
                    {filteredCampaigns.map((c) => {
                      const tierInfo = TIER_META[c.inventoryTier];
                      return (
                        <tr key={c.id} className="transition hover:bg-[#27272a]/35">
                          <td className="px-4 py-4">
                            <p className="font-semibold text-[#f9fafb]">{c.name}</p>
                            <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                              Ad: {c.creative.title} ({c.creative.format === 'L_BAND_BANNER' ? 'L-Band' : `${c.creative.durationSeconds}s Video`})
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${tierInfo.badgeClass}`}
                            >
                              {tierInfo.label}
                            </span>
                            <p className="mt-1 text-[10px] text-[#a1a1aa]">
                              {tierInfo.placement}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            {c.scope === 'PLATFORM' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#14b8a6]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#2dd4bf]">
                                <Sparkles className="h-3 w-3" />
                                Smart Platform Run
                              </span>
                            ) : c.scope === 'SERIES' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#fbbf24]">
                                <Target className="h-3 w-3" />
                                Series: {c.targetSeries?.title}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#27272a] px-2.5 py-0.5 text-[10px] font-semibold text-[#e4e4e7]">
                                <Target className="h-3 w-3" />
                                Category: {c.targetCategory?.name}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <p className="font-mono text-sm font-bold text-[#f9fafb]">
                              {c.cpmCredits} Cr{' '}
                              <span className="text-[10px] font-normal text-[#a1a1aa]">/ 1k</span>
                            </p>
                            {c.status === 'ACTIVE' && (
                              <p
                                className={`mt-0.5 text-[10px] font-semibold ${
                                  c.isLeadingAuction ? 'text-[#22c55e]' : 'text-[#f59e0b]'
                                }`}
                              >
                                {c.isLeadingAuction
                                  ? `#1 Leading Auction (${c.totalCompetitors} active)`
                                  : `#${c.auctionRank ?? '?'} In Queue • Leader: ${c.leadingCpmCredits} Cr`}
                              </p>
                            )}
                          </td>
                          <td className="min-w-[210px] px-4 py-4">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-[#f9fafb]">
                                {c.deliveredImpressions.toLocaleString()} /{' '}
                                {c.maxImpressions.toLocaleString()}
                              </span>
                              <span className="font-mono text-[#a1a1aa]">{c.progressPercent}%</span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#27272a]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#e50914] to-[#f59e0b]"
                                style={{ width: `${Math.max(2, c.progressPercent)}%` }}
                              />
                            </div>
                            <p className="mt-1 text-[10px] text-[#a1a1aa]">
                              Spent {c.spentCredits} / {c.budgetCredits} Cr (Rs{' '}
                              {c.spentPkr.toLocaleString()})
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                c.status === 'ACTIVE'
                                  ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                  : c.status === 'PAUSED'
                                    ? 'bg-[#f59e0b]/15 text-[#f59e0b]'
                                    : 'bg-[#27272a] text-[#a1a1aa]'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {c.status !== 'COMPLETED' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCampaign(c);
                                      setEditCpmCredits(c.cpmCredits);
                                      setEditAddBudget(0);
                                    }}
                                    className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-2.5 py-1 text-[11px] font-semibold text-[#f9fafb] hover:border-[#e50914]"
                                  >
                                    Bid / Budget
                                  </button>
                                  <button
                                    type="button"
                                    title={c.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                                    onClick={() => void handleToggleCampaignStatus(c)}
                                    className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-1.5 text-[#a1a1aa] hover:text-white"
                                  >
                                    {c.status === 'ACTIVE' ? (
                                      <Pause className="h-3.5 w-3.5" />
                                    ) : (
                                      <Play className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    title="Stop & Refund Unspent Credits"
                                    onClick={() => void handleStopCampaign(c)}
                                    className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] p-1.5 text-[#a1a1aa] hover:border-[#e50914] hover:text-[#e50914]"
                                  >
                                    <Square className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredCampaigns.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#a1a1aa]">
                          No campaigns match your current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Home Page Video Sponsorships (Sponsored ✓ Badge) */}
            <section className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#f9fafb]">
                    Home Page Video Sponsorships
                  </h2>
                  <p className="text-xs text-[#a1a1aa]">
                    Highlight any show on the Strym Home Page with a golden{' '}
                    <span className="font-semibold text-[#f59e0b]">Sponsored ✓</span> badge (min 50
                    Strym Credits).
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {catalogVideos.slice(0, 8).map((v, idx) => (
                  <div
                    key={v.id}
                    className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#2e2e32] bg-[#0f0f0f]"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#27272a]">
                      <img
                        src={getDemoStill(v, idx)}
                        alt={v.title}
                        className="h-full w-full object-cover"
                      />
                      {v.isSponsored && (
                        <span className="absolute right-2 top-2 rounded-full bg-[#f59e0b] px-2 py-0.5 text-[10px] font-bold text-black">
                          Sponsored ✓ • {v.sponsoredByName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="truncate text-xs font-semibold text-[#f9fafb]">{v.title}</p>
                        <p className="mt-0.5 text-[10px] text-[#a1a1aa]">
                          {v.isSponsored
                            ? `Current: ${v.sponsoredCredits} Cr`
                            : 'Available • Min 50 Cr'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSponsorTarget(v);
                          setSponsorCredits(v.isSponsored ? (v.sponsoredCredits || 50) + 25 : 100);
                        }}
                        className="mt-3 w-full rounded-lg bg-[#27272a] py-1.5 text-[11px] font-semibold text-[#f9fafb] transition hover:bg-[#f59e0b] hover:text-black"
                      >
                        {v.isSponsored ? 'Outbid Sponsorship' : 'Sponsor Video'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: OUR ADVERTISEMENTS (List, Upload New Ad, Per-Ad Metrics)   */}
        {/* ================================================================= */}
        {activeTab === 'ads' && (
          <div className="space-y-5">
            {/* Filter bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-4">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'ALL', label: `All Creatives (${analytics?.creatives.length ?? 0})` },
                    { id: 'VIDEO', label: 'Video Commercials' },
                    { id: 'L_BAND_BANNER', label: 'L-Band Overlays' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAdFormatFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      adFormatFilter === f.id
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setUploadAdOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                <Plus className="h-3.5 w-3.5" />
                Upload New Ad
              </button>
            </div>

            {/* Per-Ad Cards with Individual Performance Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredAds.map((ad) => {
                const dur = ad.durationSeconds ?? 15;
                const isLBand = ad.format === 'L_BAND_BANNER';
                const skipRuleTag = isLBand
                  ? 'Non-skippable L-Band (Free, Gold & Platinum)'
                  : dur <= 30
                    ? `${dur}s • Unskippable (≤30s rule)`
                    : `${dur}s • Gold/Plat Skip after 30s`;
                return (
                  <div
                    key={ad.creativeId}
                    className="flex flex-col justify-between rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5 transition hover:border-[#3f3f46]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 items-start gap-3.5">
                          {/* Preview Thumbnail */}
                          {isLBand && ad.mediaUrl ? (
                            <img
                              src={ad.mediaUrl}
                              alt={ad.title}
                              className="h-16 w-28 shrink-0 rounded-lg border border-[#2e2e32] object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-28 shrink-0 flex-col items-center justify-center rounded-lg border border-[#2e2e32] bg-[#0f0f0f] text-[#e50914]">
                              <Film className="h-5 w-5" />
                              <span className="mt-1 font-mono text-[10px] text-[#a1a1aa]">
                                {dur}s HLS
                              </span>
                            </div>
                          )}

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  isLBand
                                    ? 'bg-[#14b8a6]/15 text-[#2dd4bf]'
                                    : 'bg-[#e50914]/15 text-[#ff6b72]'
                                }`}
                              >
                                {isLBand ? 'L-Band Static' : 'Video Ad'}
                              </span>
                              <span className="rounded bg-[#27272a] px-2 py-0.5 text-[10px] text-[#d4d4d8]">
                                {ad.activeCampaignsCount ?? 0} active campaign
                                {(ad.activeCampaignsCount ?? 0) === 1 ? '' : 's'}
                              </span>
                            </div>
                            <h3 className="mt-1.5 truncate text-sm font-bold text-[#f9fafb]">
                              {ad.title}
                            </h3>
                            <p className="mt-0.5 text-[11px] text-[#a1a1aa]">{skipRuleTag}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openLaunchModal({
                              creativeId: ad.creativeId,
                              tier: isLBand ? 'TIER_B' : 'TIER_A',
                              name: `${ad.title.slice(0, 36)} — Campaign`,
                            })
                          }
                          className="shrink-0 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-[11px] font-semibold text-[#f9fafb] transition hover:border-[#e50914] hover:bg-[#e50914]"
                        >
                          Run Campaign
                        </button>
                      </div>

                      {/* Per-Ad Performance Grid */}
                      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">Impressions</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#f9fafb]">
                            {ad.impressions.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">Unique Reach</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#14b8a6]">
                            {ad.uniqueReach.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">VTR %</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#22c55e]">
                            {ad.vtrPercent}%
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">Completes</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#f9fafb]">
                            {ad.completes.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">Skips</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#f59e0b]">
                            {ad.skips.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0f0f0f] p-2.5">
                          <p className="text-[10px] text-[#a1a1aa]">Spend</p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#f9fafb]">
                            {Math.round((ad.campaignSpentPkr ?? ad.activeSpendPkr) / PKR_PER_CREDIT)} Cr
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* VTR Progress Bar */}
                    <div className="mt-3.5 border-t border-[#2e2e32] pt-3">
                      <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
                        <span>View-Through Completion Health</span>
                        <span>Clicks: {ad.clicks.toLocaleString()}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#27272a]">
                        <div
                          className="h-full rounded-full bg-[#22c55e]"
                          style={{ width: `${Math.min(100, Math.max(2, ad.vtrPercent))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredAds.length === 0 && (
                <div className="col-span-full rounded-2xl border border-dashed border-[#2e2e32] bg-[#18181b] p-12 text-center text-sm text-[#a1a1aa]">
                  No ad creatives found in this category. Click{' '}
                  <strong className="text-[#f9fafb]">Upload New Ad</strong> to register a video or
                  L-Band banner.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: WHAT'S HOT (Viewer Sentiment & Thumbs Rating Insights)     */}
        {/* ================================================================= */}
        {activeTab === 'whats-hot' && (
          <div className="space-y-5">
            {/* Search, Type Filter & Sort */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'ALL', label: 'All Titles' },
                    { id: 'EPISODE', label: 'Dramas' },
                    { id: 'MOVIE', label: 'Movies' },
                    { id: 'SHORT_FILM', label: 'Short Videos' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHotTypeFilter(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      hotTypeFilter === t.id
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5">
                  <Search className="mr-2 h-3.5 w-3.5 text-[#a1a1aa]" />
                  <input
                    type="text"
                    value={hotSearch}
                    onChange={(e) => setHotSearch(e.target.value)}
                    placeholder="Filter shows or channels..."
                    className="w-44 bg-transparent text-xs text-[#f9fafb] placeholder-[#71717a] outline-none"
                  />
                </div>

                <select
                  value={hotSort}
                  onChange={(e) =>
                    setHotSort(
                      e.target.value as
                        | 'hotScore'
                        | 'viewCount'
                        | 'approvalRate'
                        | 'doubleThumbsUp',
                    )
                  }
                  className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] outline-none"
                >
                  <option value="hotScore">Sort: Hottest Buzz</option>
                  <option value="viewCount">Sort: Most Viewed</option>
                  <option value="approvalRate">Sort: Highest Approval %</option>
                  <option value="doubleThumbsUp">Sort: Most Double Thumbs Up</option>
                </select>
              </div>
            </div>

            {/* Leaderboard Cards */}
            <div className="space-y-3">
              {filteredWhatsHot.map((item, idx) => {
                const total = Math.max(1, item.ratings.total);
                const dblPct = Math.round((item.ratings.doubleThumbsUp / total) * 100);
                const upPct = Math.round((item.ratings.thumbsUp / total) * 100);
                const downPct = Math.max(0, 100 - dblPct - upPct);

                return (
                  <div
                    key={item.videoId}
                    className="flex flex-col gap-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-4 transition hover:border-[#3f3f46] lg:flex-row lg:items-center lg:justify-between"
                  >
                    {/* Left: Rank + Poster + Meta */}
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f0f0f] font-display text-base font-extrabold text-[#f59e0b]">
                        #{idx + 1}
                      </div>
                      <img
                        src={getDemoStill(
                          {
                            posterUrl: item.posterUrl,
                            thumbnailUrl: item.thumbnailUrl,
                            lane: item.lane,
                          },
                          idx,
                        )}
                        alt={item.title}
                        className="h-16 w-28 shrink-0 rounded-lg border border-[#2e2e32] object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-[#f9fafb]">
                            {item.title}
                          </h3>
                          <span className="rounded bg-[#27272a] px-2 py-0.5 text-[10px] font-semibold text-[#d4d4d8]">
                            {item.type.replace('_', ' ')}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              item.dealType === 'LICENSED'
                                ? 'bg-[#e50914]/15 text-[#ff6b72]'
                                : 'bg-[#14b8a6]/15 text-[#2dd4bf]'
                            }`}
                          >
                            {item.dealType === 'LICENSED'
                              ? 'Strym Licensed'
                              : `Partner Rev-Share (${item.revenueSharePercent}%)`}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#a1a1aa]">
                          {item.channel?.name || 'Strym Original'}
                          {item.series ? ` • Series: ${item.series.title}` : ''} •{' '}
                          <strong className="text-[#f9fafb]">
                            {item.viewCount.toLocaleString()} views
                          </strong>
                          {item.topCpmCredits ? ` • Top Active Bid: ${item.topCpmCredits} Cr CPM` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Center: Viewer Thumbs Rating Sentiment */}
                    <div className="w-full shrink-0 lg:w-80">
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-3">
                          <span
                            title="Double Thumbs Up (Loved it!)"
                            className="inline-flex items-center gap-1 font-bold text-[#f59e0b]"
                          >
                            <span className="flex items-center">
                              <ThumbsUp className="h-3.5 w-3.5" />
                              <ThumbsUp className="-ml-1.5 h-3.5 w-3.5" />
                            </span>
                            {item.ratings.doubleThumbsUp}
                          </span>
                          <span
                            title="Thumbs Up (Liked)"
                            className="inline-flex items-center gap-1 font-semibold text-[#22c55e]"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            {item.ratings.thumbsUp}
                          </span>
                          <span
                            title="Thumbs Down"
                            className="inline-flex items-center gap-1 font-semibold text-[#71717a]"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            {item.ratings.thumbsDown}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-bold text-[#22c55e]">
                          {item.ratings.approvalRate}% Positive
                        </span>
                      </div>

                      {/* Stacked Sentiment Bar */}
                      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-[#27272a]">
                        <div
                          className="bg-[#f59e0b]"
                          style={{ width: `${dblPct}%` }}
                          title={`Double Thumbs Up: ${dblPct}%`}
                        />
                        <div
                          className="bg-[#22c55e]"
                          style={{ width: `${upPct}%` }}
                          title={`Thumbs Up: ${upPct}%`}
                        />
                        <div
                          className="bg-[#ef4444]/60"
                          style={{ width: `${downPct}%` }}
                          title={`Thumbs Down: ${downPct}%`}
                        />
                      </div>
                      <p className="mt-1 text-[10px] text-[#71717a]">
                        {item.ratings.total} viewer ratings • {item.ratings.loveRate}% Double Thumbs
                        Up
                      </p>
                    </div>

                    {/* Right: Direct Target CTA */}
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openLaunchModal({
                            tier: 'TIER_A',
                            scope: item.series
                              ? 'SERIES'
                              : item.categories[0]
                                ? 'CATEGORY'
                                : 'PLATFORM',
                            seriesId: item.series?.id,
                            categoryId: item.categories[0]?.id,
                            name: `${wallet?.companyName?.split(' ')[0] || 'Brand'} — ${
                              item.series?.title || item.title
                            } Prime`,
                            cpmCredits: item.topCpmCredits ? item.topCpmCredits + 2 : 20,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#f6121d]"
                      >
                        <Target className="h-3.5 w-3.5" />
                        Target This Show
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredWhatsHot.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#2e2e32] bg-[#18181b] p-12 text-center text-xs text-[#a1a1aa]">
                  No shows match your filter.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: STRYM CREDITS (Pre-Paid Wallet & Online Transfer Ledger)   */}
        {/* ================================================================= */}
        {activeTab === 'credits' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <p className="text-xs text-[#a1a1aa]">Available Strym Credits</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#f9fafb]">
                  {(wallet?.creditsBalance ?? 0).toLocaleString()} Cr
                </p>
                <p className="mt-1 text-xs text-[#22c55e]">
                  Rs {(wallet?.balancePkr ?? 0).toLocaleString()} pre-paid balance
                </p>
              </div>
              <div className="rounded-2xl border border-[#2e2e32] bg-[#18181b] p-5">
                <p className="text-xs text-[#a1a1aa]">Escrowed in Active Campaigns</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#f59e0b]">
                  {(wallet?.escrowedCredits ?? 0).toLocaleString()} Cr
                </p>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Rs {(wallet?.escrowedPkr ?? 0).toLocaleString()} reserved for impressions
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl border border-[#e50914]/35 bg-gradient-to-br from-[#18181b] to-[#271012] p-5">
                <div>
                  <p className="text-xs font-semibold text-[#fca5a5]">Pre-Paid Only Policy</p>
                  <p className="mt-1 text-xs text-[#d4d4d8]">
                    1 Strym Credit = Rs 100. Top up via Raast/IBFT, Online Card, or
                    JazzCash/EasyPaisa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBuyCreditsOpen(true)}
                  className="mt-4 inline-flex w-fit items-center gap-2 rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  <Coins className="h-4 w-4" />
                  Buy Strym Credits
                </button>
              </div>
            </div>

            {/* Transaction Ledger */}
            <div className="overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]">
              <div className="border-b border-[#2e2e32] px-5 py-4">
                <h2 className="font-display text-base font-bold text-[#f9fafb]">
                  Credits & PKR Transaction Ledger
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2e2e32] bg-[#0f0f0f] text-[10px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Details</th>
                      <th className="px-5 py-3">Method / Ref</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2e2e32]">
                    {(wallet?.transactions ?? []).map((tx) => {
                      const isCredit = tx.type === 'DEPOSIT' || tx.type === 'ESCROW_RELEASE' || tx.type === 'REFUND';
                      const cr =
                        tx.creditsAmount && tx.creditsAmount > 0
                          ? tx.creditsAmount
                          : Math.round(tx.amountPkr / PKR_PER_CREDIT);
                      return (
                        <tr key={tx.id} className="hover:bg-[#27272a]/30">
                          <td className="whitespace-nowrap px-5 py-3.5 text-[#a1a1aa]">
                            {formatShortDate(tx.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                isCredit
                                  ? 'bg-[#22c55e]/15 text-[#22c55e]'
                                  : 'bg-[#f59e0b]/15 text-[#f59e0b]'
                              }`}
                            >
                              {tx.type}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-[#e4e4e7]">{tx.note || '—'}</td>
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#a1a1aa]">
                            {tx.paymentMethod ? `${tx.paymentMethod} • ${tx.paymentReference || ''}` : 'Escrow Engine'}
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3.5 text-right font-mono font-bold ${
                              isCredit ? 'text-[#22c55e]' : 'text-[#f9fafb]'
                            }`}
                          >
                            {isCredit ? '+' : '-'}
                            {cr.toLocaleString()} Cr{' '}
                            <span className="text-[10px] font-normal text-[#a1a1aa]">
                              (Rs {tx.amountPkr.toLocaleString()})
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =================================================================== */}
      {/* MODAL 1: LAUNCH NEW CPM CAMPAIGN                                    */}
      {/* =================================================================== */}
      {launchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#f9fafb]">
                  Launch CPM Ad Campaign
                </h2>
                <p className="text-xs text-[#a1a1aa]">
                  Pay strictly per delivered impression. Highest CPM bidder plays first until quota
                  completes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLaunchOpen(false)}
                className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-[#27272a] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleLaunchCampaign} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Campaign Name</label>
                <input
                  required
                  type="text"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  placeholder="e.g. Jazz 4G — Prime Pre-Roll Burst"
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-sm text-[#f9fafb] outline-none focus:border-[#e50914]"
                />
              </div>

              {/* Inventory Tier Selector */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  1. Choose Ad Inventory Tier
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  {(['TIER_A', 'TIER_AB', 'TIER_B', 'TIER_C'] as const).map((tier) => {
                    const floor = campaignsData?.tierFloors?.[tier] ?? 10;
                    const active = campTier === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          setCampTier(tier);
                          if (campCpmCredits < floor) setCampCpmCredits(floor);
                        }}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-[#e50914] bg-[#e50914]/10'
                            : 'border-[#2e2e32] bg-[#0f0f0f] hover:border-[#3f3f46]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#f9fafb]">
                            {TIER_META[tier].label} • {TIER_META[tier].placement}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-[#a1a1aa]">
                          Min Floor: <strong className="text-[#f59e0b]">{floor} Cr CPM</strong>
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#71717a]">
                          {TIER_META[tier].skipSummary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Targeting Scope */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  2. Choose Placement Strategy
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'PLATFORM', label: 'Smart Platform Run', sub: 'Recommended • Max Reach' },
                      { id: 'CATEGORY', label: 'Specific Category', sub: 'e.g. Classic Dramas' },
                      { id: 'SERIES', label: 'Specific Serial', sub: 'e.g. Parizaad' },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setCampScope(sc.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        campScope === sc.id
                          ? 'border-[#14b8a6] bg-[#14b8a6]/10'
                          : 'border-[#2e2e32] bg-[#0f0f0f]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#f9fafb]">{sc.label}</p>
                      <p className="mt-0.5 text-[10px] text-[#a1a1aa]">{sc.sub}</p>
                    </button>
                  ))}
                </div>

                {campScope === 'CATEGORY' && (
                  <select
                    required
                    value={campCategoryId}
                    onChange={(e) => setCampCategoryId(e.target.value)}
                    className="mt-2.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-xs text-[#f9fafb] outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                )}

                {campScope === 'SERIES' && (
                  <select
                    required
                    value={campSeriesId}
                    onChange={(e) => setCampSeriesId(e.target.value)}
                    className="mt-2.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-xs text-[#f9fafb] outline-none"
                  >
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Creative Selection */}
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  3. Select Ad Creative
                </label>
                <select
                  required
                  value={campCreativeId}
                  onChange={(e) => setCampCreativeId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-xs text-[#f9fafb] outline-none"
                >
                  {eligibleCreativesForTier.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.format === 'L_BAND_BANNER' ? 'L-Band' : `${c.durationSeconds}s Video`})
                    </option>
                  ))}
                </select>
                {eligibleCreativesForTier.length === 0 && (
                  <p className="mt-1 text-[11px] text-[#f59e0b]">
                    No compatible creatives in your library yet — upload one in &ldquo;Our
                    Advertisements&rdquo;.
                  </p>
                )}
              </div>

              {/* CPM & Budget */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    CPM Bid (Credits per 1,000 Views)
                  </label>
                  <input
                    required
                    type="number"
                    min={campaignsData?.tierFloors?.[campTier] ?? 5}
                    value={campCpmCredits}
                    onChange={(e) => setCampCpmCredits(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm font-bold text-[#f9fafb] outline-none focus:border-[#e50914]"
                  />
                  <p className="mt-1 text-[10px] text-[#a1a1aa]">
                    Rs {(campCpmCredits * PKR_PER_CREDIT).toLocaleString()} per 1,000 impressions
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Total Campaign Budget (Strym Credits)
                  </label>
                  <input
                    required
                    type="number"
                    min={campCpmCredits}
                    value={campBudgetCredits}
                    onChange={(e) => setCampBudgetCredits(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm font-bold text-[#f9fafb] outline-none focus:border-[#e50914]"
                  />
                  <p className="mt-1 text-[10px] text-[#a1a1aa]">
                    Available wallet: {(wallet?.creditsBalance ?? 0).toLocaleString()} Cr
                  </p>
                </div>
              </div>

              {/* Live Estimator */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#22c55e]/30 bg-[#22c55e]/10 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-[#86efac]">Guaranteed Impression Quota</p>
                  <p className="text-[11px] text-[#bbf7d0]">
                    Escrows {campBudgetCredits.toLocaleString()} Cr (Rs{' '}
                    {(campBudgetCredits * PKR_PER_CREDIT).toLocaleString()})
                  </p>
                </div>
                <p className="font-display text-2xl font-extrabold text-[#22c55e]">
                  {estimatedImpressions.toLocaleString()}{' '}
                  <span className="text-xs font-medium">views</span>
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLaunchOpen(false)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa] hover:bg-[#27272a] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCampaign || eligibleCreativesForTier.length === 0}
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d] disabled:opacity-50"
                >
                  {submittingCampaign ? 'Launching...' : 'Launch & Escrow Credits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: ADJUST CAMPAIGN CPM / TOP-UP BUDGET                        */}
      {/* =================================================================== */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                Adjust CPM Bid & Budget
              </h2>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#a1a1aa]">{editingCampaign.name}</p>

            <form onSubmit={handleEditCampaignSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  New CPM Bid (Strym Credits / 1k views)
                </label>
                <input
                  required
                  type="number"
                  min={campaignsData?.tierFloors?.[editingCampaign.inventoryTier] ?? 5}
                  value={editCpmCredits}
                  onChange={(e) => setEditCpmCredits(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm font-bold text-[#f9fafb] outline-none"
                />
                {editingCampaign.leadingCpmCredits && (
                  <p className="mt-1 text-[11px] text-[#f59e0b]">
                    Current tier leader: {editingCampaign.leadingCpmCredits} Cr CPM (
                    {editingCampaign.leadingCompanyName})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Add Extra Budget (Optional, Strym Credits)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editAddBudget}
                  onChange={(e) => setEditAddBudget(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm text-[#f9fafb] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCampaign(null)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: UPLOAD NEW AD CREATIVE                                     */}
      {/* =================================================================== */}
      {uploadAdOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                Upload New Advertisement
              </h2>
              <button
                type="button"
                onClick={() => setUploadAdOpen(false)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadAd} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">Ad Title</label>
                <input
                  required
                  type="text"
                  value={adTitle}
                  onChange={(e) => setAdTitle(e.target.value)}
                  placeholder="e.g. Tapal Danedar — Eid Commercial (25s)"
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-xs text-[#f9fafb] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">Format</label>
                  <select
                    value={adFormat}
                    onChange={(e) => {
                      const fmt = e.target.value as 'VIDEO' | 'L_BAND_BANNER';
                      setAdFormat(fmt);
                      setAdDuration(fmt === 'L_BAND_BANNER' ? 12 : 25);
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 text-xs text-[#f9fafb] outline-none"
                  >
                    <option value="VIDEO">Video Commercial (HLS/MP4)</option>
                    <option value="L_BAND_BANNER">L-Band Static Overlay (16:9)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#e4e4e7]">
                    Duration (Seconds)
                  </label>
                  <input
                    required
                    type="number"
                    min={adFormat === 'L_BAND_BANNER' ? 10 : 5}
                    max={adFormat === 'L_BAND_BANNER' ? 15 : 120}
                    value={adDuration}
                    onChange={(e) => setAdDuration(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2.5 font-mono text-xs text-[#f9fafb] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Media URL (MinIO HLS `.m3u8` or L-Band `.jpg`/`.png`)
                </label>
                <input
                  required
                  type="url"
                  value={adMediaUrl}
                  onChange={(e) => setAdMediaUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-xs text-[#f9fafb] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Click-Through Landing URL
                </label>
                <input
                  type="url"
                  value={adClickUrl}
                  onChange={(e) => setAdClickUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 text-xs text-[#f9fafb] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadAdOpen(false)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  Save Advertisement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: BUY STRYM CREDITS (ONLINE PAYMENT / TRANSFER ONLY)         */}
      {/* =================================================================== */}
      {buyCreditsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">Buy Strym Credits</h2>
              <button
                type="button"
                onClick={() => setBuyCreditsOpen(false)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#a1a1aa]">
              1 Strym Credit = Rs {PKR_PER_CREDIT}. Pre-paid online transfer only — zero post-paid
              credit risk.
            </p>

            <form onSubmit={handleBuyCredits} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Select Credit Package
                </label>
                <div className="mt-1.5 grid grid-cols-4 gap-2">
                  {[250, 500, 1000, 2500].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setBuyCreditsQty(qty)}
                      className={`rounded-lg border py-2 text-xs font-bold transition ${
                        buyCreditsQty === qty
                          ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                          : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                      }`}
                    >
                      {qty.toLocaleString()} Cr
                    </button>
                  ))}
                </div>
                <input
                  required
                  type="number"
                  min={10}
                  value={buyCreditsQty}
                  onChange={(e) => setBuyCreditsQty(Number(e.target.value))}
                  className="mt-2 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm font-bold text-[#f9fafb] outline-none"
                />
                <p className="mt-1 text-xs text-[#22c55e]">
                  Total Payable: Rs {(buyCreditsQty * PKR_PER_CREDIT).toLocaleString()} PKR
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Online Payment Method
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'RAAST_IBFT', label: 'Raast / IBFT', icon: Landmark },
                      { id: 'ONLINE_CARD', label: 'Online Card', icon: CreditCard },
                      { id: 'JAZZCASH_EASYPAISA', label: 'JazzCash / EP', icon: Wallet },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[11px] font-semibold transition ${
                          paymentMethod === m.id
                            ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                            : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Bank / Transfer Reference ID (Optional)
                </label>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. RAAST-2026-88412"
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2 text-xs text-[#f9fafb] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBuyCreditsOpen(false)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  Confirm & Add Credits
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 5: SPONSOR HOME PAGE VIDEO                                    */}
      {/* =================================================================== */}
      {sponsorTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                Sponsor Home Page Video
              </h2>
              <button
                type="button"
                onClick={() => setSponsorTarget(null)}
                className="rounded-lg p-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#a1a1aa]">
              Feature <strong className="text-[#f9fafb]">{sponsorTarget.title}</strong> with a
              Sponsored ✓ badge on the Strym Home Page for 30 days.
            </p>

            <form onSubmit={handleSponsorVideo} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#e4e4e7]">
                  Sponsorship Bid (Strym Credits)
                </label>
                <input
                  required
                  type="number"
                  min={sponsorTarget.isSponsored ? (sponsorTarget.sponsoredCredits || 50) + 10 : 50}
                  value={sponsorCredits}
                  onChange={(e) => setSponsorCredits(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-[#2e2e32] bg-[#0f0f0f] px-3.5 py-2.5 font-mono text-sm font-bold text-[#f9fafb] outline-none"
                />
                <p className="mt-1 text-[11px] text-[#a1a1aa]">
                  Rs {(sponsorCredits * PKR_PER_CREDIT).toLocaleString()} PKR • Available:{' '}
                  {(wallet?.creditsBalance ?? 0).toLocaleString()} Cr
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSponsorTarget(null)}
                  className="rounded-lg border border-[#2e2e32] px-4 py-2 text-xs font-semibold text-[#a1a1aa]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#f59e0b] px-5 py-2 text-xs font-bold text-black hover:bg-[#fbbf24]"
                >
                  Confirm Sponsorship
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
