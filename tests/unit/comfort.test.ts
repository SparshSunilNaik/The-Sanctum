import { describe, expect, it } from 'vitest';
import { clockBlend, lightingForClock, nearestTime, PRESETS } from '../../src/world/lighting';
import { MOODS, lampsFor, moodPrefs } from '../../src/state/moods';
import { DEFAULT_PREFS, LAMP_ROOMS, sanitisePrefs } from '../../src/state/prefs';

describe('clock lighting', () => {
  it('holds steady inside a period and blends between them', () => {
    expect(clockBlend(8.5)).toEqual({ a: 'morning', b: 'morning', t: expect.closeTo(0.5, 1) });
    const dusk = clockBlend(18.75);
    expect([dusk.a, dusk.b]).toEqual(['sunset', 'sunset']);
    const evening = clockBlend(20);
    expect(evening.a).toBe('sunset');
    expect(evening.b).toBe('night');
    expect(evening.t).toBeGreaterThan(0);
    expect(evening.t).toBeLessThan(1);
  });

  it('never jumps: nearby minutes give nearby light', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const a = lightingForClock(h);
      const b = lightingForClock(h + 1 / 60);
      expect(Math.abs(a.sunIntensity - b.sunIntensity)).toBeLessThan(0.2);
      expect(Math.abs(a.exposure - b.exposure)).toBeLessThan(0.05);
    }
  });

  it('matches the presets at their centres and wraps past midnight', () => {
    expect(lightingForClock(14).sunIntensity).toBeCloseTo(PRESETS.afternoon.sunIntensity);
    expect(lightingForClock(26).sunIntensity).toBeCloseTo(lightingForClock(2).sunIntensity);
    expect(nearestTime(23)).toBe('night');
    expect(nearestTime(6.8)).toBe('morning');
  });
});

describe('comfort moods', () => {
  it('offers the six moods, each a coherent whole', () => {
    expect(MOODS.map((m) => m.name)).toEqual(['Rainy Evening', 'Slow Morning', 'Golden Hour', 'Snowy Night', 'Quiet Focus', 'Under the Stars']);
    for (const m of MOODS) {
      expect(m.weather.rain && m.weather.snow).toBe(false);
      const p = moodPrefs(m);
      expect(p.followClock).toBe(false);
      expect(p.mood).toBe(m.id);
      expect(Object.keys(p.lamps).sort()).toEqual([...LAMP_ROOMS].sort());
    }
  });

  it('turns lamps on room by room', () => {
    const stars = MOODS.find((m) => m.id === 'under-the-stars')!;
    expect(Object.values(lampsFor(stars)).every((v) => !v)).toBe(true);
    const focus = MOODS.find((m) => m.id === 'quiet-focus')!;
    expect(lampsFor(focus).study).toBe(true);
    expect(lampsFor(focus).bedroom).toBe(false);
    expect(moodPrefs(focus).music).toBeUndefined();
  });
});

describe('comfort preferences', () => {
  it('follow the clock by default and repair stored lamp settings', () => {
    expect(DEFAULT_PREFS.followClock).toBe(true);
    const p = sanitisePrefs({ lamps: { living: false, studio: 'yes' }, fireSize: 'volcano', mood: 42 });
    expect(p.lamps.living).toBe(false);
    expect(p.lamps.studio).toBe(true);
    expect(p.fireSize).toBe('steady');
    expect(p.mood).toBeNull();
  });
});
