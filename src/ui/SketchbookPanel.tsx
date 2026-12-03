import { closeInteraction } from '../controls/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSession } from '../state/session';
import { deleteSketch, listSketches, newId, saveSketch, type SketchPage } from '../data/db';
import { drawStroke, normalisePressure, PALETTE, renderPage, simplify, TOOLS, type Stroke, type ToolId } from '../sketch/stroke';
import {
  IconBrush,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDownload,
  IconEraser,
  IconInk,
  IconPencil,
  IconPlus,
  IconRedo,
  IconTrash,
  IconUndo,
  IconHand,
} from './icons';

const ASPECT = 1.414; // landscape A-series page
const PAPER = '#f3ede1';
const BASE_SIZE: Record<ToolId, number> = { pencil: 0.0032, ink: 0.003, wash: 0.007, eraser: 0.012 };
const TOOL_ICONS: Record<ToolId, typeof IconPencil> = { pencil: IconPencil, ink: IconInk, wash: IconBrush, eraser: IconEraser };

function newPage(): SketchPage {
  const now = Date.now();
  return { id: newId(), createdAt: now, updatedAt: now, strokes: [] };
}

function renderToCanvas(strokes: Stroke[], width: number): HTMLCanvasElement {
  const h = Math.round(width / ASPECT);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = h;
  const ink = document.createElement('canvas');
  ink.width = width;
  ink.height = h;
  renderPage(out.getContext('2d')!, strokes, width, h, PAPER, ink.getContext('2d')!);
  return out;
}

export function SketchbookPanel() {
  const notify = useSession((s) => s.notify);
  const [pages, setPages] = useState<SketchPage[]>([]);
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<ToolId>('pencil');
  const [color, setColor] = useState(PALETTE[0].value);
  const [size, setSize] = useState(1);
  const [penOnly, setPenOnly] = useState(false);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [box, setBox] = useState({ w: 800, h: 566 });
  const [loaded, setLoaded] = useState(false);

  const wrap = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ id: number; stroke: Stroke } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const page = pages[index];
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  // Load pages once.
  useEffect(() => {
    listSketches()
      .then((list) => {
        const initial = list.length ? list : [newPage()];
        setPages(initial);
        setIndex(initial.length - 1);
        setLoaded(true);
      })
      .catch(() => {
        setPages([newPage()]);
        setLoaded(true);
      });
  }, []);

  // Fit the page to the available space.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = w / ASPECT;
      if (h > r.height) {
        h = r.height;
        w = h * ASPECT;
      }
      setBox({ w: Math.floor(w), h: Math.floor(h) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const redraw = useCallback(() => {
    const c = base.current;
    if (!c || !page) return;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    for (const s of page.strokes) drawStroke(ctx, s, c.width, c.height);
  }, [page]);

  useEffect(() => {
    for (const c of [base.current, live.current]) {
      if (!c) continue;
      c.width = Math.round(box.w * dpr);
      c.height = Math.round(box.h * dpr);
    }
    redraw();
  }, [box, dpr, redraw]);

  const persist = useCallback(
    (p: SketchPage, immediate = false) => {
      clearTimeout(saveTimer.current);
      const run = async () => {
        const thumb = renderToCanvas(p.strokes, 512).toDataURL('image/jpeg', 0.85);
        await saveSketch({ ...p, thumbnail: thumb });
        useSession.getState().set({ sketchVersion: useSession.getState().sketchVersion + 1 });
      };
      if (immediate) return run();
      saveTimer.current = setTimeout(() => void run(), 500);
      return undefined;
    },
    [],
  );

  const updatePage = (strokes: Stroke[]) => {
    if (!page) return;
    const next = { ...page, strokes, updatedAt: Date.now() };
    setPages((list) => list.map((p) => (p.id === next.id ? next : p)));
    persist(next);
  };

  // Pointer handling -----------------------------------------------------------

  const pointFrom = (e: PointerEvent | React.PointerEvent, rect: DOMRect) => ({
    x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    p: normalisePressure(e.pointerType, e.pressure),
  });

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen' && !penOnly) {
      setPenOnly(true);
      notify('Apple Pencil detected — fingers will no longer draw.');
    }
    if (penOnly && e.pointerType === 'touch') return; // palm rejection
    if (active.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const stroke: Stroke = { tool, color, size: BASE_SIZE[tool] * size, points: [pointFrom(e, rect)] };
    active.current = { id: e.pointerId, stroke };
    drawLive();
  };

  const drawLive = () => {
    const a = active.current;
    const c = live.current;
    const b = base.current;
    if (!a || !c || !b) return;
    if (a.stroke.tool === 'eraser') {
      // Erase directly on the base canvas so the result is visible immediately.
      const ctx = b.getContext('2d')!;
      const pts = a.stroke.points;
      drawStroke(ctx, { ...a.stroke, points: pts.slice(-3) }, b.width, b.height);
      return;
    }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    drawStroke(ctx, a.stroke, c.width, c.height);
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const native = e.nativeEvent;
    const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [native]) a.stroke.points.push(pointFrom(ev, rect));
    drawLive();
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    active.current = null;
    const stroke = { ...a.stroke, points: simplify(a.stroke.points) };
    const c = live.current;
    c?.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    const b = base.current;
    if (b && stroke.tool !== 'eraser') drawStroke(b.getContext('2d')!, stroke, b.width, b.height);
    setRedo([]);
    updatePage([...(page?.strokes ?? []), stroke]);
  };

  // Actions -------------------------------------------------------------------

  const undo = () => {
    if (!page?.strokes.length) return;
    const last = page.strokes[page.strokes.length - 1];
    setRedo((r) => [...r, last]);
    updatePage(page.strokes.slice(0, -1));
  };

  const redoStroke = () => {
    if (!redo.length || !page) return;
    const s = redo[redo.length - 1];
    setRedo((r) => r.slice(0, -1));
    updatePage([...page.strokes, s]);
  };

  useEffect(() => {
    redraw();
  }, [page?.strokes.length, page?.id, redraw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoStroke();
        else undo();
      }
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const close = async () => {
    if (page) await persist(pagesRef.current[index] ?? page, true);
    closeInteraction();
  };

  const addPage = () => {
    const p = newPage();
    setPages((list) => [...list, p]);
    setIndex(pages.length);
    setRedo([]);
    void saveSketch(p);
  };

  const removePage = async () => {
    if (!page) return;
    await deleteSketch(page.id);
    const rest = pages.filter((p) => p.id !== page.id);
    const list = rest.length ? rest : [newPage()];
    setPages(list);
    setIndex(Math.min(index, list.length - 1));
    setConfirmClear(false);
    useSession.getState().set({ sketchVersion: useSession.getState().sketchVersion + 1 });
  };

  const exportPng = () => {
    if (!page) return;
    const c = renderToCanvas(page.strokes, 2400);
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sanctum-sketch-${new Date(page.createdAt).toISOString().slice(0, 10)}-${index + 1}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, 'image/png');
  };

  return (
    <div className="sketch" role="dialog" aria-label="Sketchbook" data-testid="sketchbook" onPointerDown={(e) => e.stopPropagation()}>
      <div className="tools glass">
        {(Object.keys(TOOLS) as ToolId[]).map((t) => {
          const Icon = TOOL_ICONS[t];
          return (
            <button key={t} className="tool" aria-pressed={tool === t} onClick={() => setTool(t)} data-testid={`tool-${t}`}>
              <Icon />
              {TOOLS[t].label}
            </button>
          );
        })}
        <div className="divider" />
        <div className="swatches" role="group" aria-label="Colour">
          {PALETTE.map((c) => (
            <button
              key={c.value}
              className="swatch"
              style={{ background: c.value }}
              aria-label={c.name}
              aria-pressed={color === c.value}
              onClick={() => {
                setColor(c.value);
                if (tool === 'eraser') setTool('pencil');
              }}
            />
          ))}
        </div>
        <div className="divider" />
        <label className="sr-only" htmlFor="brush-size">
          Brush size
        </label>
        <input
          id="brush-size"
          type="range"
          min={0.4}
          max={3}
          step={0.1}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          style={{ width: '100%' }}
        />
        <div className="divider" />
        <button className="tool" onClick={undo} disabled={!page?.strokes.length} aria-label="Undo" data-testid="undo">
          <IconUndo />
          Undo
        </button>
        <button className="tool" onClick={redoStroke} disabled={!redo.length} aria-label="Redo">
          <IconRedo />
          Redo
        </button>
        <button
          className="tool"
          aria-pressed={penOnly}
          onClick={() => setPenOnly(!penOnly)}
          title="When on, only Apple Pencil draws; fingers are ignored."
        >
          <IconHand />
          {penOnly ? 'Pencil only' : 'Finger draws'}
        </button>
      </div>

      <div className="board">
        <div className="bar glass">
          <span className="title">Sketchbook</span>
          <span className="badge" data-testid="page-count">
            Page {pages.length ? index + 1 : 0} of {pages.length}
          </span>
          <button className="icon-btn" aria-label="Previous page" disabled={index === 0} onClick={() => (setIndex(index - 1), setRedo([]))}>
            <IconChevronLeft />
          </button>
          <button
            className="icon-btn"
            aria-label="Next page"
            disabled={index >= pages.length - 1}
            onClick={() => (setIndex(index + 1), setRedo([]))}
          >
            <IconChevronRight />
          </button>
          <button className="icon-btn" aria-label="New page" onClick={addPage} data-testid="new-page">
            <IconPlus />
          </button>
          <button className="icon-btn" aria-label="Export page as PNG" onClick={exportPng}>
            <IconDownload />
          </button>
          {confirmClear ? (
            <>
              <button className="pill" onClick={() => setConfirmClear(false)}>
                Keep
              </button>
              <button className="pill" style={{ background: '#8a4a36', borderColor: 'transparent' }} onClick={removePage}>
                Tear out page
              </button>
            </>
          ) : (
            <button className="icon-btn" aria-label="Tear out this page" onClick={() => setConfirmClear(true)}>
              <IconTrash />
            </button>
          )}
          <button className="close" onClick={close} aria-label="Close sketchbook" data-testid="sketch-close">
            <IconClose />
          </button>
        </div>
        <div className="page-wrap" ref={wrap}>
          <div style={{ position: 'relative', width: box.w, height: box.h }}>
            <canvas
              ref={base}
              className="page"
              data-testid="sketch-canvas"
              data-strokes={page?.strokes.length ?? 0}
              data-loaded={loaded}
              style={{ width: box.w, height: box.h, position: 'absolute', inset: 0 }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              aria-label="Drawing page. Draw with Apple Pencil, a finger or a mouse."
            />
            <canvas
              ref={live}
              style={{ width: box.w, height: box.h, position: 'absolute', inset: 0, pointerEvents: 'none' }}
              aria-hidden
            />
          </div>
        </div>
      </div>
    </div>
  );
}
