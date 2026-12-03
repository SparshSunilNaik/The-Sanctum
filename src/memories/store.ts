import { create } from 'zustand';
import { deleteWithAssets, listAll, putMany, putOne } from '../data/db';
import type { FrameStyle, MemoryItem, MemoryKind } from '../data/types';
import { assetIds, uid } from '../canvas/model';
import { relatedAssets } from '../canvas/assets';

/**
 * The memory wall in the living room: the south wall left of the fireplace.
 * Items are placed in metres from the wall's centre (x to the viewer's
 * right, y up) and drawn as real framed objects in the house.
 */
export const WALL = {
  /** World position of the wall's centre, on its living-room face. */
  cx: -4.1,
  cy: 2.05,
  z: -0.085,
  width: 3.3,
  height: 2.3,
};

export const KIND_INFO: Record<MemoryKind, { name: string; w: number; frame: FrameStyle }> = {
  photo: { name: 'Framed photo', w: 0.5, frame: 'oak' },
  polaroid: { name: 'Polaroid', w: 0.3, frame: 'none' },
  note: { name: 'Note', w: 0.28, frame: 'none' },
  quote: { name: 'Quote', w: 0.55, frame: 'black' },
  letter: { name: 'Letter', w: 0.42, frame: 'none' },
  milestone: { name: 'Milestone', w: 0.5, frame: 'brass' },
};

export const FRAMES: { id: FrameStyle; name: string; color: string }[] = [
  { id: 'oak', name: 'Oak', color: '#b48a5a' },
  { id: 'walnut', name: 'Walnut', color: '#5b3e2b' },
  { id: 'black', name: 'Black', color: '#1d1c1b' },
  { id: 'brass', name: 'Brass', color: '#b8954f' },
  { id: 'white', name: 'White', color: '#ece8df' },
  { id: 'none', name: 'None', color: 'transparent' },
];

export const FRAME_COLOR = Object.fromEntries(FRAMES.map((f) => [f.id, f.color])) as Record<FrameStyle, string>;

export const NOTE_TINTS = ['#f6e7a8', '#f4d3c4', '#d7e6c8', '#cfe0ea', '#f4eee2'];

/** Height ÷ width of an item (photos follow their picture). */
export function aspectOf(item: Pick<MemoryItem, 'kind'>, imageAspect?: number): number {
  switch (item.kind) {
    case 'photo':
      return imageAspect && Number.isFinite(imageAspect) ? Math.min(3, Math.max(0.3, imageAspect)) : 0.75;
    case 'polaroid':
      return 1.21;
    case 'note':
      return 1;
    case 'quote':
      return 0.72;
    case 'letter':
      return 1.35;
    case 'milestone':
      return 0.62;
  }
}

/** Keep an item's centre on the wall. */
export function clampToWall(item: Pick<MemoryItem, 'x' | 'y' | 'w'>, aspect: number) {
  const hw = Math.min(item.w, WALL.width) / 2;
  const hh = Math.min(item.w * aspect, WALL.height) / 2;
  return {
    x: Math.min(WALL.width / 2 - hw, Math.max(-WALL.width / 2 + hw, item.x)),
    y: Math.min(WALL.height / 2 - hh, Math.max(-WALL.height / 2 + hh, item.y)),
  };
}

export function newMemory(kind: MemoryKind, extra: Partial<MemoryItem> = {}, now = Date.now()): MemoryItem {
  const info = KIND_INFO[kind];
  // A little scatter so new things do not land exactly on top of each other.
  const jitter = () => (Math.random() - 0.5) * 0.5;
  return {
    id: uid(),
    kind,
    x: jitter(),
    y: jitter() * 0.6,
    w: info.w,
    rotation: kind === 'note' || kind === 'polaroid' ? (Math.random() - 0.5) * 0.12 : 0,
    frame: info.frame,
    z: now,
    title: '',
    text: '',
    date: '',
    description: '',
    tint: kind === 'note' ? NOTE_TINTS[Math.floor(Math.random() * NOTE_TINTS.length)] : undefined,
    createdAt: now,
    updatedAt: now,
    ...extra,
  };
}

/** Example pieces, clearly marked and removable in one go. No photos. */
export function demoMemories(now = Date.now()): MemoryItem[] {
  return [
    newMemory('quote', { id: `demo-${uid()}`, x: -0.85, y: 0.45, text: 'Not all those who wander are lost.', title: 'An old favourite', rotation: 0 }, now),
    newMemory('milestone', { id: `demo-${uid()}`, x: 0.75, y: 0.5, title: 'Moved into the mountains', date: '2026-01-01', description: 'An example milestone. Edit or take it down.', rotation: 0 }, now + 1),
    newMemory('note', { id: `demo-${uid()}`, x: -0.2, y: -0.45, text: 'Pin photos, notes and letters here.\nThis is an example.', tint: NOTE_TINTS[0], rotation: -0.05 }, now + 2),
    newMemory('letter', { id: `demo-${uid()}`, x: 0.95, y: -0.4, title: 'Dear future me,', text: 'Remember the quiet mornings.\n\n(An example letter.)', rotation: 0.03 }, now + 3),
  ];
}

export const isDemo = (m: MemoryItem) => m.id.startsWith('demo-');

/** Asset ids an item owns (its picture and anything drawn on it). */
export function ownedAssets(m: MemoryItem): string[] {
  return [...(m.asset ? [m.asset] : []), ...(m.original ? [m.original] : []), ...(m.ink ? assetIds(m.ink) : [])];
}

interface MemoryStore {
  items: MemoryItem[];
  loaded: boolean;
  /** Bumped whenever pictures change, so textures refresh. */
  version: number;
  load: () => Promise<void>;
  save: (m: MemoryItem) => Promise<void>;
  saveMany: (list: MemoryItem[]) => Promise<void>;
  remove: (m: MemoryItem) => Promise<void>;
}

export const useMemories = create<MemoryStore>((set, get) => ({
  items: [],
  loaded: false,
  version: 0,
  load: async () => {
    const items = await listAll('memories');
    set({ items: items.sort((a, b) => a.z - b.z), loaded: true });
  },
  save: async (m) => {
    const next = { ...m, updatedAt: Date.now() };
    set({ items: upsert(get().items, next), version: get().version + 1 });
    await putOne('memories', next);
  },
  saveMany: async (list) => {
    let items = get().items;
    for (const m of list) items = upsert(items, m);
    set({ items, version: get().version + 1 });
    await putMany('memories', list);
  },
  remove: async (m) => {
    set({ items: get().items.filter((x) => x.id !== m.id), version: get().version + 1 });
    await deleteWithAssets('memories', m.id, await relatedAssets(ownedAssets(m)));
  },
}));

function upsert(items: MemoryItem[], m: MemoryItem): MemoryItem[] {
  const i = items.findIndex((x) => x.id === m.id);
  const next = i < 0 ? [...items, m] : items.map((x) => (x.id === m.id ? m : x));
  return next.sort((a, b) => a.z - b.z);
}
