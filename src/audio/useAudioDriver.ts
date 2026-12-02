import { useEffect } from 'react';
import { audio } from './engine';
import { usePrefs } from '../state/prefs';
import { player } from '../controls/player';
import { env } from '../scene/env';
import { ROOM_BY_ID, roomAt } from '../world/layout';

/** Feeds the audio engine with the listener position and environment ~8 times a second. */
export function useAudioDriver(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const p = usePrefs.getState();
      const room = roomAt(player.pose.x, player.pose.z);
      const l = env.current;
      audio.update({
        master: p.master,
        ambience: p.ambience,
        music: p.music,
        muted: p.muted,
        indoor: room ? !ROOM_BY_ID[room].outdoor : false,
        wind: env.wind,
        rain: env.rain,
        snow: env.snow,
        fire: env.fire,
        fireDistance: Math.hypot(player.pose.x - 0, player.pose.z + 0.6),
        musicDistance: Math.hypot(player.pose.x + 5.55, player.pose.z + 1.5),
        daylight: Math.max(0, Math.min(1, l.sunDir[1] * 3 + (l.stars < 0.5 ? 0.4 : 0))),
        morning: l.sunDir[0] > 0.5 && l.stars < 0.5,
      });
    }, 125);
    return () => clearInterval(id);
  }, [enabled]);
}
