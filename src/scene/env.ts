import { applyWeather, cloneLighting, mixLighting, PRESETS, type LightingState, type TimeOfDay, type WeatherState } from '../world/lighting';

/**
 * The live, smoothly blended atmosphere. Updated once per frame by the
 * Atmosphere component; every other scene component reads from it.
 */
export const env = {
  current: cloneLighting(PRESETS.sunset) as LightingState,
  /** Smoothed weather amounts (0..1). */
  rain: 0,
  snow: 0,
  wind: 0.25,
  fog: 0,
  time: 0,
  /** Incremented whenever the sun has moved enough to need a new shadow map. */
  sunVersion: 0,
  /** Fire glow 0..1 for lights and audio. */
  fire: 1,
  /** Smoothed lamp switch per room (0 off .. 1 on). */
  lampRooms: {} as Record<string, number>,
};

export function targetLighting(time: TimeOfDay | LightingState, weather: WeatherState): LightingState {
  return applyWeather(typeof time === 'string' ? PRESETS[time] : time, weather);
}

export function localHours(d = new Date()): number {
  return d.getHours() + d.getMinutes() / 60;
}

/** Exponential approach so changes ease in regardless of frame rate. */
export function approach(current: number, target: number, rate: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function stepLighting(target: LightingState, dt: number, rate = 1.6): boolean {
  const k = 1 - Math.exp(-rate * dt);
  const before = env.current.sunDir;
  env.current = mixLighting(env.current, target, k);
  const after = env.current.sunDir;
  const moved = Math.abs(before[0] - after[0]) + Math.abs(before[1] - after[1]) + Math.abs(before[2] - after[2]);
  return moved > 1e-4;
}
