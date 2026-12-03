import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Scene } from './scene/Scene';
import { Hud } from './ui/Hud';
import { Entrance } from './ui/Entrance';
import { isFullscreenInteraction, useSession } from './state/session';
import { usePrefs } from './state/prefs';
import { attachLookInput } from './controls/lookInput';
import { useAudioDriver } from './audio/useAudioDriver';
import { initialTier } from './scene/quality';
import { prefersReducedMotion } from './state/motion';
import { onSaveFailure } from './data/saveState';
import { checkSpace } from './data/storage';

export default function App() {
  const entered = useSession((s) => s.entered);
  const motion = usePrefs((s) => s.motion);
  // Full-screen editors cover the house: stop drawing it behind them so the
  // GPU and main thread belong to the pen.
  const paused = useSession((s) => isFullscreenInteraction(s.interaction) || s.arranging);
  const surface = useRef<HTMLDivElement>(null);
  const canvasEl = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  useAudioDriver(entered);

  useEffect(() => {
    const q = usePrefs.getState().quality;
    useSession.getState().set({ tier: q === 'auto' ? initialTier() : q });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.motion = prefersReducedMotion() ? 'reduce' : 'full';
  }, [motion]);

  // Storage problems surface as a quiet note, never a modal.
  useEffect(() => {
    onSaveFailure((msg) => useSession.getState().notify(msg));
    if (!entered) return;
    const check = () => checkSpace().then((msg) => msg && useSession.getState().notify(msg)).catch(() => undefined);
    void check();
    const t = window.setInterval(check, 10 * 60_000);
    return () => window.clearInterval(t);
  }, [entered]);

  useEffect(() => {
    if (!surface.current) return;
    return attachLookInput(surface.current, () => canvasEl.current);
  }, []);

  return (
    <>
      <div ref={surface} className="stage" aria-hidden={!entered}>
        <Canvas
          shadows
          dpr={1}
          frameloop={paused ? 'never' : 'always'}
          camera={{ fov: 62, near: 0.08, far: 7000, position: [4.7, 1.62, -0.9] }}
          gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.outputColorSpace = THREE.SRGBColorSpace;
            canvasEl.current = gl.domElement;
            gl.domElement.setAttribute('aria-label', 'Sanctum, a mountain home rendered in 3D');
            setReady(true);
          }}
        >
          <Suspense fallback={null}>
            <Scene />
          </Suspense>
        </Canvas>
      </div>
      <div className="vignette" />
      {entered && <Hud />}
      <div className="fade" />
      <Entrance ready={ready} />
    </>
  );
}
