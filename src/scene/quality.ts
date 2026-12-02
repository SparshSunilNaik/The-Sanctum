export type Tier = 'low' | 'medium' | 'high';

export interface TierSpec {
  /** Upper bound for device pixel ratio. */
  maxDpr: number;
  texture: number;
  rain: number;
  snow: number;
}

export const TIER_SPECS: Record<Tier, TierSpec> = {
  low: { maxDpr: 1, texture: 512, rain: 2500, snow: 1500 },
  medium: { maxDpr: 1.5, texture: 1024, rain: 5000, snow: 3000 },
  high: { maxDpr: 2, texture: 1024, rain: 8000, snow: 5000 },
};

export const TIER_ORDER: Tier[] = ['low', 'medium', 'high'];

/**
 * Decide whether to change tier from a measured frame rate. A hysteresis band
 * stops the renderer flip-flopping between tiers.
 */
export function nextTier(current: Tier, fps: number, target = 58): Tier {
  const i = TIER_ORDER.indexOf(current);
  if (fps < target - 10 && i > 0) return TIER_ORDER[i - 1];
  if (fps >= target && i < TIER_ORDER.length - 1) return TIER_ORDER[i + 1];
  return current;
}

/** First guess before any measurement: touch devices start on medium. */
export function initialTier(): Tier {
  if (typeof navigator === 'undefined') return 'medium';
  const touch = navigator.maxTouchPoints > 1;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 4) return 'low';
  return touch ? 'medium' : 'high';
}
