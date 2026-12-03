# Sanctum

A quiet mountain home you can walk through, built for the iPad and Apple Pencil, in landscape or portrait.

Sanctum is a modern stone-and-glass retreat on a ledge above a valley. Pines, mountains, clouds and mist surround it. It has seven connected spaces, and each one is for something you actually do:

| Space | What's there |
| --- | --- |
| **Living room** | A fireplace you can light, bank or turn up, a turntable with generative music, a sofa, and the **memory wall**: photos, Polaroids, notes, quotes, letters and milestones hung as real framed pieces |
| **Creative studio** | The **Studio**: an Apple Pencil canvas with pen, pencil, marker and highlighter, erasers, shapes, connectors, text, pictures, layers, papers, undo and redo, and PNG or project export |
| **Study** | A **workspace** at the computer: projects on a Kanban board or as a list, a job tracker with CSV import and export, quick notes and links, what is coming up, and a quiet focus timer |
| **Library** | Shelves holding your reading list, and a reading chair |
| **Workshop** | A real pendulum lab: RK4 simulation, adjustable length, gravity of Earth, Moon, Mars or Jupiter, measured and predicted period |
| **Bedroom** | A **journal** book: typed and handwritten pages, papers, tags, bookmarks, search, a calendar, prompts, a reading mode, and HTML or JSON export |
| **Terrace** | A lounger facing the mountains |

There's no game layer. You arrive, you're home, and things are where you left them.

**Live:** https://sparshsunilnaik.github.io/The-Sanctum/

## Using it

- **Look:** drag anywhere on the scene.
- **Walk:** use the joystick at the bottom left, or WASD and the arrow keys on a keyboard.
- **Go somewhere:** tap a floor and you walk there through the doorways. Tap an object and you walk to it and open it. **Rooms** in the dock flies you to any room, or straight to any object in the room you're in.
- **Atmosphere:** morning, afternoon, sunset or night, or follow the device clock. Rain *or* snow, plus fog and wind.
- **Sound:** wind, rain, fire, birds and crickets, all synthesised live. There are three music moods for the turntable, and separate volumes.
- **Settings:**
  - Quality: auto, low, medium or high, with an optional FPS overlay.
  - Motion: system, reduced or full. With reduced motion, flights become fade cuts.
  - Look speed, and object hints on or off.
  - Fade controls when still.
  - Your data: storage use, backups (optionally locked with a passphrase), restore, and exports for each feature.
- **Rest:** the moon button in the dock (or *Rest here* in a seat) lets the interface step aside entirely. Tap once to bring back the way out.
- **Apple Pencil:** the pencil always draws; fingers pan and zoom (or draw, if you choose). Two-finger tap undoes, three-finger tap redoes, and resting your palm is ignored.

Everything you make stays **on this device** in IndexedDB. Nothing is sent anywhere. **Settings → Your data → Export backup** saves everything as one file (optionally locked with a passphrase), and **Restore** reads it back after showing what it holds. See [docs/STORAGE.md](docs/STORAGE.md) for what is kept, when a browser may clear it, Safari vs the Home Screen app, and how locked backups work.

## The front door (access gate)

Sanctum opens at its front door. Sign in with the ID (**Sparsh**) and password: the door swings open, you walk in, and the house shows **Welcome home**. The device then stays signed in across reloads and home-screen launches. **Settings → Lock the door and sign out of this device** signs it out again.

> **This is a client-side privacy gate, not server-enforced authentication.**
> GitHub Pages serves static files to anyone with the URL, and the gate runs entirely in the browser. It keeps the house out of casual view. It does **not** protect the public app or its assets against someone who deliberately bypasses it, for example by reading the published JavaScript, editing local storage or using developer tools. The same holds for the salted verifier, which is public and can be attacked offline by guessing, so a long, unique password matters.

How it works:

- `npm run set-password` asks for the password with hidden input and writes only `public/auth/verifier.json`. That file holds a random 16-byte salt and a PBKDF2-HMAC-SHA-256 hash (600,000 iterations).
- The plaintext password is never written to disk, committed or bundled.
- Signing in re-derives the hash with Web Crypto and compares it in constant time.
- The ID is matched without regard to case.
- After three wrong attempts, each further one waits a little longer, up to 30 seconds.
- A successful sign-in stores only the ID and a fingerprint of the verifier in `localStorage`. Changing the password therefore signs every device out.
- Web Crypto needs a secure context, so sign-in works on the `https` site and on `localhost`. It does not work over a plain-`http` LAN address.
- On iPad, Safari and the home-screen app keep separate storage, so sign in once in each.

To change the password, run:

```powershell
npm run set-password
```

Then commit `public/auth/verifier.json` and push.

Your drawings, journal, memories, projects, applications and notes never go into the repository or the deployed site. They live only in the browser's IndexedDB on the device, and in backup files you export yourself, which `.gitignore` and the build check keep out.

## Install on iPad

Open the live URL in Safari, tap **Share → Add to Home Screen**, then launch it from the home screen. It runs full-screen and works offline after the first visit.

## Develop

Requires Node 22.12+ (CI uses Node 24).

```powershell
npm install
```

```powershell
npm run dev
```

The dev server runs at http://localhost:5173/. To reach it from an iPad on the same network, run `npm run dev -- --host`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server at `/` |
| `npm run build` | Type-check, production bundle under `/The-Sanctum/`, then `scripts/check-dist.mjs` |
| `npm run preview` | Serve the build at http://localhost:4173/The-Sanctum/ |
| `npm test` | Unit tests (Vitest, jsdom and fake IndexedDB) |
| `npm run test:e2e` | Browser tests (Playwright: Chrome at the iPad Pro 11" viewport, and WebKit with iPad emulation) |
| `npm run icons` | Regenerate the PWA icons (dependency-free PNG encoder) |
| `npm run set-password` | Set the front-door password (hidden prompt; writes only the salted verifier) |

Before the first browser-test run:

```powershell
npx playwright install webkit
```

The Chromium project uses your installed Google Chrome.

`check-dist` fails the build if:

- anything that looks like a personal backup gets into `dist`
- a URL in `index.html` escapes the base path
- the manifest's scope is wrong
- the service worker is missing
- `auth/verifier.json` is missing, malformed, uses fewer than 310,000 iterations, or carries any field besides the salted hash

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`, which:

1. Runs `npm ci`.
2. Runs the unit tests.
3. Runs `npm run build`.
4. Uploads `dist`.
5. Deploys with GitHub Pages Actions.

Pages must be set to **Source: GitHub Actions**. Neither the build nor the app needs secrets, keys or a backend.

## More

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it's put together and why
- [docs/IPAD_ACCEPTANCE.md](docs/IPAD_ACCEPTANCE.md): the checklist for a physical iPad
- [docs/STORAGE.md](docs/STORAGE.md): where your things are kept, eviction, backups and encryption

## Assets

Everything is generated in code, so there are no third-party models, textures or sound files to license:

- **Geometry:** the architecture, furniture and terrain are procedural.
- **Textures:** canvas-painted at load time.
- **Audio:** synthesised with Web Audio.
- **Icons:** generated by `scripts/generate-icons.mjs`.

The fonts (Cormorant Garamond and Manrope) are bundled from `@fontsource` under the SIL Open Font License.
