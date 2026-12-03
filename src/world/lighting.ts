/**
 * Time-of-day and weather lighting. Pure data and maths so it can be unit
 * tested; the scene reads the blended result every frame.
 */

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';
export const TIMES: TimeOfDay[] = ['morning', 'afternoon', 'sunset', 'night'];

export type RGB = [number, number, number];

export interface LightingState {
  /** Unit vector pointing from the scene towards the sun (or moon). */
  sunDir: [number, number, number];
  sunColor: RGB;
  sunIntensity: number;
  hemiSky: RGB;
  hemiGround: RGB;
  hemiIntensity: number;
  skyZenith: RGB;
  skyHorizon: RGB;
  /** Glow colour around the sun disc. */
  sunGlow: RGB;
  fogColor: RGB;
  fogDensity: number;
  exposure: number;
  /** 0..1 how bright the interior lamps are. */
  lamps: number;
  stars: number;
  cloudLit: RGB;
  cloudShade: RGB;
  envIntensity: number;
}

/** sRGB channel (0..1) to linear, matching three.js colour management. */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** Hex colour to linear RGB, the space three.js lighting maths works in. */
export const hex = (h: number): RGB => [
  toLinear(((h >> 16) & 255) / 255),
  toLinear(((h >> 8) & 255) / 255),
  toLinear((h & 255) / 255),
];

const norm = (v: [number, number, number]): [number, number, number] => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};

export const PRESETS: Record<TimeOfDay, LightingState> = {
  morning: {
    sunDir: norm([0.92, 0.3, 0.1]),
    sunColor: hex(0xffd9b0),
    sunIntensity: 2.6,
    hemiSky: hex(0xbcd4ec),
    hemiGround: hex(0x5d5346),
    hemiIntensity: 0.55,
    skyZenith: hex(0x5f8fc4),
    skyHorizon: hex(0xf2dcc4),
    sunGlow: hex(0xffd2a0),
    fogColor: hex(0xbfcad6),
    fogDensity: 0.0002,
    exposure: 1.0,
    lamps: 0.25,
    stars: 0,
    cloudLit: hex(0xfff1e2),
    cloudShade: hex(0x9aa9bd),
    envIntensity: 0.9,
  },
  afternoon: {
    sunDir: norm([-0.35, 0.82, 0.45]),
    sunColor: hex(0xfff4e6),
    sunIntensity: 3.0,
    hemiSky: hex(0xc4dcf4),
    hemiGround: hex(0x61584a),
    hemiIntensity: 0.65,
    skyZenith: hex(0x3f78bd),
    skyHorizon: hex(0xcfe0ee),
    sunGlow: hex(0xfff3dc),
    fogColor: hex(0xaec2d6),
    fogDensity: 0.00015,
    exposure: 0.95,
    lamps: 0.1,
    stars: 0,
    cloudLit: hex(0xffffff),
    cloudShade: hex(0xa9b6c6),
    envIntensity: 1.0,
  },
  sunset: {
    sunDir: norm([-0.96, 0.11, 0.08]),
    sunColor: hex(0xff9a52),
    sunIntensity: 4.2,
    hemiSky: hex(0x7d7aa8),
    hemiGround: hex(0x4d3a33),
    hemiIntensity: 0.3,
    skyZenith: hex(0x22356d),
    skyHorizon: hex(0xf09a62),
    sunGlow: hex(0xffa866),
    fogColor: hex(0xb79a95),
    fogDensity: 0.00021,
    exposure: 1.05,
    lamps: 0.75,
    stars: 0.05,
    cloudLit: hex(0xffb27e),
    cloudShade: hex(0x6a5a7c),
    envIntensity: 0.55,
  },
  night: {
    sunDir: norm([0.35, 0.62, -0.55]),
    sunColor: hex(0x9fb4e0),
    sunIntensity: 0.32,
    hemiSky: hex(0x2b3756),
    hemiGround: hex(0x15130f),
    hemiIntensity: 0.22,
    skyZenith: hex(0x060a16),
    skyHorizon: hex(0x1b2540),
    sunGlow: hex(0x7f93c0),
    fogColor: hex(0x141b2b),
    fogDensity: 0.0003,
    exposure: 1.15,
    lamps: 1,
    stars: 1,
    cloudLit: hex(0x4b5878),
    cloudShade: hex(0x161c2c),
    envIntensity: 0.35,
  },
};

export interface WeatherState {
  rain: boolean;
  snow: boolean;
  /** 0..1 */
  wind: number;
  fog: boolean;
}

export const DEFAULT_WEATHER: WeatherState = { rain: false, snow: false, wind: 0.25, fog: false };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRGB = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const grey = (c: RGB, amount: number, level = 1): RGB => {
  const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * level;
  return mixRGB(c, [l, l, l], amount);
};

export function mixLighting(a: LightingState, b: LightingState, t: number): LightingState {
  return {
    sunDir: norm([mix(a.sunDir[0], b.sunDir[0], t), mix(a.sunDir[1], b.sunDir[1], t), mix(a.sunDir[2], b.sunDir[2], t)]),
    sunColor: mixRGB(a.sunColor, b.sunColor, t),
    sunIntensity: mix(a.sunIntensity, b.sunIntensity, t),
    hemiSky: mixRGB(a.hemiSky, b.hemiSky, t),
    hemiGround: mixRGB(a.hemiGround, b.hemiGround, t),
    hemiIntensity: mix(a.hemiIntensity, b.hemiIntensity, t),
    skyZenith: mixRGB(a.skyZenith, b.skyZenith, t),
    skyHorizon: mixRGB(a.skyHorizon, b.skyHorizon, t),
    sunGlow: mixRGB(a.sunGlow, b.sunGlow, t),
    fogColor: mixRGB(a.fogColor, b.fogColor, t),
    fogDensity: mix(a.fogDensity, b.fogDensity, t),
    exposure: mix(a.exposure, b.exposure, t),
    lamps: mix(a.lamps, b.lamps, t),
    stars: mix(a.stars, b.stars, t),
    cloudLit: mixRGB(a.cloudLit, b.cloudLit, t),
    cloudShade: mixRGB(a.cloudShade, b.cloudShade, t),
    envIntensity: mix(a.envIntensity, b.envIntensity, t),
  };
}

/** How overcast the sky is for a given weather, 0..1. */
export function overcast(w: WeatherState): number {
  return Math.min(1, (w.rain ? 0.75 : 0) + (w.snow ? 0.6 : 0) + (w.fog ? 0.45 : 0));
}

/** Apply weather on top of a time-of-day lighting state. */
export function applyWeather(l: LightingState, w: WeatherState): LightingState {
  const o = overcast(w);
  const fogBoost = (w.fog ? 9 : 1) * (1 + o * 2.5);
  return {
    ...l,
    sunIntensity: l.sunIntensity * (1 - o * 0.8),
    hemiIntensity: l.hemiIntensity * (1 + o * 0.25),
    skyZenith: grey(l.skyZenith, o * 0.8, 0.95),
    skyHorizon: grey(l.skyHorizon, o * 0.7, 0.9),
    sunGlow: grey(l.sunGlow, o * 0.9, 0.8),
    fogColor: grey(l.fogColor, o * 0.6, 0.95),
    fogDensity: l.fogDensity * fogBoost,
    cloudLit: grey(l.cloudLit, o * 0.7, 0.85),
    cloudShade: grey(l.cloudShade, o * 0.5, 0.9),
    lamps: Math.min(1, l.lamps + o * 0.35),
    stars: l.stars * (1 - o),
  };
}

/** The preset matching a wall-clock hour, used by "follow local time". */
export function timeForHour(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'sunset';
  return 'night';
}

/**
 * Clock keyframes: (hour, preset). Between keyframes the light blends, so a
 * day that follows the clock drifts from dawn to dusk without steps.
 */
export const CLOCK_KEYS: [number, TimeOfDay][] = [
  [0, 'night'],
  [5, 'night'],
  [7, 'morning'],
  [10, 'morning'],
  [12, 'afternoon'],
  [16.5, 'afternoon'],
  [18.3, 'sunset'],
  [19.2, 'sunset'],
  [20.8, 'night'],
  [24, 'night'],
];

/** The two presets either side of a time, and how far between them (0..1). */
export function clockBlend(hours: number): { a: TimeOfDay; b: TimeOfDay; t: number } {
  const h = ((hours % 24) + 24) % 24;
  for (let i = 1; i < CLOCK_KEYS.length; i++) {
    const [h1, b] = CLOCK_KEYS[i];
    const [h0, a] = CLOCK_KEYS[i - 1];
    if (h <= h1) {
      const raw = h1 > h0 ? (h - h0) / (h1 - h0) : 0;
      return { a, b, t: raw * raw * (3 - 2 * raw) };
    }
  }
  return { a: 'night', b: 'night', t: 0 };
}

/** Lighting for a fractional local hour (e.g. 18.75 for 18:45). */
export function lightingForClock(hours: number): LightingState {
  const { a, b, t } = clockBlend(hours);
  return mixLighting(PRESETS[a], PRESETS[b], t);
}

/** The named time of day nearest a fractional hour, for labels. */
export function nearestTime(hours: number): TimeOfDay {
  const { a, b, t } = clockBlend(hours);
  return t < 0.5 ? a : b;
}

export function cloneLighting(l: LightingState): LightingState {
  return mixLighting(l, l, 0);
}
