import { describe, expect, it, beforeEach } from 'vitest';
import { applyWeather, mixLighting, PRESETS, timeForHour, overcast, DEFAULT_WEATHER } from '../../src/world/lighting';
import { createPendulum, smallAnglePeriod, stepPendulum } from '../../src/sim/pendulum';
import { normalisePressure, simplify, widthAt } from '../../src/sketch/stroke';
import { nextTier } from '../../src/scene/quality';
import { sanitisePrefs, DEFAULT_PREFS } from '../../src/state/prefs';
import { angleDelta } from '../../src/controls/player';
import { backupFileName, BackupError, createBackup, parseBackup, restoreBackup } from '../../src/data/backup';
import { DB_NAME, kvSet, listAll, listJournal, putOne, resetDbConnection, saveJournal } from '../../src/data/db';
import { normaliseJournal } from '../../src/data/migrations';
import { newCanvas } from '../../src/canvas/model';

describe('lighting', () => {
  it('mixing at the ends returns the presets', () => {
    const m0 = mixLighting(PRESETS.morning, PRESETS.night, 0);
    const m1 = mixLighting(PRESETS.morning, PRESETS.night, 1);
    expect(m0.sunIntensity).toBeCloseTo(PRESETS.morning.sunIntensity);
    expect(m1.stars).toBeCloseTo(PRESETS.night.stars);
  });

  it('keeps the sun direction normalised while blending', () => {
    const m = mixLighting(PRESETS.sunset, PRESETS.afternoon, 0.37);
    expect(Math.hypot(...m.sunDir)).toBeCloseTo(1);
  });

  it('weather dims the sun, thickens fog and turns lamps on', () => {
    const w = applyWeather(PRESETS.afternoon, { ...DEFAULT_WEATHER, rain: true, fog: true });
    expect(w.sunIntensity).toBeLessThan(PRESETS.afternoon.sunIntensity * 0.5);
    expect(w.fogDensity).toBeGreaterThan(PRESETS.afternoon.fogDensity * 5);
    expect(w.lamps).toBeGreaterThan(PRESETS.afternoon.lamps);
    expect(overcast(DEFAULT_WEATHER)).toBe(0);
  });

  it('maps clock hours to times of day', () => {
    expect(timeForHour(7)).toBe('morning');
    expect(timeForHour(14)).toBe('afternoon');
    expect(timeForHour(18)).toBe('sunset');
    expect(timeForHour(23)).toBe('night');
    expect(timeForHour(2)).toBe('night');
  });
});

describe('pendulum', () => {
  it('matches the small-angle period for small swings', () => {
    let s = createPendulum(0.05);
    const p = { length: 1, g: 9.81, damping: 0 };
    for (let i = 0; i < 600; i++) s = stepPendulum(s, p, 1 / 60);
    expect(s.measured).not.toBeNull();
    expect(s.measured!).toBeCloseTo(smallAnglePeriod(1, 9.81), 2);
  });

  it('has a longer period at large amplitude (nonlinear)', () => {
    let s = createPendulum((60 * Math.PI) / 180);
    const p = { length: 1, g: 9.81, damping: 0 };
    for (let i = 0; i < 600; i++) s = stepPendulum(s, p, 1 / 60);
    // Exact value for 60°: T ≈ 1.0732 · T0.
    expect(s.measured! / smallAnglePeriod(1, 9.81)).toBeCloseTo(1.0732, 2);
  });

  it('conserves energy without damping', () => {
    let s = createPendulum(0.5);
    const p = { length: 2, g: 9.81, damping: 0 };
    const energy = (st: typeof s) => 0.5 * p.length * p.length * st.omega * st.omega + p.g * p.length * (1 - Math.cos(st.theta));
    const e0 = energy(s);
    for (let i = 0; i < 3000; i++) s = stepPendulum(s, p, 1 / 60);
    expect(Math.abs(energy(s) - e0) / e0).toBeLessThan(1e-4);
  });
});

describe('sketch strokes', () => {
  it('only trusts pressure from a pen', () => {
    expect(normalisePressure('pen', 0.8)).toBe(0.8);
    expect(normalisePressure('pen', 0)).toBe(0.05);
    expect(normalisePressure('mouse', 0)).toBe(0.5);
    expect(normalisePressure('touch', 1)).toBe(0.5);
  });

  it('gets wider with pressure', () => {
    const s = { tool: 'ink' as const, size: 0.003 };
    expect(widthAt(s, 1, 1000)).toBeGreaterThan(widthAt(s, 0.2, 1000));
  });

  it('simplify keeps endpoints and drops near-duplicates', () => {
    const pts = [
      { x: 0, y: 0, p: 0.5 },
      { x: 0.0001, y: 0, p: 0.5 },
      { x: 0.0002, y: 0, p: 0.5 },
      { x: 0.1, y: 0.1, p: 0.5 },
      { x: 0.2, y: 0.2, p: 0.5 },
    ];
    const out = simplify(pts);
    expect(out[0]).toBe(pts[0]);
    expect(out[out.length - 1]).toBe(pts[4]);
    expect(out.length).toBe(3);
  });
});

describe('adaptive quality', () => {
  it('steps down when slow and up when comfortably fast', () => {
    expect(nextTier('high', 40)).toBe('medium');
    expect(nextTier('medium', 60)).toBe('high');
    expect(nextTier('medium', 52)).toBe('medium');
    expect(nextTier('low', 20)).toBe('low');
  });
});

describe('preferences', () => {
  it('fills defaults and rejects bad values', () => {
    const p = sanitisePrefs({ time: 'midnight', master: 4, weather: { rain: true, wind: 9 }, quality: 'ultra', extra: 1 });
    expect(p.time).toBe(DEFAULT_PREFS.time);
    expect(p.master).toBe(1);
    expect(p.weather.rain).toBe(true);
    expect(p.weather.wind).toBe(1);
    expect(p.quality).toBe('auto');
    expect((p as unknown as Record<string, unknown>).extra).toBeUndefined();
  });

  it('survives garbage', () => {
    expect(sanitisePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitisePrefs('x')).toEqual(DEFAULT_PREFS);
  });
});

describe('angles', () => {
  it('takes the short way round', () => {
    expect(angleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(angleDelta(0, 1)).toBeCloseTo(1);
  });
});

describe('backup', () => {
  beforeEach(async () => {
    await resetDbConnection();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  });

  it('round-trips journal, canvases, assets and settings', async () => {
    const entry = normaliseJournal({ id: 'j1', createdAt: 5, updatedAt: 5, title: 'Day one', body: 'Snow on the peaks.' })!;
    await saveJournal(entry);
    await putOne('canvases', { ...newCanvas('Ideas'), id: 'c1' });
    await putOne('assets', { id: 'a1', mime: 'image/png', width: 2, height: 2, data: new Uint8Array([1, 2, 3]).buffer, role: 'original', createdAt: 1 });
    await kvSet('prefs', { time: 'night' });
    const backup = parseBackup(JSON.parse(JSON.stringify(await createBackup())));

    await saveJournal({ ...entry, id: 'j2', title: 'Extra' });
    await restoreBackup(backup);

    const journal = await listJournal();
    expect(journal.map((j) => j.id)).toEqual(['j1']);
    expect(journal[0].pages[0].text).toBe('Snow on the peaks.');
    expect((await listAll('canvases')).map((c) => c.name)).toEqual(['Ideas']);
    const asset = (await listAll('assets'))[0];
    expect(Array.from(new Uint8Array(asset.data))).toEqual([1, 2, 3]);
    expect(backup.kv.prefs).toEqual({ time: 'night' });
  });

  it('restores a version 1 backup into the current schema', async () => {
    const v1 = {
      app: 'sanctum',
      version: 1,
      kv: {},
      sketches: [{ id: 's1', createdAt: 1, updatedAt: 2, strokes: [{ tool: 'ink', color: '#000', size: 0.002, points: [{ x: 0.5, y: 0.5, p: 1 }] }] }],
      journal: [{ id: 'j1', createdAt: 5, updatedAt: 5, title: 'Old', body: 'Kept.' }],
      books: [],
    };
    await restoreBackup(parseBackup(v1));
    expect((await listJournal())[0].pages[0].text).toBe('Kept.');
    const canvas = (await listAll('canvases'))[0];
    expect(canvas.objects[0].type).toBe('stroke');
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup({ hello: 1 })).toThrow(BackupError);
    expect(() => parseBackup({ app: 'sanctum', version: 99 })).toThrow(/newer/);
    expect(() => parseBackup({ app: 'sanctum', version: 1, journal: [{ nope: true }] })).toThrow(/damaged/);
    expect(() => parseBackup({ app: 'sanctum', version: 2, assets: [{ id: 'x', mime: 'text/html', data: 'AAAA' }] })).toThrow(/damaged/);
    expect(() => parseBackup([])).toThrow(BackupError);
  });

  it('names backup files by date', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('sanctum-backup-2026-01-05.json');
  });
});
