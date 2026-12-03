import { useEffect, useRef, useState } from 'react';
import { signOut } from '../auth/store';
import { applyMood, clearMood, MOODS } from '../state/moods';
import { LAMP_ROOMS, type LampRoom } from '../state/prefs';
import { saveLocation } from '../state/location';
import { Panel } from './Panel';
import { ROOMS } from '../world/layout';
import { goToRoom, interact } from '../controls/navigation';
import { INTERACTABLES } from '../world/interactables';
import { player } from '../controls/player';
import { useSession } from '../state/session';
import { usePrefs, type QualitySetting, type MotionSetting } from '../state/prefs';
import type { TimeOfDay } from '../world/lighting';
import { downloadBackup, parseBackup, restoreBackup, BackupError } from '../data/backup';
import {
  IconFog,
  IconMoon,
  IconRain,
  IconSnow,
  IconSun,
  IconSunrise,
  IconSunset,
  IconWind,
  IconDownload,
} from './icons';

const close = () => useSession.getState().set({ dock: null });

export function RoomsPanel() {
  const here = useSession((s) => s.room);
  const [you, setYou] = useState({ x: player.pose.x, z: player.pose.z, yaw: player.pose.yaw });
  useEffect(() => {
    const id = setInterval(() => setYou({ x: player.pose.x, z: player.pose.z, yaw: player.pose.yaw }), 200);
    return () => clearInterval(id);
  }, []);
  return (
    <Panel title="Rooms" subtitle="Choose a room and the house will take you there." onClose={close} className="center wide" testId="rooms-panel">
      <svg className="plan" viewBox="-16.6 -15.6 33.2 24.4" role="list" aria-label="Floor plan">
        {ROOMS.map((r) => {
          const b = r.bounds;
          const cx = (b.minX + b.maxX) / 2;
          const cz = (b.minZ + b.maxZ) / 2;
          return (
            <g
              key={r.id}
              role="listitem"
              className={`room ${r.id === here ? 'here' : ''} ${r.outdoor ? 'terrace' : ''}`}
              tabIndex={0}
              aria-label={`${r.name}. ${r.line}`}
              data-testid={`room-${r.id}`}
              onClick={() => goToRoom(r.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  goToRoom(r.id);
                }
              }}
            >
              <rect x={b.minX + 0.12} y={b.minZ + 0.12} width={b.maxX - b.minX - 0.24} height={b.maxZ - b.minZ - 0.24} rx={0.3} />
              <text x={cx} y={cz - 0.1}>
                {r.name}
              </text>
              <text className="line" x={cx} y={cz + 0.9}>
                {r.line}
              </text>
            </g>
          );
        })}
        <g transform={`translate(${you.x} ${you.z}) rotate(${(-you.yaw * 180) / Math.PI})`} pointerEvents="none">
          <path className="you" d="M0 -0.7 L0.42 0.35 L0 0.12 L-0.42 0.35 Z" />
        </g>
      </svg>
      {here && (
        <div className="section">
          <h3>In the {ROOMS.find((r) => r.id === here)?.name.toLowerCase()}</h3>
          <div className="actions" style={{ marginTop: 0 }}>
            {INTERACTABLES.filter((i) => i.room === here).map((i) => (
              <button key={i.id} className="pill" data-testid={`object-${i.id}`} onClick={() => interact(i.id)}>
                {i.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

const TIME_OPTIONS: { id: TimeOfDay; label: string; Icon: typeof IconSun }[] = [
  { id: 'morning', label: 'Morning', Icon: IconSunrise },
  { id: 'afternoon', label: 'Afternoon', Icon: IconSun },
  { id: 'sunset', label: 'Sunset', Icon: IconSunset },
  { id: 'night', label: 'Night', Icon: IconMoon },
];

const ROOM_SHORT: Record<LampRoom, string> = {
  living: 'Living',
  studio: 'Studio',
  study: 'Study',
  library: 'Library',
  workshop: 'Workshop',
  bedroom: 'Bedroom',
  terrace: 'Terrace',
};

export function AtmospherePanel() {
  const time = usePrefs((s) => s.time);
  const followClock = usePrefs((s) => s.followClock);
  const weather = usePrefs((s) => s.weather);
  const lamps = usePrefs((s) => s.lamps);
  const mood = usePrefs((s) => s.mood);
  const here = useSession((s) => s.room);
  const set = (patch: Parameters<ReturnType<typeof usePrefs.getState>['set']>[0]) => {
    clearMood();
    usePrefs.getState().set(patch);
  };
  const setWeather = (patch: Parameters<ReturnType<typeof usePrefs.getState>['setWeather']>[0]) => {
    clearMood();
    usePrefs.getState().setWeather(patch);
  };
  const setLamp = (room: LampRoom, on: boolean) => set({ lamps: { ...usePrefs.getState().lamps, [room]: on } });
  const allOn = LAMP_ROOMS.every((r) => lamps[r]);
  return (
    <Panel title="Atmosphere" subtitle="Light, weather and mood around the house." onClose={close} testId="atmosphere-panel" className="roomy">
      <div className="section">
        <h3>Moods</h3>
        <div className="moods" role="group" aria-label="Comfort moods">
          {MOODS.map((m) => (
            <button key={m.id} className={`mood mood-${m.id}`} aria-pressed={mood === m.id} data-testid={`mood-${m.id}`} onClick={() => applyMood(m.id)}>
              <strong>{m.name}</strong>
              <span>{m.line}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="section">
        <h3>Time of day</h3>
        <div className="segmented" role="group" aria-label="Time of day">
          {TIME_OPTIONS.map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-pressed={!followClock && time === id}
              data-testid={`time-${id}`}
              onClick={() => set({ time: id, followClock: false })}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <div className="row">
          <label htmlFor="follow-clock">
            Follow my clock
            <span className="hint">The light drifts with the hours.</span>
          </label>
          <button
            id="follow-clock"
            className="pill"
            aria-pressed={followClock}
            data-testid="follow-clock"
            onClick={() => set({ followClock: !followClock })}
          >
            {followClock ? 'On' : 'Off'}
          </button>
        </div>
      </div>
      <div className="section">
        <h3>Weather</h3>
        <div className="toggles">
          <button className="toggle" aria-pressed={weather.rain} data-testid="weather-rain" onClick={() => setWeather({ rain: !weather.rain })}>
            <IconRain /> Rain
          </button>
          <button className="toggle" aria-pressed={weather.snow} data-testid="weather-snow" onClick={() => setWeather({ snow: !weather.snow })}>
            <IconSnow /> Snow
          </button>
          <button className="toggle" aria-pressed={weather.fog} data-testid="weather-fog" onClick={() => setWeather({ fog: !weather.fog })}>
            <IconFog /> Mountain fog
          </button>
          <button
            className="toggle"
            aria-pressed={weather.wind > 0.5}
            data-testid="weather-wind"
            onClick={() => setWeather({ wind: weather.wind > 0.5 ? 0.25 : 0.85 })}
          >
            <IconWind /> Strong wind
          </button>
        </div>
        <div className="row">
          <label htmlFor="wind">Wind</label>
          <input
            id="wind"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={weather.wind}
            onChange={(e) => setWeather({ wind: Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="section">
        <h3>Lamps</h3>
        <div className="toggles lamps">
          {LAMP_ROOMS.map((r) => (
            <button
              key={r}
              className={`toggle ${r === here ? 'here' : ''}`}
              aria-pressed={lamps[r]}
              data-testid={`lamp-${r}`}
              onClick={() => setLamp(r, !lamps[r])}
            >
              {ROOM_SHORT[r]}
            </button>
          ))}
        </div>
        <div className="row">
          <label>Tap a lamp in the house to switch it, too.</label>
          <button
            className="pill"
            data-testid="lamps-all"
            onClick={() => set({ lamps: Object.fromEntries(LAMP_ROOMS.map((r) => [r, !allOn])) as Record<LampRoom, boolean> })}
          >
            {allOn ? 'All off' : 'All on'}
          </button>
        </div>
      </div>
    </Panel>
  );
}

function Slider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="row">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function SoundPanel() {
  const p = usePrefs();
  return (
    <Panel title="Sound" subtitle="Everything you hear is synthesised live." onClose={close} testId="sound-panel">
      <div className="section">
        <Slider id="vol-master" label="Master" value={p.master} onChange={(v) => p.set({ master: v })} />
        <Slider id="vol-amb" label="Surroundings" value={p.ambience} onChange={(v) => p.set({ ambience: v })} />
        <Slider id="vol-music" label="Music" value={p.music} onChange={(v) => p.set({ music: v })} />
        <div className="row">
          <label htmlFor="mute">Mute all</label>
          <button id="mute" className="pill" aria-pressed={p.muted} onClick={() => p.set({ muted: !p.muted })}>
            {p.muted ? 'Muted' : 'Sound on'}
          </button>
        </div>
      </div>
    </Panel>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Settings and data: used by the dock and by the study workstation. */
export function SettingsContent() {
  const p = usePrefs();
  const tier = useSession((s) => s.tier);
  const notify = useSession((s) => s.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const [storage, setStorage] = useState<{ used?: number; quota?: number; persisted?: boolean }>({});
  const [confirmImport, setConfirmImport] = useState<File | null>(null);

  useEffect(() => {
    const s = navigator.storage;
    if (!s) return;
    Promise.all([s.estimate?.(), s.persisted?.()])
      .then(([est, persisted]) => setStorage({ used: est?.usage, quota: est?.quota, persisted }))
      .catch(() => undefined);
  }, []);

  const mb = (n?: number) => (n === undefined ? '—' : `${(n / 1024 / 1024).toFixed(1)} MB`);

  return (
    <>
      <div className="section">
        <h3>Rendering</h3>
        <Segmented<QualitySetting>
          label="Quality"
          value={p.quality}
          onChange={(quality) => p.set({ quality })}
          options={[
            { id: 'auto', label: 'Auto' },
            { id: 'low', label: 'Low' },
            { id: 'medium', label: 'Medium' },
            { id: 'high', label: 'High' },
          ]}
        />
        <p className="muted-note">Now rendering at {tier}. Auto adjusts to keep motion smooth.</p>
        <div className="row">
          <label htmlFor="fps">Show frame rate</label>
          <button id="fps" className="pill" aria-pressed={p.showFps} data-testid="toggle-fps" onClick={() => p.set({ showFps: !p.showFps })}>
            {p.showFps ? 'On' : 'Off'}
          </button>
        </div>
      </div>
      <div className="section">
        <h3>Comfort</h3>
        <Segmented<MotionSetting>
          label="Motion"
          value={p.motion}
          onChange={(motion) => p.set({ motion })}
          options={[
            { id: 'system', label: 'System' },
            { id: 'reduce', label: 'Reduced' },
            { id: 'full', label: 'Full' },
          ]}
        />
        <div className="row">
          <label htmlFor="look">Look speed</label>
          <input id="look" type="range" min={0.4} max={2} step={0.05} value={p.lookSpeed} onChange={(e) => p.set({ lookSpeed: Number(e.target.value) })} />
        </div>
        <div className="row">
          <label htmlFor="hotspots">Object hints</label>
          <button id="hotspots" className="pill" aria-pressed={p.showHotspots} onClick={() => p.set({ showHotspots: !p.showHotspots })}>
            {p.showHotspots ? 'Shown' : 'Hidden'}
          </button>
        </div>
        <div className="row">
          <label htmlFor="idle">Fade controls when still</label>
          <button id="idle" className="pill" aria-pressed={p.idleFade} data-testid="toggle-idle" onClick={() => p.set({ idleFade: !p.idleFade })}>
            {p.idleFade ? 'On' : 'Off'}
          </button>
        </div>
      </div>
      <div className="section">
        <h3>Your data</h3>
        <p className="muted-note">
          Sketches, journal entries and your reading list stay on this device only. Browsers can clear storage, so keep a
          backup. Using {mb(storage.used)}
          {storage.persisted ? ' · storage is protected' : ''}.
        </p>
        <div className="actions">
          <button
            className="pill primary"
            data-testid="export-backup"
            onClick={async () => {
              try {
                await downloadBackup();
                notify('Backup saved.');
              } catch {
                notify('Could not create a backup.');
              }
            }}
          >
            <IconDownload style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 6 }} />
            Export backup
          </button>
          <button className="pill" onClick={() => fileRef.current?.click()}>
            Restore…
          </button>
          {!storage.persisted && navigator.storage?.persist && (
            <button
              className="pill"
              onClick={async () => {
                const ok = await navigator.storage.persist();
                setStorage((s) => ({ ...s, persisted: ok }));
                notify(ok ? 'Storage protected from automatic clearing.' : 'The browser declined; keep backups.');
              }}
            >
              Protect storage
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="import-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setConfirmImport(f);
            e.target.value = '';
          }}
        />
        {confirmImport && (
          <div className="item" style={{ marginTop: 10 }} role="alertdialog" aria-label="Confirm restore">
            <div className="grow">
              <div className="title">Replace everything with “{confirmImport.name}”?</div>
              <div className="meta">Current sketches, journal and books will be overwritten.</div>
            </div>
            <button className="pill" onClick={() => setConfirmImport(null)}>
              Cancel
            </button>
            <button
              className="pill primary"
              onClick={async () => {
                const f = confirmImport;
                setConfirmImport(null);
                try {
                  const backup = parseBackup(JSON.parse(await f.text()));
                  await restoreBackup(backup);
                  notify('Restored. Reloading…');
                  setTimeout(() => location.reload(), 900);
                } catch (err) {
                  notify(err instanceof BackupError ? err.message : 'That file could not be read.');
                }
              }}
            >
              Restore
            </button>
          </div>
        )}
      </div>
      <div className="section signout">
        <button
          className="link-button"
          data-testid="sign-out"
          onClick={() => {
            saveLocation();
            signOut();
            window.location.reload();
          }}
        >
          Lock the door and sign out of this device
        </button>
      </div>
    </>
  );
}

export function SettingsPanel() {
  return (
    <Panel title="Settings" subtitle="Comfort, quality and your data." onClose={close} testId="settings-panel">
      <SettingsContent />
    </Panel>
  );
}
