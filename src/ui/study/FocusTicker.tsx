import { useEffect } from 'react';
import { audio } from '../../audio/engine';
import { stopFocus, useFocus } from '../../study/focus';
import { useSession } from '../../state/session';

/**
 * Ends a focus session wherever you are in the house: a soft chime and a
 * short note. Mounted with the HUD; renders nothing.
 */
export function FocusTicker() {
  const endsAt = useFocus((s) => s.endsAt);
  useEffect(() => {
    if (!endsAt) return;
    const finish = () => {
      stopFocus();
      audio.chime();
      useSession.getState().notify('Focus time is over. Take a breath.');
    };
    const wait = endsAt - Date.now();
    // Ended while the app was closed: clear it without a chime.
    if (wait < -60_000) {
      stopFocus();
      return;
    }
    const id = window.setTimeout(finish, Math.max(0, wait));
    return () => window.clearTimeout(id);
  }, [endsAt]);
  return null;
}
