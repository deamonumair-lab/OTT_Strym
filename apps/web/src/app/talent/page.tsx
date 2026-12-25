'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Search } from 'lucide-react';
import { apiFetch, TalentSummary } from '@/lib/api';
import { DEMO_ART } from '@/lib/demo-art';

export default function VerifiedTalentDirectoryPage() {
  const [talents, setTalents] = useState<TalentSummary[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (roleFilter !== 'ALL') qs.set('roleType', roleFilter);

    setLoading(true);
    apiFetch<TalentSummary[]>(`/talent?${qs.toString()}`)
      .then(setTalents)
      .catch(() => setTalents([]))
      .finally(() => setLoading(false));
  }, [q, roleFilter]);

  const featured = talents.find((t) => t.roleType === 'DIRECTOR') || talents[0];

  return (
    <div className="space-y-8 px-6 py-8 sm:px-8">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
          DISCOVER • PEOPLE
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-[#f9fafb]">
          Verified Talent Directory
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Meet the verified actors, directors, and writers shaping Pakistani cinema and television.
        </p>
      </div>

      {/* Featured Director Banner (Figma 3:51) */}
      {featured && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <img
              src={featured.avatarUrl || DEMO_ART.viewerAvatar}
              alt={featured.name}
              className="h-16 w-16 rounded-full border border-[#2e2e32] object-cover"
            />
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#14b8a6]">
                FEATURED {featured.roleType}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <h2 className="font-display text-xl font-bold text-[#f9fafb]">{featured.name}</h2>
                <CheckCircle2 className="h-4 w-4 text-[#22c55e]" />
              </div>
              <p className="mt-1 max-w-xl text-xs text-[#a1a1aa]">
                {featured.bio || 'Verified Pakistani filmmaker on Strym.'}
              </p>
            </div>
          </div>
          <Link
            href={`/talent/${featured.slug}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2 text-xs font-semibold text-[#f9fafb] hover:bg-[#3f3f46]"
          >
            View filmography <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Role Filter Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['ALL', 'ACTOR', 'DIRECTOR', 'WRITER'].map((role) => (
            <button
              type="button"
              key={role}
              onClick={() => setRoleFilter(role)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                roleFilter === role
                  ? 'bg-[#f9fafb] text-[#0f0f0f]'
                  : 'bg-[#18181b] text-[#a1a1aa] hover:bg-[#27272a] hover:text-white'
              }`}
            >
              {role === 'ALL' ? 'All Verified' : `${role}S`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#a1a1aa]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search talent by name..."
            className="w-full rounded-full border border-[#2e2e32] bg-[#18181b] py-2 pl-9 pr-3 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
          />
        </div>
      </div>

      {/* Verified Talent Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-[#18181b]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {talents.map((t) => (
            <Link
              key={t.id}
              href={`/talent/${t.slug}`}
              className="group flex flex-col justify-between rounded-xl border border-[#2e2e32] bg-[#18181b] p-4 transition hover:border-[#e50914]/60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#27272a] font-display text-sm font-bold text-[#f9fafb]">
                  {t.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="truncate text-sm font-semibold text-[#f9fafb] group-hover:text-[#e50914]">
                      {t.name}
                    </p>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
                  </div>
                  <p className="text-[11px] text-[#a1a1aa]">{t.roleType}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#2e2e32] pt-3 text-[11px] text-[#a1a1aa]">
                <span>Verified Profile</span>
                <span className="inline-flex items-center gap-0.5 font-medium text-[#f9fafb]">
                  View profile <ChevronRight className="h-3 w-3" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
