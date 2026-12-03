// Guards the production bundle: personal data must never ship as a public
// asset, and every asset must resolve under the GitHub Pages base path.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const BASE = '/The-Sanctum/';
const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
}
const files = [];
walk(dist);

for (const f of files) {
  const rel = relative(dist, f).split(sep).join('/');
  if (/sanctum-backup|\.sanctum\.json$|\.sanctum-canvas\.json$|(^|\/)exports\/|(^|\/)(journal|memories|projects|desk-notes|applications|sanctum-applications)-[^/]*\.(html|json|md|csv)$/i.test(rel))
    problems.push(`Personal data file in bundle: ${rel}`);
  if (rel.endsWith('.json') && !rel.endsWith('.webmanifest')) {
    const text = readFileSync(f, 'utf8');
    if (/"app"\s*:\s*"sanctum"|"kind"\s*:\s*"sanctum-(locked-backup|journal|memories|canvas)"/.test(text)) problems.push(`Backup-shaped JSON in bundle: ${rel}`);
  }
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const url = m[1];
  if (/^(https?:|data:|#)/.test(url)) continue;
  if (!url.startsWith(BASE)) problems.push(`index.html references ${url} outside ${BASE}`);
}
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
if (manifest.start_url !== BASE || manifest.scope !== BASE) problems.push('Manifest start_url/scope do not match the base path');
if (!files.some((f) => f.endsWith('sw.js'))) problems.push('Service worker missing from dist');

// The access gate's verifier: present, well formed, and nothing but a salted hash.
const verifierPath = join(dist, 'auth', 'verifier.json');
let verifier = null;
try {
  verifier = JSON.parse(readFileSync(verifierPath, 'utf8'));
} catch {
  problems.push('auth/verifier.json missing or unreadable: run `npm run set-password`');
}
if (verifier) {
  const allowed = ['version', 'id', 'kdf', 'iterations', 'salt', 'hash'];
  const extra = Object.keys(verifier).filter((k) => !allowed.includes(k));
  if (extra.length) problems.push(`auth/verifier.json has unexpected fields: ${extra.join(', ')}`);
  if (verifier.kdf !== 'PBKDF2-SHA256') problems.push('auth/verifier.json must use PBKDF2-SHA256');
  if (!(verifier.iterations >= 310000)) problems.push('auth/verifier.json needs at least 310,000 PBKDF2 iterations');
  if (Buffer.from(String(verifier.salt), 'base64').length < 16) problems.push('auth/verifier.json salt is too short');
  if (Buffer.from(String(verifier.hash), 'base64').length !== 32) problems.push('auth/verifier.json hash must be 32 bytes');
}

if (problems.length) {
  console.error('dist check failed:\n - ' + problems.join('\n - '));
  process.exit(1);
}
console.log(`dist check passed (${files.length} files, base ${BASE}).`);
