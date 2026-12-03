/**
 * The architectural plan of Sanctum.
 *
 * World units are metres. +x is east, -z is north (towards the valley and
 * the mountains), y is up. The floor of the house is at y = 0.
 *
 *            N (mountains)
 *   ┌──────────────── terrace ────────────────┐
 *   │ library  │      living       │  studio  │   z -8 .. 0
 *   ├──────────┼───────────────────┼──────────┤
 *   │ bedroom  │       study       │ workshop │   z  0 .. 8
 *   └──────────┴───────────────────┴──────────┘
 *    x -16..-6     x -6..6            x 6..16
 */

export type RoomId = 'living' | 'studio' | 'study' | 'library' | 'workshop' | 'bedroom' | 'terrace';

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Viewpoint {
  x: number;
  z: number;
  /** A point the camera looks at (x, y, z). */
  look: [number, number, number];
}

export interface Room {
  id: RoomId;
  name: string;
  /** Short evocative line shown in the navigator. */
  line: string;
  bounds: Rect;
  ceiling: number;
  outdoor: boolean;
  viewpoint: Viewpoint;
}

export const EYE_HEIGHT = 1.62;
export const SEATED_EYE_HEIGHT = 1.12;
export const PLAYER_RADIUS = 0.28;

export const ROOMS: Room[] = [
  {
    id: 'living',
    name: 'Living Room',
    line: 'Fire, music and the long view',
    bounds: { minX: -6, maxX: 6, minZ: -8, maxZ: 0 },
    ceiling: 4.8,
    outdoor: false,
    viewpoint: { x: 4.7, z: -0.9, look: [-1.5, 1.3, -6.5] },
  },
  {
    id: 'studio',
    name: 'Studio',
    line: 'Paper, ink and north light',
    bounds: { minX: 6, maxX: 16, minZ: -8, maxZ: 0 },
    ceiling: 3.4,
    outdoor: false,
    viewpoint: { x: 7.3, z: -0.9, look: [12.5, 0.9, -6.5] },
  },
  {
    id: 'study',
    name: 'Study',
    line: 'Machines, notes and deep work',
    bounds: { minX: -6, maxX: 6, minZ: 0, maxZ: 8 },
    ceiling: 3.4,
    outdoor: false,
    viewpoint: { x: 4.6, z: 1.0, look: [-0.5, 1.0, 6.8] },
  },
  {
    id: 'library',
    name: 'Library',
    line: 'Shelves, lamplight and a deep chair',
    bounds: { minX: -16, maxX: -6, minZ: -8, maxZ: 0 },
    ceiling: 3.4,
    outdoor: false,
    viewpoint: { x: -7.0, z: -1.0, look: [-14.5, 1.3, -5.0] },
  },
  {
    id: 'workshop',
    name: 'Workshop',
    line: 'Tools, timber and experiments',
    bounds: { minX: 6, maxX: 16, minZ: 0, maxZ: 8 },
    ceiling: 3.4,
    outdoor: false,
    viewpoint: { x: 7.2, z: 1.1, look: [12.0, 0.9, 5.0] },
  },
  {
    id: 'bedroom',
    name: 'Bedroom',
    line: 'Rest, reflection and the forest',
    bounds: { minX: -16, maxX: -6, minZ: 0, maxZ: 8 },
    ceiling: 3.4,
    outdoor: false,
    viewpoint: { x: -7.0, z: 1.2, look: [-13.5, 1.0, 5.5] },
  },
  {
    id: 'terrace',
    name: 'Terrace',
    line: 'Open air above the valley',
    bounds: { minX: -12, maxX: 12, minZ: -15, maxZ: -8 },
    ceiling: 0,
    outdoor: true,
    viewpoint: { x: -1.5, z: -9.0, look: [2, 2.5, -40] },
  },
];

export const ROOM_BY_ID: Record<RoomId, Room> = Object.fromEntries(ROOMS.map((r) => [r.id, r])) as Record<
  RoomId,
  Room
>;

export type WallKind = 'stone' | 'plaster' | 'glass' | 'rail';

export interface Opening {
  /** Start and end along the wall, in metres from the wall's start point. */
  from: number;
  to: number;
  kind: 'door' | 'window';
  /** Window sill height (windows only). */
  sill?: number;
  /** Top of the opening. */
  head?: number;
}

export interface WallDef {
  /** Axis-aligned segment from a to b (x, z). */
  a: [number, number];
  b: [number, number];
  kind: WallKind;
  height: number;
  thickness: number;
  openings?: Opening[];
}

const EXT = 0.3;
const INT = 0.16;
const GLASS = 0.12;

export const WALLS: WallDef[] = [
  // North glass facade, facing the mountains.
  { a: [-16, -8], b: [-6, -8], kind: 'glass', height: 3.4, thickness: GLASS },
  {
    a: [-6, -8],
    b: [6, -8],
    kind: 'glass',
    height: 4.8,
    thickness: GLASS,
    openings: [{ from: 4.6, to: 7.4, kind: 'door', head: 2.7 }],
  },
  { a: [6, -8], b: [16, -8], kind: 'glass', height: 3.4, thickness: GLASS },
  // South stone wall with windows.
  {
    a: [-16, 8],
    b: [16, 8],
    kind: 'stone',
    height: 3.4,
    thickness: EXT,
    openings: [
      // The front door, into the study (see FRONT_DOOR).
      { from: 10.6, to: 11.9, kind: 'door', head: 2.6 },
      { from: 13, to: 19, kind: 'window', sill: 0.75, head: 2.6 },
      { from: 23.5, to: 27, kind: 'window', sill: 0.9, head: 2.4 },
    ],
  },
  // West facade: stone behind the library, glass in the bedroom.
  { a: [-16, -8], b: [-16, 0], kind: 'stone', height: 3.4, thickness: EXT },
  { a: [-16, 0], b: [-16, 8], kind: 'glass', height: 3.4, thickness: GLASS },
  // East facade: glass in the studio, stone at the workshop.
  { a: [16, -8], b: [16, 0], kind: 'glass', height: 3.4, thickness: GLASS },
  {
    a: [16, 0],
    b: [16, 8],
    kind: 'stone',
    height: 3.4,
    thickness: EXT,
    openings: [{ from: 4.2, to: 6.8, kind: 'window', sill: 1.0, head: 2.5 }],
  },
  // Interior partitions.
  {
    a: [-6, -8],
    b: [-6, 0],
    kind: 'plaster',
    height: 4.8,
    thickness: INT,
    openings: [{ from: 2.8, to: 5.2, kind: 'door', head: 2.7 }],
  },
  {
    a: [6, -8],
    b: [6, 0],
    kind: 'plaster',
    height: 4.8,
    thickness: INT,
    openings: [{ from: 2.8, to: 5.2, kind: 'door', head: 2.7 }],
  },
  { a: [-16, 0], b: [-6, 0], kind: 'plaster', height: 3.4, thickness: INT },
  {
    a: [-6, 0],
    b: [6, 0],
    kind: 'stone',
    height: 4.8,
    thickness: INT,
    openings: [{ from: 9.4, to: 11.2, kind: 'door', head: 2.5 }],
  },
  {
    a: [6, 0],
    b: [16, 0],
    kind: 'plaster',
    height: 3.4,
    thickness: INT,
    openings: [{ from: 4.3, to: 5.9, kind: 'door', head: 2.4 }],
  },
  {
    a: [-6, 0],
    b: [-6, 8],
    kind: 'plaster',
    height: 3.4,
    thickness: INT,
    openings: [{ from: 1.8, to: 3.4, kind: 'door', head: 2.4 }],
  },
  {
    a: [6, 0],
    b: [6, 8],
    kind: 'plaster',
    height: 3.4,
    thickness: INT,
    openings: [{ from: 1.8, to: 3.4, kind: 'door', head: 2.4 }],
  },
  // Terrace glass balustrade.
  { a: [-12, -15], b: [12, -15], kind: 'rail', height: 1.05, thickness: 0.08 },
  { a: [-12, -15], b: [-12, -8], kind: 'rail', height: 1.05, thickness: 0.08 },
  { a: [12, -15], b: [12, -8], kind: 'rail', height: 1.05, thickness: 0.08 },
];

export interface Door {
  rooms: [RoomId, RoomId];
  x: number;
  z: number;
  /** Axis of the wall's normal: 'z' means you pass through travelling along z. */
  normal: 'x' | 'z';
}

export const DOORS: Door[] = [
  { rooms: ['living', 'terrace'], x: 0, z: -8, normal: 'z' },
  { rooms: ['living', 'library'], x: -6, z: -4, normal: 'x' },
  { rooms: ['living', 'studio'], x: 6, z: -4, normal: 'x' },
  { rooms: ['living', 'study'], x: 4.3, z: 0, normal: 'z' },
  { rooms: ['studio', 'workshop'], x: 11.1, z: 0, normal: 'z' },
  { rooms: ['study', 'bedroom'], x: -6, z: 2.6, normal: 'x' },
  { rooms: ['study', 'workshop'], x: 6, z: 2.6, normal: 'x' },
];

export function pointInRect(x: number, z: number, r: Rect, inset = 0): boolean {
  return x >= r.minX + inset && x <= r.maxX - inset && z >= r.minZ + inset && z <= r.maxZ - inset;
}

/** Which room contains the point, if any. */
export function roomAt(x: number, z: number): RoomId | null {
  for (const room of ROOMS) if (pointInRect(x, z, room.bounds)) return room.id;
  return null;
}

/** Yaw (rotation about +y) that makes a camera at (x, z) face the point (tx, tz). */
export function yawTowards(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

export function pitchTowards(x: number, y: number, z: number, tx: number, ty: number, tz: number): number {
  const d = Math.hypot(tx - x, tz - z);
  return Math.atan2(ty - y, d);
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export function viewpointPose(room: Room): Pose {
  const v = room.viewpoint;
  return {
    x: v.x,
    y: EYE_HEIGHT,
    z: v.z,
    yaw: yawTowards(v.x, v.z, v.look[0], v.look[2]),
    pitch: pitchTowards(v.x, EYE_HEIGHT, v.z, ...v.look),
  };
}

/** Outer footprint of the enclosed house (used to keep rain and snow outside). */
export const HOUSE_FOOTPRINT: Rect = { minX: -16.3, maxX: 16.3, minZ: -8.2, maxZ: 8.3 };

/**
 * The front door: a timber pivot door in the south wall, opening into the
 * study. It is closed (and solid) except during the arrival sequence.
 */
export const FRONT_DOOR = {
  x: -4.75,
  z: 8,
  width: 1.3,
  head: 2.6,
  /** Hinge line, on the west jamb; the door swings inward (towards -z). */
  hingeX: -5.4,
} as const;

/** Where the camera waits outside the front door. */
export const ENTRANCE_POSE = {
  x: -3.45,
  y: 1.6,
  z: 13.7,
  yaw: yawTowards(-3.45, 13.7, -5.4, 8),
  pitch: 0.02,
};

/** Just inside the front door, looking into the study. */
export const ARRIVAL_POSE = {
  x: FRONT_DOOR.x,
  y: EYE_HEIGHT,
  z: 6.35,
  yaw: yawTowards(FRONT_DOOR.x, 6.35, -1.2, 2.6),
  pitch: -0.04,
};
