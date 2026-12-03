import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { MemoryItem } from '../data/types';
import { FRAME_COLOR, useMemories, WALL } from '../memories/store';
import { cardImage, itemAspect, renderCard } from '../memories/card';
import { useSession } from '../state/session';

/**
 * Things to tap on the wall. The tap handler raycasts against these before
 * its coarse proxies, so a memory can be picked out precisely.
 */
export const memoryTargets: THREE.Object3D[] = [];

const FRAME_DEPTH = 0.03;
const FRAME_BAR = 0.04;

/** Real framed pieces on the living-room wall, from the owner's memories. */
export function MemoryWall() {
  const entered = useSession((s) => s.entered);
  const items = useMemories((s) => s.items);
  const loaded = useMemories((s) => s.loaded);

  useEffect(() => {
    if (entered && !loaded) void useMemories.getState().load().catch(() => undefined);
  }, [entered, loaded]);

  return (
    <group position={[WALL.cx, WALL.cy, WALL.z]} rotation={[0, Math.PI, 0]}>
      {items.map((m, i) => (
        <MemoryPiece key={m.id} item={m} order={i} />
      ))}
    </group>
  );
}

function MemoryPiece({ item, order }: { item: MemoryItem; order: number }) {
  const [ready, setReady] = useState(0);
  const mesh = useRef<THREE.Mesh>(null);
  const img = cardImage(item, () => setReady((n) => n + 1));
  const aspect = itemAspect(item, img);
  const w = item.w;
  const h = w * aspect;
  const framed = item.frame !== 'none' && item.kind !== 'note' && item.kind !== 'letter' && item.kind !== 'polaroid';

  // The card picture as a texture: sized to how large it hangs.
  const texture = useMemo(() => {
    const px = Math.min(1024, Math.max(256, Math.round(w * 900)));
    const t = new THREE.CanvasTexture(renderCard(item, img, px));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
    // `ready` changes when the picture finishes decoding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, ready, w]);
  useEffect(() => () => texture.dispose(), [texture]);

  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: item.kind === 'photo' ? 0.55 : 0.9 }), [texture, item.kind]);
  useEffect(() => () => material.dispose(), [material]);
  const frameMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: FRAME_COLOR[item.frame] === 'transparent' ? '#000' : FRAME_COLOR[item.frame], roughness: item.frame === 'brass' ? 0.35 : 0.7, metalness: item.frame === 'brass' ? 0.3 : 0 }),
    [item.frame],
  );
  useEffect(() => () => frameMat.dispose(), [frameMat]);

  // Register for taps.
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    m.userData.memoryId = item.id;
    memoryTargets.push(m);
    return () => {
      const i = memoryTargets.indexOf(m);
      if (i >= 0) memoryTargets.splice(i, 1);
    };
  }, [item.id]);

  // Stacking: later pieces sit a hair further from the wall.
  const lift = 0.004 + order * 0.0015;
  const depth = framed ? FRAME_DEPTH : 0.004;
  return (
    <group position={[item.x, item.y, lift]} rotation={[0, 0, -item.rotation]}>
      {/* Card face, slightly proud of the frame's back. */}
      <mesh ref={mesh} position={[0, 0, depth * 0.6 + 0.0015]} material={material} castShadow={false}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {/* Paper thickness / backing, so it reads as an object, not a decal. */}
      <mesh position={[0, 0, depth * 0.3]}>
        <boxGeometry args={[w, h, depth * 0.6]} />
        <meshStandardMaterial color={framed ? '#2a2622' : '#e9e2d4'} roughness={0.9} />
      </mesh>
      {framed && <Frame w={w} h={h} material={frameMat} />}
      {!framed && (item.kind === 'note' || item.kind === 'polaroid' || item.kind === 'letter') && <Tape w={w} h={h} kind={item.kind} />}
    </group>
  );
}

function Frame({ w, h, material }: { w: number; h: number; material: THREE.Material }) {
  const b = FRAME_BAR;
  const d = FRAME_DEPTH;
  return (
    <group position={[0, 0, d / 2]}>
      <mesh position={[0, h / 2 + b / 2, 0]} material={material}>
        <boxGeometry args={[w + b * 2, b, d]} />
      </mesh>
      <mesh position={[0, -h / 2 - b / 2, 0]} material={material}>
        <boxGeometry args={[w + b * 2, b, d]} />
      </mesh>
      <mesh position={[-w / 2 - b / 2, 0, 0]} material={material}>
        <boxGeometry args={[b, h, d]} />
      </mesh>
      <mesh position={[w / 2 + b / 2, 0, 0]} material={material}>
        <boxGeometry args={[b, h, d]} />
      </mesh>
    </group>
  );
}

const tapeMaterial = new THREE.MeshStandardMaterial({ color: '#efe6cf', transparent: true, opacity: 0.72, roughness: 0.9 });
const pinMaterial = new THREE.MeshStandardMaterial({ color: '#9c3b2c', roughness: 0.4, metalness: 0.1 });

function Tape({ w, h, kind }: { w: number; h: number; kind: MemoryItem['kind'] }) {
  if (kind === 'note') {
    // A pin at the top centre.
    return (
      <mesh position={[0, h / 2 - 0.025, 0.012]} material={pinMaterial}>
        <sphereGeometry args={[0.011, 10, 8]} />
      </mesh>
    );
  }
  const tw = Math.min(0.12, w * 0.32);
  return (
    <mesh position={[0, h / 2 - 0.004, 0.006]} rotation={[0, 0, 0.06]} material={tapeMaterial}>
      <planeGeometry args={[tw, 0.035]} />
    </mesh>
  );
}
