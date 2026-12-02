import { create } from 'zustand';
import { createPendulum, GRAVITY, type Body, type PendulumState } from './pendulum';

interface PendulumUI {
  length: number;
  body: Body;
  damping: number;
  angle: number; // release angle in degrees
  running: boolean;
  set: (p: Partial<Omit<PendulumUI, 'set'>>) => void;
}

export const usePendulum = create<PendulumUI>((set) => ({
  length: 1.0,
  body: 'Earth',
  damping: 0.02,
  angle: 20,
  running: true,
  set: (p) => set(p),
}));

/** Live simulation state, advanced by the 3D pendulum every frame. */
export const pendulumSim: { state: PendulumState } = {
  state: createPendulum((20 * Math.PI) / 180),
};

export function releasePendulum() {
  const { angle } = usePendulum.getState();
  pendulumSim.state = createPendulum((angle * Math.PI) / 180);
}

export function gravityOf(body: Body) {
  return GRAVITY[body];
}
