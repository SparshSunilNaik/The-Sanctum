import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Atmosphere } from './Atmosphere';
import { SkyDome, makeSkyMaterial, updateSkyMaterial } from './SkyDome';
import { Terrain, Lake, Forest, Clouds, Mist } from './Landscape';
import { House } from './House';
import { Weather } from './Weather';
import { Steam } from './Steam';
import { MemoryWall } from './MemoryWall';
import { Fireplace, Turntable, SketchbookOnDesk, PendulumRig, Artworks, Hotspots, DestinationMarker, DustMotes } from './Interactive';
import { CameraRig, TapHandler } from './CameraRig';
import { useSession } from '../state/session';
import { usePrefs } from '../state/prefs';
import { env } from './env';
import { nextTier, TIER_SPECS, type Tier } from './quality';
import { perf } from './perf';
import { player } from '../controls/player';
import * as nav from '../controls/navigation';

/**
 * Image-based lighting from the current sky, so glass, metal and the lake
 * reflect the actual time of day. Re-baked only when the sky changes.
 */
function SkyEnvironment() {
  const { gl, scene } = useThree();
  const state = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const skyScene = new THREE.Scene();
    const mat = makeSkyMaterial();
    skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat));
    // A dark ground below the horizon keeps reflections grounded.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(48, 24),
      new THREE.MeshBasicMaterial({ color: 0x2a2a24, side: THREE.DoubleSide }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2;
    skyScene.add(ground);
    return { pmrem, skyScene, mat, ground, rt: null as THREE.WebGLRenderTarget | null, last: '', timer: 0 };
  }, [gl]);

  useEffect(
    () => () => {
      state.rt?.dispose();
      state.pmrem.dispose();
    },
    [state],
  );

  useFrame((_, delta) => {
    state.timer -= delta;
    const l = env.current;
    const key = [...l.skyZenith, ...l.skyHorizon, ...l.sunDir, env.fog]
      .map((v) => v.toFixed(2))
      .join(',');
    if (key === state.last || state.timer > 0) return;
    state.timer = 0.5;
    state.last = key;
    updateSkyMaterial(state.mat);
    state.mat.uniforms.uStars.value = 0;
    (state.ground.material as THREE.MeshBasicMaterial).color.setRGB(l.hemiGround[0] * 0.6, l.hemiGround[1] * 0.6, l.hemiGround[2] * 0.6);
    const rt = state.pmrem.fromScene(state.skyScene, 0.02, 0.1, 100);
    state.rt?.dispose();
    state.rt = rt;
    scene.environment = rt.texture;
  });
  return null;
}

/** Measures frame rate and adapts render quality in "auto" mode. */
function QualityManager() {
  const { gl, setDpr } = useThree();
  const tier = useSession((s) => s.tier);
  const quality = usePrefs((s) => s.quality);
  const acc = useRef({ frames: 0, time: 0, cooldown: 3, lockedHigh: false });

  useEffect(() => {
    if (quality !== 'auto') useSession.getState().set({ tier: quality });
  }, [quality]);

  useEffect(() => {
    setDpr(Math.min(window.devicePixelRatio || 1, TIER_SPECS[tier].maxDpr));
  }, [tier, setDpr]);

  useFrame((_, delta) => {
    const a = acc.current;
    a.frames++;
    a.time += delta;
    if (a.time < 1) return;
    const fps = a.frames / a.time;
    perf.fps = fps;
    perf.calls = gl.info.render.calls;
    perf.triangles = gl.info.render.triangles;
    perf.dpr = gl.getPixelRatio();
    a.frames = 0;
    a.time = 0;
    if (document.hidden) return;
    a.cooldown -= 1;
    if (usePrefs.getState().quality !== 'auto' || a.cooldown > 0) return;
    const cur = useSession.getState().tier as Tier;
    let next = nextTier(cur, fps);
    // Once a tier has proven too heavy, do not climb back into it this session.
    if (next === 'high' && a.lockedHigh) next = cur;
    if (next !== cur) {
      if (cur === 'high' && next === 'medium') a.lockedHigh = true;
      a.cooldown = 4;
      useSession.getState().set({ tier: next });
    }
  });
  return null;
}

function DevHandle() {
  const { scene, gl, camera } = useThree();
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __sanctum: unknown }).__sanctum = { scene, gl, camera, env, player, nav, useSession };
  }, [scene, gl, camera]);
  return null;
}

export function Scene() {
  const tier = useSession((s) => s.tier);
  return (
    <>
      <DevHandle />
      <Atmosphere />
      <SkyEnvironment />
      <QualityManager />
      <SkyDome />
      <Terrain tier={tier} />
      <Lake />
      <Forest tier={tier} />
      <Clouds tier={tier} />
      <Mist />
      <House tier={tier} />
      <Fireplace />
      <Turntable />
      <SketchbookOnDesk />
      <PendulumRig />
      <Artworks />
      <Steam />
      <MemoryWall />
      {tier !== 'low' && <DustMotes />}
      <Weather tier={tier} />
      <Hotspots />
      <DestinationMarker />
      <CameraRig />
      <TapHandler />
    </>
  );
}
