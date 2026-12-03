import { create } from 'zustand';
import type { FingerMode, ToolId } from './engine';
import type { ShapeKind, TextObj } from './model';
import { HIGHLIGHT_COLORS, INK_COLORS } from './model';

/**
 * Pen settings remembered on this device (not personal content): the last
 * tool, and colour and size per tool, so the pencil stays a pencil.
 */
export type InkKind = 'pen' | 'pencil' | 'marker' | 'highlighter' | 'erase' | 'shape' | 'connector' | 'text';

interface InkPrefs {
  tool: ToolId;
  colors: Record<InkKind, string>;
  sizes: Record<InkKind, number>;
  opacity: number;
  shape: ShapeKind;
  fill: boolean;
  font: TextObj['font'];
  fingers: FingerMode;
  set: (patch: Partial<Omit<InkPrefs, 'set' | 'setColor' | 'setSize'>>) => void;
  setColor: (kind: InkKind, color: string) => void;
  setSize: (kind: InkKind, size: number) => void;
}

const KEY = 'sanctum.ink';

const DEFAULTS = {
  tool: 'pen' as ToolId,
  colors: {
    pen: INK_COLORS[0],
    pencil: INK_COLORS[1],
    marker: INK_COLORS[3],
    highlighter: HIGHLIGHT_COLORS[0],
    erase: '#000000',
    shape: INK_COLORS[1],
    connector: INK_COLORS[2],
    text: INK_COLORS[0],
  },
  sizes: { pen: 3, pencil: 3, marker: 10, highlighter: 22, erase: 26, shape: 4, connector: 3, text: 22 },
  opacity: 1,
  shape: 'rect' as ShapeKind,
  fill: false,
  font: 'hand' as TextObj['font'],
  fingers: 'auto' as FingerMode,
};

function load(): typeof DEFAULTS {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return DEFAULTS;
    return {
      ...DEFAULTS,
      ...raw,
      colors: { ...DEFAULTS.colors, ...(raw.colors ?? {}) },
      sizes: { ...DEFAULTS.sizes, ...(raw.sizes ?? {}) },
    };
  } catch {
    return DEFAULTS;
  }
}

function save(s: InkPrefs) {
  try {
    const { set: _a, setColor: _b, setSize: _c, ...rest } = s;
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    /* private mode: settings just are not remembered */
  }
}

export const useInkPrefs = create<InkPrefs>((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch);
    save(get());
  },
  setColor: (kind, color) => {
    set({ colors: { ...get().colors, [kind]: color } });
    save(get());
  },
  setSize: (kind, size) => {
    set({ sizes: { ...get().sizes, [kind]: size } });
    save(get());
  },
}));

/** Which colour/size slot a tool uses. */
export function kindOf(tool: ToolId): InkKind | null {
  switch (tool) {
    case 'pen':
    case 'pencil':
    case 'marker':
    case 'highlighter':
    case 'erase':
    case 'shape':
    case 'connector':
    case 'text':
      return tool;
    case 'erase-object':
      return 'erase';
    default:
      return null;
  }
}

export const SIZE_RANGE: Record<InkKind, [number, number]> = {
  pen: [1, 16],
  pencil: [1, 14],
  marker: [4, 40],
  highlighter: [10, 60],
  erase: [8, 90],
  shape: [1, 16],
  connector: [1, 10],
  text: [12, 72],
};
