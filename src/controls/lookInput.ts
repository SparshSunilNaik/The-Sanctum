import { input } from './player';

const TAP_MOVE = 10; // px
const TAP_TIME = 450; // ms

/**
 * Drag anywhere on the scene to look around; a short tap without movement
 * becomes a "sanctum-tap" event on the canvas (walk there / open object).
 * Only one finger steers the view so resting a second hand does nothing odd.
 */
export function attachLookInput(surface: HTMLElement, canvas: () => HTMLCanvasElement | null) {
  let active: { id: number; x: number; y: number; sx: number; sy: number; t: number; moved: boolean } | null = null;

  const down = (e: PointerEvent) => {
    if (active || e.button > 0) return;
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false };
    surface.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!active || e.pointerId !== active.id) return;
    const dx = e.clientX - active.x;
    const dy = e.clientY - active.y;
    active.x = e.clientX;
    active.y = e.clientY;
    if (!active.moved && Math.hypot(e.clientX - active.sx, e.clientY - active.sy) > TAP_MOVE) active.moved = true;
    if (active.moved) {
      // Swipe right to look right, like turning your head; touch is slightly faster.
      const k = e.pointerType === 'mouse' ? 1 : 1.15;
      input.lookDX += dx * k;
      input.lookDY += dy * k;
    }
  };
  const up = (e: PointerEvent) => {
    if (!active || e.pointerId !== active.id) return;
    const wasTap = !active.moved && performance.now() - active.t < TAP_TIME;
    active = null;
    if (wasTap && e.type === 'pointerup') {
      canvas()?.dispatchEvent(new CustomEvent('sanctum-tap', { detail: { clientX: e.clientX, clientY: e.clientY } }));
    }
  };

  const keyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    input.keys.add(e.code);
  };
  const keyUp = (e: KeyboardEvent) => input.keys.delete(e.code);
  const blur = () => input.keys.clear();
  // Block Safari's pinch-zoom gestures on the scene.
  const gesture = (e: Event) => e.preventDefault();

  surface.addEventListener('pointerdown', down);
  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);
  document.addEventListener('gesturestart', gesture);
  return () => {
    surface.removeEventListener('pointerdown', down);
    surface.removeEventListener('pointermove', move);
    surface.removeEventListener('pointerup', up);
    surface.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', blur);
    document.removeEventListener('gesturestart', gesture);
  };
}
