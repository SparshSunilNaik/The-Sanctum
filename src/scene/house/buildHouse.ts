import * as THREE from 'three';
import { Batcher } from '../../render/batcher';
import type { MaterialLibrary } from '../../render/materials';
import { ROOMS, type RoomId } from '../../world/layout';
import type { Obstacle } from '../../world/collision';
import { buildArchitecture } from './architecture';
import { ROOM_BUILDERS } from './rooms';

export interface HouseBuild {
  /** Static meshes grouped per room (plus 'shell' for architecture). */
  groups: { id: RoomId | 'shell'; meshes: THREE.Mesh[] }[];
  glass: THREE.Mesh[];
  obstacles: Obstacle[];
  stats: { meshes: number; triangles: number };
}

const NO_SHADOW_CAST = new Set(['blob', 'glow', 'screen', 'glass', 'paper', 'soot']);

export function toMeshes(geos: Map<string, THREE.BufferGeometry>, mats: MaterialLibrary, castShadow: boolean): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const [key, geo] of geos) {
    const mesh = new THREE.Mesh(geo, mats.get(key));
    mesh.name = key;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.castShadow = castShadow && !NO_SHADOW_CAST.has(key);
    mesh.receiveShadow = key !== 'blob' && key !== 'glow' && key !== 'screen';
    if (key === 'blob') mesh.renderOrder = 1;
    out.push(mesh);
  }
  return out;
}

/** Build every static part of the house. Runs once at start-up. */
export function buildHouse(mats: MaterialLibrary): HouseBuild {
  const obstacles: Obstacle[] = [];
  const groups: HouseBuild['groups'] = [];
  const shell = new Batcher();
  const glass = new Batcher();
  buildArchitecture(shell, glass);
  obstacles.push(...shell.obstacles);
  groups.push({ id: 'shell', meshes: toMeshes(shell.build(), mats, true) });
  for (const room of ROOMS) {
    const b = new Batcher();
    ROOM_BUILDERS[room.id](b);
    obstacles.push(...b.obstacles);
    groups.push({ id: room.id, meshes: toMeshes(b.build(), mats, true) });
  }
  const glassMeshes = toMeshes(glass.build(), mats, false);
  for (const g of glassMeshes) g.renderOrder = 2;

  let meshes = 0;
  let triangles = 0;
  for (const g of groups)
    for (const m of g.meshes) {
      meshes++;
      triangles += m.geometry.attributes.position.count / 3;
    }
  return { groups, glass: glassMeshes, obstacles, stats: { meshes, triangles } };
}
