import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CanvasEngine, EngineUiState, ToolId } from '../../canvas/engine';
import type { CanvasObject } from '../../canvas/model';
import type { MemoryItem, MemoryKind } from '../../data/types';
import { importImage, ImageImportError, relatedAssets } from '../../canvas/assets';
import { deleteAssets } from '../../data/db';
import { useSession } from '../../state/session';
import { clampToWall, FRAME_COLOR, FRAMES, KIND_INFO, NOTE_TINTS, useMemories, WALL } from '../../memories/store';
import { cardImage, itemAspect, renderCard } from '../../memories/card';
import { InkSurface } from '../studio/InkSurface';
import { InkToolbar, useEngineSettings } from '../studio/InkToolbar';
import { ADDABLE, addMemory } from './MemoryPanel';
import { IconClose, IconImage, IconPencil, IconTrash, IconUp } from '../icons';

const FRAMED: MemoryKind[] = ['photo', 'quote', 'milestone'];
const INKABLE: MemoryKind[] = ['note', 'letter', 'polaroid'];
const PAPER_OF: Partial<Record<MemoryKind, string>> = { polaroid: '#f7f4ee', letter: '#f5efe3' };

type Gesture =
  | { kind: 'drag'; id: string; pointer: number; sx: number; sy: number; ox: number; oy: number }
  | { kind: 'pinch'; id: string; a: number; b: number; d0: number; a0: number; w0: number; r0: number }
  | { kind: 'handle'; id: string; pointer: number; cx: number; cy: number; d0: number; a0: number; w0: number; r0: number };

/** Arrange the wall: drag, pinch to size and turn, and edit each piece. */
export default function MemoryArrange() {
  const items = useMemories((s) => s.items);
  const notify = useSession((s) => s.notify);
  const set = useSession((s) => s.set);
  const [selected, setSelected] = useState<string | null>(useSession.getState().memoryFocus);
  const [drafts, setDrafts] = useState<Record<string, MemoryItem>>({});
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [inking, setInking] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const wallEl = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const replacing = useRef<HTMLInputElement>(null);
  const adder = useRef<HTMLInputElement>(null);
  const pendingKind = useRef<MemoryKind>('photo');

  const shown = items.map((m) => drafts[m.id] ?? m);
  const sel = shown.find((m) => m.id === selected) ?? null;
  const k = box.w / WALL.width; // px per metre

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = (w * WALL.height) / WALL.width;
      if (h > r.height) {
        h = r.height;
        w = (h * WALL.width) / WALL.height;
      }
      setBox({ w: Math.floor(w), h: Math.floor(h) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') done();
      if ((e.key === 'Backspace' || e.key === 'Delete') && sel) void remove(sel);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const done = () => set({ arranging: false, memoryFocus: null });

  /** A piece as it would be after a change, kept on the wall. */
  const placed = (m: MemoryItem): MemoryItem => ({ ...m, ...clampToWall(m, itemAspect(m, cardImage(m))) });

  /** Change a piece on screen only (during a gesture). */
  const draft = (m: MemoryItem) => setDrafts((d) => ({ ...d, [m.id]: placed(m) }));

  /** Save a piece; its draft is dropped once nothing newer replaced it. */
  const persist = async (next: MemoryItem) => {
    setDrafts((d) => ({ ...d, [next.id]: next }));
    await useMemories.getState().save(next);
    setDrafts((d) => {
      if (d[next.id] !== next) return d;
      const { [next.id]: _, ...rest } = d;
      return rest;
    });
  };

  const commit = async (id: string) => {
    const m = drafts[id];
    if (m) await persist(m);
  };

  const edit = (patch: Partial<MemoryItem>) => {
    if (sel) void persist(placed({ ...sel, ...patch }));
  };

  const remove = async (m: MemoryItem) => {
    setSelected(null);
    await useMemories.getState().remove(m);
  };

  const toFront = (front: boolean) => {
    if (!sel) return;
    const zs = items.map((m) => m.z);
    edit({ z: front ? Math.max(...zs) + 1 : Math.min(...zs) - 1 });
  };

  // Pointer handling -------------------------------------------------------------

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wallEl.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPieceDown = (e: React.PointerEvent, m: MemoryItem) => {
    e.stopPropagation();
    e.preventDefault();
    wallEl.current?.setPointerCapture?.(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    setSelected(m.id);
    const g = gesture.current;
    if (g?.kind === 'drag' && g.id === m.id && pointers.current.size === 2) {
      startPinch(m);
      return;
    }
    gesture.current = { kind: 'drag', id: m.id, pointer: e.pointerId, sx: p.x, sy: p.y, ox: m.x, oy: m.y };
  };

  const startPinch = (m: MemoryItem) => {
    const [[a, pa], [b, pb]] = [...pointers.current.entries()];
    gesture.current = { kind: 'pinch', id: m.id, a, b, d0: Math.hypot(pb.x - pa.x, pb.y - pa.y), a0: Math.atan2(pb.y - pa.y, pb.x - pa.x), w0: m.w, r0: m.rotation };
  };

  const onHandleDown = (e: React.PointerEvent, m: MemoryItem) => {
    e.stopPropagation();
    e.preventDefault();
    wallEl.current?.setPointerCapture?.(e.pointerId);
    const p = local(e);
    const cx = (m.x + WALL.width / 2) * k;
    const cy = (WALL.height / 2 - m.y) * k;
    gesture.current = { kind: 'handle', id: m.id, pointer: e.pointerId, cx, cy, d0: Math.hypot(p.x - cx, p.y - cy), a0: Math.atan2(p.y - cy, p.x - cx), w0: m.w, r0: m.rotation };
  };

  const onWallDown = (e: React.PointerEvent) => {
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    // A second finger anywhere turns a drag into a pinch on that piece.
    if (g?.kind === 'drag' && pointers.current.size === 2) {
      const m = shown.find((x) => x.id === g.id);
      if (m) startPinch(m);
      return;
    }
    if (!g) setSelected(null);
  };

  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) && gesture.current?.kind !== 'handle') return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g || !k) return;
    const m = shown.find((x) => x.id === g.id);
    if (!m) return;
    if (g.kind === 'drag' && g.pointer === e.pointerId) {
      draft({ ...m, x: g.ox + (p.x - g.sx) / k, y: g.oy - (p.y - g.sy) / k });
    } else if (g.kind === 'pinch') {
      const pa = pointers.current.get(g.a);
      const pb = pointers.current.get(g.b);
      if (!pa || !pb) return;
      const d = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const a = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      draft({ ...m, w: clampW(g.w0 * (d / Math.max(1, g.d0))), rotation: snapAngle(g.r0 + a - g.a0) });
    } else if (g.kind === 'handle' && g.pointer === e.pointerId) {
      const d = Math.hypot(p.x - g.cx, p.y - g.cy);
      const a = Math.atan2(p.y - g.cy, p.x - g.cx);
      draft({ ...m, w: clampW(g.w0 * (d / Math.max(1, g.d0))), rotation: snapAngle(g.r0 + a - g.a0) });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch' && pointers.current.size > 0) return;
    if ((g.kind === 'drag' || g.kind === 'handle') && g.pointer !== e.pointerId) return;
    gesture.current = null;
    pointers.current.clear();
    void commit(g.id);
  };

  const replacePicture = async (f: File) => {
    if (!sel) return;
    try {
      const img = await importImage(f);
      const old = [sel.asset, sel.original].filter((x): x is string => !!x);
      edit({ asset: img.display.id, original: img.original.id });
      // The old picture belonged to this piece alone.
      await deleteAssets(await relatedAssets(old));
    } catch (err) {
      notify(err instanceof ImageImportError ? err.message : 'That picture could not be used.');
    }
  };

  const ordered = [...shown].sort((a, b) => a.z - b.z);

  return (
    <div className="mem-arrange" role="dialog" aria-label="Arrange the memory wall" data-testid="memory-arrange-view" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mem-top glass">
        <strong>Arrange the wall</strong>
        <span className="hint">Drag to move. Pinch, or use the round handle, to size and turn.</span>
        <div className="mem-top-add">
          <button className="pill" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            Add
          </button>
          {adding && (
            <div className="memory-add-menu glass down" role="menu">
              {ADDABLE.map((kind) => (
                <button
                  key={kind}
                  role="menuitem"
                  onClick={() => {
                    setAdding(false);
                    if (kind === 'photo' || kind === 'polaroid') {
                      pendingKind.current = kind;
                      adder.current?.click();
                    } else void addMemory(kind).then((m) => m && setSelected(m.id));
                  }}
                >
                  {KIND_INFO[kind].name}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="pill primary" onClick={done} data-testid="memory-arrange-done">
          Done
        </button>
      </div>

      <div className="mem-body">
        <div className="mem-area" ref={area}>
          <div
            ref={wallEl}
            className="mem-wall"
            style={{ width: box.w, height: box.h }}
            onPointerDown={onWallDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            data-testid="memory-wall-2d"
          >
            {k > 0 &&
              ordered.map((m) => (
                <Piece key={m.id} item={m} k={k} selected={m.id === selected} onDown={onPieceDown} onHandle={onHandleDown} />
              ))}
          </div>
        </div>

        <aside className="mem-inspector glass">
          {sel ? (
            <Inspector
              item={sel}
              onEdit={edit}
              onRemove={() => void remove(sel)}
              onFront={toFront}
              onReplace={() => replacing.current?.click()}
              onInk={() => setInking(sel.id)}
            />
          ) : (
            <p className="muted-note">Tap a piece to change its words, frame or size.</p>
          )}
        </aside>
      </div>

      <input ref={replacing} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void replacePicture(f); }} />
      <input
        ref={adder}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f)
            addMemory(pendingKind.current, f)
              .then((m) => m && setSelected(m.id))
              .catch((err) => notify(err instanceof ImageImportError ? err.message : 'That picture could not be added.'));
        }}
      />
      {inking && sel && sel.id === inking && <InkPad item={sel} onClose={() => setInking(null)} onSave={(ink) => (edit({ ink }), setInking(null))} />}
    </div>
  );
}

const clampW = (w: number) => Math.min(1.6, Math.max(0.12, w));
/** Gentle snap to straight when close. */
const snapAngle = (a: number) => {
  const wrapped = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(wrapped) < 0.03 ? 0 : wrapped;
};

function Piece({
  item,
  k,
  selected,
  onDown,
  onHandle,
}: {
  item: MemoryItem;
  k: number;
  selected: boolean;
  onDown: (e: React.PointerEvent, m: MemoryItem) => void;
  onHandle: (e: React.PointerEvent, m: MemoryItem) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(0);
  const img = cardImage(item, () => setReady((n) => n + 1));
  const aspect = itemAspect(item, img);
  const w = item.w * k;
  const h = w * aspect;
  // Redraw the card only when what is on it changes, not when it moves.
  const px = Math.min(700, Math.round((w * (window.devicePixelRatio || 1)) / 64) * 64 + 64);
  const contentKey = `${item.kind}|${item.title}|${item.text}|${item.date}|${item.description}|${item.tint}|${item.asset}|${item.frame}|${item.ink?.length ?? 0}|${px}|${ready}`;
  const card = useMemo(() => renderCard(item, img, px), [contentKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    card.className = 'mem-card';
    holder.current?.replaceChildren(card);
  }, [card]);
  const framed = item.frame !== 'none' && FRAMED.includes(item.kind);
  const bar = framed ? Math.max(3, 0.032 * k) : 0;
  return (
    <div
      className={`mem-piece ${selected ? 'selected' : ''} kind-${item.kind}`}
      style={{
        left: (item.x + WALL.width / 2) * k,
        top: (WALL.height / 2 - item.y) * k,
        width: w + bar * 2,
        height: h + bar * 2,
        transform: `translate(-50%, -50%) rotate(${item.rotation}rad)`,
        borderWidth: bar,
        borderColor: framed ? FRAME_COLOR[item.frame] : 'transparent',
      }}
      onPointerDown={(e) => onDown(e, item)}
      data-testid="memory-piece"
      aria-label={KIND_INFO[item.kind].name + (item.title ? `: ${item.title}` : '')}
    >
      <div ref={holder} className="mem-card-holder" />
      {selected && <span className="mem-handle" onPointerDown={(e) => onHandle(e, item)} aria-label="Size and turn" data-testid="memory-handle" />}
    </div>
  );
}

function Inspector({
  item,
  onEdit,
  onRemove,
  onFront,
  onReplace,
  onInk,
}: {
  item: MemoryItem;
  onEdit: (p: Partial<MemoryItem>) => void;
  onRemove: () => void;
  onFront: (front: boolean) => void;
  onReplace: () => void;
  onInk: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const k = item.kind;
  const field = (label: string, key: 'title' | 'text' | 'description', multiline = false, testId?: string) => (
    <label className="mem-field">
      <span>{label}</span>
      {multiline ? (
        <textarea className="field" rows={key === 'text' && k === 'letter' ? 6 : 3} value={item[key]} onChange={(e) => onEdit({ [key]: e.target.value })} data-testid={testId} />
      ) : (
        <input className="field" value={item[key]} onChange={(e) => onEdit({ [key]: e.target.value })} data-testid={testId} />
      )}
    </label>
  );
  return (
    <div className="mem-inspect" key={item.id}>
      <h3>{KIND_INFO[k].name}</h3>
      {(k === 'photo' || k === 'milestone') && field('Title', 'title', false, 'memory-title')}
      {k === 'polaroid' && field('Caption', 'title', false, 'memory-title')}
      {k === 'letter' && field('Greeting', 'title', false, 'memory-title')}
      {(k === 'note' || k === 'letter') && field(k === 'note' ? 'Note' : 'Letter', 'text', true, 'memory-text')}
      {k === 'quote' && field('Quote', 'text', true, 'memory-text')}
      {k === 'quote' && field('Who said it', 'title', false, 'memory-title')}
      {k !== 'note' && k !== 'quote' && (
        <label className="mem-field">
          <span>Date</span>
          <input className="field" type="date" value={item.date} onChange={(e) => onEdit({ date: e.target.value })} data-testid="memory-date" />
        </label>
      )}
      {k !== 'note' && field('The story (shown up close)', 'description', true, 'memory-description')}

      {FRAMED.includes(k) && (
        <div className="mem-field">
          <span>Frame</span>
          <div className="mem-frames">
            {FRAMES.map((f) => (
              <button key={f.id} className="mem-frame" aria-pressed={item.frame === f.id} onClick={() => onEdit({ frame: f.id })} title={f.name} aria-label={`${f.name} frame`} style={{ background: f.id === 'none' ? 'transparent' : f.color }}>
                {f.id === 'none' ? '—' : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      {k === 'note' && (
        <div className="mem-field">
          <span>Paper</span>
          <div className="mem-frames">
            {NOTE_TINTS.map((t) => (
              <button key={t} className="mem-frame" aria-pressed={item.tint === t} onClick={() => onEdit({ tint: t })} style={{ background: t }} aria-label="Note colour" />
            ))}
          </div>
        </div>
      )}
      <label className="mem-field">
        <span>Size</span>
        <input type="range" min={0.12} max={1.6} step={0.01} value={item.w} onChange={(e) => onEdit({ w: Number(e.target.value) })} data-testid="memory-size" />
      </label>
      <label className="mem-field">
        <span>Tilt</span>
        <input type="range" min={-0.6} max={0.6} step={0.01} value={item.rotation} onChange={(e) => onEdit({ rotation: snapAngle(Number(e.target.value)) })} />
      </label>
      <div className="mem-row">
        {(k === 'photo' || k === 'polaroid') && (
          <button className="pill slim" onClick={onReplace}>
            <IconImage style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
            Replace picture
          </button>
        )}
        {INKABLE.includes(k) && (
          <button className="pill slim" onClick={onInk} data-testid="memory-handwrite">
            <IconPencil style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
            Handwrite
          </button>
        )}
        <button className="icon-btn" aria-label="Bring to front" title="Bring to front" onClick={() => onFront(true)}>
          <IconUp />
        </button>
        <button className="icon-btn flip" aria-label="Send to back" title="Send to back" onClick={() => onFront(false)}>
          <IconUp />
        </button>
      </div>
      <div className="mem-row">
        {confirm ? (
          <>
            <button className="pill slim" onClick={() => setConfirm(false)}>
              Keep it
            </button>
            <button className="pill slim danger" onClick={onRemove} data-testid="memory-confirm-delete">
              Take it down for good
            </button>
          </>
        ) : (
          <button className="pill slim" onClick={() => setConfirm(true)} data-testid="memory-delete">
            <IconTrash style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
            Take down
          </button>
        )}
      </div>
    </div>
  );
}

const PAD_TOOLS: ToolId[] = ['pen', 'pencil', 'marker', 'erase', 'erase-object'];

/** Write by hand on a note, letter or polaroid caption. */
function InkPad({ item, onClose, onSave }: { item: MemoryItem; onClose: () => void; onSave: (ink: CanvasObject[]) => void }) {
  const engine = useRef<CanvasEngine | null>(null);
  const [ui, setUi] = useState<EngineUiState>({ selection: [], canUndo: false, canRedo: false, zoom: 1, penSeen: false });
  const settings = useEngineSettings('ink', PAD_TOOLS);
  const aspect = itemAspect(item, cardImage(item));
  const paper = item.tint ?? PAPER_OF[item.kind] ?? '#f6e7a8';
  const [ink, setInk] = useState<CanvasObject[]>(item.ink ?? []);
  return (
    <div className="mem-inkpad" role="dialog" aria-label="Handwrite" onPointerDown={(e) => e.stopPropagation()}>
      <InkToolbar tools={PAD_TOOLS} canUndo={ui.canUndo} canRedo={ui.canRedo} onUndo={() => engine.current?.undo()} onRedo={() => engine.current?.redo()} penSeen={ui.penSeen} />
      <div className="mem-inkpad-page">
        <InkSurface
          ref={engine}
          doc={{ background: item.kind === 'letter' ? 'lined' : 'blank', paper, layers: [{ id: 'ink', name: 'Ink', visible: true, locked: false }], objects: (item.ink ?? []).map((o) => ({ ...o, layer: 'ink' })) }}
          view={{ x: 0, y: 0, zoom: 1 }}
          settings={settings}
          page={{ w: 1000, h: 1000 * aspect, surround: 'transparent', lockZoom: true }}
          onChange={(d) => setInk(d.objects)}
          onUi={setUi}
          label="Handwriting"
        />
      </div>
      <div className="mem-inkpad-actions">
        <button className="pill" onClick={onClose}>
          <IconClose style={{ width: 13, height: 13, verticalAlign: -2, marginRight: 4 }} />
          Cancel
        </button>
        <button className="pill primary" onClick={() => onSave(ink)} data-testid="memory-ink-done">
          Keep this
        </button>
      </div>
    </div>
  );
}
