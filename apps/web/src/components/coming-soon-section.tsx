'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { Bell, BellRing, Calendar, Check, ChevronRight, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import {
  COMING_SOON_TITLES,
  ComingSoonTitle,
  daysUntil,
  loadSavedReminders,
  removeReminderFromStorage,
  SavedReminder,
  saveReminderToStorage,
} from '@/lib/coming-soon-data';

export function ComingSoonSection({
  filterType = 'ALL',
  heading = 'Coming Soon',
}: {
  filterType?: 'ALL' | 'EPISODE' | 'MOVIE' | 'SHORT_FILM';
  heading?: string;
}) {
  const { user } = useAuth();
  const [reminders, setReminders] = useState<Record<string, SavedReminder>>({});
  const [activeTitle, setActiveTitle] = useState<ComingSoonTitle | null>(null);

  // Reminder modal form state
  const [email, setEmail] = useState('');
  const [inAppAlert, setInAppAlert] = useState(true);
  const [emailAlert, setEmailAlert] = useState(true);
  const [oneHourBefore, setOneHourBefore] = useState(true);

  useEffect(() => {
    setReminders(loadSavedReminders());
  }, []);

  const items =
    filterType === 'ALL'
      ? COMING_SOON_TITLES
      : COMING_SOON_TITLES.filter((t) => t.type === filterType);

  const openReminderModal = (item: ComingSoonTitle) => {
    const existing = reminders[item.id];
    setActiveTitle(item);
    setEmail(existing?.email || user?.email || '');
    setInAppAlert(existing?.inAppAlert ?? true);
    setEmailAlert(existing?.emailAlert ?? true);
    setOneHourBefore(existing?.oneHourBefore ?? true);
  };

  const handleSaveReminder = (e: FormEvent) => {
    e.preventDefault();
    if (!activeTitle) return;
    const updated = saveReminderToStorage({
      titleId: activeTitle.id,
      email: email.trim(),
      inAppAlert,
      emailAlert,
      oneHourBefore,
      createdAt: new Date().toISOString(),
    });
    setReminders(updated);
    setActiveTitle(null);
  };

  const handleRemoveReminder = (titleId: string) => {
    setReminders(removeReminderFromStorage(titleId));
    setActiveTitle(null);
  };

  if (items.length === 0) return null;

  return (
    <section className="space-y-4 border-t border-[#2e2e32] pt-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#e50914]">
            UPCOMING PREMIERES
          </p>
          <h2 className="font-display text-xl font-bold text-[#f9fafb]">{heading}</h2>
        </div>
        <Link
          href="/coming-soon"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#a1a1aa] hover:text-white"
        >
          Reminders &amp; Schedule <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.slice(0, 4).map((item) => {
          const isSet = Boolean(reminders[item.id]);
          const days = daysUntil(item.releaseDateIso);

          return (
            <div
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#2e2e32] bg-[#18181b] transition hover:border-[#e50914]/50"
            >
              <button
                type="button"
                onClick={() => openReminderModal(item)}
                className="relative block aspect-video w-full overflow-hidden bg-[#0f0f0f] text-left"
              >
                <img
                  src={item.artworkUrl}
                  alt={item.title}
                  className="h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                {item.isYoungTalent && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-[#14b8a6]/50 bg-[#0f0f0f]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#14b8a6] backdrop-blur">
                    <Sparkles className="h-2.5 w-2.5" />
                    Young Talent
                  </span>
                )}

                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded bg-black/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#f9fafb]">
                  <Calendar className="h-3 w-3 text-[#e50914]" />
                  {item.releaseDateLabel} • In {days}d
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between p-3.5">
                <div>
                  <p className="line-clamp-1 text-sm font-semibold text-[#f9fafb]">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-[#a1a1aa]">{item.synopsis}</p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2e2e32] pt-3">
                  <span className="truncate text-[11px] text-[#a1a1aa]">
                    Dir. {item.director}
                  </span>
                  <button
                    type="button"
                    onClick={() => openReminderModal(item)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                      isSet
                        ? 'border border-[#22c55e]/40 bg-[#22c55e]/15 text-[#22c55e]'
                        : 'bg-[#e50914] text-white hover:bg-[#f6121d]'
                    }`}
                  >
                    {isSet ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Reminder Set
                      </>
                    ) : (
                      <>
                        <Bell className="h-3.5 w-3.5" />
                        Remind Me
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Premiere Reminder Screen Modal */}
      {activeTitle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2e2e32] bg-[#18181b] shadow-2xl">
            <div className="relative h-48 w-full bg-[#0f0f0f]">
              <img
                src={activeTitle.artworkUrl}
                alt={activeTitle.title}
                className="h-full w-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#18181b] via-black/30 to-transparent" />
              <button
                type="button"
                onClick={() => setActiveTitle(null)}
                className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 left-5 flex items-center gap-2">
                <span className="rounded bg-[#e50914] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                  Premieres {activeTitle.releaseDateLabel}
                </span>
                {activeTitle.isYoungTalent && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#14b8a6]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#14b8a6]">
                    <Sparkles className="h-3 w-3" />
                    Young Talent
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveReminder} className="space-y-4 p-6">
              <div>
                <h3 className="font-display text-xl font-extrabold text-[#f9fafb]">
                  {activeTitle.title}
                </h3>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {activeTitle.category} • {activeTitle.language} • Dir. {activeTitle.director}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                  {activeTitle.synopsis}
                </p>
              </div>

              <div className="space-y-2.5 rounded-xl border border-[#2e2e32] bg-[#0f0f0f] p-4">
                <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#f9fafb]">
                  <BellRing className="h-3.5 w-3.5 text-[#e50914]" />
                  Premiere Reminder Preferences
                </p>

                <label className="flex items-center gap-2.5 text-xs text-[#f9fafb]">
                  <input
                    type="checkbox"
                    checked={inAppAlert}
                    onChange={(e) => setInAppAlert(e.target.checked)}
                    className="h-4 w-4 accent-[#e50914]"
                  />
                  In-app premiere notification on Strym
                </label>

                <label className="flex items-center gap-2.5 text-xs text-[#f9fafb]">
                  <input
                    type="checkbox"
                    checked={oneHourBefore}
                    onChange={(e) => setOneHourBefore(e.target.checked)}
                    className="h-4 w-4 accent-[#e50914]"
                  />
                  Send countdown alert 1 hour before launch
                </label>

                <label className="flex items-center gap-2.5 text-xs text-[#f9fafb]">
                  <input
                    type="checkbox"
                    checked={emailAlert}
                    onChange={(e) => setEmailAlert(e.target.checked)}
                    className="h-4 w-4 accent-[#e50914]"
                  />
                  Email me when streaming opens
                </label>

                {emailAlert && (
                  <input
                    type="email"
                    required={emailAlert}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-[#2e2e32] bg-[#18181b] px-3 py-2 text-xs text-[#f9fafb] outline-none focus:border-[#e50914]"
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                {reminders[activeTitle.id] && (
                  <button
                    type="button"
                    onClick={() => handleRemoveReminder(activeTitle.id)}
                    className="rounded-lg border border-[#2e2e32] bg-[#27272a] px-4 py-2.5 text-xs font-semibold text-[#a1a1aa] hover:text-white"
                  >
                    Remove Reminder
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#e50914] py-2.5 text-xs font-semibold text-white transition hover:bg-[#f6121d]"
                >
                  {reminders[activeTitle.id] ? 'Update Reminder' : 'Set Premiere Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
