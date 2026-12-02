import * as THREE from 'three';
import * as tex from './textures';

/**
 * Shared material library. Every batched part uses one of these keys and
 * vertex colours for tinting, so the whole house needs only a few dozen
 * materials (and shader programs).
 */
export type MaterialKey =
  | 'stone'
  | 'stoneDark'
  | 'plaster'
  | 'oak'
  | 'deck'
  | 'concrete'
  | 'wood'
  | 'fabric'
  | 'leather'
  | 'metal'
  | 'brass'
  | 'ceramic'
  | 'paint'
  | 'glow'
  | 'leaf'
  | 'soot'
  | 'paper'
  | 'screen'
  | 'glass'
  | 'blob';

export interface MaterialLibrary {
  get(key: string): THREE.Material;
  /** Lamp shade glow, driven by time of day. */
  setLampGlow(level: number): void;
  blob: THREE.Texture;
  dispose(): void;
}

function repeat(t: THREE.Texture, metres: number): THREE.Texture {
  const c = t.clone();
  c.repeat.set(1 / metres, 1 / metres);
  c.needsUpdate = true;
  return c;
}

export function createMaterials(texSize: number): MaterialLibrary {
  const big = texSize;
  const small = Math.max(256, texSize / 2);
  const oak = tex.oakFloor(big);
  const grain = tex.woodGrain(small);
  const stone = tex.stoneWall(big);
  const plaster = tex.plaster(small);
  const concrete = tex.concrete(small);
  const deck = tex.decking(small);
  const weave = tex.weave(small);
  const blob = tex.blobShadow(128);
  const screenTex = tex.screen(512, 320, 8);

  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });

  const glow = std({ color: 0xffffff, emissive: new THREE.Color(0xffc48a), emissiveIntensity: 1, roughness: 0.9 });

  const lib: Record<MaterialKey, THREE.Material> = {
    stone: std({ map: repeat(stone, 2.4), roughness: 0.92 }),
    stoneDark: std({ map: repeat(stone, 1.6), roughness: 0.85, color: 0x6c655d }),
    plaster: std({ map: repeat(plaster, 2), roughness: 0.95 }),
    oak: std({ map: repeat(oak, 3), roughness: 0.55 }),
    deck: std({ map: repeat(deck, 2), roughness: 0.85 }),
    concrete: std({ map: repeat(concrete, 3), roughness: 0.6 }),
    wood: std({ map: repeat(grain, 1), roughness: 0.55 }),
    fabric: std({ map: repeat(weave, 0.5), roughness: 0.97 }),
    leather: std({ color: 0xffffff, roughness: 0.48 }),
    metal: std({ metalness: 0.85, roughness: 0.38 }),
    brass: std({ color: 0xc9a46a, metalness: 1, roughness: 0.32 }),
    ceramic: std({ roughness: 0.28 }),
    paint: std({ roughness: 0.82 }),
    glow,
    leaf: std({ roughness: 0.7, side: THREE.DoubleSide }),
    soot: std({ color: 0x0b0a09, roughness: 1 }),
    paper: std({ color: 0xf2ece0, roughness: 0.9 }),
    screen: new THREE.MeshBasicMaterial({ map: repeat(screenTex, 0.6), vertexColors: true, toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xcfdde0,
      transparent: true,
      opacity: 0.14,
      roughness: 0.04,
      metalness: 0,
      reflectivity: 0.6,
      envMapIntensity: 1.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    blob: new THREE.MeshBasicMaterial({
      map: blob,
      transparent: true,
      depthWrite: false,
      color: 0x000000,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  };

  return {
    get(key: string) {
      const m = lib[key as MaterialKey];
      if (!m) throw new Error(`Unknown material ${key}`);
      return m;
    },
    setLampGlow(level: number) {
      glow.emissiveIntensity = 0.15 + level * 1.6;
    },
    blob,
    dispose() {
      for (const m of Object.values(lib)) m.dispose();
    },
  };
}
