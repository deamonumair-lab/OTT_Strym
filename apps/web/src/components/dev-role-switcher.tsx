'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  Clapperboard,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';

const VIEWER_TIERS = [
  { label: 'FREE', email: 'free@pakott.pk' },
  { label: 'GOLD', email: 'gold@pakott.pk' },
  { label: 'PLATINUM', email: 'platinum@pakott.pk' },
] as const;

const STUDIO_ACCOUNTS = [
  { label: 'ARY Owner', email: 'owner@arydigital.pk' },
  { label: 'ARY Mgr', email: 'manager@arydigital.pk' },
  { label: 'ARY Upl', email: 'uploader@arydigital.pk' },
  { label: 'Hum Owner', email: 'owner@humtv.pk' },
  { label: 'Hum Mgr', email: 'manager@humtv.pk' },
  { label: 'Hum Upl', email: 'uploader@humtv.pk' },
  { label: 'GEO Owner', email: 'owner@geo.pk' },
  { label: 'Indus Indie', email: 'owner@indusindie.pk' },
  { label: 'Lahore Frame', email: 'owner@lahoreframe.pk' },
  { label: 'Karachi Wave', email: 'owner@karachinewwave.pk' },
] as const;

const ADVERTISER_ACCOUNTS = [
  { label: 'Jazz', email: 'ads@jazz.pk' },
  { label: 'Tapal', email: 'ads@tapal.pk' },
  { label: 'Shan', email: 'ads@shanfoods.pk' },
] as const;

const PORTAL_LINKS = [
  { label: 'Viewer', href: '/', icon: Tv },
  { label: 'Channel', href: '/studio', icon: Clapperboard },
  { label: 'Advertiser', href: '/advertiser', icon: Megaphone },
  { label: 'Admin', href: '/admin', icon: ShieldCheck },
] as const;

export function DevRoleSwitcher() {
  const pathname = usePathname();
  const { user, devSwitch } = useAuth();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);

  if (process.env.NODE_ENV === 'production') return null;

  const handleSwitch = async (email: string) => {
    setSwitching(email);
    try {
      await devSwitch({ email });
    } catch {
      // ignore
    } finally {
      setSwitching(null);
    }
  };

  const activeBadge = user
    ? user.role === 'VIEWER'
      ? `${user.viewerTier} Viewer`
      : user.fullName.split(' ')[0]
    : 'Guest';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div className="mb-2.5 w-80 overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b]/95 p-4 text-xs shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-[#2e2e32] pb-2.5">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#e50914]">
                Dev Quick Switcher
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#a1a1aa]">
                {user ? `${user.fullName} (${user.email})` : 'Signed out'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-[#a1a1aa] hover:bg-[#27272a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Portal Quick Jump */}
          <div className="mt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
              Portals
            </p>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {PORTAL_LINKS.map((p) => {
                const Icon = p.icon;
                const active =
                  p.href === '/'
                    ? pathname === '/' ||
                      pathname.startsWith('/browse') ||
                      pathname.startsWith('/watch') ||
                      pathname.startsWith('/short-videos')
                    : pathname.startsWith(p.href);
                return (
                  <Link
                    key={p.href}
                    href={p.href}
                    onClick={() => setOpen(false)}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold transition ${
                      active
                        ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                        : 'border-[#2e2e32] bg-[#0f0f0f] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {p.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Viewer Tiers */}
          <div className="mt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
              Viewer Tiers
            </p>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {VIEWER_TIERS.map((tier) => {
                const active = user?.email === tier.email;
                return (
                  <button
                    key={tier.email}
                    type="button"
                    disabled={switching !== null}
                    onClick={() => void handleSwitch(tier.email)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                      active
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#d4d4d8] hover:bg-[#3f3f46]'
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Advertisers */}
          <div className="mt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
              Advertisers
            </p>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {ADVERTISER_ACCOUNTS.map((adv) => {
                const active = user?.email === adv.email;
                return (
                  <button
                    key={adv.email}
                    type="button"
                    disabled={switching !== null}
                    onClick={() => void handleSwitch(adv.email)}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#d4d4d8] hover:bg-[#3f3f46]'
                    }`}
                  >
                    {adv.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Studios & Roles */}
          <div className="mt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
              Channel Studios &amp; Roles
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {STUDIO_ACCOUNTS.map((s) => {
                const active = user?.email === s.email;
                return (
                  <button
                    key={s.email}
                    type="button"
                    disabled={switching !== null}
                    onClick={() => void handleSwitch(s.email)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-[#e50914] text-white'
                        : 'bg-[#27272a] text-[#d4d4d8] hover:bg-[#3f3f46]'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* System Admin */}
          <div className="mt-3 border-t border-[#2e2e32] pt-2.5">
            <button
              type="button"
              disabled={switching !== null}
              onClick={() => void handleSwitch('admin@pakott.pk')}
              className={`w-full rounded-lg py-1.5 text-[11px] font-bold transition ${
                user?.email === 'admin@pakott.pk'
                  ? 'bg-[#e50914] text-white'
                  : 'bg-[#27272a] text-[#d4d4d8] hover:bg-[#3f3f46]'
              }`}
            >
              Switch to System Admin
            </button>
          </div>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Dev Quick User & Portal Switcher"
        className="inline-flex items-center gap-2 rounded-full border border-[#2e2e32] bg-[#18181b]/95 px-3.5 py-2 text-xs font-semibold text-[#f9fafb] shadow-xl shadow-black/60 backdrop-blur-md transition hover:border-[#e50914] hover:bg-[#27272a]"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#e50914]" />
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">DEV</span>
        <span className="max-w-[110px] truncate">{activeBadge}</span>
      </button>
    </div>
  );
}
