import { lazy, Suspense, useEffect, useState } from 'react';
import { isFullscreenInteraction, useSession, type DockPanel } from '../state/session';
import { usePrefs } from '../state/prefs';
import { ROOM_BY_ID } from '../world/layout';
import { INTERACTABLE_BY_ID } from '../world/interactables';
import { interact, standUp } from '../controls/navigation';
import { Joystick } from './Joystick';
import { AtmospherePanel, RoomsPanel, SettingsPanel, SoundPanel } from './DockPanels';
import { FireplacePanel, LibraryPanel, PendulumPanel, RecordPanel } from './InteractionPanels';
import { IconMute, IconPlan, IconRest, IconSettings, IconSound, IconStand, IconSun } from './icons';
import { perf } from '../scene/perf';
import { MemoryPanel } from './memories/MemoryPanel';
import { FocusTicker } from './study/FocusTicker';

// Heavy editors load only when first opened.
const StudioPanel = lazy(() => import('./studio/StudioPanel'));
const JournalBook = lazy(() => import('./journal/JournalBook'));
const Workspace = lazy(() => import('./study/Workspace'));

function Loading() {
  return (
    <div className="editor-loading" role="status">
      Opening…
    </div>
  );
}

const TIME_LABEL = { morning: 'Morning', afternoon: 'Afternoon', sunset: 'Sunset', night: 'Night' };

function Place() {
  const room = useSession((s) => s.room);
  const time = usePrefs((s) => s.time);
  const follow = usePrefs((s) => s.followClock);
  const weather = usePrefs((s) => s.weather);
  const hidden = useSession((s) => !!s.interaction || !!s.seated);
  if (!room) return null;
  const extras = [weather.rain && 'Rain', weather.snow && 'Snow', weather.fog && 'Fog'].filter(Boolean).join(' · ');
  return (
    <div className="place" style={{ opacity: hidden ? 0 : 1 }} aria-live="polite">
      <h1 data-testid="room-name">{ROOM_BY_ID[room].name}</h1>
      <p>
        {follow ? 'Local time' : TIME_LABEL[time]}
        {extras ? ` · ${extras}` : ''}
      </p>
    </div>
  );
}

function Dock() {
  const dock = useSession((s) => s.dock);
  const muted = usePrefs((s) => s.muted);
  const toggle = (d: DockPanel) => useSession.getState().set({ dock: dock === d ? null : d, interaction: null });
  return (
    <nav className="dock glass" aria-label="House controls" onPointerDown={(e) => e.stopPropagation()}>
      <button aria-label="Rooms" aria-pressed={dock === 'rooms'} onClick={() => toggle('rooms')} data-testid="dock-rooms">
        <IconPlan />
      </button>
      <button aria-label="Atmosphere" aria-pressed={dock === 'atmosphere'} onClick={() => toggle('atmosphere')} data-testid="dock-atmosphere">
        <IconSun />
      </button>
      <button aria-label="Sound" aria-pressed={dock === 'sound'} onClick={() => toggle('sound')} data-testid="dock-sound">
        {muted ? <IconMute /> : <IconSound />}
      </button>
      <button aria-label="Settings" aria-pressed={dock === 'settings'} onClick={() => toggle('settings')} data-testid="dock-settings">
        <IconSettings />
      </button>
      <span className="dock-sep" aria-hidden />
      <button aria-label="Rest" onClick={rest} data-testid="dock-rest">
        <IconRest />
      </button>
    </nav>
  );
}

/** Step into rest mode: every control steps aside until you tap. */
function rest() {
  useSession.getState().set({ dock: null, relaxed: true, relaxNudge: Date.now() });
}

function RestVeil() {
  const nudge = useSession((s) => s.relaxNudge);
  const [, tick] = useState(0);
  const showing = Date.now() - nudge < 4000;
  useEffect(() => {
    if (!showing) return;
    const t = window.setTimeout(() => tick((n) => n + 1), 4100 - (Date.now() - nudge));
    return () => window.clearTimeout(t);
  }, [nudge, showing]);
  return (
    <div className={`rest-return ${showing ? 'show' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <button className="pill" data-testid="rest-return" onClick={() => useSession.getState().set({ relaxed: false })}>
        Return
      </button>
    </div>
  );
}

/** Fade the controls when nothing has been touched for a while. */
function useIdleFade() {
  const enabled = usePrefs((s) => s.idleFade);
  const busy = useSession((s) => !!s.dock || !!s.interaction);
  useEffect(() => {
    const root = document.documentElement;
    if (!enabled || busy) {
      delete root.dataset.idle;
      return;
    }
    let t = 0;
    const wake = () => {
      delete root.dataset.idle;
      window.clearTimeout(t);
      t = window.setTimeout(() => (root.dataset.idle = 'true'), 30_000);
    };
    wake();
    const opts = { passive: true, capture: true } as const;
    window.addEventListener('pointerdown', wake, opts);
    window.addEventListener('keydown', wake, opts);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', wake, opts);
      window.removeEventListener('keydown', wake, opts);
      delete root.dataset.idle;
    };
  }, [enabled, busy]);
}

function NearbyPrompt() {
  const nearby = useSession((s) => s.nearby);
  const dock = useSession((s) => s.dock);
  if (!nearby || dock) return null;
  const item = INTERACTABLE_BY_ID[nearby];
  return (
    <div className="prompt glass" onPointerDown={(e) => e.stopPropagation()}>
      <span className="label">
        <strong>{item.label}</strong>
      </span>
      <button className="pill primary" onClick={() => interact(nearby)} data-testid="nearby-action">
        {item.kind === 'seat' ? 'Sit' : 'Open'}
      </button>
    </div>
  );
}

function SeatHint() {
  const seated = useSession((s) => s.seated);
  if (!seated) return null;
  return (
    <div className="seat-hint glass" onPointerDown={(e) => e.stopPropagation()}>
      Look around, or simply stay a while.
      <button className="pill" onClick={rest} data-testid="seat-rest">
        <IconRest style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
        Rest
      </button>
      <button className="pill" onClick={standUp} data-testid="stand-up">
        <IconStand style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
        Stand
      </button>
    </div>
  );
}

function Toast() {
  const toast = useSession((s) => s.toast);
  if (!toast) return null;
  return (
    <div className="toast glass" role="status">
      {toast}
    </div>
  );
}

function FpsMeter() {
  const show = usePrefs((s) => s.showFps);
  const tier = useSession((s) => s.tier);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!show) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [show]);
  if (!show) return null;
  return (
    <div className="fps glass" data-testid="fps">
      {perf.fps.toFixed(0)} fps · {tier} · dpr {perf.dpr.toFixed(2)}
      <br />
      {perf.calls} draws · {(perf.triangles / 1000).toFixed(0)}k tris
    </div>
  );
}

function InteractionLayer() {
  const interaction = useSession((s) => s.interaction);
  switch (interaction) {
    case 'fireplace':
      return <FireplacePanel />;
    case 'record':
      return <RecordPanel />;
    case 'sketchbook':
      return (
        <Suspense fallback={<Loading />}>
          <StudioPanel />
        </Suspense>
      );
    case 'shelves':
      return <LibraryPanel />;
    case 'computer':
      return (
        <Suspense fallback={<Loading />}>
          <Workspace />
        </Suspense>
      );
    case 'pendulum':
      return <PendulumPanel />;
    case 'memories':
      return <MemoryPanel />;
    case 'journal':
      return (
        <Suspense fallback={<Loading />}>
          <JournalBook />
        </Suspense>
      );
    default:
      return null;
  }
}

function DockLayer() {
  const dock = useSession((s) => s.dock);
  switch (dock) {
    case 'rooms':
      return <RoomsPanel />;
    case 'atmosphere':
      return <AtmospherePanel />;
    case 'sound':
      return <SoundPanel />;
    case 'settings':
      return <SettingsPanel />;
    default:
      return null;
  }
}

export function Hud() {
  const seated = useSession((s) => s.seated);
  const sketching = useSession((s) => isFullscreenInteraction(s.interaction) || s.arranging || !!s.memoryFocus);
  const relaxed = useSession((s) => s.relaxed);
  useIdleFade();
  if (relaxed) {
    return (
      <>
        <RestVeil />
        <Toast />
        <FocusTicker />
      </>
    );
  }
  return (
    <>
      <Place />
      {!sketching && (
        <>
          {!seated && <Joystick />}
          <Dock />
          <NearbyPrompt />
          <SeatHint />
          <DockLayer />
        </>
      )}
      <InteractionLayer />
      <Toast />
      <FocusTicker />
      <FpsMeter />
    </>
  );
}
