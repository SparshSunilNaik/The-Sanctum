import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from './Panel';
import { SettingsContent } from './DockPanels';
import { useSession } from '../state/session';
import { usePrefs } from '../state/prefs';
import { audio, MOOD_NAMES } from '../audio/engine';
import {
  deleteBook,
  deleteJournal,
  listBooks,
  listJournal,
  newId,
  saveBook,
  saveJournal,
  type Book,
  type BookStatus,
  type JournalEntry,
} from '../data/db';
import { usePendulum, pendulumSim, releasePendulum, gravityOf } from '../sim/pendulumStore';
import { GRAVITY, smallAnglePeriod, type Body } from '../sim/pendulum';
import { IconFlame, IconPause, IconPlay, IconPlus, IconTrash } from './icons';

import { closeInteraction } from '../controls/navigation';

export function FireplacePanel() {
  const lit = usePrefs((s) => s.fireLit);
  const fireSize = usePrefs((s) => s.fireSize);
  const set = usePrefs((s) => s.set);
  return (
    <Panel title="Fireplace" subtitle={lit ? (fireSize === 'embers' ? 'Embers, glowing quietly.' : fireSize === 'roaring' ? 'A big, roaring fire.' : 'Oak logs, burning low and steady.') : 'The hearth is cold.'} onClose={closeInteraction} testId="fireplace-panel">
      <div className="actions">
        <button className={`pill ${lit ? '' : 'primary'}`} data-testid="fire-toggle" onClick={() => set({ fireLit: !lit, mood: null })}>
          <IconFlame style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 6 }} />
          {lit ? 'Let it die down' : 'Light the fire'}
        </button>
      </div>
      {lit && (
        <div className="section" style={{ marginTop: 14 }}>
          <h3>How it burns</h3>
          <div className="segmented" role="group" aria-label="Fire size">
            {(['embers', 'steady', 'roaring'] as const).map((size) => (
              <button key={size} aria-pressed={fireSize === size} data-testid={`fire-${size}`} onClick={() => set({ fireSize: size, mood: null })}>
                {size === 'embers' ? 'Embers' : size === 'steady' ? 'Steady' : 'Roaring'}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="muted-note" style={{ marginTop: 14 }}>
        The fire warms the room’s light and you will hear it crackle as you come close.
      </p>
    </Panel>
  );
}

export function RecordPanel() {
  const playing = useSession((s) => s.musicPlaying);
  const mood = useSession((s) => s.musicMood);
  const set = useSession((s) => s.set);
  const volume = usePrefs((s) => s.music);
  const setPrefs = usePrefs((s) => s.set);
  const choose = (i: number) => {
    set({ musicMood: i, musicPlaying: true });
    audio.play(i);
  };
  return (
    <Panel title="Record player" subtitle="Slow, generative pieces that never quite repeat." onClose={closeInteraction} testId="record-panel">
      <div className="list">
        {MOOD_NAMES.map((name, i) => (
          <button
            key={name}
            className="item"
            style={{ cursor: 'pointer', textAlign: 'left' }}
            aria-pressed={playing && mood === i}
            onClick={() => (playing && mood === i ? (audio.stop(), set({ musicPlaying: false })) : choose(i))}
          >
            <span className="grow">
              <span className="title">{name}</span>
              <span className="meta" style={{ display: 'block' }}>
                {['Warm and close, for the fire', 'Quiet and clear, for snow', 'Wide and golden, for evening'][i]}
              </span>
            </span>
            {playing && mood === i ? <IconPause width={18} /> : <IconPlay width={18} />}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <label htmlFor="music-vol">Volume</label>
        <input id="music-vol" type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setPrefs({ music: Number(e.target.value) })} />
      </div>
      {playing && (
        <div className="actions">
          <button
            className="pill"
            onClick={() => {
              audio.stop();
              set({ musicPlaying: false });
            }}
          >
            Lift the needle
          </button>
        </div>
      )}
    </Panel>
  );
}

const STATUS_LABEL: Record<BookStatus, string> = { want: 'To read', reading: 'Reading', finished: 'Finished' };
const NEXT_STATUS: Record<BookStatus, BookStatus> = { want: 'reading', reading: 'finished', finished: 'want' };

export function LibraryPanel() {
  const [books, setBooks] = useState<Book[]>([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const reload = useCallback(() => listBooks().then(setBooks).catch(() => undefined), []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const order: BookStatus[] = ['reading', 'want', 'finished'];
  const sorted = useMemo(() => [...books].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)), [books]);
  return (
    <Panel title="Reading list" subtitle="What you are reading, and what is waiting on the shelf." onClose={closeInteraction} testId="library-panel">
      <form
        className="list"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          await saveBook({ id: newId(), title: title.trim(), author: author.trim(), status: 'want', note: '', addedAt: Date.now() });
          setTitle('');
          setAuthor('');
          void reload();
        }}
      >
        <input className="field" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Book title" data-testid="book-title" />
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="field" placeholder="Author" value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="Author" />
          <button className="pill primary" type="submit" disabled={!title.trim()} data-testid="book-add">
            Add
          </button>
        </div>
      </form>
      <div className="list" style={{ marginTop: 12 }} data-testid="book-list">
        {sorted.length === 0 && <p className="muted-note">The shelves are full of someone else’s books. Add one of yours.</p>}
        {sorted.map((b) => (
          <div className="item" key={b.id}>
            <div className="grow">
              <div className="title">{b.title}</div>
              <div className="meta">{b.author || 'Unknown author'}</div>
            </div>
            <button
              className="pill"
              aria-label={`Status: ${STATUS_LABEL[b.status]}. Change`}
              onClick={async () => {
                await saveBook({ ...b, status: NEXT_STATUS[b.status] });
                void reload();
              }}
            >
              {STATUS_LABEL[b.status]}
            </button>
            <button
              className="icon-btn"
              aria-label={`Remove ${b.title}`}
              onClick={async () => {
                await deleteBook(b.id);
                void reload();
              }}
            >
              <IconTrash />
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function ComputerPanel() {
  return (
    <Panel title="Workstation" subtitle="The house’s settings, and a backup of everything you have made here." onClose={closeInteraction} testId="computer-panel">
      <SettingsContent />
    </Panel>
  );
}

export function PendulumPanel() {
  const p = usePendulum();
  const [readout, setReadout] = useState({ measured: null as number | null, angle: 0 });
  useEffect(() => {
    const id = setInterval(() => {
      const s = pendulumSim.state;
      setReadout({ measured: s.measured, angle: (s.theta * 180) / Math.PI });
    }, 150);
    return () => clearInterval(id);
  }, []);
  const g = gravityOf(p.body);
  const predicted = smallAnglePeriod(p.length, g);
  return (
    <Panel
      title="Pendulum lab"
      subtitle="Change the length, the gravity and the release angle. Watch how the period follows."
      onClose={closeInteraction}
      testId="pendulum-panel"
    >
      <div className="section">
        <div className="row">
          <label htmlFor="len">Length · {p.length.toFixed(2)} m</label>
          <input
            id="len"
            type="range"
            min={0.25}
            max={2}
            step={0.05}
            value={p.length}
            onChange={(e) => {
              p.set({ length: Number(e.target.value) });
              releasePendulum();
            }}
          />
        </div>
        <div className="row">
          <label htmlFor="ang">Release · {p.angle}°</label>
          <input
            id="ang"
            type="range"
            min={5}
            max={60}
            step={1}
            value={p.angle}
            onChange={(e) => {
              p.set({ angle: Number(e.target.value) });
              releasePendulum();
            }}
          />
        </div>
        <div className="row">
          <label htmlFor="damp">Air resistance</label>
          <input id="damp" type="range" min={0} max={0.3} step={0.01} value={p.damping} onChange={(e) => p.set({ damping: Number(e.target.value) })} />
        </div>
      </div>
      <div className="section">
        <h3>Gravity</h3>
        <div className="segmented" role="group" aria-label="Gravity">
          {(Object.keys(GRAVITY) as Body[]).map((b) => (
            <button
              key={b}
              aria-pressed={p.body === b}
              onClick={() => {
                p.set({ body: b });
                releasePendulum();
              }}
            >
              {b}
            </button>
          ))}
        </div>
      </div>
      <div className="section">
        <h3>Readings</h3>
        <div className="item">
          <div className="grow">
            <div className="title" data-testid="pendulum-measured">
              Measured period {readout.measured ? `${readout.measured.toFixed(3)} s` : '…'}
            </div>
            <div className="meta">
              Small-angle formula 2π√(L/g) = {predicted.toFixed(3)} s · g = {g} m/s² · angle now {readout.angle.toFixed(1)}°
            </div>
          </div>
        </div>
        <p className="muted-note">
          At large release angles the real period grows longer than the formula predicts — the simulation integrates the full
          nonlinear equation, so you can see the difference.
        </p>
        <div className="actions">
          <button className="pill primary" onClick={releasePendulum}>
            Release again
          </button>
          <button className="pill" onClick={() => p.set({ running: !p.running })}>
            {p.running ? 'Hold' : 'Let go'}
          </button>
        </div>
      </div>
    </Panel>
  );
}

const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function JournalPanel() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [current, setCurrent] = useState<JournalEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    listJournal()
      .then((list) => {
        setEntries(list);
        setCurrent(list[0] ?? null);
      })
      .catch(() => undefined);
  }, []);

  const persist = (entry: JournalEntry) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveJournal(entry);
    }, 400);
  };

  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
    },
    [],
  );

  const update = (patch: Partial<JournalEntry>) => {
    if (!current) return;
    const next = { ...current, ...patch, updatedAt: Date.now() };
    setCurrent(next);
    setEntries((list) => list.map((e) => (e.id === next.id ? next : e)));
    persist(next);
  };

  const create = async () => {
    const now = Date.now();
    const entry: JournalEntry = {
      id: newId(),
      v: 2,
      createdAt: now,
      updatedAt: now,
      title: '',
      pages: [{ id: newId(), text: '', objects: [] }],
      tags: [],
      bookmarked: false,
      paper: 'lined',
      tone: 'cream',
    };
    await saveJournal(entry);
    setEntries((list) => [entry, ...list]);
    setCurrent(entry);
  };

  // Flush a pending save immediately on close.
  const close = () => {
    if (current) {
      clearTimeout(saveTimer.current);
      void saveJournal(current);
    }
    closeInteraction();
  };

  return (
    <Panel title="Journal" subtitle="Private to this device. Nothing here leaves it unless you export a backup." onClose={close} className="center wide" testId="journal-panel">
      <div className="journal">
        <div className="entries">
          <button className="pill primary" onClick={create} data-testid="journal-new" style={{ minHeight: 44 }}>
            <IconPlus style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} /> New entry
          </button>
          {entries.map((e) => (
            <button key={e.id} className="entry-btn" aria-current={current?.id === e.id} onClick={() => setCurrent(e)}>
              <div className="title" style={{ fontSize: 14 }}>
                {e.title || 'Untitled'}
              </div>
              <div className="meta" style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
                {new Date(e.createdAt).toLocaleDateString()}
              </div>
            </button>
          ))}
        </div>
        {current ? (
          <div className="paper">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span className="date" style={{ flex: 1 }}>
                {fmtDate(current.createdAt)}
              </span>
              {confirmDelete ? (
                <span style={{ display: 'flex', gap: 6 }}>
                  <button className="pill" style={{ color: '#2a241c' }} onClick={() => setConfirmDelete(false)}>
                    Keep
                  </button>
                  <button
                    className="pill"
                    style={{ color: '#fff', background: '#8a4a36', borderColor: 'transparent' }}
                    onClick={async () => {
                      await deleteJournal(current.id);
                      const rest = entries.filter((e) => e.id !== current.id);
                      setEntries(rest);
                      setCurrent(rest[0] ?? null);
                      setConfirmDelete(false);
                    }}
                  >
                    Delete entry
                  </button>
                </span>
              ) : (
                <button className="icon-btn" style={{ color: '#5a4c3c' }} aria-label="Delete this entry" onClick={() => setConfirmDelete(true)}>
                  <IconTrash />
                </button>
              )}
            </div>
            <input value={current.title} placeholder="A title, if you like" onChange={(e) => update({ title: e.target.value })} aria-label="Entry title" />
            <textarea
              value={current.pages[0]?.text ?? ''}
              placeholder="What is on your mind?"
              onChange={(e) => update({ pages: [{ ...current.pages[0], text: e.target.value }, ...current.pages.slice(1)] })}
              aria-label="Entry text"
              data-testid="journal-body"
            />
          </div>
        ) : (
          <div className="paper" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <p style={{ fontFamily: 'var(--serif)', fontSize: 22, margin: 0 }}>A blank page, whenever you are ready.</p>
          </div>
        )}
      </div>
    </Panel>
  );
}
