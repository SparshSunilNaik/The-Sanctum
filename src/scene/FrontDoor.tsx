import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { Batcher } from '../render/batcher';
import type { MaterialLibrary } from '../render/materials';
import { FRONT_DOOR } from '../world/layout';
import { C } from './house/furniture';
import { toMeshes } from './house/buildHouse';

/** Door state driven by the arrival sequence: 0 closed, 1 fully open. */
export const frontDoor = { target: 0, open: 0 };

/** Fully open is a little past square, as heavy pivot doors rest. */
const OPEN_ANGLE = 1.68;

function buildLeaf(): Batcher {
  const b = new Batcher();
  const w = FRONT_DOOR.width - 0.04;
  const h = FRONT_DOOR.head - 0.03;
  const t = 0.07;
  // Leaf built from the hinge (local x = 0) towards +x.
  b.box('wood', [w / 2, h / 2 + 0.01, 0], [w, h, t], { color: C.walnut });
  // Vertical board joints on both faces.
  for (let i = 1; i < 6; i++) {
    for (const f of [-1, 1]) b.box('soot', [(w / 6) * i, h / 2 + 0.01, f * (t / 2 + 0.001)], [0.008, h - 0.02, 0.002]);
  }
  // Long bronze pulls on the latch side, inside and out.
  for (const f of [-1, 1]) {
    b.box('brass', [w - 0.16, 1.1, f * 0.07], [0.028, 1.15, 0.028]);
    b.box('brass', [w - 0.16, 0.56, f * 0.045], [0.022, 0.022, 0.06]);
    b.box('brass', [w - 0.16, 1.64, f * 0.045], [0.022, 0.022, 0.06]);
  }
  return b;
}

/** The animated front door leaf. It swings inward on its west hinge. */
export function FrontDoor({ mats }: { mats: MaterialLibrary }) {
  const pivot = useRef<THREE.Group>(null);
  const meshes = useMemo(() => toMeshes(buildLeaf().build(), mats, true), [mats]);

  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const d = frontDoor.target - frontDoor.open;
    if (Math.abs(d) < 1e-4) {
      frontDoor.open = frontDoor.target;
    } else {
      // Opening is weighty and slow to start; closing settles softly.
      const rate = frontDoor.target > frontDoor.open ? 1.5 : 1.1;
      frontDoor.open += d * (1 - Math.exp(-dt * rate * 2));
    }
    if (pivot.current) {
      const o = frontDoor.open;
      const eased = o * o * (3 - 2 * o);
      pivot.current.rotation.y = eased * OPEN_ANGLE;
    }
  });

  return (
    <group ref={pivot} position={[FRONT_DOOR.hingeX + 0.02, 0, FRONT_DOOR.z]}>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </group>
  );
}
