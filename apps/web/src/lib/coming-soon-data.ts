import { DEMO_ART } from './demo-art';

export interface ComingSoonTitle {
  id: string;
  title: string;
  type: 'EPISODE' | 'MOVIE' | 'SHORT_FILM';
  isYoungTalent?: boolean;
  releaseDateIso: string;
  releaseDateLabel: string;
  language: string;
  category: string;
  director: string;
  synopsis: string;
  artworkUrl: string;
}

export const COMING_SOON_TITLES: ComingSoonTitle[] = [
  {
    id: 'cs-dastaan-e-karachi-s2',
    title: 'Dastaan-e-Karachi — Season 2',
    type: 'EPISODE',
    releaseDateIso: '2027-01-15T15:00:00Z',
    releaseDateLabel: 'Jan 15, 2027',
    language: 'Urdu',
    category: 'Crime & Thriller',
    director: 'Bilal Qureshi',
    synopsis:
      'Investigator Zoya Mir returns to Karachi’s docks when a midnight radio transmission reopens a cold case.',
    artworkUrl: DEMO_ART.heroBillboard,
  },
  {
    id: 'cs-shehr-e-dil',
    title: 'Shehr-e-Dil — Episode 1',
    type: 'EPISODE',
    releaseDateIso: '2027-01-24T15:00:00Z',
    releaseDateLabel: 'Jan 24, 2027',
    language: 'Urdu',
    category: 'Contemporary Dramas',
    director: 'Shahzad Kashmiri',
    synopsis:
      'Two rival families in Old Lahore collide over an ancestral haveli and a secret kept for thirty years.',
    artworkUrl: DEMO_ART.stills[0]!,
  },
  {
    id: 'cs-kuch-ankahi-directors-cut',
    title: 'Kuch Ankahi — Feature Cut',
    type: 'MOVIE',
    releaseDateIso: '2027-02-05T15:00:00Z',
    releaseDateLabel: 'Feb 5, 2027',
    language: 'Urdu',
    category: 'Pakistani Cinema',
    director: 'Sarmad Khoosat',
    synopsis:
      'A heartwarming Karachi family comedy-drama following three sisters fighting to save their childhood home.',
    artworkUrl: DEMO_ART.posters[0]!,
  },
  {
    id: 'cs-aakhri-bus',
    title: 'Aakhri Bus',
    type: 'MOVIE',
    releaseDateIso: '2027-02-18T15:00:00Z',
    releaseDateLabel: 'Feb 18, 2027',
    language: 'Punjabi',
    category: 'Pakistani Cinema',
    director: 'Zarrar Kahn',
    synopsis:
      'On the last night coach from Rawalpindi to Lahore, six strangers discover their journeys are bound together.',
    artworkUrl: DEMO_ART.stills[1]!,
  },
  {
    id: 'cs-aakhri-train-short',
    title: 'Aakhri Train',
    type: 'SHORT_FILM',
    isYoungTalent: true,
    releaseDateIso: '2027-01-10T15:00:00Z',
    releaseDateLabel: 'Jan 10, 2027',
    language: 'Urdu',
    category: 'Indie Short Films',
    director: 'Areeba Noor',
    synopsis:
      'An award-winning festival short set aboard a rain-soaked night train departing Karachi Cantt.',
    artworkUrl: DEMO_ART.shortFilmStill,
  },
  {
    id: 'cs-salt-lines-short',
    title: 'Salt Lines',
    type: 'SHORT_FILM',
    isYoungTalent: true,
    releaseDateIso: '2027-01-29T15:00:00Z',
    releaseDateLabel: 'Jan 29, 2027',
    language: 'Balochi / Urdu',
    category: 'Student Showcase',
    director: 'Hamza Tariq',
    synopsis:
      'Along Pakistan’s Makran coast, a young cartographer maps the shifting shoreline before the monsoon arrives.',
    artworkUrl: DEMO_ART.stills[2]!,
  },
  {
    id: 'cs-her-child-short',
    title: 'HER CHILD',
    type: 'SHORT_FILM',
    isYoungTalent: false,
    releaseDateIso: '2027-02-12T15:00:00Z',
    releaseDateLabel: 'Feb 12, 2027',
    language: 'Urdu',
    category: 'Horror Short',
    director: 'Sarmad Khoosat',
    synopsis:
      'An atmospheric Pakistani psychological horror short from an acclaimed director.',
    artworkUrl: DEMO_ART.stills[1]!,
  },
];

export interface SavedReminder {
  titleId: string;
  email: string;
  inAppAlert: boolean;
  emailAlert: boolean;
  oneHourBefore: boolean;
  createdAt: string;
}

const STORAGE_KEY = 'strym_premiere_reminders_v1';

export function loadSavedReminders(): Record<string, SavedReminder> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedReminder>) : {};
  } catch {
    return {};
  }
}

export function saveReminderToStorage(reminder: SavedReminder): Record<string, SavedReminder> {
  const current = loadSavedReminders();
  const next = { ...current, [reminder.titleId]: reminder };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function removeReminderFromStorage(titleId: string): Record<string, SavedReminder> {
  const current = loadSavedReminders();
  delete current[titleId];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  }
  return { ...current };
}

export function daysUntil(iso: string): number {
  const diffMs = new Date(iso).getTime() - Date.now();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}
