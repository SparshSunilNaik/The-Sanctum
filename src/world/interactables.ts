import type { RoomId } from './layout';

export type InteractableId =
  | 'fireplace'
  | 'record'
  | 'sofa'
  | 'sketchbook'
  | 'shelves'
  | 'readingChair'
  | 'computer'
  | 'pendulum'
  | 'journal'
  | 'lounger'
  | 'armchair'
  | 'bed'
  | 'terraceSofa'
  | 'memories';

export interface Interactable {
  id: InteractableId;
  room: RoomId;
  label: string;
  /** Hotspot position (x, y, z). */
  at: [number, number, number];
  kind: 'panel' | 'seat';
  /** Where the camera stands while interacting, and what it looks at. */
  focus: { x: number; y: number; z: number; look: [number, number, number] };
}

export const INTERACTABLES: Interactable[] = [
  {
    id: 'memories',
    room: 'living',
    label: 'Memory wall',
    at: [-4.1, 1.35, -0.3],
    kind: 'panel',
    focus: { x: -4.1, y: 1.62, z: -3.7, look: [-4.1, 1.95, 0] },
  },
  {
    id: 'fireplace',
    room: 'living',
    label: 'Fireplace',
    at: [0, 1.45, -0.8],
    kind: 'panel',
    focus: { x: 0.9, y: 1.5, z: -3.4, look: [0, 0.85, -0.6] },
  },
  {
    id: 'record',
    room: 'living',
    label: 'Record player',
    at: [-5.55, 1.0, -1.55],
    kind: 'panel',
    focus: { x: -4.4, y: 1.55, z: -1.7, look: [-5.6, 0.7, -1.55] },
  },
  {
    id: 'sofa',
    room: 'living',
    label: 'Sit by the fire',
    at: [0.6, 0.85, -5.35],
    kind: 'seat',
    focus: { x: 0.6, y: 1.12, z: -5.25, look: [0, 0.95, -0.6] },
  },
  {
    id: 'sketchbook',
    room: 'studio',
    label: 'Studio canvas',
    at: [11.0, 1.12, -6.45],
    kind: 'panel',
    focus: { x: 11.0, y: 1.62, z: -5.35, look: [11.0, 0.86, -6.55] },
  },
  {
    id: 'shelves',
    room: 'library',
    label: 'Reading list',
    at: [-15.3, 1.55, -3.8],
    kind: 'panel',
    focus: { x: -13.2, y: 1.62, z: -3.8, look: [-15.6, 1.45, -3.8] },
  },
  {
    id: 'readingChair',
    room: 'library',
    label: 'Reading chair',
    at: [-13.3, 0.95, -6.35],
    kind: 'seat',
    focus: { x: -13.3, y: 1.12, z: -6.45, look: [-12.0, 2.2, -30] },
  },
  {
    id: 'computer',
    room: 'study',
    label: 'Workstation',
    at: [0, 1.3, 7.3],
    kind: 'panel',
    focus: { x: 0, y: 1.5, z: 5.75, look: [0, 1.05, 7.45] },
  },
  {
    id: 'pendulum',
    room: 'workshop',
    label: 'Pendulum lab',
    at: [11.0, 1.95, 4.2],
    kind: 'panel',
    focus: { x: 11.0, y: 1.55, z: 2.35, look: [11.0, 1.35, 4.2] },
  },
  {
    id: 'journal',
    room: 'bedroom',
    label: 'Journal',
    at: [-15.3, 1.0, 2.0],
    kind: 'panel',
    focus: { x: -14.1, y: 1.5, z: 2.0, look: [-15.4, 0.78, 2.0] },
  },
  {
    id: 'lounger',
    room: 'terrace',
    label: 'Lie back and watch',
    at: [-3.2, 0.8, -12.4],
    kind: 'seat',
    focus: { x: -3.2, y: 0.95, z: -12.0, look: [-3.0, 7, -60] },
  },
  {
    id: 'armchair',
    room: 'living',
    label: 'Leather armchair',
    at: [-2.5, 0.85, -2.5],
    kind: 'seat',
    focus: { x: -2.62, y: 1.12, z: -2.55, look: [0.6, 1.0, -2.2] },
  },
  {
    id: 'bed',
    room: 'bedroom',
    label: 'Lie down',
    at: [-11.5, 0.75, 6.0],
    kind: 'seat',
    focus: { x: -11.5, y: 0.98, z: 7.0, look: [-14.6, 1.6, 1.4] },
  },
  {
    id: 'terraceSofa',
    room: 'terrace',
    label: 'Outdoor sofa',
    at: [6.2, 0.8, -12.4],
    kind: 'seat',
    focus: { x: 6.2, y: 1.12, z: -12.15, look: [4.5, 5, -60] },
  },
];

export const INTERACTABLE_BY_ID = Object.fromEntries(INTERACTABLES.map((i) => [i.id, i])) as Record<
  InteractableId,
  Interactable
>;
