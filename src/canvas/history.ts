import type { CanvasObject, Layer } from './model';

/**
 * Undo history as snapshots of the object and layer arrays. Objects are
 * immutable, so a snapshot shares nearly everything with its neighbours and
 * costs one array of references.
 */
export interface Snapshot {
  objects: CanvasObject[];
  layers: Layer[];
}

export class History {
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  constructor(private limit = 200) {}

  /** Record the state *before* a change. */
  push(s: Snapshot) {
    this.past.push(s);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: Snapshot): Snapshot | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(current);
    return prev;
  }

  redo(current: Snapshot): Snapshot | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(current);
    return next;
  }

  clear() {
    this.past = [];
    this.future = [];
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }
}
