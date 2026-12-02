import { useRef, useState } from 'react';
import { input } from '../controls/player';

const RADIUS = 46;

/** Thumb stick for walking. Forward is up; it reports a vector in -1..1. */
export function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (clientX: number, clientY: number) => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let dx = clientX - (r.left + r.width / 2);
    let dy = clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    // A small dead zone, then an eased response for fine control.
    const m = Math.min(1, len / RADIUS);
    const eased = m < 0.12 ? 0 : Math.pow((m - 0.12) / 0.88, 1.3);
    const ang = Math.atan2(dy, dx);
    input.joyX = Math.cos(ang) * eased;
    input.joyY = -Math.sin(ang) * eased;
  };

  const release = () => {
    pointer.current = null;
    input.joyX = 0;
    input.joyY = 0;
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={base}
      className={`joystick ${pointer.current === null ? 'idle' : ''}`}
      role="application"
      aria-label="Walk joystick. Drag to move; use W A S D on a keyboard."
      data-testid="joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) update(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointer.current === e.pointerId) release();
      }}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
