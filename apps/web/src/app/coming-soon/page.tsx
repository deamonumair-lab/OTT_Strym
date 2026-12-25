'use client';

import { useEffect, useState } from 'react';
import { Bell, Calendar, Check, Sparkles, Trash2 } from 'lucide-react';
import {
  COMING_SOON_TITLES,
  daysUntil,
  loadSavedReminders,
  removeReminderFromStorage,
  SavedReminder,
} from '@/lib/coming-soon-data';
import { ComingSoonSection } from '@/components/coming-soon-section';

export default function ComingSoonPage() {
  const [reminders, setReminders] = useState<Record<string, SavedReminder>>({});
  const [tab, setTab] = useState<'ALL' | 'MINE'>('ALL');

  useEffect(() => {
    setReminders(loadSavedReminders());
  }, []);

  const myTitles = COMING_SOON_TITLES.filter((t) => Boolean(reminders[t.id]));

  return (
    <div className="space-y-8 px-6 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#e50914]">
            STRYM PREMIERE CALENDAR
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-[#f9fafb]">
            Coming Soon &amp; Reminders
          </h1>
          <p className="mt-1 text-sm text-[#a1a1aa]">
            Set premiere alerts for upcoming Pakistani dramas, movies, and curated short films.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('ALL')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              tab === 'ALL'
                ? 'bg-[#f9fafb] text-[#0f0f0f]'
                : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
            }`}
          >
            All Upcoming ({COMING_SOON_TITLES.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('MINE')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              tab === 'MINE'
                ? 'bg-[#e50914] text-white'
                : 'bg-[#18181b] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            My Reminders ({myTitles.length})
          </button>
        </div>
      </div>

      {tab === 'MINE' ? (
        myTitles.length === 0 ? (
          <div className="rounded-xl border border-[#2e2e32] bg-[#18181b] p-10 text-center text-sm text-[#a1a1aa]">
            You haven&apos;t set any premiere reminders yet. Switch to &ldquo;All Upcoming&rdquo; and click <strong>Remind Me</strong> on any title.
          </div>
        ) : (
          <div className="space-y-3">
            {myTitles.map((item) => {
              const rem = reminders[item.id]!;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-[#2e2e32] bg-[#18181b] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={item.artworkUrl}
                      alt={item.title}
                      className="h-16 w-28 shrink-0 rounded-lg object-cover"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[#f9fafb]">{item.title}</h3>
                        {item.isYoungTalent && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#14b8a6]">
                            <Sparkles className="h-2.5 w-2.5" />
                            Young Talent
                          </span>
                        )}
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#22c55e]">
                        <Check className="h-3.5 w-3.5" />
                        Reminder active • Premieres {item.releaseDateLabel} (In{' '}
                        {daysUntil(item.releaseDateIso)}d)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                        {rem.emailAlert && rem.email ? `Email: ${rem.email} • ` : ''}
                        {rem.inAppAlert ? 'In-app alert enabled' : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setReminders(removeReminderFromStorage(item.id))}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2e2e32] bg-[#27272a] px-3 py-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-10">
          <ComingSoonSection filterType="EPISODE" heading="Coming Soon — Dramas" />
          <ComingSoonSection filterType="MOVIE" heading="Coming Soon — Movies" />
          <ComingSoonSection filterType="SHORT_FILM" heading="Coming Soon — Short Videos" />
        </div>
      )}

      <div className="flex items-center gap-2 rounded-xl border border-[#2e2e32] bg-[#18181b] p-4 text-xs text-[#a1a1aa]">
        <Calendar className="h-4 w-4 shrink-0 text-[#e50914]" />
        Reminders are saved to your account session and update automatically across Home, Dramas, Movies, and Short Videos.
      </div>
    </div>
  );
}
