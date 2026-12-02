import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LAKE_LEVEL, terrainColor, terrainHeight, terrainSlope } from '../world/terrain';
import { rng } from '../world/noise';
import { env } from './env';
import { cloud as cloudTexture, mist as mistTexture } from '../render/textures';
import type { Tier } from './quality';

/**
 * Terrain on a polar grid: rings get exponentially wider with distance so
 * detail is concentrated near the house and the far range stays cheap.
 */
function buildTerrain(rings: number, segments: number): THREE.BufferGeometry {
  const r0 = 6;
  const rMax = 5200;
  const k = Math.pow(rMax / r0, 1 / (rings - 1));
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const col: [number, number, number] = [0, 0, 0];
  positions.push(0, terrainHeight(0, 0), 0);
  terrainColor(0, 0, 0, 0, col);
  colors.push(...col);
  for (let i = 0; i < rings; i++) {
    const r = r0 * Math.pow(k, i);
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      positions.push(x, h, z);
      terrainColor(x, z, h, terrainSlope(x, z, Math.max(2, r * 0.01)), col);
      colors.push(col[0], col[1], col[2]);
    }
  }
  for (let j = 0; j < segments; j++) indices.push(0, 1 + ((j + 1) % segments), 1 + j);
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = 1 + i * segments + j;
      const b = 1 + i * segments + ((j + 1) % segments);
      const c = 1 + (i + 1) * segments + j;
      const d = 1 + (i + 1) * segments + ((j + 1) % segments);
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function Terrain({ tier }: { tier: Tier }) {
  const geometry = useMemo(() => (tier === 'low' ? buildTerrain(110, 180) : buildTerrain(150, 260)), [tier]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }), []);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/** A still mountain lake in the valley floor that mirrors the sky colour. */
export function Lake() {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: 0x3d5566, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 }),
    [],
  );
  return (
    <mesh position={[0, LAKE_LEVEL, -900]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <circleGeometry args={[900, 64]} />
    </mesh>
  );
}

/** Pine geometry: trunk plus stacked cones, vertex coloured. */
function pineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.06, 0.1, 0.5, 5);
  trunk.translate(0, 0.25, 0);
  parts.push(trunk);
  // Seven drooping tiers read as a spruce rather than a stack of cones.
  const tiers: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    tiers.push([0.58 - t * 0.46, 0.3 - t * 0.08, 0.2 + t * 0.78]);
  }
  for (const [r, h, y] of tiers) {
    const c = new THREE.ConeGeometry(r, h, 9, 1, true);
    // Push the skirt down a little so each tier droops.
    const pos = c.attributes.position;
    for (let v = 0; v < pos.count; v++) if (pos.getY(v) < 0) pos.setY(v, pos.getY(v) - r * 0.18);
    c.translate(0, y, 0);
    parts.push(c);
  }
  const colors: number[][] = [[0.16, 0.1, 0.07]];
  for (let i = 0; i < 7; i++) colors.push([0.045 + i * 0.006, 0.085 + i * 0.009, 0.06 + i * 0.004]);
  const geos = parts.map((p, i) => {
    const g = p.toNonIndexed();
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) arr.set(colors[i], v * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    return g;
  });
  const merged = new THREE.BufferGeometry();
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    col.set(g.attributes.color.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

const MAX_TREES = 4200;

/** Instanced pine forest on the slopes, swaying gently with the wind. */
export function Forest({ tier }: { tier: Tier }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uWind: { value: 0.25 } }), []);
  const geometry = useMemo(pineGeometry, []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.4 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uWind = uniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float sway = position.y * position.y * (0.03 + uWind * 0.09);
          float phase = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
          transformed.x += sin(uTime * (0.9 + uWind * 1.6) + phase) * sway;
          transformed.z += cos(uTime * 0.7 + phase * 1.3) * sway * 0.5;`,
        );
    };
    return m;
  }, [uniforms]);

  const matrices = useMemo(() => {
    const r = rng(1234);
    const list: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    let attempts = 0;
    // Near trees framing the house first (bigger, more detailed presence).
    while (list.length < 140 && attempts < 20000) {
      attempts++;
      const a = r() * Math.PI * 2;
      const d = 36 + r() * 110;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (z < -14 && Math.abs(x) < 70) continue; // keep the view open
      const h = terrainHeight(x, z);
      if (terrainSlope(x, z) > 0.9) continue;
      const size = 9 + r() * 12;
      p.set(x, h - 0.3, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
      s.set(size * (0.8 + r() * 0.3), size, size * (0.8 + r() * 0.3));
      list.push(m.compose(p, q, s).clone());
    }
    attempts = 0;
    while (list.length < MAX_TREES && attempts < 200000) {
      attempts++;
      const a = r() * Math.PI * 2;
      const d = 90 + Math.pow(r(), 0.8) * 3200;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h < LAKE_LEVEL + 3) continue;
      if (h > 380 + r() * 120) continue;
      if (terrainSlope(x, z, 6) > 0.85) continue;
      // Clustered: skip sparsely in noise holes.
      if (Math.sin(x * 0.011) * Math.cos(z * 0.013) > 0.45) continue;
      const size = (11 + r() * 14) * (1 + d / 2200);
      p.set(x, h - 0.5, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
      s.set(size * 0.8, size, size * 0.8);
      list.push(m.compose(p, q, s).clone());
    }
    return list;
  }, []);

  const count = tier === 'low' ? Math.min(1600, matrices.length) : tier === 'medium' ? Math.min(3000, matrices.length) : matrices.length;

  useFrame(() => {
    uniforms.uTime.value = env.time;
    uniforms.uWind.value = env.wind;
  });

  return (
    <instancedMesh
      ref={(el) => {
        mesh.current = el;
        if (!el) return;
        for (let i = 0; i < matrices.length && i < MAX_TREES; i++) el.setMatrixAt(i, matrices[i]);
        el.instanceMatrix.needsUpdate = true;
        el.count = count;
        el.computeBoundingSphere();
      }}
      args={[geometry, material, MAX_TREES]}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
    />
  );
}

/** Large soft clouds drifting slowly across the range. */
export function Clouds({ tier }: { tier: Tier }) {
  const group = useRef<THREE.Group>(null);
  const textures = useMemo(() => [1, 2, 3, 4].map((s) => cloudTexture(256, s * 13)), []);
  const clouds = useMemo(() => {
    const r = rng(77);
    const n = tier === 'low' ? 10 : 18;
    return Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.4;
      const d = 1300 + r() * 1500;
      return {
        x: Math.cos(a) * d,
        z: Math.sin(a) * d,
        y: 520 + r() * 520,
        w: 500 + r() * 700,
        speed: 2 + r() * 4,
        tex: textures[i % textures.length],
        mat: new THREE.SpriteMaterial({
          map: textures[i % textures.length],
          transparent: true,
          depthWrite: false,
          fog: false,
          opacity: 0.9,
        }),
      };
    });
  }, [tier, textures]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const l = env.current;
    const overcast = Math.min(1, env.rain * 0.8 + env.snow * 0.6 + env.fog * 0.4);
    g.children.forEach((child, i) => {
      const c = clouds[i];
      c.x += c.speed * delta * (0.5 + env.wind * 2);
      if (c.x > 3200) c.x = -3200;
      child.position.set(c.x, c.y, c.z);
      const mat = (child as THREE.Sprite).material;
      mat.color.setRGB(
        l.cloudLit[0] * 0.75 + l.cloudShade[0] * 0.25,
        l.cloudLit[1] * 0.75 + l.cloudShade[1] * 0.25,
        l.cloudLit[2] * 0.75 + l.cloudShade[2] * 0.25,
      );
      mat.opacity = 0.75 + overcast * 0.25;
    });
  });

  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <sprite key={i} material={c.mat} position={[c.x, c.y, c.z]} scale={[c.w, c.w * 0.4, 1]} />
      ))}
    </group>
  );
}

/** Layers of valley mist that thicken in fog and in the morning. */
export function Mist() {
  const texture = useMemo(() => mistTexture(256), []);
  const layers = useMemo(
    () =>
      [-205, -170, -130, -90].map((y, i) => ({
        y,
        mat: new THREE.MeshBasicMaterial({
          map: texture.clone(),
          transparent: true,
          depthWrite: false,
          opacity: 0,
          fog: true,
          color: 0xffffff,
        }),
        speed: 0.004 + i * 0.002,
      })),
    [texture],
  );
  layers.forEach((l, i) => {
    l.mat.map!.repeat.set(3 + i, 3 + i);
    l.mat.map!.needsUpdate = true;
  });

  useFrame((_, delta) => {
    const l = env.current;
    const morning = l.sunDir[0] > 0.5 && l.sunDir[1] < 0.45 ? 0.35 : 0.12;
    const amount = Math.min(0.85, morning + env.fog * 0.65 + env.rain * 0.25);
    for (const layer of layers) {
      layer.mat.opacity = amount * 0.55;
      layer.mat.color.setRGB(l.fogColor[0] * 1.15, l.fogColor[1] * 1.15, l.fogColor[2] * 1.15);
      layer.mat.map!.offset.x += layer.speed * delta * (1 + env.wind * 3);
    }
  });

  return (
    <group position={[0, 0, -1100]}>
      {layers.map((l, i) => (
        <mesh key={i} position={[0, l.y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={l.mat} renderOrder={1}>
          <planeGeometry args={[3600, 1800]} />
        </mesh>
      ))}
    </group>
  );
}
