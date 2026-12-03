import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { env } from './env';

/** Cups that are still warm: living table, study desk, library and terrace. */
const CUPS: [number, number, number][] = [
  [0.25, 0.49, -3.45],
  [-0.85, 0.86, 6.92],
  [-12.25, 0.66, -6.85],
  [-2.35, 0.54, -12.2],
];

const VISIBLE_WITHIN = 7;

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Billboard around the vertical axis so the wisp always faces the viewer.
    vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
    gl_Position = projectionMatrix * (centre + vec4(position.xy * scale.xy, 0.0, 0.0));
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uWind;
  uniform vec3 uTint;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float y = vUv.y;
    float t = uTime * 0.35 + uSeed;
    // Two thin ribbons that curl as they rise and drift with the draught.
    float sway = (noise(vec2(y * 2.5 - t, uSeed)) - 0.5) * (0.35 + y * 0.6) + uWind * y * 0.25;
    float x = vUv.x - 0.5 - sway;
    float ribbon = exp(-pow(x / (0.07 + y * 0.12), 2.0));
    float wisps = noise(vec2(vUv.x * 5.0, y * 4.0 - t * 2.2)) * noise(vec2(vUv.x * 9.0 + 3.0, y * 7.0 - t * 3.1));
    float alpha = ribbon * smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.45, 1.0, y)) * (0.35 + wisps * 1.4);
    gl_FragColor = vec4(uTint, alpha * 0.32);
  }
`;

/**
 * Steam curling from warm cups: one billboard per cup, a few dozen shader
 * instructions, drawn only when you are close enough to notice.
 */
export function Steam() {
  const { camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const materials = useMemo(
    () =>
      CUPS.map(
        (_, i) =>
          new THREE.ShaderMaterial({
            vertexShader: vertex,
            fragmentShader: fragment,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uTime: { value: 0 },
              uSeed: { value: i * 4.7 },
              uWind: { value: 0 },
              uTint: { value: new THREE.Color(1, 1, 1) },
            },
          }),
      ),
    [],
  );
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    return g;
  }, []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const l = env.current;
    g.children.forEach((child, i) => {
      const near = camera.position.distanceTo(child.position) < VISIBLE_WITHIN;
      child.visible = near;
      if (!near) return;
      const m = materials[i];
      m.uniforms.uTime.value = env.time;
      // Outdoors the wind pushes it; indoors only a draught.
      m.uniforms.uWind.value = i === 3 ? env.wind : env.wind * 0.15;
      const glow = 0.55 + l.hemiIntensity * 0.4;
      (m.uniforms.uTint.value as THREE.Color).setRGB(glow, glow * 0.98, glow * 0.95);
    });
  });

  return (
    <group ref={group}>
      {CUPS.map((p, i) => (
        <mesh key={i} position={p} scale={[0.14, 0.34, 1]} geometry={geometry} material={materials[i]} renderOrder={3} frustumCulled={false} />
      ))}
    </group>
  );
}
