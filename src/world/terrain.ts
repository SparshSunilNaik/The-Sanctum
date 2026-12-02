import { fbm, ridged, smoothstep, lerp, clamp } from './noise';

/**
 * Height of the landscape at (x, z). The house sits on a levelled ledge;
 * to the north the ground falls away into a valley with a lake, and a
 * range of snow-capped peaks rises beyond it.
 */
export const LAKE_LEVEL = -214;

/** Signed distance (outside > 0) from the levelled ledge around the house. */
function ledgeDistance(x: number, z: number): number {
  const minX = -22;
  const maxX = 22;
  const minZ = -16.5;
  const maxZ = 16;
  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  return Math.hypot(dx, dz);
}

export function terrainHeight(x: number, z: number): number {
  const north = -z; // distance towards the valley
  const ax = Math.abs(x);

  // Valley profile running north from the house: a cliff below the terrace,
  // a long wooded descent to the lake, then the far range.
  let base: number;
  if (north < 16) {
    base = 0;
  } else if (north < 90) {
    base = lerp(0, -95, smoothstep(16, 90, north));
  } else if (north < 1500) {
    base = lerp(-95, -225, smoothstep(90, 1100, north));
  } else {
    base = lerp(-225, 380, smoothstep(1500, 3400, north));
  }
  // Hillside rising behind (south of) the house.
  base += smoothstep(10, 1200, z) * 420;
  // Valley walls to the east and west, opening out towards the far range.
  base += smoothstep(320, 2200, ax) * 640 * (0.55 + 0.45 * smoothstep(-200, 1400, north));

  const dist = Math.hypot(x, z);
  const detail = (fbm(x / 180, z / 180, 5, 3) - 0.5) * lerp(4, 120, smoothstep(30, 1200, dist));
  const reach = Math.max(north, ax * 0.85, z * 1.3);
  const peaks = ridged(x / 1050 + 3.1, z / 1050 + 1.7, 6, 11) * lerp(0, 1150, smoothstep(1700, 3600, reach));

  let h = base + detail + peaks;

  // Level ledge for the house, softened into the surrounding slope.
  const flat = 1 - smoothstep(0, 14, ledgeDistance(x, z));
  h = lerp(h, -0.3, flat);
  return h;
}

/** Approximate slope magnitude (rise over run) at (x, z). */
export function terrainSlope(x: number, z: number, e = 2): number {
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

/** Snow line varies a little with noise so it reads as natural. */
export function snowLine(x: number, z: number): number {
  return 520 + (fbm(x / 300, z / 300, 3, 21) - 0.5) * 220;
}

/** Base colour of the ground for vertex colouring (linear RGB). */
export function terrainColor(x: number, z: number, h: number, slope: number, out: [number, number, number]) {
  const n = fbm(x / 40, z / 40, 3, 5);
  // Forest floor / meadow.
  let r = lerp(0.07, 0.13, n);
  let g = lerp(0.1, 0.17, n);
  let b = lerp(0.06, 0.09, n);
  // Rock on steep or high ground.
  const rock = clamp(smoothstep(0.5, 1.0, slope) + smoothstep(250, 520, h) * 0.85, 0, 1);
  r = lerp(r, 0.24 + n * 0.1, rock);
  g = lerp(g, 0.22 + n * 0.09, rock);
  b = lerp(b, 0.22 + n * 0.08, rock);
  // Snow.
  const snow = smoothstep(snowLine(x, z) - 30, snowLine(x, z) + 50, h) * (1 - smoothstep(1.2, 1.9, slope) * 0.6);
  r = lerp(r, 0.9, snow);
  g = lerp(g, 0.92, snow);
  b = lerp(b, 0.96, snow);
  out[0] = r;
  out[1] = g;
  out[2] = b;
}
