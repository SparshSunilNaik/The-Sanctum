import type { Batcher } from '../../render/batcher';
import type { RoomId } from '../../world/layout';
import { rng } from '../../world/noise';
import {
  C,
  armchair,
  blob,
  bookcase,
  books,
  candle,
  chair,
  coffeeTable,
  floorLamp,
  frame,
  mug,
  plant,
  rug,
  sofa,
  stackOfBooks,
  stool,
  table,
  tableLamp,
} from './furniture';

const HALF_PI = Math.PI / 2;

export function buildLiving(b: Batcher) {
  // Fireplace: a stone chimney breast on the south wall with a deep firebox.
  const fz = -0.08;
  const stone = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    b.box('stoneDark', [x, y, z], [sx, sy, sz], { color: '#b9b0a4' });
  stone(-1.55, 2.4, fz - 0.34, 1.3, 4.8, 0.68);
  stone(1.55, 2.4, fz - 0.34, 1.3, 4.8, 0.68);
  stone(0, 0.225, fz - 0.34, 1.8, 0.45, 0.68);
  stone(0, 3.0, fz - 0.34, 1.8, 3.6, 0.68);
  b.box('soot', [0, 0.82, fz - 0.06], [1.8, 0.8, 0.1]);
  b.box('soot', [-0.86, 0.82, fz - 0.36], [0.08, 0.8, 0.6]);
  b.box('soot', [0.86, 0.82, fz - 0.36], [0.08, 0.8, 0.6]);
  b.box('soot', [0, 1.18, fz - 0.36], [1.8, 0.08, 0.6]);
  // Long hearth bench in dark stone.
  b.box('stoneDark', [0, 0.19, -1.05], [5.4, 0.38, 0.6], { color: '#6d665e' });
  b.block(0, -0.45, 2.2, 0.4);
  b.block(0, -1.05, 2.7, 0.3);
  // Logs stacked in a niche-like pile on the hearth.
  const r = rng(3);
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3);
    b.cylinder('wood', [1.95 + (i % 3) * 0.17 - row * 0.02, 0.45 + row * 0.15, -1.05], 0.075, 0.075, 0.55, 10, {
      color: r() < 0.5 ? '#6b5038' : '#7a5c40',
      rot: [HALF_PI, 0, 0],
    });
  }
  // Fire irons.
  b.cylinder('metal', [-2.1, 0.75, -1.05], 0.01, 0.01, 0.75, 6, { color: C.black });
  b.cylinder('metal', [-2.0, 0.75, -1.05], 0.01, 0.01, 0.75, 6, { color: C.black });
  b.box('metal', [-2.05, 0.4, -1.05], [0.18, 0.02, 0.12], { color: C.black });

  rug(b, 0, -3.6, 5.6, 4.2, '#d9cfbf', '#8c6f55');

  b.group([0, 0, -5.4], 0, () => sofa(b, 3.0, C.cream));
  // A blanket over the sofa arm.
  b.rounded('fabric', [1.42, 0.62, -5.2], [0.3, 0.06, 0.8], 0.03, { color: C.rust, rot: [0, 0, -0.6] });
  b.group([-2.5, 0, -2.5], 1.25, () => armchair(b, C.cognac, 'leather'));
  b.group([2.5, 0, -2.5], -1.25, () => armchair(b, C.cognac, 'leather'));
  b.group([0, 0, -3.6], 0, () => coffeeTable(b, 1.5, 0.85));
  stackOfBooks(b, [-0.35, 0.39, -3.55], 3, 4);
  mug(b, [0.25, 0.39, -3.45]);
  candle(b, [0.5, 0.39, -3.75]);
  candle(b, [0.58, 0.39, -3.68], 0.08);
  b.sphere('ceramic', [0.05, 0.47, -3.8], 0.09, { color: '#3f4b4a', scale: [1, 0.8, 1] });

  // Side tables and lamps.
  b.group([-1.95, 0, -5.4], 0, () => {
    b.cylinder('wood', [0, 0.27, 0], 0.24, 0.24, 0.04, 24, { color: C.walnut });
    b.cylinder('metal', [0, 0.13, 0], 0.03, 0.06, 0.26, 10, { color: C.black });
    b.block(0, 0, 0.24, 0.24);
  });
  b.group([-1.95, 0.29, -5.4], 0, () => tableLamp(b));
  b.group([2.3, 0, -6.4], 0, () => floorLamp(b, 1.55));
  b.block(2.3, -6.4, 0.17, 0.17);

  // Record console on the west wall.
  b.group([-5.6, 0, -1.55], HALF_PI, () => {
    b.box('wood', [0, 0.33, 0], [1.7, 0.5, 0.46], { color: C.walnut });
    for (let i = 0; i < 4; i++) b.box('wood', [-0.63 + i * 0.42, 0.33, 0.232], [0.4, 0.46, 0.01], { color: '#5d402e' });
    for (const sx of [-1, 1]) b.box('metal', [sx * 0.78, 0.04, 0], [0.04, 0.08, 0.4], { color: C.black });
    // Records leaning in a crate.
    const rr = rng(17);
    for (let i = 0; i < 14; i++)
      b.box('paint', [0.55 + i * 0.012, 0.73, 0], [0.006, 0.31, 0.31], {
        color: ['#2a2724', '#7a3a2a', '#d8cbb3', '#36485a'][Math.floor(rr() * 4)],
        rot: [0, 0, 0.2],
      });
    b.block(0, 0, 0.85, 0.23);
  });
  // Speakers.
  for (const z of [-0.45, -2.75]) {
    b.box('wood', [-5.65, 0.82, z], [0.24, 0.36, 0.22], { color: C.walnut });
    b.cylinder('metal', [-5.52, 0.84, z], 0.07, 0.07, 0.01, 18, { color: '#2b2b2b', rot: [0, 0, HALF_PI] });
  }

  frame(b, [-5.9, 2.25, -1.55], 1.4, 0.95, HALF_PI);
  b.group([5.25, 0, -7.25], 0, () => plant(b, 1.35, 7));
  b.group([-5.25, 0, -7.25], 0, () => plant(b, 1.1, 9, '#d8d0c4'));
  b.group([5.3, 0, -1.2], 0, () => plant(b, 0.9, 12, '#3b3a38'));
}

export function buildStudio(b: Batcher) {
  // Drafting table facing the north glass.
  b.group([11, 0, -6.6], 0, () => {
    const h = 0.82;
    for (const sx of [-1, 1]) {
      b.box('wood', [sx * 0.72, h / 2, 0], [0.05, h, 0.8], { color: C.ash });
      b.box('wood', [sx * 0.72, 0.03, 0], [0.08, 0.06, 0.9], { color: C.ash });
    }
    b.box('wood', [0, 0.25, 0], [1.44, 0.04, 0.04], { color: C.ash });
    // Tilted board.
    b.box('wood', [0, h, 0], [1.6, 0.035, 0.95], { color: '#e9dcc4', rot: [0.18, 0, 0] });
    b.box('wood', [0, h - 0.07, 0.47], [1.6, 0.04, 0.05], { color: C.ash });
    b.block(0, 0, 0.8, 0.48);
  });
  // A small taboret beside the board with a jar of pens and brushes.
  b.box('wood', [12.15, 0.31, -6.2], [0.42, 0.62, 0.42], { color: C.ash });
  b.box('wood', [12.15, 0.45, -5.985], [0.38, 0.12, 0.01], { color: '#cdb895' });
  b.block(12.15, -6.2, 0.21, 0.21);
  b.cylinder('ceramic', [12.1, 0.68, -6.25], 0.05, 0.045, 0.12, 12, { color: '#cfd6d4' });
  for (let i = 0; i < 6; i++)
    b.cylinder('wood', [12.1 + (i % 3) * 0.015 - 0.015, 0.78, -6.25 + Math.floor(i / 3) * 0.015], 0.005, 0.005, 0.22, 5, {
      color: ['#2b2b2b', '#b6452c', C.ash][i % 3],
      rot: [(i - 3) * 0.06, 0, (i % 2) * 0.12],
    });
  b.box('paper', [12.22, 0.625, -6.08], [0.15, 0.01, 0.2], { color: '#f4efe4', rot: [0, 0.4, 0] });
  b.group([11, 0, -5.55], 0, () => stool(b, 0.68));
  b.block(11, -5.55, 0.2, 0.2);
  b.group([12.4, 0, -6.9], 0, () => floorLamp(b, 1.75));

  // Easel with a canvas (the painting is a separate textured mesh).
  b.group([14.2, 0, -3.4], -0.6, () => {
    b.box('wood', [-0.35, 0.95, 0.1], [0.05, 1.9, 0.05], { color: C.ash, rot: [0.08, 0, 0.12] });
    b.box('wood', [0.35, 0.95, 0.1], [0.05, 1.9, 0.05], { color: C.ash, rot: [0.08, 0, -0.12] });
    b.box('wood', [0, 0.9, -0.35], [0.05, 1.8, 0.05], { color: C.ash, rot: [-0.3, 0, 0] });
    b.box('wood', [0, 0.72, 0.18], [0.9, 0.04, 0.08], { color: C.ash });
    b.box('paint', [0, 1.17, 0.14], [0.86, 0.86, 0.025], { color: '#f2ede4', rot: [0.08, 0, 0] });
    b.block(0, 0, 0.45, 0.35);
  });

  // Flat file cabinet along the south wall, with jars and a pinboard above.
  b.group([14.05, 0, -0.45], Math.PI, () => {
    b.box('wood', [0, 0.45, 0], [3.0, 0.9, 0.72], { color: C.ash });
    for (let i = 0; i < 5; i++) b.box('wood', [0, 0.12 + i * 0.16, 0.365], [2.9, 0.14, 0.01], { color: '#cdb895' });
    b.block(0, 0, 1.5, 0.36);
  });
  const jr = rng(8);
  for (let i = 0; i < 7; i++) {
    const x = 12.9 + i * 0.32;
    b.cylinder('ceramic', [x, 0.97, -0.45], 0.06, 0.06, 0.14, 12, { color: '#e2e8e6' });
    b.cylinder('paint', [x, 0.95, -0.45], 0.055, 0.055, 0.08, 12, {
      color: ['#b6452c', '#2d4a8a', '#c9a46a', '#5d7656', '#14161c', '#d48a3c', '#7a4b2a'][i],
    });
    if (jr() < 0.6) b.cylinder('wood', [x, 1.1, -0.45], 0.006, 0.006, 0.26, 5, { color: C.ash, rot: [0.1, 0, 0.15] });
  }
  b.box('fabric', [14.05, 1.85, -0.1], [2.6, 1.0, 0.03], { color: '#b8a789' });
  for (let i = 0; i < 9; i++)
    b.box('paper', [12.95 + (i % 5) * 0.52 + jr() * 0.08, 1.62 + Math.floor(i / 5) * 0.48, -0.125], [0.3, 0.38, 0.004], {
      rot: [0, 0, (jr() - 0.5) * 0.15],
      color: jr() < 0.3 ? '#e8dcc2' : '#f4efe4',
    });

  // Canvases leaning against the wall and a tall shelf by the door.
  for (let i = 0; i < 4; i++)
    b.box('paint', [8.4 + i * 0.07, 0.55 - i * 0.06, -0.45], [0.03, 1.1 - i * 0.12, 0.9 - i * 0.1], {
      color: i % 2 ? '#efe9de' : '#d8cdb9',
      rot: [0, HALF_PI, -0.15],
    });
  b.block(8.5, -0.45, 0.3, 0.5);
  b.group([6.33, 0, -6.6], HALF_PI, () => bookcase(b, 2.0, 2.4, 0.38, 21, C.ash, 5, 0.6));
  b.group([15.2, 0, -7.2], 0, () => plant(b, 1.2, 14, '#e3ddd2'));
  rug(b, 11, -4.2, 3.4, 2.4, '#bcc3c2', '#5d6c7b');
}

export function buildStudy(b: Batcher) {
  // Walnut desk facing the south window.
  b.group([0, 0, 7.25], Math.PI, () => {
    b.box('wood', [0, 0.735, 0], [2.3, 0.05, 0.85], { color: C.walnut });
    for (const sx of [-1, 1]) {
      b.box('metal', [sx * 1.05, 0.36, 0], [0.04, 0.72, 0.75], { color: C.black });
    }
    b.box('wood', [0.75, 0.55, -0.1], [0.5, 0.3, 0.6], { color: C.walnut });
    b.block(0, 0, 1.15, 0.43);
  });
  // Two monitors, keyboard, lamp, notebook.
  for (const sx of [-1, 1]) {
    b.group([sx * 0.4, 0.76, 7.42], -sx * 0.18, () => {
      b.box('metal', [0, 0.36, 0], [0.74, 0.44, 0.03], { color: '#1b1b1c' });
      b.box('screen', [0, 0.36, -0.017], [0.7, 0.4, 0.002], { rot: [0, Math.PI, 0] });
      b.box('metal', [0, 0.13, 0.04], [0.04, 0.26, 0.03], { color: C.steel });
      b.box('metal', [0, 0.006, 0], [0.24, 0.012, 0.18], { color: C.steel });
    });
  }
  b.box('metal', [0, 0.772, 6.95], [0.45, 0.015, 0.14], { color: '#2d2d2e' });
  b.box('metal', [0.36, 0.77, 6.98], [0.06, 0.012, 0.1], { color: '#2d2d2e' });
  b.box('paper', [-0.62, 0.765, 7.0], [0.21, 0.012, 0.29], { color: '#2f3b44', rot: [0, 0.2, 0] });
  mug(b, [-0.85, 0.76, 6.92], '#3d4c52');
  b.group([-1.0, 0.76, 7.45], 0, () => {
    b.cylinder('brass', [0, 0.015, 0], 0.08, 0.09, 0.03, 16);
    b.cylinder('brass', [0, 0.22, 0], 0.008, 0.008, 0.42, 6, { rot: [0, 0, 0.25] });
    b.cylinder('glow', [-0.08, 0.42, 0.02], 0.05, 0.1, 0.13, 16, { color: '#f4e7d2' });
  });
  // Office chair.
  b.group([0, 0, 6.35], Math.PI, () => {
    b.rounded('fabric', [0, 0.48, 0], [0.52, 0.09, 0.5], 0.04, { color: C.charcoal });
    b.rounded('fabric', [0, 0.85, 0.24], [0.48, 0.6, 0.07], 0.04, { color: C.charcoal, rot: [0.1, 0, 0] });
    b.cylinder('metal', [0, 0.25, 0], 0.03, 0.03, 0.42, 8, { color: C.steel });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.box('metal', [Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.16], [0.32, 0.03, 0.04], { color: C.black, rot: [0, -a, 0] });
    }
    blob(b, 0, 0, 0.9, 0.9);
    b.block(0, 0, 0.3, 0.3);
  });

  // Bookcase on the west wall and an engineering bench on the east wall.
  b.group([-5.72, 0, 5.95], HALF_PI, () => bookcase(b, 3.4, 2.6, 0.36, 5, C.walnut, 6, 0.85));
  b.group([5.5, 0, 5.95], -HALF_PI, () => {
    b.box('wood', [0, 0.88, 0], [3.2, 0.05, 0.75], { color: C.oak });
    for (const sx of [-1, 1]) b.box('metal', [sx * 1.5, 0.43, 0], [0.05, 0.86, 0.65], { color: C.black });
    b.box('metal', [0, 0.2, 0], [3.0, 0.03, 0.65], { color: C.black });
    // Oscilloscope.
    b.box('metal', [-0.9, 1.04, -0.12], [0.42, 0.26, 0.32], { color: '#c9c7c0' });
    b.box('screen', [-1.0, 1.06, 0.045], [0.16, 0.12, 0.004], { color: '#9fe8c0' });
    for (let i = 0; i < 6; i++) b.cylinder('metal', [-0.78 + (i % 3) * 0.06, 1.0 + Math.floor(i / 3) * 0.06, 0.05], 0.015, 0.015, 0.02, 8, { rot: [HALF_PI, 0, 0], color: '#333' });
    // Soldering station and parts drawers.
    b.box('metal', [-0.2, 0.96, -0.1], [0.22, 0.12, 0.2], { color: '#2b2b2b' });
    b.cylinder('metal', [0.0, 1.0, 0.0], 0.03, 0.03, 0.16, 10, { color: C.steel, rot: [0, 0, 0.6] });
    b.box('paint', [0.6, 1.09, -0.2], [0.6, 0.38, 0.26], { color: '#d3cec4' });
    for (let i = 0; i < 12; i++)
      b.box('paint', [0.38 + (i % 4) * 0.145, 0.96 + Math.floor(i / 4) * 0.12, -0.065], [0.12, 0.09, 0.01], {
        color: ['#c6a15b', '#5d6c7b', '#9a5a3c'][i % 3],
      });
    // A small robot arm.
    b.cylinder('metal', [1.25, 0.94, 0.05], 0.09, 0.1, 0.07, 18, { color: '#e2e0da' });
    b.box('metal', [1.25, 1.12, 0.05], [0.06, 0.32, 0.06], { color: '#e2e0da', rot: [0, 0, 0.35] });
    b.box('metal', [1.13, 1.32, 0.05], [0.05, 0.26, 0.05], { color: '#c9a46a', rot: [0, 0, -0.9] });
    b.block(0, 0, 1.6, 0.38);
  });
  // Blueprint on the north wall is a textured mesh; this is its frame.
  frame(b, [-3.0, 1.75, 0.11], 2.4, 1.3, 0);

  // A worktable for paper, prototypes and thinking away from the screens.
  b.group([-2.6, 0, 3.6], 0, () => table(b, 2.0, 1.0, 0.75, C.oak, 'metal'));
  b.group([-2.6, 0, 4.45], Math.PI, () => chair(b, C.oak, C.charcoal));
  b.group([-3.25, 0, 2.75], 0.2, () => chair(b, C.oak, C.charcoal));
  b.box('metal', [-2.3, 0.76, 3.5], [0.34, 0.012, 0.24], { color: '#9a9ca0', rot: [0, 0.3, 0] });
  b.box('metal', [-2.33, 0.86, 3.61], [0.34, 0.2, 0.01], { color: '#9a9ca0', rot: [-0.3, 0.3, 0] });
  b.box('paper', [-3.0, 0.755, 3.4], [0.3, 0.01, 0.21], { rot: [0, -0.2, 0] });
  b.box('paper', [-3.1, 0.765, 3.45], [0.3, 0.01, 0.21], { rot: [0, 0.15, 0], color: '#e8e1d0' });
  stackOfBooks(b, [-1.85, 0.75, 3.85], 3, 44);
  b.group([-2.0, 0.75, 3.35], 0, () => tableLamp(b, 0.36));
  b.group([-4.2, 0, 1.45], 2.4, () => armchair(b, C.slate));
  b.group([-4.95, 0, 0.75], 0, () => floorLamp(b, 1.5));
  rug(b, 0, 5.2, 4.4, 3.2, '#3e4a52', '#c2b8a6');
  b.group([3.6, 0, 7.5], 0, () => plant(b, 1.0, 31, '#2f2e2c'));
  b.group([-4.85, 0, 7.45], 0, () => plant(b, 1.25, 33, '#d8d0c4'));
}

export function buildLibrary(b: Batcher) {
  // Floor-to-ceiling shelves on the west and south walls.
  b.group([-15.63, 0, -4.0], HALF_PI, () => bookcase(b, 7.6, 3.32, 0.42, 101, C.walnut, 8, 0.97));
  b.group([-10.9, 0, -0.3], Math.PI, () => bookcase(b, 8.8, 3.32, 0.42, 202, C.walnut, 8, 0.95));
  // Library ladder on a rail.
  b.box('brass', [-15.38, 2.75, -4.0], [0.03, 0.03, 7.4]);
  b.group([-15.05, 0, -2.6], 0, () => {
    for (const sz of [-1, 1]) b.box('wood', [0, 1.45, sz * 0.22], [0.05, 2.95, 0.05], { color: C.oak, rot: [0, 0, -0.12] });
    for (let i = 0; i < 9; i++) b.box('wood', [0.17 - i * 0.034, 0.22 + i * 0.3, 0], [0.04, 0.03, 0.44], { color: C.oak });
    b.block(0.05, 0, 0.18, 0.25);
  });

  // Reading corner by the glass.
  b.group([-13.3, 0, -6.55], Math.PI, () => armchair(b, C.olive));
  b.group([-13.3, 0, -5.55], 0, () => {
    b.rounded('fabric', [0, 0.2, 0], [0.55, 0.32, 0.45], 0.06, { color: C.olive });
    b.block(0, 0, 0.28, 0.23);
  });
  b.rounded('fabric', [-13.0, 0.62, -6.5], [0.5, 0.05, 0.6], 0.02, { color: '#cfc4b2', rot: [0, 0.3, -0.5] });
  b.group([-14.3, 0, -6.9], 0, () => floorLamp(b, 1.45));
  b.group([-12.35, 0, -6.95], 0, () => {
    b.cylinder('wood', [0, 0.25, 0], 0.2, 0.2, 0.5, 18, { color: C.walnut });
    b.block(0, 0, 0.2, 0.2);
  });
  stackOfBooks(b, [-12.35, 0.5, -6.95], 2, 33);
  mug(b, [-12.25, 0.56, -6.85], '#a8634a');

  // Reading table with a banker's lamp and an open book.
  b.group([-10.5, 0, -3.9], 0, () => table(b, 2.2, 1.05, 0.76, C.walnut));
  for (const [x, z, ry] of [
    [-11.1, -4.75, 0],
    [-9.9, -4.75, 0],
    [-10.5, -3.05, Math.PI],
  ] as const)
    b.group([x, 0, z], ry, () => chair(b, C.walnut, '#7c3b2c'));
  b.group([-11.15, 0.76, -3.75], 0, () => {
    b.box('brass', [0, 0.01, 0], [0.22, 0.02, 0.14]);
    b.cylinder('brass', [0, 0.17, 0], 0.01, 0.01, 0.3, 6);
    b.cylinder('glow', [0, 0.36, 0], 0.07, 0.07, 0.36, 16, { color: '#3c7a54', rot: [0, 0, HALF_PI] });
  });
  b.box('paper', [-10.4, 0.775, -4.05], [0.24, 0.01, 0.32], { rot: [0, 0.1, 0.05] });
  b.box('paper', [-10.15, 0.775, -4.0], [0.24, 0.01, 0.32], { rot: [0, 0.1, -0.05] });
  stackOfBooks(b, [-9.75, 0.76, -3.7], 4, 9);

  // A globe.
  b.group([-7.2, 0, -6.9], 0, () => {
    b.cylinder('wood', [0, 0.35, 0], 0.03, 0.18, 0.7, 12, { color: C.walnut });
    b.sphere('ceramic', [0, 0.98, 0], 0.26, { color: '#b9a57e', w: 24, h: 16 });
    b.torus('brass', [0, 0.98, 0], 0.29, 0.008, Math.PI * 1.3, { rot: [0, 0, 0.4] });
    b.block(0, 0, 0.25, 0.25);
  });
  rug(b, -10.5, -4.2, 4.6, 3.2, '#7c3b2c', '#d0b78a');
  b.group([-6.6, 0, -7.4], 0, () => plant(b, 0.85, 51, '#d8d0c4'));
}

export function buildWorkshop(b: Batcher) {
  // Heavy timber workbench in the middle of the room.
  b.group([11, 0, 4.2], 0, () => {
    b.box('wood', [0, 0.88, 0], [2.8, 0.08, 1.15], { color: '#c79f6c' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', [sx * 1.25, 0.42, sz * 0.48], [0.09, 0.84, 0.09], { color: C.oak });
    b.box('wood', [0, 0.18, 0], [2.6, 0.04, 1.0], { color: C.oak });
    // Vice.
    b.box('metal', [-1.32, 0.86, 0.5], [0.12, 0.14, 0.22], { color: '#3e5a6a' });
    b.cylinder('metal', [-1.32, 0.84, 0.66], 0.012, 0.012, 0.3, 6, { rot: [HALF_PI, 0, 0], color: C.steel });
    // Pendulum frame (the bob and string are animated separately).
    for (const sx of [-1, 1]) b.box('metal', [sx * 0.45, 1.37, 0], [0.04, 0.9, 0.04], { color: C.black });
    b.box('metal', [0, 1.83, 0], [0.98, 0.04, 0.04], { color: C.black });
    b.box('wood', [0, 0.935, 0], [1.1, 0.03, 0.36], { color: '#e1d3b8' });
    // Protractor scale behind the pendulum.
    b.torus('brass', [0, 1.83, -0.06], 0.6, 0.004, Math.PI * 0.6, { rot: [0, 0, -Math.PI * 0.8] });
    b.block(0, 0, 1.4, 0.58);
  });
  // Notebook and tools on the bench.
  b.box('paper', [12.0, 0.93, 4.0], [0.3, 0.015, 0.22], { color: '#efe7d6', rot: [0, -0.3, 0] });
  b.cylinder('wood', [12.2, 0.935, 4.35], 0.012, 0.012, 0.28, 6, { rot: [HALF_PI, 0.6, 0], color: '#b6452c' });
  b.box('metal', [9.95, 0.94, 3.9], [0.32, 0.04, 0.05], { color: C.steel, rot: [0, 0.4, 0] });

  // Pegboard with tools on the east wall.
  b.box('wood', [15.8, 1.7, 2.4], [0.03, 1.3, 2.6], { color: '#cbb38a' });
  const tools = rng(71);
  for (let i = 0; i < 10; i++) {
    const z = 1.35 + i * 0.22;
    const h = 0.2 + tools() * 0.25;
    b.box('metal', [15.76, 1.85 - (i % 2) * 0.35, z], [0.03, h, 0.04], { color: tools() < 0.5 ? C.steel : '#2a2a2a' });
    b.box('wood', [15.76, 1.85 - (i % 2) * 0.35 - h / 2 - 0.05, z], [0.035, 0.1, 0.035], { color: ['#b6452c', '#c9a46a', '#2a2a2a'][i % 3] });
  }
  b.group([15.55, 0, 2.4], -HALF_PI, () => {
    b.box('metal', [0, 0.45, 0], [2.4, 0.9, 0.5], { color: '#3e5a6a' });
    for (let i = 0; i < 4; i++) b.box('metal', [0, 0.15 + i * 0.2, 0.255], [2.3, 0.16, 0.01], { color: '#4d6b7b' });
    b.block(0, 0, 1.2, 0.25);
  });

  // Shelving with storage bins on the north wall.
  for (const [x0, x1] of [
    [6.4, 9.9],
    [12.3, 15.7],
  ]) {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    b.group([cx, 0, 0.33], Math.PI, () => {
      for (const sx of [-1, 1]) b.box('metal', [sx * (w / 2 - 0.02), 1.1, 0], [0.04, 2.2, 0.4], { color: C.black });
      for (let s = 0; s < 4; s++) {
        b.box('wood', [0, 0.3 + s * 0.6, 0], [w, 0.03, 0.4], { color: C.oak });
        for (let k = 0; k < Math.floor(w / 0.45); k++)
          b.box('paint', [-w / 2 + 0.28 + k * 0.45, 0.43 + s * 0.6, 0.02], [0.38, 0.24, 0.32], {
            color: ['#c9a46a', '#5d6c7b', '#d8d0c4', '#3f4b4a'][(k + s) % 4],
          });
      }
      b.block(0, 0, w / 2, 0.2);
    });
  }
  // Timber offcuts leaning on the wall, a stool and a sawhorse.
  for (let i = 0; i < 5; i++)
    b.box('wood', [13.2 + i * 0.35, 1.1, 7.72 - i * 0.02], [0.12, 2.2, 0.05], { color: i % 2 ? '#c9a27a' : '#a07e5a', rot: [-0.08, 0, 0] });
  b.block(13.9, 7.6, 1.0, 0.25);
  b.group([12.6, 0, 3.0], 0, () => stool(b, 0.7, C.oak));
  b.block(12.6, 3.0, 0.2, 0.2);
  b.group([8.0, 0, 6.6], 0.3, () => {
    b.box('wood', [0, 0.7, 0], [1.0, 0.08, 0.1], { color: C.oak });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', [sx * 0.4, 0.34, sz * 0.14], [0.05, 0.72, 0.05], { color: C.oak, rot: [sz * 0.35, 0, 0] });
    b.block(0, 0, 0.5, 0.2);
  });
  // Industrial pendants above the bench.
  for (const x of [10.2, 11.8]) {
    b.cylinder('metal', [x, 2.95, 4.2], 0.004, 0.004, 0.9, 4, { color: C.black });
    b.cylinder('metal', [x, 2.45, 4.2], 0.03, 0.22, 0.18, 20, { color: '#2f3d44' });
    b.sphere('glow', [x, 2.38, 4.2], 0.06, { color: '#ffe1b0' });
  }
}

export function buildBedroom(b: Batcher) {
  // Bed with headboard against the south wall.
  b.group([-11.5, 0, 6.75], Math.PI, () => {
    b.box('wood', [0, 0.17, 0], [2.0, 0.26, 2.15], { color: C.oak });
    b.rounded('fabric', [0, 0.42, 0.02], [1.9, 0.24, 2.05], 0.08, { color: '#f3efe8' });
    // Duvet folded back, and a throw.
    b.rounded('fabric', [0, 0.56, 0.25], [1.96, 0.1, 1.6], 0.05, { color: '#e3d9c8' });
    b.rounded('fabric', [0, 0.62, 0.8], [1.98, 0.06, 0.45], 0.03, { color: C.slate });
    b.rounded('fabric', [-0.48, 0.65, -0.78], [0.75, 0.18, 0.42], 0.08, { color: '#f6f3ee', rot: [0.2, 0, 0] });
    b.rounded('fabric', [0.48, 0.65, -0.78], [0.75, 0.18, 0.42], 0.08, { color: '#f6f3ee', rot: [0.2, 0, 0] });
    b.rounded('fabric', [0, 0.95, -1.06], [2.3, 1.3, 0.12], 0.05, { color: '#cbbfa9' });
    blob(b, 0, 0, 2.6, 2.7);
    b.block(0, 0, 1.0, 1.08);
  });
  for (const sx of [-1, 1]) {
    const x = -11.5 + sx * 1.42;
    b.group([x, 0, 7.55], Math.PI, () => {
      b.box('wood', [0, 0.25, 0], [0.55, 0.5, 0.45], { color: C.walnut });
      b.box('wood', [0, 0.36, 0.228], [0.5, 0.18, 0.01], { color: '#5d402e' });
      b.block(0, 0, 0.28, 0.23);
    });
    b.group([x, 0.5, 7.55], 0, () => tableLamp(b, 0.42));
  }
  stackOfBooks(b, [-10.0, 0.5, 7.45], 2, 77);
  // Bench at the foot of the bed.
  b.group([-11.5, 0, 5.15], 0, () => {
    b.rounded('fabric', [0, 0.42, 0], [1.5, 0.12, 0.42], 0.04, { color: C.cognac });
    for (const sx of [-1, 1]) b.box('wood', [sx * 0.65, 0.18, 0], [0.05, 0.36, 0.38], { color: C.walnut });
    b.block(0, 0, 0.75, 0.21);
  });
  // Dresser on the north wall.
  b.group([-8.8, 0, 0.35], Math.PI, () => {
    b.box('wood', [0, 0.43, 0], [2.0, 0.86, 0.5], { color: C.walnut });
    for (let i = 0; i < 3; i++) b.box('wood', [0, 0.17 + i * 0.26, 0.253], [1.9, 0.22, 0.01], { color: '#5d402e' });
    b.block(0, 0, 1.0, 0.25);
  });
  b.group([-9.5, 0.86, 0.35], 0, () => plant(b, 0.45, 61, '#e8e1d6'));
  candle(b, [-8.4, 0.86, 0.35], 0.14);
  candle(b, [-8.25, 0.86, 0.38], 0.09);
  frame(b, [-8.8, 1.75, 0.11], 1.2, 0.8, 0);

  // Writing desk looking out through the west glass.
  b.group([-15.4, 0, 2.0], -HALF_PI, () => {
    b.box('wood', [0, 0.74, 0], [1.4, 0.04, 0.6], { color: C.oak });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', [sx * 0.64, 0.36, sz * 0.25], [0.04, 0.72, 0.04], { color: C.oak });
    b.block(0, 0, 0.7, 0.3);
  });
  b.group([-14.55, 0, 2.0], HALF_PI, () => chair(b, C.oak, C.oatmeal));
  b.group([-15.45, 0.76, 2.55], 0, () => tableLamp(b, 0.38));
  b.cylinder('wood', [-15.25, 0.77, 1.75], 0.006, 0.006, 0.15, 6, { rot: [HALF_PI, 0.7, 0], color: '#1d1d1d' });
  b.group([-15.5, 0.76, 1.45], 0, () => plant(b, 0.35, 63, '#5d6a6a'));
  rug(b, -11.5, 5.8, 3.6, 3.4, '#cfc4b2', '#7c6a58');
  b.group([-6.65, 0, 7.4], 0, () => plant(b, 1.15, 65, '#d8d0c4'));
}

export function buildTerrace(b: Batcher) {
  // Two loungers facing the valley.
  for (const x of [-3.2, -1.6]) {
    b.group([x, 0, -12.6], Math.PI, () => {
      b.box('wood', [0, 0.25, 0.1], [0.7, 0.06, 1.5], { color: '#8d6a4d' });
      b.rounded('fabric', [0, 0.32, 0.15], [0.66, 0.08, 1.4], 0.03, { color: '#ddd5c6' });
      b.rounded('fabric', [0, 0.55, -0.78], [0.66, 0.08, 0.7], 0.03, { color: '#ddd5c6', rot: [-0.85, 0, 0] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('metal', [sx * 0.3, 0.12, sz * 0.6], [0.04, 0.24, 0.04], { color: C.black });
      blob(b, 0, -0.2, 1.0, 2.2, 0.8);
      b.block(0, -0.2, 0.35, 1.0);
    });
  }
  b.group([-2.4, 0, -12.2], 0, () => {
    b.cylinder('wood', [0, 0.22, 0], 0.22, 0.22, 0.44, 18, { color: '#8d6a4d' });
    b.block(0, 0, 0.22, 0.22);
  });
  mug(b, [-2.35, 0.44, -12.2], '#e9e4da');

  // Outdoor sofa and low table.
  b.group([6.2, 0, -12.4], Math.PI, () => sofa(b, 2.6, '#bdb4a5'));
  b.group([6.2, 0, -11.0], 0, () => coffeeTable(b, 1.2, 0.7));
  candle(b, [6.0, 0.39, -11.0], 0.16);
  // Planters with grasses along the rail.
  const r = rng(91);
  for (const [x, z] of [
    [-11.3, -14.4],
    [-11.3, -10.5],
    [11.3, -14.4],
    [11.3, -9.6],
    [2.6, -14.4],
  ] as const) {
    b.box('concrete', [x, 0.3, z], [0.9, 0.6, 0.9], { color: '#8f8a83' });
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.32;
      b.cylinder('leaf', [x + Math.cos(a) * d, 0.6 + 0.35, z + Math.sin(a) * d], 0.004, 0.012, 0.7 + r() * 0.3, 3, {
        color: r() < 0.5 ? '#8a8f5a' : '#a39a68',
        rot: [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35],
      });
    }
    b.block(x, z, 0.45, 0.45);
  }
  // Telescope on a tripod.
  b.group([9.6, 0, -13.9], 0.4, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.cylinder('wood', [Math.cos(a) * 0.18, 0.6, Math.sin(a) * 0.18], 0.015, 0.015, 1.25, 6, {
        color: C.walnut,
        rot: [Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28],
      });
    }
    b.cylinder('brass', [0, 1.3, -0.1], 0.06, 0.05, 1.1, 18, { rot: [-1.2, 0, 0] });
    b.block(0, 0, 0.3, 0.3);
  });
  // Lanterns.
  for (const [x, z] of [
    [-6.8, -9.0],
    [4.2, -14.4],
  ] as const) {
    b.box('metal', [x, 0.25, z], [0.26, 0.5, 0.26], { color: C.black });
    b.box('glow', [x, 0.26, z], [0.2, 0.36, 0.2], { color: '#ffd9a0' });
    b.block(x, z, 0.14, 0.14);
  }
}

export const ROOM_BUILDERS: Record<RoomId, (b: Batcher) => void> = {
  living: buildLiving,
  studio: buildStudio,
  study: buildStudy,
  library: buildLibrary,
  workshop: buildWorkshop,
  bedroom: buildBedroom,
  terrace: buildTerrace,
};

export { books };
