'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Clapperboard,
  Film,
  LogOut,
  Megaphone,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Video,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';

const TIER_BADGE: Record<string, string> = {
  FREE: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  GOLD: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  PLATINUM: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
};

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
        : 'text-zinc-300 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07090d]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-950/60">
              <Clapperboard className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-white">
                INDUS<span className="text-emerald-400">STREAM</span>
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">
                Pakistan OTT
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1.5 md:flex">
            <Link href="/" className={navLinkClass(pathname === '/')}>
              <Film className="h-4 w-4" />
              Cinema &amp; Dramas
            </Link>
            <Link
              href="/young-talent"
              className={navLinkClass(pathname.startsWith('/young-talent'))}
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              Young Talent
            </Link>
            <Link href="/browse" className={navLinkClass(pathname.startsWith('/browse'))}>
              <Search className="h-4 w-4" />
              Browse / Search
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {/* Role-based quick portal links (Phase 4 portals) */}
          {user && (user.role === 'CHANNEL_USER' || user.role === 'ADMIN') && (
            <Link
              href="/studio"
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 lg:inline-flex"
            >
              <Video className="h-3.5 w-3.5 text-emerald-400" />
              Studio
            </Link>
          )}
          {user && (user.role === 'ADVERTISER' || user.role === 'ADMIN') && (
            <Link
              href="/advertiser"
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 lg:inline-flex"
            >
              <Megaphone className="h-3.5 w-3.5 text-amber-400" />
              Advertiser
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className="hidden items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 lg:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-1 pl-3 pr-1.5">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold leading-none text-white">{user.fullName}</p>
                <p className="mt-0.5 text-[10px] text-zinc-400">{user.role}</p>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                  TIER_BADGE[user.viewerTier] || TIER_BADGE.FREE
                }`}
              >
                {user.viewerTier}
              </span>
              <button
                onClick={() => void logout()}
                title="Sign out"
                className="rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300 hover:text-white"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                <UserIcon className="h-4 w-4" />
                Join Free
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
