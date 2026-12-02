import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { env } from './env';

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // keep the sky at the far plane
}`;

const fragment = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform vec3 uFog;
uniform float uStars;
uniform float uFogAmount;
uniform float uTime;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  float t = pow(clamp(h, 0.0, 1.0), 0.45);
  vec3 col = mix(uHorizon, uZenith, t);
  // Below the horizon fade into the fog colour (hidden by mountains anyway).
  col = mix(col, uFog, smoothstep(0.02, -0.2, h));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uGlow * (pow(sd, 8.0) * 0.35 + pow(sd, 64.0) * 0.6);
  // Sun / moon disc.
  col += uGlow * smoothstep(0.9993, 0.9997, sd) * 2.5;
  // Stars, twinkling gently.
  if (uStars > 0.001 && h > 0.0) {
    vec3 cell = floor(d * 380.0);
    float s = hash(cell);
    float star = step(0.9965, s) * smoothstep(0.0, 0.25, h);
    float tw = 0.65 + 0.35 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
    col += vec3(0.9, 0.93, 1.0) * star * tw * uStars * 0.9;
  }
  // Fog thickens the horizon haze.
  col = mix(col, uFog, uFogAmount * (1.0 - smoothstep(0.0, 0.6, h)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uFog: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uStars: { value: 0 },
      uFogAmount: { value: 0 },
      uTime: { value: 0 },
    },
  });
}

export function updateSkyMaterial(material: THREE.ShaderMaterial) {
  const l = env.current;
  const u = material.uniforms;
  (u.uZenith.value as THREE.Color).setRGB(...l.skyZenith);
  (u.uHorizon.value as THREE.Color).setRGB(...l.skyHorizon);
  (u.uGlow.value as THREE.Color).setRGB(...l.sunGlow);
  (u.uFog.value as THREE.Color).setRGB(...l.fogColor);
  (u.uSunDir.value as THREE.Vector3).set(...l.sunDir);
  u.uStars.value = l.stars;
  u.uFogAmount.value = Math.min(1, env.fog * 0.9 + env.rain * 0.4 + env.snow * 0.4);
  u.uTime.value = env.time;
}

export function SkyDome() {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(makeSkyMaterial, []);

  useFrame(({ camera }) => {
    updateSkyMaterial(material);
    mesh.current?.position.copy(camera.position);
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[3000, 32, 16]} />
    </mesh>
  );
}
