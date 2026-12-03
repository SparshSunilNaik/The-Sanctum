import { create } from 'zustand';
import { kvGet, kvSet } from '../data/db';
import { DEFAULT_WEATHER, type TimeOfDay, type WeatherState, TIMES } from '../world/lighting';

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';
export type MotionSetting = 'system' | 'reduce' | 'full';
export type FireSize = 'embers' | 'steady' | 'roaring';

/** Fire strength for each setting (drives flames, light and sound). */
export const FIRE_LEVEL: Record<FireSize, number> = { embers: 0.38, steady: 0.75, roaring: 1 };

/** Rooms whose lamps can be switched; the porch lantern stays on. */
export const LAMP_ROOMS = ['living', 'studio', 'study', 'library', 'workshop', 'bedroom', 'terrace'] as const;
export type LampRoom = (typeof LAMP_ROOMS)[number];

export interface Prefs {
  time: TimeOfDay;
  followClock: boolean;
  weather: WeatherState;
  master: number;
  ambience: number;
  music: number;
  muted: boolean;
  quality: QualitySetting;
  motion: MotionSetting;
  showFps: boolean;
  showHotspots: boolean;
  lookSpeed: number;
  fireLit: boolean;
  fireSize: FireSize;
  /** Lamps on (true) or off, per room. */
  lamps: Record<LampRoom, boolean>;
  /** The comfort mood last chosen, cleared by manual changes. */
  mood: string | null;
  /** Let the interface fade away when nothing has been touched for a while. */
  idleFade: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  time: 'sunset',
  followClock: true,
  weather: DEFAULT_WEATHER,
  master: 0.8,
  ambience: 0.7,
  music: 0.5,
  muted: false,
  quality: 'auto',
  motion: 'system',
  showFps: false,
  showHotspots: true,
  lookSpeed: 1,
  fireLit: true,
  fireSize: 'steady',
  lamps: { living: true, studio: true, study: true, library: true, workshop: true, bedroom: true, terrace: true },
  mood: null,
  idleFade: true,
};

interface PrefsStore extends Prefs {
  hydrated: boolean;
  set: (patch: Partial<Prefs>) => void;
  setWeather: (patch: Partial<WeatherState>) => void;
}

export const usePrefs = create<PrefsStore>((set) => ({
  ...DEFAULT_PREFS,
  hydrated: false,
  set: (patch) => set(patch),
  setWeather: (patch) =>
    set((s) => {
      const weather = { ...s.weather, ...patch };
      // Rain and snow do not fall together here; picking one clears the other.
      if (patch.rain) weather.snow = false;
      if (patch.snow) weather.rain = false;
      return { weather };
    }),
}));

export function pickPrefs(s: Prefs): Prefs {
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_PREFS)) out[k] = (s as unknown as Record<string, unknown>)[k];
  return out as unknown as Prefs;
}

/** Merge stored prefs over defaults, ignoring unknown or mistyped values. */
export function sanitisePrefs(raw: unknown): Prefs {
  const out: Prefs = { ...DEFAULT_PREFS, weather: { ...DEFAULT_PREFS.weather }, lamps: { ...DEFAULT_PREFS.lamps } };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_PREFS) as (keyof Prefs)[]) {
    const def = DEFAULT_PREFS[key];
    const val = r[key];
    if (key === 'lamps') {
      const out2 = { ...DEFAULT_PREFS.lamps };
      if (val && typeof val === 'object') for (const room of LAMP_ROOMS) if (typeof (val as Record<string, unknown>)[room] === 'boolean') out2[room] = (val as Record<LampRoom, boolean>)[room];
      out.lamps = out2;
      continue;
    }
    if (key === 'mood') {
      out.mood = typeof val === 'string' ? val : null;
      continue;
    }
    if (key === 'weather') {
      if (val && typeof val === 'object') {
        const w = val as Record<string, unknown>;
        out.weather = {
          rain: typeof w.rain === 'boolean' ? w.rain : DEFAULT_WEATHER.rain,
          snow: typeof w.snow === 'boolean' ? w.snow : DEFAULT_WEATHER.snow,
          fog: typeof w.fog === 'boolean' ? w.fog : DEFAULT_WEATHER.fog,
          wind: typeof w.wind === 'number' ? Math.min(1, Math.max(0, w.wind)) : DEFAULT_WEATHER.wind,
        };
      }
      continue;
    }
    if (typeof val === typeof def) (out as unknown as Record<string, unknown>)[key] = val;
  }
  if (!TIMES.includes(out.time)) out.time = DEFAULT_PREFS.time;
  if (!['auto', 'low', 'medium', 'high'].includes(out.quality)) out.quality = 'auto';
  if (!['system', 'reduce', 'full'].includes(out.motion)) out.motion = 'system';
  if (!['embers', 'steady', 'roaring'].includes(out.fireSize)) out.fireSize = 'steady';
  for (const k of ['master', 'ambience', 'music'] as const) out[k] = Math.min(1, Math.max(0, out[k]));
  out.lookSpeed = Math.min(2, Math.max(0.4, out.lookSpeed));
  return out;
}

const PREFS_KEY = 'prefs';

export async function hydratePrefs() {
  try {
    const stored = await kvGet<unknown>(PREFS_KEY);
    usePrefs.setState({ ...sanitisePrefs(stored), hydrated: true });
  } catch {
    usePrefs.setState({ hydrated: true });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  const flush = () => {
    clearTimeout(timer);
    if (!pending) return;
    pending = false;
    kvSet(PREFS_KEY, pickPrefs(usePrefs.getState())).catch(() => undefined);
  };
  usePrefs.subscribe(() => {
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  });
  // Save straight away if the app is hidden or closed mid-debounce.
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }
}
