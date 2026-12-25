'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Coins,
  CreditCard,
  Film,
  Gavel,
  Info,
  Landmark,
  Plus,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { apiFetch, VideoCardData } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

const PKR_PER_CREDIT = 100;

interface WalletData {
  advertiserId: string;
  companyName: string;
  currency: string;
  pkrPerCredit?: number;
  balancePkr: number;
  escrowedPkr: number;
  creditsBalance?: number;
  escrowedCredits?: number;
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
}

interface SlotItem {
  id: string;
  videoId: string;
  video: { id: string; title: string; slug: string; lane: string; channel?: { name: string } };
  adType: 'PRE_ROLL' | 'MID_ROLL' | 'POST_ROLL' | 'L_BAND_STATIC';
  slotIndex: number;
  timestampSeconds: number | null;
  baseBidPkr: number;
  minimumNextBidPkr: number;
  currentHighestBid: {
    id: string;
    bidAmountPkr: number;
    advertiser: { id: string; companyName: string };
    creative: { id: string; title: string };
  } | null;
}

interface AnalyticsData {
  summary: {
    impressions: number;
    uniqueReach: number;
    completes: number;
    skips: number;
    clicks: number;
    activeSpendPkr: number;
    overallVtrPercent: number;
  };
  creatives: Array<{
    creativeId: string;
    title: string;
    format: string;
    impressions: number;
    uniqueReach: number;
    completes: number;
    skips: number;
    clicks: number;
    vtrPercent: number;
    activeSpendPkr: number;
  }>;
}

type AdvertiserTab = 'marketplace' | 'sponsor' | 'creatives' | 'analytics' | 'wallet';

export default function AdvertiserPortalPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdvertiserTab>('marketplace');

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [creatives, setCreatives] = useState<CreativeItem[]>([]);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [catalogVideos, setCatalogVideos] = useState<VideoCardData[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  // Marketplace filters
  const [slotSearch, setSlotSearch] = useState('');
  const [slotTypeFilter, setSlotTypeFilter] = useState('ALL');
  const [slotStatusFilter, setSlotStatusFilter] = useState('ALL');

  // Creative Library
  const [creativeFilter, setCreativeFilter] = useState<'ALL' | 'VIDEO' | 'L_BAND_BANNER'>('ALL');
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cFormat, setCFormat] = useState<'VIDEO' | 'L_BAND_BANNER'>('VIDEO');
  const [cMediaUrl, setCMediaUrl] = useState('http://localhost:9000/ott-media/hls/ads/inbetweener/knorr-noodles-tummy-full-tiffin-chatt/index.m3u8');
  const [cVerticalUrl, setCVerticalUrl] = useState('');
  const [cClickUrl, setCClickUrl] = useState('https://strym.pk');
  const [cDuration, setCDuration] = useState(30);

  // Buy Strym Credits Modal (Online Payment / Transfer Only)
  const [buyCreditsOpen, setBuyCreditsOpen] = useState(false);
  const [buyCreditsQty, setBuyCreditsQty] = useState<number>(500);
  const [paymentMethod, setPaymentMethod] = useState<
    'RAAST_IBFT' | 'ONLINE_CARD' | 'JAZZCASH_EASYPAISA'
  >('RAAST_IBFT');
  const [paymentRef, setPaymentRef] = useState('');

  // Place Higher Bid Modal (Credits-based: 1 Credit = Rs 100)
  const [biddingSlot, setBiddingSlot] = useState<SlotItem | null>(null);
  const [modalCreativeId, setModalCreativeId] = useState('');
  const [modalBidCredits, setModalBidCredits] = useState<number>(250);
  const [submittingBid, setSubmittingBid] = useState(false);

  // Sponsor Video Modal
  const [sponsorTarget, setSponsorTarget] = useState<VideoCardData | null>(null);
  const [sponsorCredits, setSponsorCredits] = useState<number>(100);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || (user.role !== 'ADVERTISER' && user.role !== 'ADMIN')) return;
    try {
      const [w, c, s, a, vids] = await Promise.all([
        apiFetch<WalletData>('/ads/wallet').catch(() => null),
        apiFetch<CreativeItem[]>('/ads/creatives').catch(() => []),
        apiFetch<SlotItem[]>('/ads/slots'),
        apiFetch<AnalyticsData>('/ads/analytics').catch(() => null),
        apiFetch<{ items: VideoCardData[] }>('/catalog/search').catch(() => ({ items: [] })),
      ]);
      setWallet(w);
      setCreatives(c);
      setSlots(s);
      setAnalytics(a);
      setCatalogVideos(vids.items);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleBuyCreditsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/ads/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({
          creditsAmount: Number(buyCreditsQty),
          paymentMethod,
          paymentReference: paymentRef.trim() || `ONL-${Date.now().toString(36).toUpperCase()}`,
        }),
      });
      setNotice(
        `Purchased ${Number(buyCreditsQty).toLocaleString()} Strym Credits (Rs ${(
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

  const handleSponsorVideoSubmit = async (e: FormEvent) => {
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
        `"${sponsorTarget.title}" is now Sponsored ✓ on the Strym Home Page for ${sponsorCredits} Credits!`,
      );
      setSponsorTarget(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateCreative = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/ads/creatives', {
        method: 'POST',
        body: JSON.stringify({
          title: cTitle,
          format: cFormat,
          mediaUrl: cMediaUrl,
          verticalBannerUrl: cFormat === 'L_BAND_BANNER' && cVerticalUrl ? cVerticalUrl : undefined,
          clickThroughUrl: cClickUrl || undefined,
          durationSeconds: Number(cDuration),
        }),
      });
      setCTitle('');
      setUploadModalOpen(false);
      setNotice('Ad creative uploaded and approved.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openBidModal = (slot: SlotItem) => {
    setError(null);
    setBiddingSlot(slot);
    setModalBidCredits(Math.ceil(slot.minimumNextBidPkr / PKR_PER_CREDIT));
    const matching = creatives.filter((c) =>
      slot.adType === 'L_BAND_STATIC' ? c.format === 'L_BAND_BANNER' : c.format === 'VIDEO',
    );
    setModalCreativeId(matching[0]?.id || '');
  };

  const handleConfirmBid = async (e: FormEvent) => {
    e.preventDefault();
    if (!biddingSlot) return;
    if (!modalCreativeId) {
      setError('Select an approved creative matching this slot format.');
      return;
    }
    setSubmittingBid(true);
    setError(null);
    try {
      const endsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const bidAmountPkr = Number(modalBidCredits) * PKR_PER_CREDIT;
      await apiFetch('/ads/bids', {
        method: 'POST',
        body: JSON.stringify({
          slotId: biddingSlot.id,
          creativeId: modalCreativeId,
          bidAmountPkr,
          endsAt,
        }),
      });
      setNotice(
        `Winning bid of ${modalBidCredits.toLocaleString()} Strym Credits (Rs ${bidAmountPkr.toLocaleString()}) placed on ${biddingSlot.video.title}!`,
      );
      setBiddingSlot(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmittingBid(false);
    }
  };

  if (!user || (user.role !== 'ADVERTISER' && user.role !== 'ADMIN')) {
    return (
      <div className="m-8 rounded-xl border border-[#2e2e32] bg-[#18181b] p-8 text-center">
        <p className="text-sm text-[#a1a1aa]">
          Switch to <strong className="text-[#f9fafb]">Adv: Jazz</strong>,{' '}
          <strong className="text-[#f9fafb]">Adv: Tapal</strong>, or{' '}
          <strong className="text-[#f9fafb]">Adv: Shan</strong> in the bottom-left Dev Role Switcher
          to test Strym Credits &amp; competitive bidding.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-[#e50914] px-5 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const availableCredits =
    wallet?.creditsBalance ?? Math.floor((wallet?.balancePkr ?? 0) / PKR_PER_CREDIT);
  const escrowedCredits =
    wallet?.escrowedCredits ?? Math.floor((wallet?.escrowedPkr ?? 0) / PKR_PER_CREDIT);

  const getSlotStatus = (slot: SlotItem): 'WINNING' | 'OUTBID' | 'OPEN' => {
    if (!slot.currentHighestBid) return 'OPEN';
    return slot.currentHighestBid.advertiser.id === wallet?.advertiserId ? 'WINNING' : 'OUTBID';
  };

  const filteredSlots = slots.filter((slot) => {
    if (
      slotSearch.trim() &&
      !slot.video.title.toLowerCase().includes(slotSearch.toLowerCase())
    ) {
      return false;
    }
    if (slotTypeFilter !== 'ALL' && slot.adType !== slotTypeFilter) return false;
    if (slotStatusFilter !== 'ALL' && getSlotStatus(slot) !== slotStatusFilter) return false;
    return true;
  });

  const filteredCreatives = creatives.filter((c) =>
    creativeFilter === 'ALL' ? true : c.format === creativeFilter,
  );
  const winningSlotsCount = slots.filter((s) => getSlotStatus(s) === 'WINNING').length;

  return (
    <div className="space-y-6 px-6 py-7 sm:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2e2e32] pb-5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-[#a1a1aa]">
            ADVERTISER PORTAL • {wallet?.companyName || user.fullName} •{' '}
            <span className="text-[#f59e0b]">1 STRYM CREDIT = RS 100</span>
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-[#f9fafb] sm:text-3xl">
            {activeTab === 'marketplace' && 'Marketplace'}
            {activeTab === 'sponsor' && 'Sponsor Home Videos'}
            {activeTab === 'creatives' && 'Creative Library'}
            {activeTab === 'analytics' && 'Brand Analytics'}
            {activeTab === 'wallet' && 'Strym Credits & Transfers'}
          </h1>
          <p className="mt-1 text-xs text-[#a1a1aa]">
            Pre-paid Strym Credits only (online payment / bank transfer) — bid on ad slots or make
            videos Sponsored ✓ on the Home Page.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'creatives' ? (
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              <Plus className="h-4 w-4" />
              Upload Creative
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBuyCreditsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              <Coins className="h-4 w-4" />
              Buy Strym Credits
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['marketplace', 'Slot Bidding', Gavel],
            ['sponsor', 'Sponsor Home Videos', Sparkles],
            ['creatives', 'Creative Library', Film],
            ['analytics', 'Brand Analytics', BarChart3],
            ['wallet', 'Strym Credits', Wallet],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            type="button"
            key={key}
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === key
                ? 'bg-[#27272a] text-[#f9fafb] ring-1 ring-[#e50914]/60'
                : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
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

      {/* TAB 1: SLOT BIDDING MARKETPLACE */}
      {activeTab === 'marketplace' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Available Strym Credits</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {availableCredits.toLocaleString()} Credits
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#22c55e]">
                Rs {(wallet?.balancePkr ?? 0).toLocaleString()} pre-paid
              </p>
            </div>

            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Escrowed in Active Bids</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {escrowedCredits.toLocaleString()} Credits
              </p>
              <p className="mt-1 text-[11px] text-[#f59e0b]">
                Rs {(wallet?.escrowedPkr ?? 0).toLocaleString()} • {winningSlotsCount} winning
              </p>
            </div>

            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Deduplicated Unique Reach</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {(analytics?.summary.uniqueReach ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-[#22c55e]">Verified impressions</p>
            </div>

            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Avg. VTR</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {analytics?.summary.overallVtrPercent ?? 0}%
              </p>
              <p className="mt-1 text-[11px] text-[#22c55e]">View-Through Rate</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e32] p-5">
              <div>
                <h2 className="font-display text-base font-bold text-[#f9fafb]">
                  Slot Bidding Marketplace (Strym Credits)
                </h2>
                <p className="text-xs text-[#a1a1aa]">
                  1 Strym Credit = Rs 100. Outbid credits are refunded instantly to your wallet.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22c55e]/15 px-3 py-1 font-mono text-[11px] font-semibold text-[#22c55e]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                LIVE AUCTIONS
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-b border-[#2e2e32] bg-[#0f0f0f]/50 px-5 py-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#a1a1aa]" />
                <input
                  type="text"
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  placeholder="Search shows or episodes..."
                  className="w-full rounded-lg border border-[#2e2e32] bg-[#18181b] py-1.5 pl-8 pr-3 text-xs text-[#f9fafb]"
                />
              </div>

              <select
                value={slotTypeFilter}
                onChange={(e) => setSlotTypeFilter(e.target.value)}
                className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs text-[#f9fafb]"
              >
                <option value="ALL">All Slot Types</option>
                <option value="PRE_ROLL">PRE_ROLL</option>
                <option value="MID_ROLL">MID_ROLL</option>
                <option value="L_BAND_STATIC">L_BAND_STATIC</option>
                <option value="POST_ROLL">POST_ROLL</option>
              </select>

              <select
                value={slotStatusFilter}
                onChange={(e) => setSlotStatusFilter(e.target.value)}
                className="rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-1.5 text-xs text-[#f9fafb]"
              >
                <option value="ALL">All Statuses</option>
                <option value="WINNING">Winning</option>
                <option value="OUTBID">Outbid</option>
                <option value="OPEN">Open</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2e2e32] text-[11px] text-[#a1a1aa]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Show / Episode</th>
                    <th className="px-4 py-3 font-medium">Slot Type</th>
                    <th className="px-4 py-3 font-medium">Base Bid</th>
                    <th className="px-4 py-3 font-medium">Highest Bid</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2e2e32]">
                  {filteredSlots.map((slot) => {
                    const status = getSlotStatus(slot);
                    const baseCr = Math.ceil(slot.baseBidPkr / PKR_PER_CREDIT);
                    const topCr = slot.currentHighestBid
                      ? Math.ceil(slot.currentHighestBid.bidAmountPkr / PKR_PER_CREDIT)
                      : null;
                    return (
                      <tr key={slot.id} className="transition hover:bg-[#27272a]/40">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#f9fafb]">{slot.video.title}</p>
                          <p className="text-[11px] text-[#a1a1aa]">
                            {slot.currentHighestBid
                              ? `Leader: ${slot.currentHighestBid.advertiser.companyName}`
                              : 'No bids yet'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#f9fafb]">
                            {slot.adType}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[#a1a1aa]">
                          {baseCr} Cr <span className="text-[10px]">(Rs {slot.baseBidPkr.toLocaleString()})</span>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-semibold text-[#f9fafb]">
                          {topCr ? `${topCr} Cr` : '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          {status === 'WINNING' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#22c55e]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#22c55e]">
                              • Winning
                            </span>
                          )}
                          {status === 'OUTBID' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e50914]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#e50914]">
                              • Outbid
                            </span>
                          )}
                          {status === 'OPEN' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#27272a] px-2.5 py-0.5 text-[11px] font-medium text-[#a1a1aa]">
                              • Open
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openBidModal(slot)}
                            className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-xs font-semibold text-[#f9fafb] transition hover:border-[#e50914] hover:bg-[#e50914] hover:text-white"
                          >
                            Bid Credits
                          </button>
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

      {/* TAB 2: SPONSOR HOME VIDEOS (Sponsored ✓ Check-Marked Badge) */}
      {activeTab === 'sponsor' && (
        <div className="space-y-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#f9fafb]">
                Sponsor Videos on Home Page
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                Spend Strym Credits (min 50 Credits = Rs 5,000) to attach a check-marked{' '}
                <strong className="text-[#f59e0b]">Sponsored ✓</strong> badge to any title on the
                Home Page.
              </p>
            </div>
            <span className="font-mono text-xs text-[#22c55e]">
              Balance: {availableCredits.toLocaleString()} Credits
            </span>
          </div>

          <div className="space-y-2.5">
            {catalogVideos.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#f9fafb]">{v.title}</p>
                    {v.isSponsored && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b]/50 bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#f59e0b]">
                        <CheckCircle2 className="h-3 w-3 text-[#22c55e]" />
                        Sponsored by {v.sponsoredByName || 'Brand'} ({v.sponsoredCredits} Cr)
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#a1a1aa]">
                    {v.type.replace('_', ' ')} • {v.language} • {v.releaseYear || 2025}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSponsorTarget(v);
                    setSponsorCredits(
                      v.isSponsored && v.sponsoredCredits ? v.sponsoredCredits + 25 : 100,
                    );
                  }}
                  className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
                >
                  {v.isSponsored ? 'Outbid Sponsorship' : 'Make Sponsored ✓'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CREATIVE LIBRARY */}
      {activeTab === 'creatives' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['ALL', `All creatives (${creatives.length})`],
                ['VIDEO', `Video ads (${creatives.filter((c) => c.format === 'VIDEO').length})`],
                [
                  'L_BAND_BANNER',
                  `L-Band pairs (${creatives.filter((c) => c.format === 'L_BAND_BANNER').length})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => setCreativeFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  creativeFilter === key
                    ? 'bg-[#f9fafb] text-[#0f0f0f]'
                    : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCreatives.map((c) => (
              <div
                key={c.id}
                className="overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b]"
              >
                <div className="relative aspect-video bg-[#0f0f0f]">
                  <img
                    src={c.format === 'L_BAND_BANNER' ? DEMO_ART.sponsorChai : DEMO_ART.stills[0]}
                    alt={c.title}
                    className="h-full w-full object-cover opacity-85"
                  />
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-0.5 font-mono text-[10px] text-white">
                    {c.durationSeconds}s
                  </span>
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#f9fafb]">{c.title}</p>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-semibold text-[#22c55e]">
                      <CheckCircle2 className="h-3 w-3" />
                      Approved
                    </span>
                  </div>
                  <p className="text-xs text-[#a1a1aa]">
                    {c.format === 'L_BAND_BANNER'
                      ? 'L-Band banner pair • Horizontal + Vertical'
                      : 'Video ad • HLS'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: BRAND ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Total Impressions</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {(analytics?.summary.impressions ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Deduplicated Unique Reach</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {(analytics?.summary.uniqueReach ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Avg. VTR</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#22c55e]">
                {analytics?.summary.overallVtrPercent ?? 0}%
              </p>
            </div>
            <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
              <p className="text-xs text-[#a1a1aa]">Completed Video Views</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#f9fafb]">
                {(analytics?.summary.completes ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-5">
            <h3 className="mb-3 font-display text-sm font-bold text-[#f9fafb]">
              Per-Creative Breakdown
            </h3>
            <div className="space-y-2">
              {analytics?.creatives.map((c) => (
                <div
                  key={c.creativeId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-4 py-3 text-xs"
                >
                  <span className="font-semibold text-[#f9fafb]">{c.title}</span>
                  <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#a1a1aa]">
                    <span>Reach: <strong className="text-[#f9fafb]">{c.uniqueReach}</strong></span>
                    <span>Impr: <strong className="text-[#f9fafb]">{c.impressions}</strong></span>
                    <span>VTR: <strong className="text-[#22c55e]">{c.vtrPercent}%</strong></span>
                    <span>
                      Spend:{' '}
                      <strong className="text-[#f59e0b]">
                        {Math.ceil(c.activeSpendPkr / PKR_PER_CREDIT)} Cr
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STRYM CREDITS LEDGER */}
      {activeTab === 'wallet' && (
        <div className="space-y-5 rounded-xl border border-[#2e2e32] bg-[#18181b] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#f9fafb]">
                Strym Credits Ledger (Pre-Paid Only)
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                Available: <strong>{availableCredits.toLocaleString()} Credits</strong> (Rs{' '}
                {(wallet?.balancePkr ?? 0).toLocaleString()}) • Escrowed:{' '}
                <strong>{escrowedCredits.toLocaleString()} Credits</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuyCreditsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              <Coins className="h-4 w-4" />
              Buy Credits (Online Transfer)
            </button>
          </div>

          <div className="space-y-2">
            {wallet?.transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-mono text-[10px] font-bold text-[#f59e0b]">
                    {tx.type}
                    {tx.paymentMethod ? ` • ${tx.paymentMethod}` : ''}
                  </span>
                  <p className="text-[#f9fafb]">{tx.note || 'Strym Credits transaction'}</p>
                  {tx.paymentReference && (
                    <p className="font-mono text-[10px] text-[#a1a1aa]">
                      Ref: {tx.paymentReference}
                    </p>
                  )}
                </div>
                <div className="text-right font-mono">
                  <p className="font-semibold text-[#f9fafb]">
                    {Math.round(tx.amountPkr / PKR_PER_CREDIT).toLocaleString()} Credits
                  </p>
                  <p className="text-[10px] text-[#a1a1aa]">
                    Rs {tx.amountPkr.toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BUY STRYM CREDITS MODAL (Online Payment / Bank Transfer ONLY) */}
      {buyCreditsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleBuyCreditsSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#f9fafb]">
                  Buy Strym Credits
                </h3>
                <p className="text-xs text-[#a1a1aa]">
                  Pre-paid via Online Payment / Bank Transfer only •{' '}
                  <strong className="text-[#f59e0b]">1 Credit = Rs 100</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuyCreditsOpen(false)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[250, 500, 1000].map((pack) => (
                <button
                  type="button"
                  key={pack}
                  onClick={() => setBuyCreditsQty(pack)}
                  className={`rounded-lg border p-2.5 text-center transition ${
                    buyCreditsQty === pack
                      ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                      : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                  }`}
                >
                  <p className="font-mono text-sm font-bold">{pack} Cr</p>
                  <p className="text-[10px]">Rs {(pack * PKR_PER_CREDIT).toLocaleString()}</p>
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">Custom Credits Amount</label>
              <input
                type="number"
                min={10}
                step={10}
                required
                value={buyCreditsQty}
                onChange={(e) => setBuyCreditsQty(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-sm font-bold text-[#f9fafb]"
              />
              <p className="mt-1 font-mono text-[11px] text-[#22c55e]">
                Total Payable: Rs {(Number(buyCreditsQty || 0) * PKR_PER_CREDIT).toLocaleString()}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">
                Online Payment / Transfer Method
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    ['RAAST_IBFT', 'Raast / IBFT Bank Transfer (Strym IBAN)', Landmark],
                    ['ONLINE_CARD', 'Online Debit / Credit Card (PayFast)', CreditCard],
                    ['JAZZCASH_EASYPAISA', 'JazzCash / Easypaisa Business Transfer', Wallet],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setPaymentMethod(key)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                      paymentMethod === key
                        ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">
                Transfer / Transaction Reference ID
              </label>
              <input
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g. RAAST-2026-991827"
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-xs text-[#f9fafb]"
              />
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-[11px] text-[#a1a1aa]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
              Pre-paid credits eliminate billing debt. Credits are usable immediately after online
              payment confirmation.
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuyCreditsOpen(false)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Confirm Online Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SPONSOR HOME VIDEO MODAL */}
      {sponsorTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSponsorVideoSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#f9fafb]">
                  Sponsor Video on Home Page
                </h3>
                <p className="text-xs text-[#a1a1aa]">{sponsorTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSponsorTarget(null)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]">
                Strym Credits to Commit (1 Credit = Rs 100)
              </label>
              <input
                type="number"
                required
                min={
                  sponsorTarget.isSponsored && sponsorTarget.sponsoredCredits
                    ? sponsorTarget.sponsoredCredits + 10
                    : 50
                }
                step={10}
                value={sponsorCredits}
                onChange={(e) => setSponsorCredits(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-sm font-bold text-[#f9fafb]"
              />
              <p className="mt-1 text-[11px] text-[#f59e0b]">
                Cost: {sponsorCredits} Credits (Rs {(sponsorCredits * PKR_PER_CREDIT).toLocaleString()})
                • Displays Sponsored ✓ badge on Home Page for 30 days.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSponsorTarget(null)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d]"
              >
                Confirm Sponsorship ✓
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PLACE HIGHER BID MODAL (Credits) */}
      {biddingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmBid}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#f9fafb]">
                  Place Higher Bid
                </h3>
                <p className="text-xs text-[#a1a1aa]">
                  Choose an approved creative and bid using Strym Credits (1 Cr = Rs 100).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBiddingSlot(null)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#f9fafb]">{biddingSlot.video.title}</span>
                <span className="rounded bg-[#27272a] px-2 py-0.5 font-mono text-[10px] text-[#f9fafb]">
                  {biddingSlot.adType}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[#a1a1aa]">
                <span>Current highest bid</span>
                <span className="font-mono font-semibold text-[#f9fafb]">
                  {Math.ceil(
                    (biddingSlot.currentHighestBid?.bidAmountPkr ?? biddingSlot.baseBidPkr) /
                      PKR_PER_CREDIT,
                  )}{' '}
                  Credits
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#f9fafb]">
                Select approved creative
              </label>
              <select
                required
                value={modalCreativeId}
                onChange={(e) => setModalCreativeId(e.target.value)}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="">Choose creative...</option>
                {creatives
                  .filter((c) =>
                    biddingSlot.adType === 'L_BAND_STATIC'
                      ? c.format === 'L_BAND_BANNER'
                      : c.format === 'VIDEO',
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.durationSeconds}s)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#f9fafb]">
                Bid amount (Strym Credits)
              </label>
              <input
                type="number"
                required
                min={Math.ceil(biddingSlot.minimumNextBidPkr / PKR_PER_CREDIT)}
                step={10}
                value={modalBidCredits}
                onChange={(e) => setModalBidCredits(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 font-mono text-sm font-bold text-[#f9fafb]"
              />
              <p className="mt-1 text-[11px] text-[#a1a1aa]">
                Minimum next bid: {Math.ceil(biddingSlot.minimumNextBidPkr / PKR_PER_CREDIT)}{' '}
                Credits (Rs {biddingSlot.minimumNextBidPkr.toLocaleString()})
              </p>
            </div>

            <div className="rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-3 py-2 font-mono text-[11px] text-[#ffe8ba]">
              {Number(modalBidCredits || 0).toLocaleString()} Strym Credits (Rs{' '}
              {(Number(modalBidCredits || 0) * PKR_PER_CREDIT).toLocaleString()}) will be held in
              escrow.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBiddingSlot(null)}
                className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBid}
                className="rounded-lg bg-[#e50914] px-4 py-2 text-xs font-semibold text-white hover:bg-[#f6121d] disabled:opacity-50"
              >
                {submittingBid ? 'Placing Bid...' : 'Place Higher Bid'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UPLOAD CREATIVE MODAL */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateCreative}
            className="w-full max-w-md space-y-3 rounded-2xl border border-[#2e2e32] bg-[#18181b] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#f9fafb]">Upload Ad Creative</h3>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Creative Title"
              className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cFormat}
                onChange={(e) => setCFormat(e.target.value as 'VIDEO' | 'L_BAND_BANNER')}
                className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              >
                <option value="VIDEO">VIDEO (Pre/Mid/Post)</option>
                <option value="L_BAND_BANNER">L_BAND_BANNER (10-15s)</option>
              </select>
              <input
                type="number"
                min={cFormat === 'L_BAND_BANNER' ? 10 : 5}
                max={cFormat === 'L_BAND_BANNER' ? 15 : 120}
                value={cDuration}
                onChange={(e) => setCDuration(Number(e.target.value))}
                className="rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            </div>
            <input
              required
              type="url"
              value={cMediaUrl}
              onChange={(e) => setCMediaUrl(e.target.value)}
              placeholder="HLS/MP4 URL or Horizontal Banner URL"
              className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            />
            {cFormat === 'L_BAND_BANNER' && (
              <input
                type="url"
                value={cVerticalUrl}
                onChange={(e) => setCVerticalUrl(e.target.value)}
                placeholder="Vertical Right Banner URL"
                className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
              />
            )}
            <input
              type="url"
              value={cClickUrl}
              onChange={(e) => setCClickUrl(e.target.value)}
              placeholder="Click-through Landing URL"
              className="w-full rounded-lg border border-[#2e2e32] bg-[#0f0f0f] px-3 py-2 text-xs text-[#f9fafb]"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#e50914] py-2.5 text-xs font-semibold text-white hover:bg-[#f6121d]"
            >
              Save Creative
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
