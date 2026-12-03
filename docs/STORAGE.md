# Where Sanctum keeps your things

Sanctum is a static site. There is no server, account or cloud copy. Everything you make lives in the browser's own storage on the device you use. That keeps it private, and it also means that **you** are responsible for the only copy.

## What is stored, and how

| What | Where | Notes |
| --- | --- | --- |
| Studio canvases, journal entries, memories, projects, applications, desk notes and links, books | IndexedDB database `sanctum` | Versioned schema with migrations. Older records are upgraded when they are read. |
| Pictures (Studio, journal, memory wall) | IndexedDB `assets` store | The original file is kept untouched. A display copy (at most 2048 px) and a thumbnail are made from it. |
| Preferences, atmosphere, last room | IndexedDB `kv` store, with small mirrors in `localStorage` | |
| Pen colours and sizes, focus timer | `localStorage` | Device preferences, not part of a backup. |
| The door key verifier | `public/auth/verifier.json` (public) | A salted PBKDF2 verifier, never the password. See the README for what this gate is and is not. |

Saving is automatic. Each editor saves a moment after you stop, and again when the page is hidden. Settings › Your data shows how much space is used, how much the pictures take, and whether the browser has agreed to protect the storage.

## When a browser may clear storage

Browsers treat website storage as something they may reclaim:

- **Low space.** When the device runs short of space, the browser may delete storage for sites that are not "persisted". *Protect storage* in Settings asks for persistence. The browser may say no, especially if the site is not installed.
- **Safari's seven-day rule.** In a normal Safari tab, if you do not open the site for seven days of Safari use, WebKit may delete everything the site stored. Sites added to the Home Screen are not subject to this rule.
- **Clearing history or website data** in Settings › Safari removes it immediately.
- **Private browsing** keeps nothing after the tab closes.

None of this can be prevented by a website. That is why backups matter.

## Safari tab vs Home Screen app (iPad)

On iPad, Sanctum in a Safari tab and Sanctum added to the Home Screen are **two separate places** with separate storage. Something made in one does not appear in the other. Settings › Your data says which one you are in.

Recommended: add Sanctum to the Home Screen (Share › Add to Home Screen) and use it from there. Then press *Protect storage* and keep a backup. To move from one to the other, export a backup in the first and restore it in the second.

## Backups

Settings › Your data › **Export backup** saves a single `.json` file holding everything: every record and every picture. On iPad it goes to the Files app. Keep it in iCloud Drive or on another device.

**Locked backups.** With *Lock the backup with a passphrase* turned on, the file is encrypted before it leaves the app:

- AES-GCM with a 256-bit key, derived from your passphrase with PBKDF2-SHA-256 (600,000 iterations) and a random 16-byte salt. Each backup uses a fresh random 12-byte nonce.
- The small readable header (format, salt, nonce and settings) is authenticated together with the data, so any change to the file makes it refuse to open rather than restore something altered.
- The passphrase is never stored anywhere. **If it is forgotten, the backup cannot be opened by anyone.** There is no reset.
- A locked file reveals roughly how large the backup is, and nothing else.

**Restore** asks you to confirm and shows what the file holds and when it was made. By default it first saves a backup of what is on the device now, in case you picked the wrong file. Restoring replaces everything at once (in one transaction), then reloads. If the file is damaged, from a newer version, or the passphrase is wrong, nothing is changed.

## Exporting one thing

Settings › Your data › *Export one thing* produces files other apps can read:

- **Studio:** each canvas as a PNG, plus a `.sanctum-canvas.json` the Studio can open again.
- **Journal:** a self-contained HTML page with the handwriting, plus an editable JSON copy.
- **Memory wall:** every piece with its original photos (JSON).
- **Projects:** Markdown with tasks by column, milestones and notes.
- **Applications:** CSV for any spreadsheet. Cells that a spreadsheet would run as formulas are prefixed with an apostrophe. The job tracker can also import CSV from other trackers.
- **Desk notes and links:** Markdown.

Exports, like backups, are plain files on your device. Treat them as private.

## Keeping private things out of the repository

The repository and the published site contain only code and the public verifier. Backups, exports and anything made in the app never go into Git. `.gitignore` excludes backup and export file names, and the build checks that no such files end up in `dist/`.
