# Architecture

Sanctum is a static single-page app with no backend. It uses React 19, TypeScript, Vite 8, three.js through React Three Fiber, zustand for UI state, and IndexedDB through `idb`. A Workbox service worker comes from `vite-plugin-pwa`.

## Layers

```
src/auth/      Front-door gate: verifier (Web Crypto), remembered session, arrival sequence
src/world/     Pure, framework-free model of the place: tested in Node
  layout.ts        rooms, walls, windows, doors, viewpoints (+x east, -z north/valley, y up)
  walls.ts         splits each wall into solid pieces, headers, sills, glass panes
  collision.ts     circle-vs-rotated-rectangle push-out, sub-stepped movement
  pathfinding.ts   room graph BFS → door approach/exit waypoints
  lighting.ts      four time-of-day presets, blending, weather modifiers
  terrain.ts       height and colour fields for ledge, cliff, valley, lake, peaks
  interactables.ts every object you can use: hotspot position and camera focus
src/sim/       pendulum physics (RK4) and its store
src/sketch/    stroke model, pressure → width, simplification, rendering
src/data/      IndexedDB (kv, sketches, journal, books) and backup/restore
src/state/     prefs (persisted), session (transient), location, motion
src/controls/  player pose and input (mutable, outside React), flights, walking
src/render/    geometry batcher, canvas textures, shared materials
src/scene/     R3F components: house, atmosphere, sky, landscape, weather, interactive pieces
src/audio/     procedural Web Audio engine
src/ui/        HUD, dock panels, object panels, sketchbook, welcome
```

The rule: `world/`, `sim/`, `sketch/` and `data/` don't import React or three. They hold the decisions that matter, such as whether you can stand somewhere, how to get there and what the light is like, and they have unit tests.

## Rendering budget

The target is 60 fps on an M1 iPad Pro in Safari. The choices that serve it:

- **Few draw calls.** `render/batcher.ts` merges every part of a room into one mesh per material, with UVs in metres so textures tile at true scale. A typical view is 40–70 draw calls (living room 70, library 42, terrace 43, measured on desktop Chrome). Pines are one `InstancedMesh` per detail level.
- **Shadows on demand.** One directional sun shadow map with `autoUpdate = false`. It re-renders only when the sun moves, which is during time-of-day blends. Its size depends on the quality tier.
- **A fixed light count.** Seven lamp point lights plus the fire, never added or removed, so shaders never recompile. Lamps fade with distance from the viewer.
- **No post-processing.** ACES tone mapping and fog are the only "effects". The sky is one shader on a dome. The environment map is a single PMREM bake of the sky.
- **GPU weather.** Rain is line segments and snow is points. Both animate in the vertex shader and are discarded inside the house footprint, so the CPU does nothing per particle.
- **Procedural textures** are painted once into canvases at 512 or 1024 px depending on the tier.
- **Adaptive quality.** In *auto* mode, `QualityManager` measures frame times and steps between low, medium and high with hysteresis (`nextTier`). Each tier caps device pixel ratio (1, 1.5, 2), texture size and particle counts.
- **Nothing hidden is drawn.** The 3D loop pauses (`frameloop="never"`) while the full-screen sketchbook is open, so the pen gets the GPU and the main thread.

The overlay at **Settings → Show frame rate** reports FPS, draw calls, triangles and the current tier.

## Movement

The player pose lives in a plain mutable object (`controls/player.ts`), not React state, so input and the frame loop never cause re-renders. `CameraRig` integrates it each frame:

- **Walking:**
  - The joystick and WASD move the player through `moveWithCollisions` against walls and registered furniture.
  - Dragging turns and tilts the view.
  - Tapping raycasts against invisible proxies: room floors, interactable spheres and wall occluders. Tapping a floor walks there along `findPath`. Tapping an object walks there and opens it.
- **Flights:**
  - Room selection builds a Catmull-Rom curve through the door waypoints.
  - The eased camera looks along the path, then settles into the destination view.
  - Flights run on wall-clock time, so a slow frame never stretches them out.
  - With reduced motion (system setting, or forced in Settings), flights become a short fade cut.

## Persistence

| Store | Contents |
| --- | --- |
| `kv.prefs` | Time of day, weather, volumes, quality, motion, look speed, hints, fire. Debounced, and flushed on `pagehide` or when the page is hidden |
| `kv.location` | Last position and view. Saved on arrival, every two seconds while moving, and when the app is hidden |
| `sketches` | Pages with strokes (points with pressure) and a JPEG thumbnail for the desk |
| `journal` | Entries, autosaved while typing |
| `books` | Reading list |

`data/backup.ts` exports all of this as one versioned JSON file and validates it on restore. Personal data never ships in the bundle. `.gitignore` excludes backup files, and `scripts/check-dist.mjs` fails the build if one ends up in `dist`.

## Audio

`audio/engine.ts` synthesises everything:

- **Wind:** filtered noise with slow gusts.
- **Rain:** band-passed noise.
- **Fire:** crackle impulses over a low roar.
- **Birds:** chirp FM by day.
- **Crickets:** at night.
- **Music:** three generative moods (Hearth, Snowlight, Dusk) played by the turntable.

A driver sets levels four times a second from the weather, the time of day and the listener's distance to the fire. The `AudioContext` is created on the welcome screen's **Enter** tap, which satisfies Safari's gesture rule.

## Sketchbook

- **Two canvases:**
  - A base canvas holds the committed strokes.
  - A live canvas draws the stroke in progress from coalesced pointer events.
- **Pencil:**
  - Pressure comes only from `pointerType === 'pen'`. A finger or mouse uses a fixed mid pressure.
  - The first pen contact switches on palm rejection, which ignores touch on the page from then on. It can be toggled.
- **Editing:**
  - Undo and redo are per page.
  - Strokes are simplified before they are stored.
  - Pages are saved after each stroke, and the desk thumbnail updates.

## PWA

- The manifest and service worker are scoped to `/The-Sanctum/`.
- Workbox precaches the app shell, scripts, styles, fonts and icons, so after one visit it works offline.
- `registerType: 'autoUpdate'` picks up new deploys on the next launch.
- `index.html` carries the iPad meta tags: `viewport-fit=cover`, no user scaling, standalone web-app capable, status bar style and the touch icon.

## Access gate

This is a privacy gate for a static site. It is not authentication, and nothing here should be read as protecting the deployed files from someone who sets out to bypass it.

- **`auth/verifier.ts`:**
  - Parses `public/auth/verifier.json` (salt and hash).
  - Derives PBKDF2-HMAC-SHA-256 with `crypto.subtle` from the NFC-normalised password.
  - Compares in constant time.
  - Derives a public fingerprint of the verifier.
- **`scripts/verifier-lib.mjs`:** the Node twin used by `npm run set-password`. A unit test proves that a verifier made in Node verifies in Web Crypto.
- **`auth/session.ts`:** the remembered sign-in, kept in `localStorage` as `{ id, fp, at }` with no secret. It is valid only while `fp` matches the current verifier. When offline with no verifier available, the remembered session is honoured.
- **`auth/store.ts`:** start-up check, sign-in with back-off, and sign-out.
- **`auth/arrival.ts` and `scene/FrontDoor.tsx`:** the arrival sequence.
  1. The camera waits outside the front door in the study's south wall. Look, walk and taps are disabled there.
  2. On success, the timber pivot door swings inward.
  3. The camera flies through the doorway to just inside, and the door closes behind.
  4. The house continues to the last saved place: a flight if it is within 14 m, otherwise a fade.
  5. With reduced motion, the whole sequence is a single fade.
- **Location saving** ignores the doorstep, so the last place inside is never overwritten by the entrance view.

The verifier file is precached by the service worker, so the door also opens offline. The build check rejects a verifier with extra fields or weak parameters.

## Why no GLB models

Blender wasn't available, and the brief rules out unlicensed assets, so the house is code. That keeps it small, at about 360 KB of gzipped JavaScript and no binary assets. It also keeps every dimension in one place (`world/layout.ts`), shared by the renderer, collisions, pathfinding and tests. The trade-off is that furniture is simpler than modelled assets would be.
