import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { env } from './env';
import { player } from '../controls/player';
import { useSession } from '../state/session';
import { usePrefs } from '../state/prefs';
import { listSketches } from '../data/db';
import { blankPaper, blueprint, painting } from '../render/textures';
import { pendulumSim, usePendulum, gravityOf } from '../sim/pendulumStore';
import { stepPendulum } from '../sim/pendulum';
import { INTERACTABLES, type InteractableId } from '../world/interactables';
import { rng } from '../world/noise';

const near = (x: number, z: number, r: number) => Math.hypot(player.pose.x - x, player.pose.z - z) < r;

// Fireplace ------------------------------------------------------------------

const flameVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const flameFragment = /* glsl */ `
uniform float uTime;
uniform float uFire;
uniform float uSeed;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec2 uv = vUv;
  float t = uTime * 1.6 + uSeed * 10.0;
  float n = noise(vec2(uv.x * 4.0 + uSeed * 3.0, uv.y * 3.0 - t * 1.8)) * 0.6 + noise(vec2(uv.x * 9.0, uv.y * 7.0 - t * 3.0)) * 0.4;
  float width = (1.0 - uv.y) * 0.42 * uFire + 0.02;
  float d = abs(uv.x - 0.5 + (n - 0.5) * 0.25 * uv.y);
  float body = smoothstep(width, width * 0.2, d) * smoothstep(1.0, 0.25, uv.y + (n - 0.5) * 0.4);
  body *= smoothstep(0.0, 0.08, uv.y);
  vec3 hot = vec3(1.0, 0.85, 0.55);
  vec3 warm = vec3(1.0, 0.45, 0.12);
  vec3 col = mix(warm, hot, smoothstep(0.3, 0.9, body) * (1.0 - uv.y));
  float a = body * uFire;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col * a * 1.6, a);
}`;

export function Fireplace() {
  const light = useRef<THREE.PointLight>(null);
  const flames = useMemo(
    () =>
      [0, 1, 2].map(
        (i) =>
          new THREE.ShaderMaterial({
            vertexShader: flameVertex,
            fragmentShader: flameFragment,
            uniforms: { uTime: { value: 0 }, uFire: { value: 1 }, uSeed: { value: i * 0.37 } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false,
          }),
      ),
    [],
  );
  const ember = useMemo(() => new THREE.MeshBasicMaterial({ color: 0xff6a2a, toneMapped: false }), []);
  const logMat = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 1 }), []);

  useFrame(() => {
    if (!near(0, -1, 26)) return;
    const f = env.fire;
    for (const m of flames) {
      m.uniforms.uTime.value = env.time;
      m.uniforms.uFire.value = f;
    }
    const flicker = 0.82 + Math.sin(env.time * 13.1) * 0.06 + Math.sin(env.time * 7.3 + 1.2) * 0.08 + Math.sin(env.time * 23.7) * 0.04;
    if (light.current) light.current.intensity = 14 * f * flicker;
    ember.color.setRGB(1, 0.35 + 0.1 * flicker, 0.1).multiplyScalar(0.25 + f * 0.9);
  });

  return (
    <group position={[0, 0.45, -0.5]}>
      <mesh position={[-0.12, 0.07, 0]} rotation={[0, 0.2, Math.PI / 2]} material={logMat}>
        <cylinderGeometry args={[0.07, 0.08, 0.95, 8]} />
      </mesh>
      <mesh position={[0.15, 0.07, 0.06]} rotation={[0, -0.35, Math.PI / 2]} material={logMat}>
        <cylinderGeometry args={[0.065, 0.075, 0.85, 8]} />
      </mesh>
      <mesh position={[0, 0.18, 0.02]} rotation={[0, 0.05, Math.PI / 2]} material={logMat}>
        <cylinderGeometry args={[0.06, 0.07, 0.75, 8]} />
      </mesh>
      <mesh position={[0, 0.02, 0.02]} rotation={[-Math.PI / 2, 0, 0]} material={ember}>
        <planeGeometry args={[0.9, 0.3]} />
      </mesh>
      {flames.map((m, i) => (
        <mesh key={i} position={[(i - 1) * 0.22, 0.38, 0.02]} rotation={[0, (i - 1) * 0.5, 0]} material={m} renderOrder={4}>
          <planeGeometry args={[0.6, 0.72]} />
        </mesh>
      ))}
      <pointLight ref={light} position={[0, 0.45, -0.45]} color={0xff9a4a} intensity={14} distance={14} decay={1.5} />
    </group>
  );
}

// Record player --------------------------------------------------------------

export function Turntable() {
  const platter = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const playing = useSession.getState().musicPlaying;
    if (platter.current && playing) platter.current.rotation.y -= delta * 3.49; // 33⅓ rpm
    if (arm.current) arm.current.rotation.y = THREE.MathUtils.lerp(arm.current.rotation.y, playing ? 0.42 : 0, 0.08);
  });
  return (
    <group position={[-5.55, 0.58, -1.45]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.05, 0]} castShadow>
        <boxGeometry args={[0.46, 0.1, 0.36]} />
        <meshStandardMaterial color={0x3b2a1f} roughness={0.5} />
      </mesh>
      <group ref={platter} position={[-0.05, 0.11, 0]}>
        <mesh>
          <cylinderGeometry args={[0.15, 0.15, 0.02, 32]} />
          <meshStandardMaterial color={0x141414} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.011, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.002, 24]} />
          <meshStandardMaterial color={0xb6452c} roughness={0.7} />
        </mesh>
        <mesh position={[0.08, 0.012, 0]}>
          <boxGeometry args={[0.02, 0.002, 0.004]} />
          <meshStandardMaterial color={0xe6ded0} />
        </mesh>
      </group>
      <group ref={arm} position={[0.17, 0.13, -0.12]}>
        <mesh position={[-0.04, 0, 0.1]} rotation={[0, -0.35, 0]}>
          <boxGeometry args={[0.01, 0.01, 0.23]} />
          <meshStandardMaterial color={0xc0c0c0} metalness={0.9} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

// Sketchbook on the studio desk ---------------------------------------------

export function SketchbookOnDesk() {
  const version = useSession((s) => s.sketchVersion);
  const blank = useMemo(() => blankPaper(512, 362), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: blank, roughness: 0.9 }), [blank]);

  useEffect(() => {
    let cancelled = false;
    listSketches()
      .then((pages) => {
        const latest = [...pages].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (!latest?.thumbnail || cancelled) return;
        new THREE.TextureLoader().load(latest.thumbnail, (t) => {
          if (cancelled) return;
          t.colorSpace = THREE.SRGBColorSpace;
          material.map = t;
          material.needsUpdate = true;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version, material]);

  return (
    <group position={[11, 0.86, -6.6]} rotation={[0.18, 0, 0]}>
      <mesh position={[0, -0.006, 0]} castShadow>
        <boxGeometry args={[0.6, 0.012, 0.42]} />
        <meshStandardMaterial color={0x2c2a28} roughness={0.8} />
      </mesh>
      {/* The latest drawing spans the open spread, like a landscape sketchbook. */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[0.572, 0.404]} />
      </mesh>
      <mesh position={[0, 0.0035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.004, 0.404]} />
        <meshBasicMaterial color={0x8a8070} transparent opacity={0.35} />
      </mesh>
      <mesh position={[0.2, 0.01, 0.17]} rotation={[0, 0.4, Math.PI / 2]}>
        <cylinderGeometry args={[0.004, 0.004, 0.17, 6]} />
        <meshStandardMaterial color={0x2b2b2b} />
      </mesh>
    </group>
  );
}

// Pendulum -------------------------------------------------------------------

export function PendulumRig() {
  const pivot = useRef<THREE.Group>(null);
  const string = useRef<THREE.Mesh>(null);
  const bob = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    const p = usePendulum.getState();
    const active = useSession.getState().interaction === 'pendulum' || near(11, 4.2, 14);
    if (!active) return;
    if (p.running) {
      pendulumSim.state = stepPendulum(
        pendulumSim.state,
        { length: p.length, g: gravityOf(p.body), damping: p.damping },
        Math.min(delta, 0.05),
      );
    }
    // Scale model: 0.25 m → 0.3 m, 2.0 m → 0.82 m on the bench rig.
    const visual = 0.22 + Math.sqrt(p.length) * 0.42;
    if (pivot.current) pivot.current.rotation.z = pendulumSim.state.theta;
    if (string.current) {
      string.current.scale.y = visual;
      string.current.position.y = -visual / 2;
    }
    if (bob.current) bob.current.position.y = -visual;
  });
  return (
    <group ref={pivot} position={[11, 1.81, 4.2]}>
      <mesh ref={string}>
        <cylinderGeometry args={[0.0025, 0.0025, 1, 4]} />
        <meshStandardMaterial color={0xe6ded0} />
      </mesh>
      <mesh ref={bob} castShadow>
        <sphereGeometry args={[0.055, 20, 14]} />
        <meshStandardMaterial color={0xc9a46a} metalness={1} roughness={0.25} />
      </mesh>
    </group>
  );
}

// Artworks -------------------------------------------------------------------

export function Artworks() {
  const art = useMemo(
    () => ({
      living: painting(512, 348, 3, ['#d9c7ad', '#f0e2cc', '#6f6a62', '#3d3a36', 'rgba(180,90,60,0.85)']),
      bedroom: painting(512, 340, 8, ['#c7d0d6', '#eef0ee', '#7d8c92', '#46545a', 'rgba(240,240,235,0.8)']),
      easel: painting(400, 400, 12, ['#e6b98f', '#f6e4cf', '#8a6a68', '#4a3d48', 'rgba(255,220,180,0.9)']),
      blueprint: blueprint(768, 416),
    }),
    [],
  );
  const mat = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  return (
    <>
      <mesh position={[-5.87, 2.25, -1.55]} rotation={[0, Math.PI / 2, 0]} material={mat(art.living)}>
        <planeGeometry args={[1.4, 0.95]} />
      </mesh>
      <mesh position={[-8.8, 1.75, 0.14]} material={mat(art.bedroom)}>
        <planeGeometry args={[1.2, 0.8]} />
      </mesh>
      <mesh position={[-3.0, 1.75, 0.14]} material={mat(art.blueprint)}>
        <planeGeometry args={[2.4, 1.3]} />
      </mesh>
      <group position={[14.2, 0, -3.4]} rotation={[0, -0.6, 0]}>
        <mesh position={[0, 1.17, 0.155]} rotation={[0.08, 0, 0]} material={mat(art.easel)}>
          <planeGeometry args={[0.82, 0.82]} />
        </mesh>
      </group>
    </>
  );
}

// Hotspots -------------------------------------------------------------------

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,215,0.95)');
  g.addColorStop(0.18, 'rgba(255,232,200,0.9)');
  g.addColorStop(0.26, 'rgba(255,225,190,0.25)');
  g.addColorStop(0.5, 'rgba(255,225,190,0.12)');
  g.addColorStop(1, 'rgba(255,225,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,236,210,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 34, 0, Math.PI * 2);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const HOTSPOT_RANGE = 9;

export function Hotspots() {
  const tex = useMemo(ringTexture, []);
  const sprites = useRef<(THREE.Sprite | null)[]>([]);
  const mats = useMemo(
    () =>
      INTERACTABLES.map(
        () => new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }),
      ),
    [tex],
  );
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const lastNearby = useRef<InteractableId | null>(null);

  useFrame(({ camera }) => {
    const session = useSession.getState();
    const show = usePrefs.getState().showHotspots && !session.interaction && !session.seated && player.mode !== 'transition';
    let best: InteractableId | null = null;
    let bestScore = Infinity;
    INTERACTABLES.forEach((it, i) => {
      const s = sprites.current[i];
      if (!s) return;
      const d = Math.hypot(it.at[0] - player.pose.x, it.at[2] - player.pose.z);
      const fade = show ? 1 - Math.min(1, Math.max(0, (d - HOTSPOT_RANGE + 2) / 2)) : 0;
      const pulse = 0.85 + Math.sin(env.time * 2 + i) * 0.15;
      mats[i].opacity += (fade * 0.9 * pulse - mats[i].opacity) * 0.15;
      s.visible = mats[i].opacity > 0.02;
      s.scale.setScalar(0.14 + Math.min(d, 8) * 0.012);
      // Nearby hint: the closest interactable in front of the camera within 4.5 m.
      if (d < 4.5 && session.room === it.room) {
        tmp.set(...it.at).project(camera);
        if (tmp.z < 1 && Math.abs(tmp.x) < 0.8 && Math.abs(tmp.y) < 0.9) {
          const score = d + Math.abs(tmp.x) * 2;
          if (score < bestScore) {
            bestScore = score;
            best = it.id;
          }
        }
      }
    });
    if (session.interaction || session.seated || player.mode === 'transition') best = null;
    if (best !== lastNearby.current) {
      lastNearby.current = best;
      useSession.getState().set({ nearby: best });
    }
  });

  return (
    <>
      {INTERACTABLES.map((it, i) => (
        <sprite
          key={it.id}
          ref={(el) => {
            sprites.current[i] = el;
          }}
          position={it.at}
          material={mats[i]}
          renderOrder={5}
        />
      ))}
    </>
  );
}

/** A soft ring on the floor where a tap-to-walk will end. */
export function DestinationMarker() {
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: 0xffe9cc, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    [],
  );
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const target = player.mode === 'auto' && player.path?.length ? player.path[player.path.length - 1] : null;
    if (target) m.position.set(target.x, 0.02, target.z);
    mat.opacity += ((target ? 0.55 : 0) - mat.opacity) * 0.15;
    m.visible = mat.opacity > 0.02;
    const s = 1 + Math.sin(env.time * 4) * 0.08;
    m.scale.setScalar(s);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={5}>
      <ringGeometry args={[0.16, 0.2, 40]} />
    </mesh>
  );
}

// Dust motes drifting in the light of the living room ------------------------

export function DustMotes() {
  const points = useMemo(() => {
    const r = rng(42);
    const n = 260;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -5.5 + r() * 11;
      pos[i * 3 + 1] = 0.3 + r() * 3.5;
      pos[i * 3 + 2] = -7.6 + r() * 7;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: 0xfff1dc, size: 0.006, transparent: true, opacity: 0.2, depthWrite: false });
    return new THREE.Points(g, m);
  }, []);
  useFrame(() => {
    if (!near(0, -4, 14)) return;
    points.rotation.y = Math.sin(env.time * 0.05) * 0.02;
    points.position.y = Math.sin(env.time * 0.2) * 0.05;
    const l = env.current;
    (points.material as THREE.PointsMaterial).opacity = l.sunIntensity > 1 ? 0.22 : 0.08;
  });
  return <primitive object={points} />;
}
