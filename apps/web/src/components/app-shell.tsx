'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Film,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Play,
  Search,
  ShieldCheck,
  Tv,
  Video,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { apiFetch, VideoCardData } from '@/lib/api';
import { DEMO_ART, getDemoStill } from '@/lib/demo-art';

const TIER_SWITCH_PRESETS = [
  { label: 'FREE', email: 'free@pakott.pk' },
  { label: 'GOLD', email: 'gold@pakott.pk' },
  { label: 'PLATINUM', email: 'platinum@pakott.pk' },
] as const;

const ROLE_SWITCH_PRESETS = [
  { label: 'ARY', email: 'owner@arydigital.pk' },
  { label: 'Hum TV', email: 'owner@humtv.pk' },
  { label: 'GEO', email: 'owner@geo.pk' },
  { label: 'Indie', email: 'owner@indusindie.pk' },
  { label: 'Adv: Jazz', email: 'ads@jazz.pk' },
  { label: 'Adv: Tapal', email: 'ads@tapal.pk' },
  { label: 'Adv: Shan', email: 'ads@shanfoods.pk' },
  { label: 'Admin', email: 'admin@pakott.pk' },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, devSwitch } = useAuth();

  const [railOpen, setRailOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchPreview, setSearchPreview] = useState<VideoCardData[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [browseTypeParam, setBrowseTypeParam] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      setBrowseTypeParam(sp.get('type'));
    }
  }, [pathname]);

  // Live debounced Search Preview popover (Figma 2:131)
  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSearchPreview([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiFetch<{ items: VideoCardData[] }>(`/catalog/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchPreview(res.items.slice(0, 5)))
        .catch(() => setSearchPreview([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  // Cmd/Ctrl + K global search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    router.push(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  };

  const handleDevSwitch = async (email: string) => {
    setSwitching(email);
    try {
      await devSwitch({ email });
    } catch {
      // ignore
    } finally {
      setSwitching(null);
    }
  };

  const navItemClass = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition ${
      active
        ? 'bg-[#27272a] text-[#f9fafb]'
        : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#f9fafb]'
    }`;

  // Dedicated full-width shells for the Advertiser Portal & Channel Portal (no viewer sidebar or viewer header)
  if (pathname.startsWith('/advertiser') || pathname.startsWith('/studio')) {
    return <div className="min-h-screen bg-[#0f0f0f] text-[#f9fafb]">{children}</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0f0f0f] text-[#f9fafb]">
      {/* 64px Global Top Header */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-[#2e2e32] bg-[#0f0f0f]/95 px-4 backdrop-blur-xl sm:px-6">
        {/* Left: Rail toggle + Strym brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setRailOpen((v) => !v)}
            aria-label="Toggle navigation rail"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#a1a1aa] transition hover:bg-[#27272a] hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#e50914] text-white shadow-sm shadow-[#e50914]/40">
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#f9fafb]">
              STRYM
            </span>
          </Link>
        </div>

        {/* Center: Global Search with ⌘K + Live Search Preview Popover (Figma 2:131) */}
        <div className="relative hidden max-w-xl flex-1 md:block">
          <form
            onSubmit={handleGlobalSearch}
            className="flex items-center rounded-full border border-[#2e2e32] bg-[#18181b] px-4 py-2 transition focus-within:border-[#a1a1aa]"
          >
            <Search className="mr-3 h-4 w-4 shrink-0 text-[#a1a1aa]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search titles, categories, or verified talent..."
              className="w-full bg-transparent text-[13px] text-[#f9fafb] placeholder-[#a1a1aa] outline-none"
            />
            <kbd className="ml-2 shrink-0 rounded bg-[#27272a] px-2 py-0.5 font-mono text-[11px] text-[#a1a1aa]">
              ⌘ K
            </kbd>
          </form>

          {searchFocused && searchTerm.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b] shadow-2xl">
              {searchPreview.length > 0 ? (
                <div className="divide-y divide-[#2e2e32]">
                  {searchPreview.map((item, idx) => (
                    <Link
                      key={item.id}
                      href={`/watch/${item.slug}`}
                      onClick={() => setSearchFocused(false)}
                      className="flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-[#27272a]"
                    >
                      <img
                        src={getDemoStill(item, idx)}
                        alt={item.title}
                        className="h-10 w-16 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#f9fafb]">
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-[#a1a1aa]">
                          {item.type.replace('_', ' ')} • {item.language} •{' '}
                          {item.releaseYear || 2025}
                        </p>
                      </div>
                    </Link>
                  ))}
                  <Link
                    href={`/browse?q=${encodeURIComponent(searchTerm.trim())}`}
                    onClick={() => setSearchFocused(false)}
                    className="block bg-[#0f0f0f]/80 px-4 py-2.5 text-xs font-semibold text-[#e50914] hover:bg-[#27272a]"
                  >
                    See all results for &ldquo;{searchTerm.trim()}&rdquo; →
                  </Link>
                </div>
              ) : (
                <p className="px-4 py-3 text-xs text-[#a1a1aa]">
                  No quick matches for &ldquo;{searchTerm.trim()}&rdquo; — press Enter to search
                  all.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right: Viewer Tier + Quick-Switch Portals + Avatar */}
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-[#2e2e32] bg-[#18181b] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-[#f9fafb]">
            {user?.viewerTier || 'FREE'}
          </span>

          <Link
            href="/studio"
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:inline-flex ${
              pathname.startsWith('/studio')
                ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                : 'border-[#2e2e32] bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            Studio
          </Link>

          <Link
            href="/advertiser"
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:inline-flex ${
              pathname.startsWith('/advertiser')
                ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                : 'border-[#2e2e32] bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Advertiser
          </Link>

          <Link
            href="/admin"
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:inline-flex ${
              pathname.startsWith('/admin')
                ? 'border-[#e50914] bg-[#e50914]/15 text-white'
                : 'border-[#2e2e32] bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin
          </Link>

          {user ? (
            <div className="flex items-center gap-1.5 pl-1">
              <img
                src={DEMO_ART.viewerAvatar}
                alt={user.fullName}
                title={`${user.fullName} (${user.role})`}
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
              className="rounded-lg bg-[#e50914] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#f6121d]"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      {/* Body: 240px Left Navigation Rail + Main Viewport */}
      <div className="flex flex-1">
        {railOpen && (
          <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col justify-between border-r border-[#2e2e32] bg-[#0f0f0f] px-3 py-5 md:flex">
            <div className="space-y-6 overflow-y-auto">
              <div>
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
                  DISCOVER
                </p>
                <nav className="space-y-1">
                  <Link href="/" className={navItemClass(pathname === '/')}>
                    <Home className="h-4 w-4" />
                    Home
                  </Link>
                  <Link
                    href="/browse?type=EPISODE"
                    onClick={() => setBrowseTypeParam('EPISODE')}
                    className={navItemClass(pathname === '/browse' && browseTypeParam === 'EPISODE')}
                  >
                    <Tv className="h-4 w-4" />
                    Dramas
                  </Link>
                  <Link
                    href="/browse?type=MOVIE"
                    onClick={() => setBrowseTypeParam('MOVIE')}
                    className={navItemClass(pathname === '/browse' && browseTypeParam === 'MOVIE')}
                  >
                    <Film className="h-4 w-4" />
                    Movies
                  </Link>
                  <Link
                    href="/short-videos"
                    className={navItemClass(
                      pathname.startsWith('/short-videos') || pathname.startsWith('/young-talent'),
                    )}
                  >
                    <Video className="h-4 w-4" />
                    Short Videos
                  </Link>
                  <Link
                    href="/browse"
                    onClick={() => setBrowseTypeParam(null)}
                    className={navItemClass(pathname === '/browse' && !browseTypeParam)}
                  >
                    <LayoutGrid className="h-4 w-4" />
                    Categories
                  </Link>
                </nav>
              </div>

              <div className="border-t border-[#2e2e32] pt-5">
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
                  WORKSPACES
                </p>
                <nav className="space-y-1">
                  <Link href="/studio" className={navItemClass(pathname.startsWith('/studio'))}>
                    <Clapperboard className="h-4 w-4" />
                    Channel Studio
                  </Link>
                  <Link
                    href="/advertiser"
                    className={navItemClass(pathname.startsWith('/advertiser'))}
                  >
                    <Megaphone className="h-4 w-4" />
                    Advertiser Portal
                  </Link>
                  <Link href="/admin" className={navItemClass(pathname.startsWith('/admin'))}>
                    <ShieldCheck className="h-4 w-4" />
                    Admin Panel
                  </Link>
                </nav>
              </div>
            </div>

            {/* Pinned Bottom Dev Role Switcher (Figma-matched + Portal roles) */}
            {process.env.NODE_ENV !== 'production' && (
              <div className="mt-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#a1a1aa]">
                  DEV ROLE SWITCHER
                </p>
                <div className="mt-2 flex items-center gap-1 border-b border-[#2e2e32] pb-2">
                  {TIER_SWITCH_PRESETS.map((tier) => {
                    const active =
                      user?.role === 'VIEWER' && user?.viewerTier === tier.label;
                    return (
                      <button
                        key={tier.label}
                        type="button"
                        disabled={switching !== null}
                        onClick={() => void handleDevSwitch(tier.email)}
                        className={`relative rounded px-2 py-1 text-[11px] font-semibold transition ${
                          active ? 'text-[#f9fafb]' : 'text-[#a1a1aa] hover:text-white'
                        }`}
                      >
                        {tier.label}
                        {active && (
                          <span className="absolute bottom-0 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-[#e50914]" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {ROLE_SWITCH_PRESETS.map((preset) => {
                    const active = user?.email === preset.email;
                    return (
                      <button
                        key={preset.email}
                        type="button"
                        disabled={switching !== null}
                        onClick={() => void handleDevSwitch(preset.email)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                          active
                            ? 'bg-[#e50914] text-white'
                            : 'bg-[#27272a] text-[#a1a1aa] hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}

        <main className="min-w-0 flex-1 bg-[#0f0f0f]">{children}</main>
      </div>
    </div>
  );
}
