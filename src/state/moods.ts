import type { TimeOfDay, WeatherState } from '../world/lighting';
import { usePrefs, type FireSize, type LampRoom, LAMP_ROOMS } from './prefs';
import { useSession } from './session';
import { audio } from '../audio/engine';

/**
 * Comfort moods: one tap sets light, weather, fire, lamps and sound together
 * into a coherent atmosphere. Each is a plain description, applied through
 * the same preferences the manual controls use, so any part can then be
 * adjusted by hand.
 */
export interface Mood {
  id: string;
  name: string;
  line: string;
  time: TimeOfDay;
  weather: WeatherState;
  fire: FireSize | null;
  /** Lamps on in every room, only some rooms, or none. */
  lamps: 'all' | 'none' | LampRoom[];
  ambience: number;
  /** Music mood index (see MOOD_NAMES) and level, or null for silence. */
  music: { mood: number; level: number } | null;
}

export const MOODS: Mood[] = [
  {
    id: 'rainy-evening',
    name: 'Rainy Evening',
    line: 'Rain on the glass, the fire low, a lamp on.',
    time: 'sunset',
    weather: { rain: true, snow: false, fog: true, wind: 0.4 },
    fire: 'steady',
    lamps: ['living', 'library', 'bedroom', 'study'],
    ambience: 0.8,
    music: { mood: 0, level: 0.3 },
  },
  {
    id: 'slow-morning',
    name: 'Slow Morning',
    line: 'Pale light, mist in the valley, birds.',
    time: 'morning',
    weather: { rain: false, snow: false, fog: true, wind: 0.15 },
    fire: null,
    lamps: 'none',
    ambience: 0.7,
    music: { mood: 1, level: 0.25 },
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    line: 'Low sun on the peaks, warm and still.',
    time: 'sunset',
    weather: { rain: false, snow: false, fog: false, wind: 0.2 },
    fire: null,
    lamps: ['living', 'terrace'],
    ambience: 0.65,
    music: { mood: 2, level: 0.35 },
  },
  {
    id: 'snowy-night',
    name: 'Snowy Night',
    line: 'Snow falling past the windows, the fire roaring.',
    time: 'night',
    weather: { rain: false, snow: true, fog: true, wind: 0.45 },
    fire: 'roaring',
    lamps: 'all',
    ambience: 0.75,
    music: { mood: 0, level: 0.3 },
  },
  {
    id: 'quiet-focus',
    name: 'Quiet Focus',
    line: 'Clear daylight, no music, the house hushed.',
    time: 'afternoon',
    weather: { rain: false, snow: false, fog: false, wind: 0.08 },
    fire: null,
    lamps: ['study', 'studio'],
    ambience: 0.35,
    music: null,
  },
  {
    id: 'under-the-stars',
    name: 'Under the Stars',
    line: 'Lamps out, a clear sky, embers in the hearth.',
    time: 'night',
    weather: { rain: false, snow: false, fog: false, wind: 0.1 },
    fire: 'embers',
    lamps: 'none',
    ambience: 0.6,
    music: { mood: 2, level: 0.2 },
  },
];

export const MOOD_BY_ID = Object.fromEntries(MOODS.map((m) => [m.id, m])) as Record<string, Mood>;

export function lampsFor(mood: Mood): Record<LampRoom, boolean> {
  const out = {} as Record<LampRoom, boolean>;
  for (const r of LAMP_ROOMS) out[r] = mood.lamps === 'all' ? true : mood.lamps === 'none' ? false : mood.lamps.includes(r);
  return out;
}

/** Preference changes a mood makes (pure, for tests and for applying). */
export function moodPrefs(mood: Mood) {
  return {
    mood: mood.id,
    followClock: false,
    time: mood.time,
    weather: { ...mood.weather },
    fireLit: mood.fire !== null,
    fireSize: mood.fire ?? usePrefs.getState().fireSize,
    lamps: lampsFor(mood),
    ambience: mood.ambience,
    ...(mood.music ? { music: mood.music.level } : {}),
  };
}

export function applyMood(id: string) {
  const mood = MOOD_BY_ID[id];
  if (!mood) return;
  usePrefs.getState().set(moodPrefs(mood));
  const session = useSession.getState();
  if (mood.music) {
    audio.setMood(mood.music.mood);
    audio.play(mood.music.mood);
    session.set({ musicPlaying: true, musicMood: mood.music.mood });
  } else if (session.musicPlaying) {
    audio.stop();
    session.set({ musicPlaying: false });
  }
}

/** Manual adjustments end the mood (the label would no longer be true). */
export function clearMood() {
  if (usePrefs.getState().mood) usePrefs.getState().set({ mood: null });
}
