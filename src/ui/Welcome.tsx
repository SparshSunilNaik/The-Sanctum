import { useEffect, useState } from 'react';
import { useSession } from '../state/session';
import { audio } from '../audio/engine';
import { ROOM_BY_ID } from '../world/layout';
import { restoredRoom } from '../state/location';

/** The threshold: a quiet title card that also unlocks audio on the first tap. */
export function Welcome({ ready }: { ready: boolean }) {
  const entered = useSession((s) => s.entered);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setGone(true), 1300);
    return () => clearTimeout(t);
  }, [leaving]);

  if (gone || (entered && !leaving)) return null;

  const enter = async () => {
    setLeaving(true);
    useSession.getState().set({ entered: true });
    try {
      await audio.start();
    } catch {
      // Audio is optional; the house works in silence.
    }
  };

  const room = restoredRoom();
  return (
    <div className={`welcome ${leaving ? 'leaving' : ''}`} data-testid="welcome">
      <div>
        <h1 className="mark">SANCTUM</h1>
        <p className="tag">{room ? 'Welcome back.' : 'You’re home.'}</p>
        <button className="enter" onClick={enter} disabled={!ready} data-testid="enter">
          {ready ? 'Enter' : 'Opening…'}
        </button>
        <p className="hint">
          {room ? `You were in the ${ROOM_BY_ID[room].name.toLowerCase()}.` : 'Drag to look around · the stick walks · tap to go somewhere'}
        </p>
      </div>
    </div>
  );
}
