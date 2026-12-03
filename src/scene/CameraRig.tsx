import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { input, player, angleDelta, easeInOut, MAX_PITCH, WALK_SPEED, setPose } from '../controls/player';
import { cancelAuto, forgetReturn, interact, standUp, walkTo } from '../controls/navigation';
import { allObstacles, moveWithCollisions } from '../world/collision';
import { EYE_HEIGHT, roomAt, ROOMS, WALLS } from '../world/layout';
import { buildAllWallPieces } from '../world/walls';
import { INTERACTABLES, type InteractableId } from '../world/interactables';
import { useSession } from '../state/session';
import { usePrefs, type LampRoom } from '../state/prefs';
import { memoryTargets } from './MemoryWall';
import { LAMPS } from './Atmosphere';
import { clearMood } from '../state/moods';
import { audio } from '../audio/engine';
import { saveLocation } from '../state/location';
import { smoothstep } from '../world/noise';

const LOOK_RADIANS_PER_PX = 0.0042;

/** Applies input, walking, tap-to-walk and cinematic transitions to the camera. */
export function CameraRig() {
  const { camera } = useThree();
  const lastSave = useRef(0);

  useEffect(() => {
    camera.rotation.order = 'YXZ';
  }, [camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = player.pose;
    const session = useSession.getState();
    const lookSpeed = usePrefs.getState().lookSpeed;

    // On the doorstep: no walking or looking, just a slow, breathing hold.
    if (!session.entered && player.mode !== 'transition') {
      input.lookDX = 0;
      input.lookDY = 0;
      const t = performance.now() / 1000;
      const sway = document.documentElement.dataset.motion === 'reduce' ? 0 : 1;
      camera.position.set(p.x + Math.sin(t * 0.21) * 0.05 * sway, p.y + Math.sin(t * 0.37) * 0.012 * sway, p.z);
      camera.rotation.set(p.pitch, p.yaw + Math.sin(t * 0.17) * 0.006 * sway, 0);
      return;
    }

    // Look (disabled during flights so the camera is not fought over).
    if (player.mode !== 'transition') {
      p.yaw -= input.lookDX * LOOK_RADIANS_PER_PX * lookSpeed;
      p.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, p.pitch - input.lookDY * LOOK_RADIANS_PER_PX * lookSpeed));
      if (input.lookDX || input.lookDY) player.dirty = true;
    }
    input.lookDX = 0;
    input.lookDY = 0;

    // Movement intent from joystick and keyboard.
    let mx = input.joyX;
    let my = input.joyY;
    const k = input.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyA')) mx -= 1;
    if (k.has('KeyD')) mx += 1;
    if (k.has('ArrowLeft')) p.yaw += 1.8 * dt;
    if (k.has('ArrowRight')) p.yaw -= 1.8 * dt;
    const mag = Math.min(1, Math.hypot(mx, my));
    const wantsMove = mag > 0.05;

    if (player.mode === 'seated') {
      if (wantsMove) standUp();
    } else if (player.mode === 'transition' && player.transition) {
      const t = player.transition;
      // Flights run on wall-clock time so a slow frame never stretches them out.
      t.elapsed += Math.min(delta, 0.5);
      const raw = Math.min(1, t.elapsed / t.duration);
      const e = easeInOut(raw);
      const pos = t.curve.getPointAt(e);
      // Look along the path while travelling, settling into the final view.
      const ahead = t.curve.getPointAt(Math.min(1, e + 0.04));
      const dx = ahead.x - pos.x;
      const dz = ahead.z - pos.z;
      const travelYaw = Math.hypot(dx, dz) > 1e-3 ? Math.atan2(-dx, -dz) : t.to.yaw;
      const short = t.curve.getLength() < 2.5;
      const settle = short ? smoothstep(0, 1, raw) : smoothstep(0.55, 0.98, raw);
      const depart = short ? 1 : smoothstep(0, 0.2, raw);
      const midYaw = t.from.yaw + angleDelta(t.from.yaw, travelYaw) * depart;
      p.x = pos.x;
      p.y = pos.y;
      p.z = pos.z;
      p.yaw = midYaw + angleDelta(midYaw, t.to.yaw) * settle;
      const midPitch = t.from.pitch * (1 - depart);
      p.pitch = midPitch + (t.to.pitch - midPitch) * settle;
      if (raw >= 1) {
        setPose(t.to);
        player.transition = null;
        player.mode = 'walk';
        useSession.getState().set({ transitioning: false });
        saveLocation();
        t.onDone?.();
      }
    } else {
      if (wantsMove) {
        if (player.mode === 'auto') cancelAuto();
        if (session.interaction) useSession.getState().set({ interaction: null });
        forgetReturn();
        const fx = -Math.sin(p.yaw);
        const fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw);
        const rz = -Math.sin(p.yaw);
        const speed = WALK_SPEED * (k.has('ShiftLeft') ? 1.8 : 1);
        const vx = (fx * my + rx * mx) / Math.max(1, Math.hypot(mx, my));
        const vz = (fz * my + rz * mx) / Math.max(1, Math.hypot(mx, my));
        const next = moveWithCollisions({ x: p.x, z: p.z }, vx * speed * mag * dt, vz * speed * mag * dt, allObstacles());
        p.x = next.x;
        p.z = next.z;
        player.dirty = true;
      } else if (player.mode === 'auto' && player.path?.length) {
        const target = player.path[0];
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const dist = Math.hypot(dx, dz);
        const step = Math.min(dist, WALK_SPEED * dt);
        const next = moveWithCollisions({ x: p.x, z: p.z }, (dx / (dist || 1)) * step, (dz / (dist || 1)) * step, allObstacles());
        const progressed = Math.hypot(next.x - p.x, next.z - p.z);
        player.stuckTime = progressed < step * 0.3 ? player.stuckTime + dt : 0;
        p.x = next.x;
        p.z = next.z;
        // Turn gently towards the direction of travel.
        if (dist > 0.4) p.yaw += angleDelta(p.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 2.2);
        if (dist < 0.18 || (player.stuckTime > 0.3 && player.path.length > 1)) {
          player.path.shift();
          player.stuckTime = 0;
        }
        if (!player.path.length || player.stuckTime > 0.8) cancelAuto();
        player.dirty = true;
      }
      // Ease the eye height back after sitting or focusing.
      p.y += (EYE_HEIGHT - p.y) * Math.min(1, dt * 4);
    }

    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0);

    const room = roomAt(p.x, p.z);
    if (room && room !== session.room) useSession.getState().set({ room });

    // Persist the last location every couple of seconds while moving.
    lastSave.current += Math.min(delta, 0.5);
    if (player.dirty && lastSave.current > 2 && player.mode !== 'transition') {
      lastSave.current = 0;
      saveLocation();
    }
  });

  return null;
}

/** Radius of the invisible tap target around each interactable. */
const HIT_RADIUS: Partial<Record<InteractableId, number>> = {
  fireplace: 0.95,
  shelves: 1.3,
  sofa: 0.85,
  lounger: 0.8,
  readingChair: 0.6,
  computer: 0.6,
  pendulum: 0.55,
  armchair: 0.6,
  bed: 1.0,
  terraceSofa: 0.85,
};

interface HitProxy {
  mesh: THREE.Mesh;
  kind: 'interactable' | 'floor' | 'occluder' | 'lamp';
  id?: InteractableId;
  room?: LampRoom;
}

/**
 * Turns taps on the canvas into actions. Taps are resolved against a small
 * set of invisible proxies (objects, floors, walls) instead of the detailed
 * scene, which is faster and more forgiving for fingers.
 */
export function TapHandler() {
  const { camera, gl } = useThree();
  const proxies = useMemo(() => {
    const list: HitProxy[] = [];
    const basic = new THREE.MeshBasicMaterial();
    for (const it of INTERACTABLES) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(HIT_RADIUS[it.id] ?? 0.42, 12, 8), basic);
      m.position.set(...it.at);
      m.updateMatrixWorld();
      list.push({ mesh: m, kind: 'interactable', id: it.id });
    }
    for (const l of LAMPS) {
      if (!l.room) continue;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), basic);
      m.position.set(...l.pos);
      m.updateMatrixWorld();
      list.push({ mesh: m, kind: 'lamp', room: l.room });
    }
    for (const r of ROOMS) {
      const b = r.bounds;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), basic);
      m.rotation.x = -Math.PI / 2;
      m.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
      m.updateMatrixWorld();
      list.push({ mesh: m, kind: 'floor' });
    }
    for (const w of buildAllWallPieces(WALLS)) {
      if (w.kind === 'glass' || w.kind === 'rail') continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.sx, w.sy, w.sz), basic);
      m.position.set(w.cx, w.cy, w.cz);
      m.updateMatrixWorld();
      list.push({ mesh: m, kind: 'occluder' });
    }
    return list;
  }, []);

  useEffect(() => {
    const el = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const onTap = (e: Event) => {
      if (!useSession.getState().entered) return;
      // Resting: a tap only brings back a way out of rest mode.
      if (useSession.getState().relaxed) {
        useSession.getState().set({ relaxNudge: Date.now() });
        return;
      }
      const { clientX, clientY } = (e as CustomEvent<{ clientX: number; clientY: number }>).detail;
      const rect = el.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      raycaster.far = 60;
      const hits = raycaster.intersectObjects(
        proxies.map((p) => p.mesh),
        false,
      );
      const s = useSession.getState();
      if (s.seated) {
        standUp();
        return;
      }
      // Memories are picked precisely, if nothing solid is in front of them.
      const memory = raycaster.intersectObjects(memoryTargets, false)[0];
      const blocker = hits.find((h) => proxies.find((p) => p.mesh === h.object)?.kind === 'occluder');
      if (memory && memory.distance < 9 && (!blocker || memory.distance < blocker.distance)) {
        const id = memory.object.userData.memoryId as string;
        if (s.interaction !== 'memories') interact('memories');
        s.set({ memoryFocus: id });
        return;
      }
      for (const h of hits) {
        const proxy = proxies.find((p) => p.mesh === h.object)!;
        if (proxy.kind === 'occluder') return;
        if (proxy.kind === 'lamp' && proxy.room) {
          const lamps = usePrefs.getState().lamps;
          const on = !lamps[proxy.room];
          clearMood();
          usePrefs.getState().set({ lamps: { ...lamps, [proxy.room]: on } });
          audio.click(on);
          return;
        }
        if (proxy.kind === 'interactable' && proxy.id) {
          // Already there: a second tap on the same thing changes nothing.
          if (proxy.id === s.interaction) return;
          interact(proxy.id);
          return;
        }
        if (proxy.kind === 'floor') {
          if (s.interaction) s.set({ interaction: null });
          forgetReturn();
          walkTo(h.point.x, h.point.z);
          return;
        }
      }
    };
    el.addEventListener('sanctum-tap', onTap);
    return () => el.removeEventListener('sanctum-tap', onTap);
  }, [camera, gl, proxies]);

  return null;
}
