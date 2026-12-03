/**
 * Procedural environmental audio built entirely with the Web Audio API.
 * Every sound (wind, rain, fire, birds, crickets and music) is synthesised at
 * runtime, so there are no audio files to license or download.
 */

export interface AudioParams {
  master: number;
  ambience: number;
  music: number;
  muted: boolean;
  indoor: boolean;
  wind: number;
  rain: number;
  snow: number;
  fire: number;
  /** Distance from the listener to the fireplace in metres. */
  fireDistance: number;
  /** Distance to the record player. */
  musicDistance: number;
  /** 0 = night … 1 = full day. */
  daylight: number;
  morning: boolean;
}

type Ctx = AudioContext;

function noiseBuffer(ctx: Ctx, seconds: number, brown: boolean): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    // Crossfade the loop point to avoid a click.
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - t) + d[i] * t;
    }
  }
  return buf;
}

function impulse(ctx: Ctx, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

const MOODS = [
  {
    name: 'Hearth',
    // D major family, unhurried.
    chords: [
      [50, 57, 62, 66, 69],
      [47, 54, 59, 62, 66],
      [43, 50, 55, 59, 66],
      [45, 52, 57, 61, 64],
    ],
    scale: [62, 64, 66, 69, 71, 74, 76, 78],
    beat: 9,
  },
  {
    name: 'Snowlight',
    chords: [
      [45, 52, 57, 60, 64],
      [41, 48, 53, 57, 64],
      [43, 50, 55, 59, 62],
      [40, 47, 52, 55, 59],
    ],
    scale: [57, 59, 60, 64, 67, 69, 71, 72],
    beat: 11,
  },
  {
    name: 'Dusk',
    chords: [
      [41, 48, 53, 57, 59, 64],
      [43, 50, 55, 59, 62],
      [38, 45, 50, 53, 57],
      [36, 43, 48, 52, 55, 59],
    ],
    scale: [65, 67, 69, 71, 72, 74, 77, 79],
    beat: 10,
  },
];

export const MOOD_NAMES = MOODS.map((m) => m.name);

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  ctx: Ctx | null = null;
  private master!: GainNode;
  private ambience!: GainNode;
  private musicBus!: GainNode;
  private musicSpace!: GainNode;
  private reverb!: ConvolverNode;
  private indoorFilter!: BiquadFilterNode;
  private wind!: { gain: GainNode; band: BiquadFilterNode };
  private rain!: { gain: GainNode; low: BiquadFilterNode };
  private fire!: { gain: GainNode; crackle: GainNode };
  private white!: AudioBuffer;
  /** Raindrops ticking on the glass, heard from inside. */
  private drops!: GainNode;
  /** Small interface sounds: lamp switches, the focus-timer chime. */
  private fx!: GainNode;
  private params: AudioParams | null = null;
  private timers: number[] = [];
  private musicTimer: number | null = null;
  private musicMood = 0;
  private musicStep = 0;
  playing = false;

  /** Create the audio graph. Must be called from a user gesture on iOS. */
  async start() {
    if (this.ctx) {
      await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'playback' });
    this.ctx = ctx;
    // Unlock on iOS by playing a single silent frame inside the gesture.
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination);
    silent.start();

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.ambience = ctx.createGain();
    this.indoorFilter = ctx.createBiquadFilter();
    this.indoorFilter.type = 'lowpass';
    this.indoorFilter.frequency.value = 12000;
    this.ambience.connect(this.indoorFilter).connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx, 3.2, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicSpace = ctx.createGain();
    this.musicSpace.gain.value = 1;
    this.musicBus.connect(this.musicSpace);
    this.musicSpace.connect(this.master);
    this.musicSpace.connect(this.reverb);

    this.white = noiseBuffer(ctx, 3, false);
    const brown = noiseBuffer(ctx, 5, true);

    // Wind: brown noise through a wandering band-pass.
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = brown;
    windSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 420;
    band.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(band).connect(windGain).connect(this.ambience);
    windSrc.start();
    this.wind = { gain: windGain, band };

    // Rain: white noise shaped into a soft hiss with a patter layer.
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.white;
    rainSrc.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 500;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 5000;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(hp).connect(low).connect(rainGain).connect(this.ambience);
    rainSrc.start();
    this.rain = { gain: rainGain, low };

    // Fire: a low roar plus scheduled crackles. Not muffled by the indoor filter.
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = brown;
    fireSrc.loop = true;
    const fireLow = ctx.createBiquadFilter();
    fireLow.type = 'lowpass';
    fireLow.frequency.value = 320;
    const fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    const fireOut = ctx.createGain();
    fireOut.gain.value = 1;
    fireSrc.connect(fireLow).connect(fireGain).connect(fireOut).connect(this.master);
    fireSrc.start();
    const crackle = ctx.createGain();
    crackle.gain.value = 0;
    crackle.connect(this.master);
    this.fire = { gain: fireGain, crackle };

    this.drops = ctx.createGain();
    this.drops.gain.value = 0;
    this.drops.connect(this.master);
    this.fx = ctx.createGain();
    this.fx.gain.value = 0.6;
    this.fx.connect(this.master);

    this.schedule(() => this.crackle(), 60, 260);
    this.schedule(() => this.drop(), 35, 170);
    this.schedule(() => this.bird(), 2500, 7000);
    this.schedule(() => this.cricket(), 400, 1400);
    this.schedule(() => this.gust(), 3000, 6000);

    document.addEventListener('visibilitychange', this.onVisibility);
    if (this.params) this.update(this.params);
  }

  private onVisibility = () => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  private schedule(fn: () => void, min: number, max: number) {
    const tick = () => {
      if (this.ctx && this.ctx.state === 'running') fn();
      const id = window.setTimeout(tick, min + Math.random() * (max - min));
      this.timers.push(id);
      if (this.timers.length > 64) this.timers.splice(0, 32);
    };
    tick();
  }

  private crackle() {
    const p = this.params;
    if (!this.ctx || !p || p.fire < 0.05) return;
    const near = 1 / (1 + (p.fireDistance * p.fireDistance) / 10);
    if (near < 0.02) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + Math.random() * 3800;
    bp.Q.value = 1 + Math.random() * 4;
    const g = ctx.createGain();
    const peak = (0.15 + Math.random() * 0.5) * p.fire * near * (Math.random() < 0.1 ? 2.2 : 1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.01 + Math.random() * 0.05);
    src.connect(bp).connect(g).connect(this.fire.crackle);
    src.start(t, Math.random() * 2, 0.1);
  }

  /** A single drop striking a window pane. */
  private drop() {
    const p = this.params;
    if (!this.ctx || !p || !p.indoor || p.rain < 0.15) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 3200;
    bp.Q.value = 6 + Math.random() * 8;
    const g = ctx.createGain();
    const peak = (0.2 + Math.random() * 0.8) * p.rain * (Math.random() < 0.08 ? 2 : 1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.02 + Math.random() * 0.04);
    src.connect(bp).connect(g).connect(this.drops);
    src.start(t, Math.random() * 2, 0.08);
  }

  /** A soft switch click (higher when turning on). */
  click(on = true) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(on ? 1900 : 1300, t);
    o.frequency.exponentialRampToValueAtTime(on ? 900 : 600, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + 0.07);
  }

  /** A gentle two-note bell, e.g. when a focus session ends. */
  chime() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      const t0 = t + i * 0.32;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
      o.connect(g).connect(this.fx);
      o.start(t0);
      o.stop(t0 + 2.5);
    });
  }

  private bird() {
    const p = this.params;
    if (!this.ctx || !p || p.daylight < 0.5 || p.rain > 0.3 || p.snow > 0.5) return;
    if (Math.random() > (p.morning ? 0.9 : 0.45)) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2600 + Math.random() * 1600;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const g = ctx.createGain();
    g.gain.value = (p.indoor ? 0.012 : 0.03) * (p.morning ? 1.4 : 1);
    pan.connect(g).connect(this.ambience);
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * (0.11 + Math.random() * 0.06);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), t);
      o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), t + 0.07);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(1, t + 0.01);
      e.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(e).connect(pan);
      o.start(t);
      o.stop(t + 0.1);
    }
  }

  private cricket() {
    const p = this.params;
    if (!this.ctx || !p || p.daylight > 0.3 || p.rain > 0.3 || p.snow > 0.2) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.frequency.value = 4300 + Math.random() * 500;
    const g = ctx.createGain();
    g.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    o.connect(g).connect(pan).connect(this.ambience);
    const level = p.indoor ? 0.004 : 0.012;
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.05;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.008);
      g.gain.linearRampToValueAtTime(0, t + 0.03);
    }
    o.start(t0);
    o.stop(t0 + 0.2);
  }

  private gust() {
    const p = this.params;
    if (!this.ctx || !p) return;
    const t = this.ctx.currentTime;
    this.wind.band.frequency.setTargetAtTime(260 + Math.random() * 500 + p.wind * 300, t, 1.5);
  }

  /** Apply the latest environment and volume settings (call a few times a second). */
  update(p: AudioParams) {
    this.params = p;
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const tc = 0.4;
    this.master.gain.setTargetAtTime(p.muted ? 0 : p.master, t, 0.25);
    this.ambience.gain.setTargetAtTime(p.ambience, t, tc);
    this.indoorFilter.frequency.setTargetAtTime(p.indoor ? 900 : 12000, t, 0.5);
    const indoorScale = p.indoor ? 0.45 : 1;
    this.wind.gain.gain.setTargetAtTime((0.03 + p.wind * 0.22) * indoorScale, t, 1.2);
    this.rain.gain.gain.setTargetAtTime(p.rain * 0.16 * (p.indoor ? 1.4 : 1), t, 1.0);
    this.rain.low.frequency.setTargetAtTime(p.indoor ? 2200 : 6000, t, 0.5);
    this.drops.gain.setTargetAtTime(p.indoor ? p.ambience * 0.35 : 0, t, 0.8);
    const near = 1 / (1 + (p.fireDistance * p.fireDistance) / 10);
    this.fire.gain.gain.setTargetAtTime(p.fire * near * 0.5 * p.ambience, t, 0.6);
    this.fire.crackle.gain.setTargetAtTime(p.ambience * 0.8, t, 0.4);
    const musicNear = 0.3 + 0.7 / (1 + (p.musicDistance * p.musicDistance) / 40);
    this.musicSpace.gain.setTargetAtTime(musicNear, t, 0.6);
    this.musicBus.gain.setTargetAtTime(this.playing ? p.music * 0.5 : 0, t, 1.2);
  }

  // Music ---------------------------------------------------------------------

  setMood(index: number) {
    this.musicMood = ((index % MOODS.length) + MOODS.length) % MOODS.length;
    this.musicStep = 0;
  }

  play(mood = this.musicMood) {
    if (!this.ctx) return;
    this.setMood(mood);
    this.playing = true;
    if (this.params) this.update(this.params);
    if (this.musicTimer !== null) return;
    const loop = () => {
      if (!this.playing) {
        this.musicTimer = null;
        return;
      }
      const m = MOODS[this.musicMood];
      this.chord(m.chords[this.musicStep % m.chords.length], m.beat);
      this.plucks(m.scale, m.beat);
      this.musicStep++;
      this.musicTimer = window.setTimeout(loop, m.beat * 1000);
    };
    loop();
  }

  stop() {
    this.playing = false;
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.params) this.update(this.params);
  }

  private chord(notes: number[], dur: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.linearRampToValueAtTime(1400, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(800, t + dur + 3);
    lp.connect(this.musicBus);
    for (const n of notes) {
      for (const detune of [-6, 5]) {
        const o = ctx.createOscillator();
        o.type = n < 52 ? 'sine' : 'triangle';
        o.frequency.value = midi(n);
        o.detune.value = detune;
        const g = ctx.createGain();
        const level = (n < 52 ? 0.07 : 0.035) / notes.length;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level, t + dur * 0.35);
        g.gain.setValueAtTime(level, t + dur * 0.8);
        g.gain.linearRampToValueAtTime(0, t + dur + 3.5);
        o.connect(g).connect(lp);
        o.start(t);
        o.stop(t + dur + 3.6);
      }
    }
  }

  private plucks(scale: number[], dur: number) {
    const ctx = this.ctx!;
    const count = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      const t = ctx.currentTime + 0.4 + Math.random() * (dur - 1);
      const n = scale[Math.floor(Math.random() * scale.length)];
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midi(n);
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = midi(n) * 2.001;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 2.8);
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      o.connect(g);
      o2.connect(g2).connect(g);
      g.connect(this.musicBus);
      o.start(t);
      o2.start(t);
      o.stop(t + 3);
      o2.stop(t + 3);
    }
  }

  get started() {
    return !!this.ctx;
  }
}

export const audio = new AudioEngine();
