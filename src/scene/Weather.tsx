import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { env } from './env';
import { rng } from '../world/noise';
import { HOUSE_FOOTPRINT } from '../world/layout';
import { TIER_SPECS, type Tier } from './quality';

/**
 * Rain and snow are fully GPU-animated: each particle's position is a
 * function of time, wrapped into a box that follows the camera. Particles
 * inside the house footprint (below the roof) are discarded so it never
 * rains indoors.
 */

const BOX = new THREE.Vector3(44, 22, 44);

const common = /* glsl */ `
uniform float uTime;
uniform vec3 uCam;
uniform vec3 uBox;
uniform float uWind;
uniform vec4 uHouse; // minX, maxX, minZ, maxZ
varying float vHide;
vec3 wrapPos(vec3 p) {
  vec3 base = uCam - uBox * 0.5;
  return base + mod(p - base, uBox);
}
float inside(vec3 w) {
  float r = (w.x > uHouse.x && w.x < uHouse.y && w.z > uHouse.z && w.z < uHouse.w && w.y < 5.3) ? 1.0 : 0.0;
  return r;
}
`;

const rainVertex = /* glsl */ `
${common}
attribute vec3 seed;
attribute float tip;
uniform float uAmount;
varying float vAlpha;
void main() {
  float speed = 9.0 + seed.y * 3.0;
  vec3 p = seed * uBox;
  p.y -= uTime * speed;
  p.x += uTime * uWind * 4.0;
  vec3 w = wrapPos(p);
  // Streak along the velocity direction.
  vec3 vel = normalize(vec3(uWind * 4.0, -speed, 0.0));
  w += vel * tip * (0.35 + seed.z * 0.25);
  vHide = max(inside(w), step(seed.x, 1.0 - uAmount));
  vAlpha = 0.35 + seed.z * 0.3;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const rainFragment = /* glsl */ `
uniform vec3 uColor;
varying float vHide;
varying float vAlpha;
void main() {
  if (vHide > 0.5) discard;
  gl_FragColor = vec4(uColor, vAlpha);
}`;

const snowVertex = /* glsl */ `
${common}
attribute vec3 seed;
uniform float uAmount;
uniform float uPixel;
varying float vAlpha;
void main() {
  float speed = 0.7 + seed.y * 0.6;
  vec3 p = seed * uBox;
  p.y -= uTime * speed;
  p.x += uTime * uWind * 2.5 + sin(uTime * 0.8 + seed.z * 30.0) * 0.6;
  p.z += cos(uTime * 0.6 + seed.x * 30.0) * 0.5;
  vec3 w = wrapPos(p);
  vHide = max(inside(w), step(seed.x, 1.0 - uAmount));
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixel * (0.035 + seed.z * 0.03) / -mv.z;
  vAlpha = 0.85;
}`;

const snowFragment = /* glsl */ `
uniform vec3 uColor;
varying float vHide;
varying float vAlpha;
void main() {
  if (vHide > 0.5) discard;
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  gl_FragColor = vec4(uColor, vAlpha * smoothstep(0.5, 0.1, d));
}`;

function sharedUniforms() {
  const f = HOUSE_FOOTPRINT;
  return {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uBox: { value: BOX.clone() },
    uWind: { value: 0 },
    uAmount: { value: 0 },
    uHouse: { value: new THREE.Vector4(f.minX, f.maxX, f.minZ, f.maxZ) },
    uColor: { value: new THREE.Color(0xb8c4d0) },
  };
}

export function Weather({ tier }: { tier: Tier }) {
  const spec = TIER_SPECS[tier];

  const rain = useMemo(() => {
    const r = rng(5);
    const n = spec.rain;
    const seeds = new Float32Array(n * 2 * 3);
    const tips = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const s = [r(), r(), r()];
      seeds.set(s, i * 6);
      seeds.set(s, i * 6 + 3);
      tips[i * 2] = 0;
      tips[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
    g.setAttribute('tip', new THREE.BufferAttribute(tips, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: rainVertex,
      fragmentShader: rainFragment,
      uniforms: sharedUniforms(),
      transparent: true,
      depthWrite: false,
    });
    const obj = new THREE.LineSegments(g, m);
    obj.frustumCulled = false;
    obj.renderOrder = 3;
    return obj;
  }, [spec.rain]);

  const snow = useMemo(() => {
    const r = rng(9);
    const n = spec.snow;
    const seeds = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) seeds[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
    const m = new THREE.ShaderMaterial({
      vertexShader: snowVertex,
      fragmentShader: snowFragment,
      uniforms: { ...sharedUniforms(), uPixel: { value: 800 } },
      transparent: true,
      depthWrite: false,
    });
    m.uniforms.uColor.value.set(0xf4f6fa);
    const obj = new THREE.Points(g, m);
    obj.frustumCulled = false;
    obj.renderOrder = 3;
    return obj;
  }, [spec.snow]);

  useFrame(({ camera, size, gl }) => {
    const update = (o: THREE.LineSegments | THREE.Points, amount: number) => {
      o.visible = amount > 0.01;
      if (!o.visible) return;
      const u = (o.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = env.time;
      u.uCam.value.copy(camera.position);
      u.uWind.value = env.wind;
      u.uAmount.value = amount;
      const l = env.current;
      if (o === rain) u.uColor.value.setRGB(0.45 + l.hemiSky[0] * 0.4, 0.5 + l.hemiSky[1] * 0.4, 0.55 + l.hemiSky[2] * 0.4);
      if (u.uPixel) u.uPixel.value = size.height * gl.getPixelRatio() * 0.9;
    };
    update(rain, env.rain);
    update(snow, env.snow);
  });

  return (
    <>
      <primitive object={rain} />
      <primitive object={snow} />
    </>
  );
}
