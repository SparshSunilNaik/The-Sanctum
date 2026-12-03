import { useCallback, useEffect, useRef, useState } from 'react';
import type { CanvasEngine, EngineDoc, EngineUiState, ToolId } from '../../canvas/engine';
import { newLayer, PAPERS, type Background, type CanvasDoc, type Layer } from '../../canvas/model';
import { importImage, ImageImportError, releaseImages } from '../../canvas/assets';
import {
  createCanvas,
  deleteCanvas,
  duplicateCanvas,
  exportPng,
  exportProject,
  getCanvas,
  importProject,
  listCanvases,
  safeFileName,
  saveCanvas,
  thumbnailOf,
} from '../../canvas/store';
import { downloadFile } from '../../data/backup';
import { useSaveState } from '../../data/saveState';
import { closeInteraction } from '../../controls/navigation';
import { useSession } from '../../state/session';
import { useInkPrefs } from '../../canvas/inkPrefs';
import { InkSurface } from './InkSurface';
import { InkToolbar, useEngineSettings } from './InkToolbar';
import {
  IconBack,
  IconClose,
  IconCopy,
  IconDownload,
  IconExpand,
  IconEye,
  IconFit,
  IconLayers,
  IconLock,
  IconPlus,
  IconTrash,
  IconUp,
} from '../icons';

const TOOLS: ToolId[] = ['select', 'hand', 'pen', 'pencil', 'marker', 'highlighter', 'erase', 'erase-object', 'shape', 'connector', 'text'];
const BACKGROUNDS: { id: Background; label: string }[] = [
  { id: 'blank', label: 'Blank' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'lined', label: 'Lined' },
];

/** The studio: a shelf of named canvases, and an endless page for each. */
export default function StudioPanel() {
  const [list, setList] = useState<CanvasDoc[] | null>(null);
  const [open, setOpen] = useState<CanvasDoc | null>(null);

  const refresh = useCallback(async () => setList(await listCanvases()), []);
  useEffect(() => {
    void refresh();
    return () => releaseImages();
  }, [refresh]);

  const notify = useSession((s) => s.notify);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !open && !(e.target instanceof HTMLInputElement)) closeInteraction();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="studio" role="dialog" aria-label="Studio" data-testid="studio" onPointerDown={(e) => e.stopPropagation()}>
      {open ? (
        <Editor
          key={open.id}
          initial={open}
          onBack={async () => {
            setOpen(null);
            await refresh();
          }}
        />
      ) : (
        <Gallery list={list} onOpen={setOpen} refresh={refresh} notify={notify} />
      )}
    </div>
  );
}

// Gallery ------------------------------------------------------------------------

function Gallery({
  list,
  onOpen,
  refresh,
  notify,
}: {
  list: CanvasDoc[] | null;
  onOpen: (d: CanvasDoc) => void;
  refresh: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const create = async () => onOpen(await createCanvas());

  const importFile = async (f: File) => {
    try {
      const doc = await importProject(JSON.parse(await f.text()));
      notify(`“${doc.name}” is on the shelf.`);
      await refresh();
    } catch (err) {
      notify(err instanceof Error && err.name !== 'SyntaxError' ? err.message : 'That file could not be read as a canvas.');
    }
  };

  return (
    <div className="studio-gallery">
      <header className="studio-head">
        <div>
          <h2>Studio</h2>
          <p className="sub">Endless paper for drawing, plans and maps of thought.</p>
        </div>
        <button className="pill" onClick={() => file.current?.click()}>
          Open a canvas file
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
        <button className="close" onClick={closeInteraction} aria-label="Close studio" data-testid="studio-close">
          <IconClose />
        </button>
      </header>
      <div className="studio-shelf">
        <button className="studio-card new" onClick={create} data-testid="studio-new">
          <span className="thumb">
            <IconPlus />
          </span>
          <span className="name">New canvas</span>
        </button>
        {list === null && <p className="muted-note">Opening the shelf…</p>}
        {list?.map((c) => (
          <div key={c.id} className="studio-card" data-testid="studio-card">
            <button className="thumb" onClick={() => onOpen(c)} aria-label={`Open ${c.name}`}>
              {c.thumbnail ? <img src={c.thumbnail} alt="" /> : <span className="empty" style={{ background: c.paper }} />}
            </button>
            {renaming === c.id ? (
              <input
                className="field name-edit"
                defaultValue={c.name}
                autoFocus
                aria-label="Canvas name"
                onBlur={async (e) => {
                  const name = e.target.value.trim() || c.name;
                  setRenaming(null);
                  if (name !== c.name) {
                    await saveCanvas({ ...c, name, updatedAt: Date.now() });
                    await refresh();
                  }
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <span className="name" onDoubleClick={() => setRenaming(c.id)}>
                {c.name}
              </span>
            )}
            <span className="when">{new Date(c.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            {confirm === c.id ? (
              <div className="card-actions confirm">
                <span>Delete for good?</span>
                <button className="pill" onClick={() => setConfirm(null)}>
                  Keep
                </button>
                <button
                  className="pill danger"
                  data-testid="studio-confirm-delete"
                  onClick={async () => {
                    setConfirm(null);
                    await deleteCanvas(c);
                    await refresh();
                  }}
                >
                  Delete
                </button>
              </div>
            ) : (
              <div className="card-actions">
                <button className="icon-btn" aria-label="Rename" title="Rename" onClick={() => setRenaming(c.id)}>
                  <span className="aa">Aa</span>
                </button>
                <button
                  className="icon-btn"
                  aria-label="Duplicate"
                  title="Duplicate"
                  onClick={async () => {
                    await duplicateCanvas(c);
                    await refresh();
                  }}
                >
                  <IconCopy />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Save as a file"
                  title="Save as an editable file"
                  onClick={async () => downloadFile(`${safeFileName(c.name)}.sanctum-canvas.json`, JSON.stringify(await exportProject(c)), 'application/json')}
                >
                  <IconDownload />
                </button>
                <button className="icon-btn" aria-label="Delete" title="Delete" onClick={() => setConfirm(c.id)} data-testid="studio-delete">
                  <IconTrash />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Editor -------------------------------------------------------------------------

function Editor({ initial, onBack }: { initial: CanvasDoc; onBack: () => void }) {
  const notify = useSession((s) => s.notify);
  const engine = useRef<CanvasEngine | null>(null);
  const docRef = useRef<CanvasDoc>(initial);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [name, setName] = useState(initial.name);
  const [layers, setLayers] = useState<Layer[]>(initial.layers);
  const [activeLayer, setActiveLayer] = useState(initial.layers[initial.layers.length - 1].id);
  const [look, setLook] = useState({ background: initial.background, paper: initial.paper });
  const [ui, setUi] = useState<EngineUiState>({ selection: [], canUndo: false, canRedo: false, zoom: 1, penSeen: false });
  const [popover, setPopover] = useState<'layers' | 'paper' | 'export' | null>(null);
  const [focus, setFocus] = useState(false);
  const [count, setCount] = useState(initial.objects.length);
  const picker = useRef<HTMLInputElement>(null);
  const settings = useEngineSettings(activeLayer, TOOLS);
  const saving = useSaveState((s) => s.pending > 0);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const doc = { ...docRef.current, updatedAt: Date.now() };
    doc.thumbnail = thumbnailOf(doc) ?? doc.thumbnail;
    docRef.current = doc;
    try {
      await saveCanvas(doc);
    } catch {
      dirty.current = true; // the save-state note has told the owner
    }
  }, []);

  const schedule = useCallback(() => {
    dirty.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 700);
  }, [flush]);

  // Keep work when the app is backgrounded or closed mid-stroke.
  useEffect(() => {
    const away = () => void flush();
    const onVis = () => document.visibilityState === 'hidden' && away();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', onVis);
      void flush();
    };
  }, [flush]);

  const onChange = (d: EngineDoc) => {
    docRef.current = { ...docRef.current, ...d };
    setLayers(d.layers);
    setCount(d.objects.length);
    schedule();
  };

  const onView = (view: CanvasDoc['view']) => {
    docRef.current = { ...docRef.current, view };
    schedule();
  };

  // Keyboard (Magic Keyboard or desktop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const e2 = engine.current;
      if (!e2) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) e2.redo();
        else e2.undo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        e2.duplicateSelection();
      } else if (e.key === 'Backspace' || e.key === 'Delete') e2.deleteSelection();
      else if (e.key === 'Escape') {
        if (focus) setFocus(false);
        else if (ui.selection.length) e2.select([]);
        else void back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const back = async () => {
    await flush();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    onBack();
  };

  const close = async () => {
    await flush();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    closeInteraction();
  };

  const rename = (n: string) => {
    const clean = n.trim() || 'Untitled canvas';
    setName(clean);
    docRef.current = { ...docRef.current, name: clean };
    schedule();
  };

  const setLayersEdit = (next: Layer[]) => {
    const e = engine.current;
    if (!e) return;
    // Removing a layer removes what was drawn on it.
    const alive = new Set(next.map((l) => l.id));
    e.update(
      e.getDoc().objects.filter((o) => alive.has(o.layer)),
      next,
    );
    if (!alive.has(activeLayer)) setActiveLayer(next[next.length - 1].id);
  };

  const changeLook = (patch: Partial<typeof look>) => {
    setLook((l) => ({ ...l, ...patch }));
    engine.current?.setLook(patch);
  };

  const addPicture = async (f: File) => {
    try {
      const img = await importImage(f);
      engine.current?.addImage(img.display.id, img.display.width, img.display.height);
    } catch (err) {
      notify(err instanceof ImageImportError ? err.message : 'That picture could not be added.');
    }
  };

  const toggleFocus = async () => {
    const next = !focus;
    setFocus(next);
    try {
      if (next && !document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      else if (!next && document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* iPad Safari may refuse; focus mode still hides the chrome */
    }
  };

  const doExportPng = async () => {
    setPopover(null);
    await flush();
    const doc = (await getCanvas(docRef.current.id)) ?? docRef.current;
    downloadFile(`${safeFileName(doc.name)}.png`, await exportPng(doc), 'image/png');
  };

  const doExportProject = async () => {
    setPopover(null);
    await flush();
    downloadFile(`${safeFileName(docRef.current.name)}.sanctum-canvas.json`, JSON.stringify(await exportProject(docRef.current)), 'application/json');
  };

  const sel = ui.selection.length;

  return (
    <div className={`studio-editor ${focus ? 'focus' : ''}`}>
      {!focus && (
        <InkToolbar
          tools={TOOLS}
          canUndo={ui.canUndo}
          canRedo={ui.canRedo}
          onUndo={() => engine.current?.undo()}
          onRedo={() => engine.current?.redo()}
          onImage={() => picker.current?.click()}
          penSeen={ui.penSeen}
        />
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void addPicture(f);
        }}
      />
      <div className="studio-board">
        {!focus && (
          <div className="studio-bar glass">
            <button className="icon-btn" onClick={back} aria-label="All canvases" title="All canvases" data-testid="studio-back">
              <IconBack />
            </button>
            <input className="studio-name" defaultValue={name} aria-label="Canvas name" data-testid="studio-name" onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            <span className="save-mark" aria-live="polite">
              {saving ? 'Saving…' : 'Saved on this iPad'}
            </span>
            <span className="badge">{Math.round(ui.zoom * 100)}%</span>
            <button className="icon-btn" onClick={() => engine.current?.fit()} aria-label="Show everything" title="Show everything">
              <IconFit />
            </button>
            <button className="icon-btn" aria-pressed={popover === 'layers'} onClick={() => setPopover(popover === 'layers' ? null : 'layers')} aria-label="Layers" title="Layers" data-testid="studio-layers">
              <IconLayers />
            </button>
            <button className="pill slim" aria-pressed={popover === 'paper'} onClick={() => setPopover(popover === 'paper' ? null : 'paper')} data-testid="studio-paper">
              Paper
            </button>
            <button className="icon-btn" aria-pressed={popover === 'export'} onClick={() => setPopover(popover === 'export' ? null : 'export')} aria-label="Export" title="Export">
              <IconDownload />
            </button>
            <button className="icon-btn" onClick={toggleFocus} aria-label="Full screen" title="Full screen">
              <IconExpand />
            </button>
            <button className="close" onClick={close} aria-label="Close studio" data-testid="studio-close">
              <IconClose />
            </button>

            {popover === 'paper' && (
              <div className="studio-pop glass" role="dialog" aria-label="Paper">
                <h4>Pattern</h4>
                <div className="seg">
                  {BACKGROUNDS.map((b) => (
                    <button key={b.id} aria-pressed={look.background === b.id} onClick={() => changeLook({ background: b.id })} data-testid={`bg-${b.id}`}>
                      {b.label}
                    </button>
                  ))}
                </div>
                <h4>Paper</h4>
                <div className="paper-row">
                  {PAPERS.map((p) => (
                    <button key={p.value} className="paper-chip" style={{ background: p.value }} aria-pressed={look.paper === p.value} onClick={() => changeLook({ paper: p.value })}>
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {popover === 'export' && (
              <div className="studio-pop glass" role="dialog" aria-label="Export">
                <button className="pill wide" onClick={doExportPng} data-testid="export-png">
                  Picture (PNG)
                </button>
                <button className="pill wide" onClick={doExportProject} data-testid="export-project">
                  Editable canvas file
                </button>
                <p className="muted-note">Files go to your Downloads (on iPad, the Files app).</p>
              </div>
            )}
            {popover === 'layers' && (
              <LayersPop layers={layers} active={activeLayer} onActive={setActiveLayer} onChange={setLayersEdit} counts={countByLayer(engine.current)} />
            )}
          </div>
        )}

        <div className="studio-surface-wrap" data-objects={count}>
          <InkSurface
            ref={engine}
            doc={{ background: initial.background, paper: initial.paper, layers: initial.layers, objects: initial.objects }}
            view={initial.view}
            settings={settings}
            onChange={onChange}
            onView={onView}
            onUi={setUi}
            onPenDetected={() => useInkPrefs.getState().fingers === 'auto' && notify('Apple Pencil found: fingers now move the page.')}
            label={`Canvas: ${name}`}
          />
          {sel > 0 && !focus && (
            <div className="studio-selbar glass" onPointerDown={(e) => e.stopPropagation()}>
              <span>{sel === 1 ? '1 selected' : `${sel} selected`}</span>
              <button className="icon-btn" aria-label="Duplicate" title="Duplicate" onClick={() => engine.current?.duplicateSelection()}>
                <IconCopy />
              </button>
              <button className="icon-btn" aria-label="Bring to front" title="Bring to front" onClick={() => engine.current?.arrange(true)}>
                <IconUp />
              </button>
              <button className="icon-btn flip" aria-label="Send to back" title="Send to back" onClick={() => engine.current?.arrange(false)}>
                <IconUp />
              </button>
              <button
                className="swatch-now"
                title="Use the current colour"
                aria-label="Use the current colour"
                style={{ background: settings.color }}
                onClick={() => engine.current?.restyle({ color: settings.color })}
              />
              {layers.length > 1 && (
                <select aria-label="Move to layer" value="" onChange={(e) => e.target.value && engine.current?.moveSelectionToLayer(e.target.value)}>
                  <option value="">Layer…</option>
                  {layers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
              <button className="icon-btn" aria-label="Delete" title="Delete" onClick={() => engine.current?.deleteSelection()} data-testid="sel-delete">
                <IconTrash />
              </button>
            </div>
          )}
          {focus && (
            <button className="studio-unfocus glass" onClick={toggleFocus} aria-label="Leave full screen" data-testid="studio-unfocus">
              <IconClose />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function countByLayer(e: CanvasEngine | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of e?.getDoc().objects ?? []) out[o.layer] = (out[o.layer] ?? 0) + 1;
  return out;
}

function LayersPop({
  layers,
  active,
  onActive,
  onChange,
  counts,
}: {
  layers: Layer[];
  active: string;
  onActive: (id: string) => void;
  onChange: (l: Layer[]) => void;
  counts: Record<string, number>;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const patch = (id: string, p: Partial<Layer>) => onChange(layers.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const move = (i: number, d: number) => {
    const next = layers.slice();
    const [l] = next.splice(i, 1);
    next.splice(i + d, 0, l);
    onChange(next);
  };
  // Top of the list is the topmost layer.
  const shown = layers.map((l, i) => ({ l, i })).reverse();
  return (
    <div className="studio-pop glass layers" role="dialog" aria-label="Layers">
      <h4>Layers</h4>
      {shown.map(({ l, i }) => (
        <div key={l.id} className={`layer-row ${l.id === active ? 'active' : ''}`} data-testid="layer-row">
          <button className="layer-pick" onClick={() => onActive(l.id)} aria-pressed={l.id === active} aria-label={`Draw on ${l.name}`} />
          <input className="layer-name" defaultValue={l.name} aria-label="Layer name" onBlur={(e) => e.target.value.trim() && e.target.value !== l.name && patch(l.id, { name: e.target.value.trim() })} />
          <span className="layer-count">{counts[l.id] ?? 0}</span>
          <button className="icon-btn" aria-pressed={l.visible} aria-label={l.visible ? 'Hide layer' : 'Show layer'} onClick={() => patch(l.id, { visible: !l.visible })} style={{ opacity: l.visible ? 1 : 0.4 }}>
            <IconEye />
          </button>
          <button className="icon-btn" aria-pressed={l.locked} aria-label={l.locked ? 'Unlock layer' : 'Lock layer'} onClick={() => patch(l.id, { locked: !l.locked })} style={{ opacity: l.locked ? 1 : 0.4 }}>
            <IconLock />
          </button>
          <button className="icon-btn" aria-label="Move up" disabled={i === layers.length - 1} onClick={() => move(i, 1)}>
            <IconUp />
          </button>
          {confirm === l.id ? (
            <button className="pill danger slim" onClick={() => (setConfirm(null), onChange(layers.filter((x) => x.id !== l.id)))}>
              Delete
            </button>
          ) : (
            <button
              className="icon-btn"
              aria-label="Delete layer"
              disabled={layers.length === 1}
              onClick={() => ((counts[l.id] ?? 0) > 0 ? setConfirm(l.id) : onChange(layers.filter((x) => x.id !== l.id)))}
            >
              <IconTrash />
            </button>
          )}
        </div>
      ))}
      <button
        className="pill wide"
        data-testid="layer-add"
        onClick={() => {
          const l = newLayer(`Layer ${layers.length + 1}`);
          onChange([...layers, l]);
          onActive(l.id);
        }}
      >
        Add a layer
      </button>
    </div>
  );
}
