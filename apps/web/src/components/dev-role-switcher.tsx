'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, FlaskConical } from 'lucide-react';
import { useAuth } from '@/context/auth-context';

const DEV_PRESETS = [
  { label: 'FREE Viewer', email: 'free@pakott.pk', accent: 'hover:border-zinc-400' },
  { label: 'GOLD Viewer', email: 'gold@pakott.pk', accent: 'hover:border-amber-400 text-amber-300' },
  { label: 'PLATINUM Viewer', email: 'platinum@pakott.pk', accent: 'hover:border-emerald-400 text-emerald-300' },
  { label: 'Channel Owner', email: 'owner@humclassic.pk', accent: 'hover:border-sky-400 text-sky-300' },
  { label: 'Channel Manager', email: 'manager@humclassic.pk', accent: 'hover:border-cyan-400 text-cyan-300' },
  { label: 'Channel Uploader', email: 'uploader@humclassic.pk', accent: 'hover:border-indigo-400 text-indigo-300' },
  { label: 'Advertiser (Jazz)', email: 'ads@jazz.pk', accent: 'hover:border-purple-400 text-purple-300' },
  { label: 'System Admin', email: 'admin@pakott.pk', accent: 'hover:border-rose-400 text-rose-300' },
];

export function DevRoleSwitcher() {
  const { user, devSwitch } = useAuth();
  const [open, setOpen] = useState(true);
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (process.env.NODE_ENV === 'production') return null;

  const handleSwitch = async (email: string) => {
    setSwitching(email);
    setError(null);
    try {
      await devSwitch({ email });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md rounded-2xl border border-emerald-500/30 bg-[#0d121a]/95 p-3 shadow-2xl shadow-black/70 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <FlaskConical className="h-3.5 w-3.5" />
          <span>DEV ROLE SWITCHER</span>
          {user && (
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
              {user.viewerTier} • {user.role}
            </span>
          )}
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          aria-label="Toggle dev switcher"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {open && (
        <div className="mt-2.5">
          <div className="flex flex-wrap gap-1.5">
            {DEV_PRESETS.map((preset) => {
              const active = user?.email === preset.email;
              return (
                <button
                  key={preset.email}
                  disabled={switching !== null}
                  onClick={() => void handleSwitch(preset.email)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : `border-white/10 bg-white/5 text-zinc-300 ${preset.accent}`
                  }`}
                >
                  {switching === preset.email ? 'Switching...' : preset.label}
                </button>
              );
            })}
          </div>
          {error && <p className="mt-2 text-[11px] text-rose-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
