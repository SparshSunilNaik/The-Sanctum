import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Obstacle } from '../world/collision';

export type V3 = [number, number, number];

export interface PartOptions {
  color?: THREE.ColorRepresentation;
  rot?: V3;
  /** Override texture scale (metres per texture repeat are handled by the material). */
  uv?: number;
}

/**
 * Collects many small static parts and merges them into one geometry per
 * material. A room with hundreds of parts renders in a handful of draw calls.
 * UVs are written in metres so procedural textures keep a consistent scale.
 */
export class Batcher {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  readonly obstacles: Obstacle[] = [];
  private tmpColor = new THREE.Color();

  private get top() {
    return this.stack[this.stack.length - 1];
  }

  /** Run `fn` with a translated/rotated local frame. */
  group(pos: V3, rotY: number, fn: () => void) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    this.stack.push(this.top.clone().multiply(m));
    try {
      fn();
    } finally {
      this.stack.pop();
    }
  }

  /** Current frame's yaw and origin, used to place obstacles. */
  private frame() {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    this.top.decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    return { p, yaw: e.y };
  }

  /** Register a walking obstacle (local frame, half extents). */
  block(cx: number, cz: number, hx: number, hz: number, rot = 0) {
    const { p, yaw } = this.frame();
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.obstacles.push({ cx: p.x + cx * c + cz * s, cz: p.z - cx * s + cz * c, hx, hz, rot: yaw + rot });
  }

  add(material: string, geo: THREE.BufferGeometry, pos: V3 = [0, 0, 0], opts: PartOptions = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g === geo) g = geo.clone();
    if (opts.uv && g.attributes.uv) {
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * opts.uv, uv.getY(i) * opts.uv);
    }
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(opts.rot ?? [0, 0, 0]), 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(this.top.clone().multiply(m));
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    this.tmpColor.set(opts.color ?? 0xffffff);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = this.tmpColor.r;
      colors[i * 3 + 1] = this.tmpColor.g;
      colors[i * 3 + 2] = this.tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Keep only the attributes every part shares so they can be merged.
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    g.clearGroups();
    const list = this.parts.get(material) ?? [];
    list.push(g);
    this.parts.set(material, list);
  }

  /** Box with UVs in metres on every face. */
  box(material: string, pos: V3, size: V3, opts: PartOptions = {}) {
    const [sx, sy, sz] = size;
    const g = new THREE.BoxGeometry(sx, sy, sz);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    // Face order: +x, -x, +y, -y, +z, -z; 4 vertices each.
    const dims: [number, number][] = [
      [sz, sy],
      [sz, sy],
      [sx, sz],
      [sx, sz],
      [sx, sy],
      [sx, sy],
    ];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
      }
    }
    this.add(material, g, pos, opts);
  }

  rounded(material: string, pos: V3, size: V3, radius: number, opts: PartOptions = {}) {
    const g = new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(radius, Math.min(...size) / 2 - 0.001));
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const s = Math.max(size[0], size[2]);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s, uv.getY(i) * size[1]);
    this.add(material, g, pos, opts);
  }

  cylinder(material: string, pos: V3, rTop: number, rBottom: number, h: number, segments = 16, opts: PartOptions = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const circ = Math.PI * 2 * Math.max(rTop, rBottom);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * h);
    this.add(material, g, pos, opts);
  }

  sphere(material: string, pos: V3, r: number, opts: PartOptions & { w?: number; h?: number; scale?: V3 } = {}) {
    const g = new THREE.SphereGeometry(r, opts.w ?? 16, opts.h ?? 12);
    if (opts.scale) g.scale(...opts.scale);
    this.add(material, g, pos, opts);
  }

  torus(material: string, pos: V3, r: number, tube: number, arc = Math.PI * 2, opts: PartOptions = {}) {
    const g = new THREE.TorusGeometry(r, tube, 8, 24, arc);
    this.add(material, g, pos, opts);
  }

  /** A flat rectangle facing +z in the local frame (use rot to orient). */
  plane(material: string, pos: V3, w: number, h: number, opts: PartOptions = {}) {
    const g = new THREE.PlaneGeometry(w, h);
    this.add(material, g, pos, opts);
  }

  /** Merge parts and return one geometry per material. */
  build(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    for (const [mat, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      out.set(mat, merged);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    return out;
  }
}
