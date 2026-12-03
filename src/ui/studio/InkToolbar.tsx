import { useMemo, type ComponentType, type SVGProps } from 'react';
import type { EngineSettings, ToolId } from '../../canvas/engine';
import { HIGHLIGHT_COLORS, INK_COLORS, type ShapeKind } from '../../canvas/model';
import { kindOf, SIZE_RANGE, useInkPrefs } from '../../canvas/inkPrefs';
import {
  IconArrow,
  IconConnector,
  IconEllipse,
  IconEraseObject,
  IconEraser,
  IconHand,
  IconHighlighter,
  IconImage,
  IconInk,
  IconLine,
  IconMarker,
  IconPencil,
  IconRect,
  IconRedo,
  IconSelect,
  IconShapes,
  IconText,
  IconUndo,
} from '../icons';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export const TOOL_INFO: Record<ToolId, { label: string; icon: Icon }> = {
  select: { label: 'Select', icon: IconSelect },
  hand: { label: 'Move around', icon: IconHand },
  pen: { label: 'Pen', icon: IconInk },
  pencil: { label: 'Pencil', icon: IconPencil },
  marker: { label: 'Marker', icon: IconMarker },
  highlighter: { label: 'Highlighter', icon: IconHighlighter },
  erase: { label: 'Eraser', icon: IconEraser },
  'erase-object': { label: 'Erase whole strokes', icon: IconEraseObject },
  shape: { label: 'Shapes', icon: IconShapes },
  connector: { label: 'Connect', icon: IconConnector },
  text: { label: 'Text', icon: IconText },
};

const SHAPES: { id: ShapeKind; label: string; icon: Icon }[] = [
  { id: 'rect', label: 'Rectangle', icon: IconRect },
  { id: 'ellipse', label: 'Ellipse', icon: IconEllipse },
  { id: 'line', label: 'Line', icon: IconLine },
  { id: 'arrow', label: 'Arrow', icon: IconArrow },
];

/** Engine settings from the remembered pen preferences. */
export function useEngineSettings(layer: string, tools?: ToolId[]): EngineSettings {
  const p = useInkPrefs();
  return useMemo(() => {
    const tool = tools && !tools.includes(p.tool) ? tools[0] : p.tool;
    const kind = kindOf(tool) ?? 'pen';
    const color = p.colors[kind];
    return {
      tool,
      color,
      size: p.sizes[kind],
      opacity: tool === 'highlighter' ? 0.42 : p.opacity,
      shape: p.shape,
      fill: p.fill ? color : null,
      font: p.font,
      fontSize: p.sizes.text,
      layer,
      fingers: p.fingers,
    };
  }, [p, layer, tools]);
}

interface Props {
  tools: ToolId[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onImage?: () => void;
  penSeen: boolean;
}

/** The pen rail: tools, colour, size and the finger setting. */
export function InkToolbar({ tools, canUndo, canRedo, onUndo, onRedo, onImage, penSeen }: Props) {
  const p = useInkPrefs();
  const tool = tools.includes(p.tool) ? p.tool : tools[0];
  const kind = kindOf(tool);
  const palette = tool === 'highlighter' ? HIGHLIGHT_COLORS : INK_COLORS;
  const showColour = kind && kind !== 'erase';
  const fingerLabel = p.fingers === 'auto' ? (penSeen ? 'Pencil draws' : 'Finger draws') : p.fingers === 'draw' ? 'Finger draws' : 'Pencil only';
  return (
    <div className="ink-rail glass" onPointerDown={(e) => e.stopPropagation()}>
      <div className="ink-tools" role="toolbar" aria-label="Tools">
        {tools.map((t) => {
          const Info = TOOL_INFO[t];
          return (
            <button
              key={t}
              className="ink-tool"
              aria-pressed={tool === t}
              aria-label={Info.label}
              title={Info.label}
              data-testid={`ink-${t}`}
              onClick={() => p.set({ tool: t })}
            >
              <Info.icon />
            </button>
          );
        })}
        {onImage && (
          <button className="ink-tool" aria-label="Add a picture" title="Add a picture" onClick={onImage} data-testid="ink-image">
            <IconImage />
          </button>
        )}
      </div>

      {tool === 'shape' && (
        <div className="ink-tools" role="group" aria-label="Shape">
          {SHAPES.map((s) => (
            <button key={s.id} className="ink-tool small" aria-pressed={p.shape === s.id} aria-label={s.label} title={s.label} onClick={() => p.set({ shape: s.id })}>
              <s.icon />
            </button>
          ))}
          <button className="ink-tool small text" aria-pressed={p.fill} onClick={() => p.set({ fill: !p.fill })} title="Fill shapes">
            Fill
          </button>
        </div>
      )}

      {tool === 'text' && (
        <div className="ink-fonts" role="group" aria-label="Lettering">
          {(['hand', 'serif', 'sans'] as const).map((f) => (
            <button key={f} className={`ink-font ${f}`} aria-pressed={p.font === f} onClick={() => p.set({ font: f })}>
              {f === 'hand' ? 'Hand' : f === 'serif' ? 'Serif' : 'Sans'}
            </button>
          ))}
        </div>
      )}

      {showColour && (
        <div className="ink-swatches" role="group" aria-label="Colour">
          {palette.map((c) => (
            <button
              key={c}
              className="ink-swatch"
              style={{ background: c }}
              aria-label={`Colour ${c}`}
              aria-pressed={p.colors[kind] === c}
              onClick={() => p.setColor(kind, c)}
            />
          ))}
          <label className="ink-swatch custom" title="Any colour" style={{ background: palette.includes(p.colors[kind]) ? undefined : p.colors[kind] }}>
            <span className="sr-only">Choose any colour</span>
            <input type="color" value={p.colors[kind]} onChange={(e) => p.setColor(kind, e.target.value)} />
          </label>
        </div>
      )}

      {kind && tool !== 'erase-object' && (
        <label className="ink-slider">
          <span>Size</span>
          <input
            type="range"
            min={SIZE_RANGE[kind][0]}
            max={SIZE_RANGE[kind][1]}
            step={0.5}
            value={p.sizes[kind]}
            onChange={(e) => p.setSize(kind, Number(e.target.value))}
            data-testid="ink-size"
          />
        </label>
      )}
      {kind && ['pen', 'pencil', 'marker', 'shape'].includes(kind) && (
        <label className="ink-slider">
          <span>Opacity</span>
          <input type="range" min={0.1} max={1} step={0.05} value={p.opacity} onChange={(e) => p.set({ opacity: Number(e.target.value) })} />
        </label>
      )}

      <div className="ink-row">
        <button className="ink-tool" onClick={onUndo} disabled={!canUndo} aria-label="Undo" title="Undo (two-finger tap)" data-testid="ink-undo">
          <IconUndo />
        </button>
        <button className="ink-tool" onClick={onRedo} disabled={!canRedo} aria-label="Redo" title="Redo (three-finger tap)" data-testid="ink-redo">
          <IconRedo />
        </button>
      </div>
      <button
        className="ink-fingers"
        onClick={() => p.set({ fingers: p.fingers === 'auto' ? 'pan' : p.fingers === 'pan' ? 'draw' : 'auto' })}
        title="Auto: fingers draw until Apple Pencil is used, then they move the page."
        data-testid="ink-fingers"
      >
        <small>{p.fingers === 'auto' ? 'Auto' : 'Set'}</small>
        {fingerLabel}
      </button>
    </div>
  );
}
