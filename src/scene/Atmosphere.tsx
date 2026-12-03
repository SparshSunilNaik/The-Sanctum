import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FIRE_LEVEL, usePrefs, type LampRoom } from '../state/prefs';
import { useSession } from '../state/session';
import { env, stepLighting, targetLighting, approach, localHours } from './env';
import { lightingForClock } from '../world/lighting';
import { player } from '../controls/player';

/** Interior lamps: one warm point light per room, fixed in number so shaders never recompile. */
export const LAMPS: { pos: [number, number, number]; intensity: number; distance: number; color: number; room: LampRoom | null }[] = [
  { pos: [-1.95, 1.0, -5.4], intensity: 5, distance: 9, color: 0xffc58f, room: 'living' }, // living table lamp
  { pos: [12.4, 1.9, -6.9], intensity: 6, distance: 9, color: 0xffd2a0, room: 'studio' }, // studio
  { pos: [-0.6, 1.4, 6.9], intensity: 5, distance: 8, color: 0xffcf9a, room: 'study' }, // study desk
  { pos: [-11.6, 1.6, -4.4], intensity: 6, distance: 10, color: 0xffc58f, room: 'library' }, // library
  { pos: [11, 2.3, 4.2], intensity: 7, distance: 10, color: 0xffe0b8, room: 'workshop' }, // workshop
  { pos: [-11.5, 1.2, 6.4], intensity: 4.5, distance: 9, color: 0xffbf85, room: 'bedroom' }, // bedroom
  { pos: [-1, 1.2, -11.4], intensity: 3.5, distance: 10, color: 0xffc58f, room: 'terrace' }, // terrace
  { pos: [-5.82, 2.0, 8.75], intensity: 2.6, distance: 7, color: 0xffd2a4, room: null }, // front-door lantern
];

const SHADOW_SIZE = { low: 0, medium: 1024, high: 2048 } as const;

export function Atmosphere() {
  const { gl, scene } = useThree();
  const tier = useSession((s) => s.tier);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const lamps = useRef<(THREE.PointLight | null)[]>([]);
  const fog = useMemo(() => new THREE.FogExp2(0xc88f78, 0.00026), []);
  const target = useMemo(() => new THREE.Object3D(), []);
  const shadowRefresh = useRef(0);

  useEffect(() => {
    scene.fog = fog;
    scene.add(target);
    target.position.set(0, 0, -2);
    return () => {
      scene.fog = null;
      scene.remove(target);
    };
  }, [scene, fog, target]);

  useEffect(() => {
    gl.shadowMap.enabled = tier !== 'low';
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const s = sun.current;
    if (s) {
      s.castShadow = tier !== 'low';
      const size = SHADOW_SIZE[tier] || 512;
      if (s.shadow.mapSize.width !== size) {
        s.shadow.mapSize.set(size, size);
        s.shadow.map?.dispose();
        s.shadow.map = null as unknown as THREE.WebGLRenderTarget;
      }
    }
    shadowRefresh.current = 3;
    // Materials must be recompiled when shadows are toggled.
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && 'needsUpdate' in m) m.needsUpdate = true;
    });
  }, [tier, gl, scene]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    env.time += dt;
    const prefs = usePrefs.getState();
    const time = prefs.followClock ? lightingForClock(localHours()) : prefs.time;
    const sunMoved = stepLighting(targetLighting(time, prefs.weather), dt);
    const w = prefs.weather;
    env.rain = approach(env.rain, w.rain ? 1 : 0, 0.8, dt);
    env.snow = approach(env.snow, w.snow ? 1 : 0, 0.8, dt);
    env.wind = approach(env.wind, w.wind, 1.0, dt);
    env.fog = approach(env.fog, w.fog ? 1 : 0, 0.6, dt);
    env.fire = approach(env.fire, prefs.fireLit ? FIRE_LEVEL[prefs.fireSize] : 0, 1.2, dt);

    const l = env.current;
    gl.toneMappingExposure = l.exposure;
    fog.color.setRGB(...l.fogColor);
    fog.density = l.fogDensity;

    const s = sun.current;
    if (s) {
      s.color.setRGB(...l.sunColor);
      s.intensity = l.sunIntensity * Math.max(0, Math.min(1, l.sunDir[1] * 6));
      s.position.set(l.sunDir[0] * 60, l.sunDir[1] * 60, l.sunDir[2] * 60 - 2);
      s.target = target;
      if (sunMoved) shadowRefresh.current = 2;
    }
    if (shadowRefresh.current > 0) {
      gl.shadowMap.needsUpdate = true;
      shadowRefresh.current--;
    }
    const h = hemi.current;
    if (h) {
      h.color.setRGB(...l.hemiSky);
      h.groundColor.setRGB(...l.hemiGround);
      h.intensity = l.hemiIntensity;
    }
    scene.environmentIntensity = l.envIntensity;

    const level = l.lamps;
    const px = player.pose.x;
    const pz = player.pose.z;
    for (const r of Object.keys(prefs.lamps) as LampRoom[]) {
      env.lampRooms[r] = approach(env.lampRooms[r] ?? 1, prefs.lamps[r] ? 1 : 0, 3.2, dt);
    }
    lamps.current.forEach((lamp, i) => {
      if (!lamp) return;
      const def = LAMPS[i];
      // Lights far from the viewer are dimmed to zero (never removed, so no shader recompiles).
      const d = Math.hypot(def.pos[0] - px, def.pos[2] - pz);
      const near = 1 - Math.min(1, Math.max(0, (d - 18) / 6));
      const on = def.room ? env.lampRooms[def.room] ?? 1 : 1;
      lamp.intensity = def.intensity * (0.12 + level * 0.88) * near * on;
    });
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={[0xc4dcf4, 0x61584a, 0.5]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={1}
        shadow-camera-far={140}
      />
      {LAMPS.map((l, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            lamps.current[i] = el;
          }}
          position={l.pos}
          color={l.color}
          intensity={l.intensity}
          distance={l.distance}
          decay={1.6}
        />
      ))}
    </>
  );
}
