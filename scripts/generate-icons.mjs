// Generates the PWA icons as PNG files with no dependencies (Node zlib only).
// The artwork: layered mountains at dusk with one warm lit window.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ridge = (x, seed, amp, base) =>
  base - amp * (Math.abs(Math.sin(x * 3.1 + seed)) * 0.6 + Math.abs(Math.sin(x * 7.3 + seed * 2)) * 0.25 + Math.sin(x * 13 + seed) * 0.05);

function render(size, inset) {
  const buf = Buffer.alloc(size * size * 4);
  const ss = 3; // supersampling
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          // Normalised coords in the art box (inset for maskable safe zone).
          const u = ((px + (sx + 0.5) / ss) / size - inset) / (1 - inset * 2);
          const v = ((py + (sy + 0.5) / ss) / size - inset) / (1 - inset * 2);
          let c = mix([0.16, 0.13, 0.12], [0.83, 0.52, 0.34], Math.min(1, Math.max(0, (v - 0.05) / 0.62)) ** 1.6);
          const sun = Math.hypot(u - 0.66, v - 0.5);
          if (sun < 0.085) c = mix(c, [1, 0.86, 0.66], 0.9);
          else c = mix(c, [1, 0.78, 0.55], Math.max(0, 0.25 - sun) * 1.2);
          if (v > ridge(u, 1.3, 0.2, 0.62)) c = [0.36, 0.3, 0.33];
          if (v > ridge(u, 4.1, 0.14, 0.74)) c = [0.2, 0.18, 0.2];
          // Ledge and house.
          if (v > 0.8) c = [0.1, 0.09, 0.09];
          if (u > 0.3 && u < 0.7 && v > 0.72 && v < 0.8) c = [0.14, 0.12, 0.11];
          if (u > 0.27 && u < 0.73 && v > 0.705 && v < 0.725) c = [0.09, 0.08, 0.08];
          if (u > 0.36 && u < 0.56 && v > 0.74 && v < 0.79) c = [1, 0.74, 0.42];
          acc = acc.map((a, i) => a + c[i]);
        }
      const i = (py * size + px) * 4;
      buf[i] = Math.round((acc[0] / (ss * ss)) * 255);
      buf[i + 1] = Math.round((acc[1] / (ss * ss)) * 255);
      buf[i + 2] = Math.round((acc[2] / (ss * ss)) * 255);
      buf[i + 3] = 255;
    }
  }
  return png(size, size, buf);
}

writeFileSync(join(out, 'icon-192.png'), render(192, 0));
writeFileSync(join(out, 'icon-512.png'), render(512, 0));
writeFileSync(join(out, 'icon-maskable-512.png'), render(512, 0.1));
writeFileSync(join(out, 'apple-touch-icon.png'), render(180, 0));
writeFileSync(
  join(out, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a211c"/><stop offset="1" stop-color="#c98454"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><circle cx="42" cy="30" r="6" fill="#ffdca8"/><path d="M0 44 L14 26 L24 36 L36 20 L52 38 L64 30 V64 H0Z" fill="#3a3035"/><path d="M0 52 L18 40 L30 48 L46 38 L64 48 V64 H0Z" fill="#221d20"/><rect x="22" y="47" width="16" height="4" rx="1" fill="#ffbd6b"/></svg>`,
);
console.log('Icons written to', out);
