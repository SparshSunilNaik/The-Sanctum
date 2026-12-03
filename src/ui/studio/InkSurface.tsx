import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CanvasEngine, type EngineCallbacks, type EngineDoc, type EngineSettings, type EngineUiState, type PageSpec } from '../../canvas/engine';
import type { Rect, TextObj, View } from '../../canvas/model';
import { FONTS } from '../../canvas/render';

interface Props {
  doc: EngineDoc;
  view: View;
  settings: EngineSettings;
  page?: PageSpec | null;
  onChange?: (doc: EngineDoc) => void;
  onView?: (view: View) => void;
  onUi?: (ui: EngineUiState) => void;
  onPenDetected?: () => void;
  className?: string;
  label?: string;
}

/**
 * React host for the canvas engine. The engine is created once per mount;
 * a new document is loaded by changing `key` (or calling load() via ref).
 */
export const InkSurface = forwardRef<CanvasEngine | null, Props>(function InkSurface(
  { doc, view, settings, page = null, onChange, onView, onUi, onPenDetected, className = '', label = 'Drawing surface' },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<CanvasEngine | null>(null);
  const [editing, setEditing] = useState<{ obj: TextObj; rect: Rect } | null>(null);
  // Callbacks change every render; the engine reads them through this ref.
  const cbs = useRef<EngineCallbacks>({});
  cbs.current = {
    onChange,
    onView,
    onUi,
    onPenDetected,
    onEditText: (obj, rect) => setEditing({ obj, rect }),
  };

  useEffect(() => {
    const el = host.current!;
    const e = new CanvasEngine(
      el,
      doc,
      view,
      settings,
      {
        onChange: (d) => cbs.current.onChange?.(d),
        onView: (v) => cbs.current.onView?.(v),
        onUi: (u) => cbs.current.onUi?.(u),
        onEditText: (o, r) => cbs.current.onEditText?.(o, r),
        onPenDetected: () => cbs.current.onPenDetected?.(),
      },
      page,
    );
    setEngine(e);
    cbs.current.onUi?.(e.ui());
    return () => {
      e.destroy();
      setEngine(null);
    };
    // The document and view are initial values; later changes go through the engine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engine?.setSettings(settings);
  }, [engine, settings]);

  useImperativeHandle(ref, () => engine as CanvasEngine, [engine]);

  return (
    <div className={`ink-surface ${className}`} aria-label={label} role="img">
      <div ref={host} className="ink-host-inner" />
      {editing && engine && (
        <TextEditor
          key={editing.obj.id}
          obj={editing.obj}
          rect={editing.rect}
          zoom={engine.getView().zoom}
          onDone={(text) => {
            setEditing(null);
            if (!text.trim() && !editing.obj.text) engine.discardText(editing.obj.id);
            else engine.commitText(editing.obj.id, text);
          }}
        />
      )}
    </div>
  );
});

function TextEditor({ obj, rect, zoom, onDone }: { obj: TextObj; rect: Rect; zoom: number; onDone: (text: string) => void }) {
  const [text, setText] = useState(obj.text);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(area.current?.value ?? text);
  };
  useEffect(() => {
    // iPad shows the keyboard only for focus inside a user gesture; this runs
    // in the same task as the tap that opened the editor.
    area.current?.focus({ preventScroll: true });
  }, []);
  const lines = Math.max(2, text.split('\n').length + 1);
  return (
    <div className="ink-text-edit" style={{ left: rect.x, top: rect.y, width: Math.max(160, rect.w) }} onPointerDown={(e) => e.stopPropagation()}>
      <textarea
        ref={area}
        value={text}
        data-testid="ink-text"
        aria-label="Text"
        rows={lines}
        onChange={(e) => setText(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
            e.preventDefault();
            e.stopPropagation();
            finish();
          }
        }}
        style={{ font: `${obj.fontSize * zoom}px ${FONTS[obj.font]}`, color: obj.color, lineHeight: 1.35 }}
      />
      <button className="pill primary" onPointerDown={(e) => e.preventDefault()} onClick={finish} data-testid="ink-text-done">
        Done
      </button>
    </div>
  );
}
