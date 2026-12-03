import type { MemoryItem } from '../data/types';
import { aspectOf } from './store';
import { FONTS, renderDocument, wrapText } from '../canvas/render';
import { cachedImage } from '../canvas/assets';

/**
 * Draw one memory as a flat card: the picture or the words, on paper. The
 * same drawing becomes a texture on the 3D wall, the close-up and the
 * editor's preview. Frames are added separately (in 3D, they are real).
 */

export interface CardImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}

/** A decoded picture for an item, or null while it loads (then onReady fires). */
export function cardImage(item: MemoryItem, onReady?: () => void): CardImage | null {
  if (!item.asset) return null;
  const bmp = cachedImage(item.asset, onReady);
  return bmp ? { source: bmp, width: bmp.width, height: bmp.height } : null;
}

export function itemAspect(item: MemoryItem, img: CardImage | null): number {
  return aspectOf(item, img ? img.height / img.width : undefined);
}

function cover(ctx: CanvasRenderingContext2D, img: CardImage, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img.source, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function placeholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#cfc6b8');
  g.addColorStop(1, '#a99f90');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  maxH: number,
  size: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left',
  lineGap = 1.35,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  // Shrink to fit rather than cutting words off.
  let s = size;
  let lines: string[] = [];
  for (; s > size * 0.45; s *= 0.92) {
    ctx.font = `${font.includes('italic') ? 'italic ' : ''}${s}px ${font.replace('italic ', '')}`;
    lines = wrapText(ctx, text, w);
    if (lines.length * s * lineGap <= maxH) break;
  }
  const ax = align === 'center' ? x + w / 2 : x;
  lines.forEach((line, i) => {
    if ((i + 1) * s * lineGap <= maxH + s * 0.2) ctx.fillText(line, ax, y + i * s * lineGap);
  });
  ctx.restore();
  return lines.length * s * lineGap;
}

function formatMemoryDate(date: string): string {
  if (!date) return '';
  const d = new Date(`${date}T12:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

function drawInk(ctx: CanvasRenderingContext2D, item: MemoryItem, w: number, paper: string) {
  if (!item.ink?.length) return;
  const scale = w / 1000;
  renderDocument(
    ctx,
    { background: 'blank', paper, layers: [{ id: 'ink', name: 'Ink', visible: true, locked: false }], objects: item.ink.map((o) => ({ ...o, layer: 'ink' })) },
    { x: 0, y: 0, zoom: scale },
    ctx.canvas.width,
    ctx.canvas.height,
    1,
    (id) => cachedImage(id),
    { background: false },
  );
}

/** Render a card at a pixel width. */
export function renderCard(item: MemoryItem, img: CardImage | null, width: number): HTMLCanvasElement {
  const aspect = itemAspect(item, img);
  const c = document.createElement('canvas');
  c.width = Math.round(width);
  c.height = Math.round(width * aspect);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const w = c.width;
  const h = c.height;
  const u = w / 100;
  const hand = FONTS.hand;
  const serif = FONTS.serif;
  const sans = FONTS.sans;

  switch (item.kind) {
    case 'photo': {
      if (item.frame !== 'none') {
        // A mat inside the frame.
        ctx.fillStyle = '#f3efe7';
        ctx.fillRect(0, 0, w, h);
        const m = 6 * u;
        if (img) cover(ctx, img, m, m, w - m * 2, h - m * 2);
        else placeholder(ctx, m, m, w - m * 2, h - m * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = Math.max(1, 0.4 * u);
        ctx.strokeRect(m, m, w - m * 2, h - m * 2);
      } else if (img) cover(ctx, img, 0, 0, w, h);
      else placeholder(ctx, 0, 0, w, h);
      break;
    }
    case 'polaroid': {
      ctx.fillStyle = '#f7f4ee';
      ctx.fillRect(0, 0, w, h);
      const m = 6 * u;
      const side = w - m * 2;
      if (img) cover(ctx, img, m, m, side, side);
      else placeholder(ctx, m, m, side, side);
      const caption = item.title || item.text;
      if (caption) paragraph(ctx, caption, m, m + side + 4 * u, side, h - side - m - 6 * u, 9 * u, hand, '#3a3530', 'center', 1.15);
      drawInk(ctx, item, w, '#f7f4ee');
      break;
    }
    case 'note': {
      const tint = item.tint ?? '#f6e7a8';
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
      // A soft fold shadow at the top where it is stuck.
      const g = ctx.createLinearGradient(0, 0, 0, 14 * u);
      g.addColorStop(0, 'rgba(0,0,0,0.07)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, 14 * u);
      const words = [item.title, item.text].filter(Boolean).join('\n');
      if (words) paragraph(ctx, words, 9 * u, 12 * u, w - 18 * u, h - 20 * u, 11 * u, hand, '#2f2a24');
      drawInk(ctx, item, w, tint);
      break;
    }
    case 'quote': {
      ctx.fillStyle = '#2b2724';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(214,180,130,0.55)';
      ctx.font = `${26 * u}px ${serif}`;
      ctx.textBaseline = 'top';
      ctx.fillText('“', 6 * u, 2 * u);
      const used = paragraph(ctx, item.text || 'A line worth keeping.', 12 * u, 16 * u, w - 24 * u, h - 36 * u, 8 * u, `italic ${serif}`, '#efe7da', 'center', 1.3);
      if (item.title) paragraph(ctx, `— ${item.title}`, 12 * u, Math.min(h - 14 * u, 18 * u + used + 3 * u), w - 24 * u, 10 * u, 4.6 * u, sans, 'rgba(239,231,218,0.65)', 'center');
      break;
    }
    case 'letter': {
      ctx.fillStyle = '#f5efe3';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(90,120,160,0.18)';
      ctx.lineWidth = Math.max(1, 0.25 * u);
      for (let y = 22 * u; y < h - 6 * u; y += 7.2 * u) {
        ctx.beginPath();
        ctx.moveTo(8 * u, y);
        ctx.lineTo(w - 8 * u, y);
        ctx.stroke();
      }
      let y = 9 * u;
      if (item.date) {
        paragraph(ctx, formatMemoryDate(item.date), 8 * u, y - 3 * u, w - 16 * u, 6 * u, 3.6 * u, sans, 'rgba(60,50,40,0.55)', 'right');
      }
      if (item.title) y += paragraph(ctx, item.title, 8 * u, y, w - 16 * u, 10 * u, 6 * u, hand, '#2f2a24');
      paragraph(ctx, item.text, 8 * u, Math.max(y + 2 * u, 16 * u), w - 16 * u, h - y - 12 * u, 5.4 * u, hand, '#2f2a24', 'left', 1.33);
      drawInk(ctx, item, w, '#f5efe3');
      break;
    }
    case 'milestone': {
      ctx.fillStyle = '#efe8db';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#7a4b2a';
      ctx.fillRect(0, 0, 3 * u, h);
      const when = formatMemoryDate(item.date);
      if (when) paragraph(ctx, when.toUpperCase(), 10 * u, 9 * u, w - 18 * u, 8 * u, 4.4 * u, sans, '#7a4b2a');
      const used = paragraph(ctx, item.title || 'A milestone', 10 * u, 18 * u, w - 18 * u, 20 * u, 8.5 * u, serif, '#2a241c');
      if (item.description) paragraph(ctx, item.description, 10 * u, 20 * u + used, w - 18 * u, h - used - 26 * u, 4.6 * u, sans, 'rgba(42,36,28,0.7)');
      break;
    }
  }
  return c;
}
