import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { buildHouse } from './house/buildHouse';
import { createMaterials } from '../render/materials';
import { clearFurnitureObstacles, registerObstacle } from '../world/collision';
import { env } from './env';
import { TIER_SPECS, type Tier } from './quality';
import { FrontDoor } from './FrontDoor';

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

  useFrame(() => mats.setLampGlow(env.current.lamps));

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
