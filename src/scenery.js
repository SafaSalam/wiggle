// Fits a garden to the window and paints its background: lawn, fence, flowers and trees.
import { MIN_BOARD, MAX_BOARD } from './levels.js';
import { rng } from './game.js';

export const SIZE = 56; // one square, in artwork units

/** The look of each time of day. `air` colours the scenery, `dim` the obstacles. */
export const TIMES = {
  Morning: { lawn: ['#c4ec74', '#7fca58'], patch: ['#d9f58e', '#8fd564', '#6fbb52'], bloom: ['#ffffff', '#fff2a0', '#ffd0e4'], sun: 0.4 },
  'Golden hour': { lawn: ['#f0dc68', '#a8c04a'], patch: ['#ffe98a', '#c9c852', '#94b044'], bloom: ['#fff6d0', '#ffb765', '#ffffff'], sun: 0.55, air: '#ffe2a8', dim: 'rgba(255,150,40,.12)' },
  Sunset: { lawn: ['#c79cc4', '#7470ae'], patch: ['#dbaecb', '#a184bd', '#6a66a4'], bloom: ['#ffe3d0', '#ffc27a', '#f3d8ff'], sun: 0.62, sunColor: '255,176,120', air: '#f2a4c0', dim: 'rgba(150,50,130,.2)' },
  Night: { lawn: ['#4a7f8c', '#2c5570'], patch: ['#5a9398', '#3a6a7c', '#264a66'], bloom: ['#b9d4f5', '#d9c8ff', '#a8e4e0'], sun: 0, air: '#7484cc', dim: 'rgba(24,30,96,.34)', lamps: true },
};

const TOP = 0.95;    // room for the fence, in squares
const SIDE = 0.62;   // room for the flower beds
const BOTTOM = 0.72;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** How many squares suit this window. `top` and `bottom` are pixels kept free for the controls. */
export function boardFor(w, h, top, bottom) {
  const sq = clamp(Math.sqrt(w * h) / 24, 25, 56);
  return {
    cols: clamp(Math.floor(w / sq - SIDE * 2), MIN_BOARD.cols, MAX_BOARD.cols),
    rows: clamp(Math.floor((h - top - bottom) / sq - TOP - BOTTOM), MIN_BOARD.rows, MAX_BOARD.rows),
  };
}

/** Where a board of this many squares sits in the window. Lengths are in artwork units. */
export function place(cols, rows, w, h, top, bottom) {
  const sq = Math.min(w / (cols + SIDE * 2), (h - top - bottom) / (rows + TOP + BOTTOM));
  const scale = sq / SIZE;
  const spare = (h - top - bottom) / scale - (rows + TOP + BOTTOM) * SIZE;
  const W = w / scale;
  return {
    scale, W, H: h / scale, w: cols * SIZE, h: rows * SIZE,
    x: (W - cols * SIZE) / 2,
    y: top / scale + TOP * SIZE + spare * 0.4,
  };
}

const FLOWERS = ['tulip-red', 'tulip-yellow', 'tulip-pink', 'lavender', 'daisy', 'daisy', 'daisy-pink', 'lavender'];

/** Paints everything that never moves. `sprite(ctx, name, x, y, k)` draws one piece of art. */
export function paintGarden(ctx, p, cols, rows, gateX, sprite, time) {
  const look = TIMES[time];
  const rand = rng(cols * 97 + rows);
  const between = (a, b) => a + rand() * (b - a);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const { x: bx, y: by, w: bw, h: bh, W, H } = p;

  // Trees fill whatever the lawn does not.
  ctx.fillStyle = '#23683c';
  ctx.fillRect(0, 0, W, H);
  const step = 104;
  for (let y = -10; y < H + step; y += step * 0.72) {
    const shift = Math.round(y / (step * 0.72)) % 2 ? step / 2 : 0;
    for (let x = -20 + shift; x < W + step; x += step) {
      const hidden = x > bx + 70 && x < bx + bw - 70 && y > by + 50 && y < by + bh - 50;
      if (hidden) continue;
      const pink = rand() < 0.2;
      sprite(ctx, pink ? pick(['blossom1', 'blossom2']) : pick(['tree1', 'tree2', 'tree3']), x + between(-12, 12), y + between(-10, 10), between(0.82, 1.02));
    }
  }

  if (look.air) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = look.air; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }

  // Earth border, then the lawn.
  const panel = (grow, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(bx - grow, by - grow, bw + grow * 2, bh + grow * 2, r);
    ctx.fill();
  };
  ctx.fillStyle = 'rgba(8,38,28,.3)';
  ctx.beginPath(); ctx.roundRect(bx - 38, by - 14, bw + 84, bh + 60, 34); ctx.fill();
  panel(34, 32, '#6b4328');
  panel(30, 29, '#83553a');
  if (look.air) { ctx.globalCompositeOperation = 'multiply'; panel(34, 32, look.air); ctx.globalCompositeOperation = 'source-over'; }
  // A ragged grass edge just outside the squares
  ctx.fillStyle = look.patch[2];
  ctx.beginPath();
  const tuft = (x, y) => { const r = between(9, 15); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); };
  for (let x = bx; x <= bx + bw; x += 17) { tuft(x, by); tuft(x, by + bh); }
  for (let y = by; y <= by + bh; y += 17) { tuft(bx, y); tuft(bx + bw, y); }
  ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 16); ctx.clip();
  lawn(ctx, p, cols, rows, gateX, sprite, between, look);
  ctx.restore();

  // Flower beds down the sides and along the bottom, coloured by the light.
  const layer = document.createElement('canvas');
  layer.width = ctx.canvas.width;
  layer.height = ctx.canvas.height;
  const main = ctx;
  ctx = layer.getContext('2d');
  ctx.setTransform(main.getTransform());
  for (let y = by + 40; y < by + bh - 8; y += 46) {
    for (const x of [bx - 20, bx + bw + 20]) {
      const n = Math.round((y - by) / 46) + (x > bx ? 2 : 0);
      sprite(ctx, ['rose-pink', 'lavender', 'rose-white', 'lavender'][n % 4], x + between(-3, 3), y + (n % 2 ? 22 : 0), n % 2 ? 0.95 : 0.86);
    }
  }
  fence(ctx, bx - 34, bx + bw + 34, by + 6, bx + (gateX + 0.5) * SIZE);
  for (let x = bx - 20; x < bx + bw + 20; x += between(26, 74)) {
    if (Math.abs(x - bx - (gateX + 0.5) * SIZE) > 74) sprite(ctx, pick(FLOWERS), x, by + between(9, 15), between(0.55, 0.72));
  }
  const low = [];
  for (let x = bx - 34; x < bx + bw + 40; x += between(18, 36)) low.push([by + bh + between(42, 58), x]);
  low.sort((a, b) => a[0] - b[0]).forEach(([y, x]) => sprite(ctx, pick(FLOWERS), x, y, between(0.72, 0.92)));
  if (look.air) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = look.dim;
    ctx.fillRect(0, 0, W, H);
    if (look.lamps) ctx.fillRect(0, 0, W, H);
  }
  main.save();
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.drawImage(layer, 0, 0);
  main.restore();
}

function lawn(ctx, { x: bx, y: by, w: bw, h: bh }, cols, rows, gateX, sprite, between, look) {
  const g = ctx.createLinearGradient(bx, by, bx + bw * 0.6, by + bh);
  g.addColorStop(0, look.lawn[0]);
  g.addColorStop(1, look.lawn[1]);
  ctx.fillStyle = g;
  ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
  // Meadow: soft drifts of longer and shorter grass
  const area = (cols * rows) / 300;
  for (let i = 0; i < 16 * area + 6; i++) {
    const [x, y, r] = [between(bx, bx + bw), between(by, by + bh), between(70, 190)];
    ctx.fillStyle = look.patch[i % 3];
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283;
      const rr = r * between(0.4, 0.62);
      const [px, py] = [x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.42];
      ctx.moveTo(px + rr, py);
      ctx.ellipse(px, py, rr, rr * 0.62, 0, 0, 7);
    }
    ctx.fill('nonzero');
  }
  ctx.globalAlpha = 1;
  // Clover at the corners of the squares, so distances are still easy to judge
  ctx.fillStyle = look.patch[0];
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  for (let y = 1; y < rows; y++) {
    for (let x = 1; x < cols; x++) {
      const [px, py] = [bx + x * SIZE, by + y * SIZE];
      for (const [a, b] of [[0, -3.2], [3, 2], [-3, 2]]) { ctx.moveTo(px + a + 2.8, py + b); ctx.arc(px + a, py + b, 2.8, 0, 7); }
    }
  }
  ctx.fill();
  ctx.globalAlpha = 1;
  // Sunny patches
  for (const [u, v, r] of [[0.15, 0.2, 0.22], [0.5, 0.7, 0.28], [0.85, 0.35, 0.18]]) {
    const [x, y, s] = [bx + bw * u, by + bh * v, Math.max(bw, bh) * r];
    const sun = ctx.createRadialGradient(x, y, 0, x, y, s);
    sun.addColorStop(0, `rgba(${look.sunColor ?? '255,251,208'},${look.sun})`);
    sun.addColorStop(1, `rgba(${look.sunColor ?? '255,251,208'},0)`);
    ctx.fillStyle = sun;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // Grass tufts
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const color of [look.patch[2], look.patch[0]]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i < (cols * rows) / 5; i++) {
      const [x, y, h] = [between(bx + 8, bx + bw - 12), between(by + 14, by + bh - 6), between(6, 11)];
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 1, y - h * 0.6, x - 4, y - h);
      ctx.moveTo(x + 2, y); ctx.lineTo(x + 2, y - h * 1.2);
      ctx.moveTo(x + 4, y); ctx.quadraticCurveTo(x + 5, y - h * 0.6, x + 9, y - h);
    }
    ctx.stroke();
  }
  // Drifts of tiny wildflowers
  for (let i = 0; i < 12 * area + 4; i++) {
    const [x, y] = [between(bx + 40, bx + bw - 40), between(by + 30, by + bh - 30)];
    ctx.fillStyle = look.bloom[i % look.bloom.length];
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const [px, py, r] = [x + between(-58, 58), y + between(-26, 26), between(1.8, 3.4)];
      for (let q = 0; q < 4; q++) { const [a, b] = [px + Math.cos(q * 1.57) * r, py + Math.sin(q * 1.57) * r]; ctx.moveTo(a + r * 0.8, b); ctx.arc(a, b, r * 0.8, 0, 7); }
    }
    ctx.globalAlpha = 0.85;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Stepping stones wander down from the gate
  const gx = bx + (gateX + 0.5) * SIZE;
  const sway = Math.min(90, bw * 0.09);
  for (let y = 12, i = 0; y < bh + 20; y += 28, i++) {
    ctx.globalAlpha = look.lamps ? 0.45 : 0.85;
    sprite(ctx, i % 3 ? 'stone1' : 'stone2', gx - Math.sin((y / bh) * 4.6) * sway + (i % 2 ? 15 : -15), by + y, between(0.85, 1.02));
  }
  ctx.globalAlpha = 1;
}

function fence(ctx, x0, x1, y, gate) {
  const h = 58;
  const n = Math.round((x1 - x0) / 24);
  const w = (x1 - x0) / n;
  const rails = (dy, color) => {
    ctx.fillStyle = color;
    for (const f of [0.72, 0.28]) { ctx.beginPath(); ctx.roundRect(x0, y - h * f + dy, x1 - x0, 9, 3); ctx.fill(); }
  };
  const pickets = (color, dx, dy, half) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w + dx;
      if (Math.abs(x + w / 2 - gate) < 44) continue; // the gate stands here
      ctx.moveTo(x + (half ? 14 : 4), y + dy);
      ctx.lineTo(x + (half ? 14 : 4), y + dy - h + (half ? 2.5 : 9));
      if (!half) ctx.lineTo(x + 12, y + dy - h);
      ctx.lineTo(x + 20, y + dy - h + 9);
      ctx.lineTo(x + 20, y + dy);
      ctx.closePath();
    }
    ctx.fill();
  };
  pickets('rgba(11,42,38,.22)', 6, 7);
  rails(7, '#c9d3df');
  rails(0, '#eef3f8');
  pickets('#ffffff', 0, 0);
  pickets('#d3dce8', 0, 0, true);
}
