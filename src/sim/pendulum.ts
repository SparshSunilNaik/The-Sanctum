/** A simple (nonlinear) pendulum integrated with RK4, for the workshop lab. */

export const GRAVITY = { Earth: 9.81, Moon: 1.62, Mars: 3.71, Jupiter: 24.79 } as const;
export type Body = keyof typeof GRAVITY;

export interface PendulumState {
  theta: number;
  omega: number;
  t: number;
  /** Measured periods (seconds) from successive same-direction zero crossings. */
  lastCrossing: number | null;
  measured: number | null;
}

export interface PendulumParams {
  length: number;
  g: number;
  damping: number;
}

export function createPendulum(theta0: number): PendulumState {
  return { theta: theta0, omega: 0, t: 0, lastCrossing: null, measured: null };
}

const accel = (theta: number, omega: number, p: PendulumParams) => -(p.g / p.length) * Math.sin(theta) - p.damping * omega;

/** Advance the pendulum by dt seconds using RK4 with fixed sub-steps. */
export function stepPendulum(s: PendulumState, p: PendulumParams, dt: number, maxStep = 1 / 240): PendulumState {
  let { theta, omega, t, lastCrossing, measured } = s;
  const n = Math.max(1, Math.ceil(dt / maxStep));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const k1t = omega;
    const k1o = accel(theta, omega, p);
    const k2t = omega + (h / 2) * k1o;
    const k2o = accel(theta + (h / 2) * k1t, omega + (h / 2) * k1o, p);
    const k3t = omega + (h / 2) * k2o;
    const k3o = accel(theta + (h / 2) * k2t, omega + (h / 2) * k2o, p);
    const k4t = omega + h * k3o;
    const k4o = accel(theta + h * k3t, omega + h * k3o, p);
    const nTheta = theta + (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
    const nOmega = omega + (h / 6) * (k1o + 2 * k2o + 2 * k3o + k4o);
    // Upward zero crossing (negative -> positive), interpolated in time.
    if (theta < 0 && nTheta >= 0) {
      const frac = -theta / (nTheta - theta);
      const crossing = t + frac * h;
      if (lastCrossing !== null) measured = crossing - lastCrossing;
      lastCrossing = crossing;
    }
    theta = nTheta;
    omega = nOmega;
    t += h;
  }
  return { theta, omega, t, lastCrossing, measured };
}

/** Small-angle period 2π√(L/g). */
export function smallAnglePeriod(length: number, g: number): number {
  return 2 * Math.PI * Math.sqrt(length / g);
}
