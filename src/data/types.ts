/**
 * Shapes of everything Sanctum stores on the device. Each record type has a
 * normaliser in migrations.ts that upgrades older shapes and fills defaults,
 * so data written by any earlier version can always be read.
 */
import type { CanvasDoc, CanvasObject } from '../canvas/model';

export type { CanvasDoc };

/** Legacy (schema v1) sketchbook page; migrated into canvases. */
export interface SketchPage {
  id: string;
  createdAt: number;
  updatedAt: number;
  strokes: {
    tool: 'pencil' | 'ink' | 'wash' | 'eraser';
    color: string;
    size: number;
    points: { x: number; y: number; p: number }[];
  }[];
  thumbnail?: string;
}

/** Legacy (schema v1) journal entry. */
export interface JournalEntryV1 {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  body: string;
}

export type PaperStyle = 'plain' | 'lined' | 'dotted' | 'grid';
export type PaperTone = 'cream' | 'white' | 'night';

export interface JournalPage {
  id: string;
  text: string;
  /** Handwriting, drawings and attached images, in page units (1000 wide). */
  objects: CanvasObject[];
}

export interface JournalEntry {
  id: string;
  v: 2;
  createdAt: number;
  updatedAt: number;
  title: string;
  pages: JournalPage[];
  tags: string[];
  bookmarked: boolean;
  paper: PaperStyle;
  tone: PaperTone;
}

export type BookStatus = 'want' | 'reading' | 'finished';

export interface Book {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  note: string;
  addedAt: number;
}

/** Binary assets: imported images and their display copies. */
export interface Asset {
  id: string;
  mime: string;
  width: number;
  height: number;
  /** Original bytes, or a downscaled display copy. */
  data: ArrayBuffer;
  role: 'original' | 'display' | 'thumb';
  /** For display/thumb copies: the original they were made from. */
  parent?: string;
  createdAt: number;
}

export type MemoryKind = 'photo' | 'polaroid' | 'note' | 'quote' | 'letter' | 'milestone';
export type FrameStyle = 'oak' | 'walnut' | 'black' | 'brass' | 'white' | 'none';

export interface MemoryItem {
  id: string;
  kind: MemoryKind;
  /** Centre on the wall, metres from the wall's centre (x right, y up). */
  x: number;
  y: number;
  /** Width in metres. */
  w: number;
  rotation: number;
  frame: FrameStyle;
  z: number;
  title: string;
  text: string;
  date: string;
  description: string;
  /** Display-size image asset (and its untouched original). */
  asset?: string;
  original?: string;
  /** Handwriting for notes, in card units (1000 wide). */
  ink?: CanvasObject[];
  tint?: string;
  createdAt: number;
  updatedAt: number;
}

export type ProjectStatus = 'idea' | 'active' | 'paused' | 'done';
export type TaskStatus = 'todo' | 'doing' | 'done';

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  due: string;
  createdAt: number;
}

export interface Milestone {
  id: string;
  title: string;
  due: string;
  done: boolean;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  notes: string;
  repo: string;
  deploy: string;
  tasks: Task[];
  milestones: Milestone[];
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export const APPLICATION_STATUSES = ['interested', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export type WorkArrangement = '' | 'onsite' | 'hybrid' | 'remote';

export interface Interview {
  id: string;
  at: string;
  note: string;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  url: string;
  appliedOn: string;
  location: string;
  arrangement: WorkArrangement;
  compensation: string;
  status: ApplicationStatus;
  interviews: Interview[];
  followUp: string;
  notes: string;
  contact: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceItem {
  id: string;
  kind: 'note' | 'link';
  title: string;
  body: string;
  url: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}
