import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { MemoryItem, MemoryKind } from '../../data/types';
import { importImage, ImageImportError } from '../../canvas/assets';
import { closeInteraction } from '../../controls/navigation';
import { useSession } from '../../state/session';
import { demoMemories, FRAME_COLOR, isDemo, KIND_INFO, newMemory, useMemories } from '../../memories/store';
import { cardImage, renderCard } from '../../memories/card';
import { IconChevronLeft, IconChevronRight, IconClose, IconEdit, IconImage, IconPlus } from '../icons';

const MemoryArrange = lazy(() => import('./MemoryArrange'));

export const ADDABLE: MemoryKind[] = ['photo', 'polaroid', 'note', 'quote', 'letter', 'milestone'];

/** Start a new piece; photos and polaroids ask for a picture first. */
export async function addMemory(kind: MemoryKind, file?: File): Promise<MemoryItem | null> {
  const store = useMemories.getState();
  const top = store.items.reduce((z, m) => Math.max(z, m.z), 0) + 1;
  let extra: Partial<MemoryItem> = { z: top };
  if (file) {
    const img = await importImage(file);
    const portrait = img.display.height > img.display.width;
    extra = { ...extra, asset: img.display.id, original: img.original.id, w: kind === 'photo' ? (portrait ? 0.38 : 0.55) : KIND_INFO[kind].w };
  }
  const m = newMemory(kind, extra);
  await store.save(m);
  return m;
}

/** The small panel at the wall: add things, arrange, look closer. */
export function MemoryPanel() {
  const notify = useSession((s) => s.notify);
  const focus = useSession((s) => s.memoryFocus);
  const arranging = useSession((s) => s.arranging);
  const items = useMemories((s) => s.items);
  const loaded = useMemories((s) => s.loaded);
  const [adding, setAdding] = useState(false);
  const pending = useRef<MemoryKind>('photo');
  const picker = useRef<HTMLInputElement>(null);
  const set = useSession((s) => s.set);

  useEffect(() => {
    if (!loaded) void useMemories.getState().load();
    return () => useSession.getState().set({ memoryFocus: null, arranging: false });
  }, [loaded]);

  const start = (kind: MemoryKind) => {
    setAdding(false);
    if (kind === 'photo' || kind === 'polaroid') {
      pending.current = kind;
      picker.current?.click();
      return;
    }
    void addMemory(kind).then((m) => m && set({ arranging: true, memoryFocus: m.id }));
  };

  const demos = items.filter(isDemo);

  if (arranging) {
    return (
      <Suspense fallback={<div className="editor-loading">Opening…</div>}>
        <MemoryArrange />
      </Suspense>
    );
  }

  return (
    <>
      <div className="memory-bar glass" role="dialog" aria-label="Memory wall" data-testid="memory-panel" onPointerDown={(e) => e.stopPropagation()}>
        <div className="memory-bar-text">
          <strong>Memory wall</strong>
          <span>{items.length ? 'Tap a piece to look closer.' : 'Nothing hung yet.'}</span>
        </div>
        <button className="pill" onClick={() => setAdding(!adding)} aria-expanded={adding} data-testid="memory-add">
          <IconPlus style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
          Add
        </button>
        {items.length > 0 && (
          <button className="pill" onClick={() => set({ arranging: true, memoryFocus: null })} data-testid="memory-arrange">
            <IconEdit style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
            Arrange
          </button>
        )}
        {!items.length && (
          <button
            className="pill"
            data-testid="memory-demo"
            onClick={() => void useMemories.getState().saveMany(demoMemories())}
          >
            Hang a few examples
          </button>
        )}
        {demos.length > 0 && (
          <button className="pill" data-testid="memory-demo-remove" onClick={() => demos.forEach((m) => void useMemories.getState().remove(m))}>
            Take down examples
          </button>
        )}
        <button className="close" onClick={closeInteraction} aria-label="Close" data-testid="memory-close">
          <IconClose />
        </button>
        {adding && (
          <div className="memory-add-menu glass" role="menu">
            {ADDABLE.map((k) => (
              <button key={k} role="menuitem" onClick={() => start(k)} data-testid={`memory-add-${k}`}>
                {k === 'photo' || k === 'polaroid' ? <IconImage /> : <IconPlus />}
                {KIND_INFO[k].name}
              </button>
            ))}
          </div>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        data-testid="memory-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          addMemory(pending.current, f)
            .then((m) => m && notify('Hung on the wall.'))
            .catch((err) => notify(err instanceof ImageImportError ? err.message : 'That picture could not be added.'));
        }}
      />
      {focus && <CloseUp id={focus} />}
    </>
  );
}

/** One memory, large, with its story. */
function CloseUp({ id }: { id: string }) {
  const items = useMemories((s) => s.items);
  const set = useSession((s) => s.set);
  const item = items.find((m) => m.id === id);
  const holder = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  const [, redraw] = useState(0);

  useEffect(() => {
    const el = holder.current;
    if (!el || !item) return;
    const c = renderCard(item, cardImage(item, () => redraw((n) => n + 1)), 1200);
    c.className = 'closeup-card';
    el.replaceChildren(c);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set({ memoryFocus: null });
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!item) return null;
  // Left to right as they hang.
  const ordered = [...items].sort((a, b) => a.x - b.x);
  const i = ordered.findIndex((m) => m.id === id);
  const step = (d: number) => {
    const next = ordered[(i + d + ordered.length) % ordered.length];
    if (next) set({ memoryFocus: next.id });
  };
  const framed = item.frame !== 'none' && ['photo', 'quote', 'milestone'].includes(item.kind);
  const when = item.date ? new Date(`${item.date}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <div
      className="closeup"
      role="dialog"
      aria-label="A closer look"
      data-testid="memory-closeup"
      onPointerDown={(e) => {
        e.stopPropagation();
        // Only a press that starts on the backdrop closes it: the tap that
        // opened the close-up must not also close it on release.
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) set({ memoryFocus: null });
        pressedBackdrop.current = false;
      }}
    >
      <button className="icon-btn closeup-nav left" aria-label="Previous" onClick={() => step(-1)} disabled={ordered.length < 2}>
        <IconChevronLeft />
      </button>
      <figure className="closeup-figure">
        <div ref={holder} className="closeup-frame" style={framed ? { borderColor: FRAME_COLOR[item.frame] } : { border: 0, background: 'none' }} />
        <figcaption>
          {item.title && item.kind !== 'quote' && <h3>{item.title}</h3>}
          {when && <p className="when">{when}</p>}
          {item.description && <p>{item.description}</p>}
          <div className="closeup-actions">
            <button className="pill" onClick={() => set({ arranging: true })} data-testid="memory-edit">
              Edit
            </button>
            <button className="pill" onClick={() => set({ memoryFocus: null })} data-testid="memory-closeup-close">
              Back to the wall
            </button>
          </div>
        </figcaption>
      </figure>
      <button className="icon-btn closeup-nav right" aria-label="Next" onClick={() => step(1)} disabled={ordered.length < 2}>
        <IconChevronRight />
      </button>
    </div>
  );
}
