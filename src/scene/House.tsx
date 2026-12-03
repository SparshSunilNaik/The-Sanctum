import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { buildHouse } from './house/buildHouse';
import { createMaterials } from '../render/materials';
import { clearFurnitureObstacles, registerObstacle } from '../world/collision';
import { env } from './env';
import { TIER_SPECS, type Tier } from './quality';
import { FrontDoor } from './FrontDoor';
import * as THREE from 'three';
import { LAMP_ROOMS } from '../state/prefs';

/** Static architecture and furniture, built once and batched per room. */
export function House({ tier }: { tier: Tier }) {
  const texSize = TIER_SPECS[tier].texture;
  const mats = useMemo(() => createMaterials(texSize), [texSize]);
  const house = useMemo(() => buildHouse(mats), [mats]);

  useEffect(() => {
    clearFurnitureObstacles();
    house.obstacles.forEach(registerObstacle);
    (window as unknown as { __sanctumStats?: unknown }).__sanctumStats = house.stats;
    return () => {
      for (const g of house.groups) for (const m of g.meshes) m.geometry.dispose();
      for (const m of house.glass) m.geometry.dispose();
    };
  }, [house]);

  useEffect(() => () => mats.dispose(), [mats]);

  // Each room's lamp shades get their own glow material so switching one
  // room's lamps darkens just those shades.
  const roomGlow = useMemo(() => {
    const out: { room: string; meshes: THREE.Mesh[]; mat: THREE.MeshStandardMaterial }[] = [];
    const base = mats.get('glow') as THREE.MeshStandardMaterial;
    for (const g of house.groups) {
      if (!(LAMP_ROOMS as readonly string[]).includes(g.id)) continue;
      out.push({ room: g.id, meshes: g.meshes.filter((m) => m.name === 'glow'), mat: base.clone() });
    }
    return out;
  }, [house, mats]);
  useEffect(() => {
    for (const g of roomGlow) for (const m of g.meshes) m.material = g.mat;
    return () => roomGlow.forEach((g) => g.mat.dispose());
  }, [roomGlow]);

  useFrame(() => {
    const level = env.current.lamps;
    mats.setLampGlow(level);
    for (const g of roomGlow) {
      const on = env.lampRooms[g.room] ?? 1;
      g.mat.emissiveIntensity = (0.15 + level * 1.6) * (0.05 + 0.95 * on);
    }
  });

  return (
    <group>
      {house.groups.map((g) => (
        <group key={g.id} name={g.id}>
          {g.meshes.map((m) => (
            <primitive key={m.uuid} object={m} />
          ))}
        </group>
      ))}
      {house.glass.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <FrontDoor mats={mats} />
    </group>
  );
}
