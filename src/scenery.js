// Fits a garden to the window and paints its background: lawn, fence, flowers and trees.
import { MIN_BOARD, MAX_BOARD } from './levels.js';
import { rng } from './game.js';

export const SIZE = 56; // one square, in artwork units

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
export function paintGarden(ctx, p, cols, rows, gateX, sprite) {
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
  panel(8, 20, '#4f9a3c');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 14); ctx.clip();
  lawn(ctx, p, cols, rows, gateX, sprite, between);
  ctx.restore();

  // Flower beds down the sides and along the bottom.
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
}

function lawn(ctx, { x: bx, y: by, w: bw, h: bh }, cols, rows, gateX, sprite, between) {
  const g = ctx.createLinearGradient(bx, by, bx + bw * 0.6, by + bh);
  g.addColorStop(0, '#a9df5e');
  g.addColorStop(1, '#74c44d');
  ctx.fillStyle = g;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = 'rgba(255,255,255,.11)';
  ctx.beginPath();
  for (let y = 0; y < rows; y++) for (let x = y % 2; x < cols; x += 2) ctx.rect(bx + x * SIZE, by + y * SIZE, SIZE, SIZE);
  ctx.fill();
  // Mown stripes
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.beginPath();
  const lean = bh * 0.65;
  for (let x = bx; x < bx + bw + lean; x += 224) {
    ctx.moveTo(x, by); ctx.lineTo(x + 112, by); ctx.lineTo(x + 112 - lean, by + bh); ctx.lineTo(x - lean, by + bh); ctx.closePath();
  }
  ctx.fill();
  // Sunny patches
  for (const [u, v, r] of [[0.15, 0.2, 0.22], [0.5, 0.7, 0.28], [0.85, 0.35, 0.18]]) {
    const [x, y, s] = [bx + bw * u, by + bh * v, Math.max(bw, bh) * r];
    const sun = ctx.createRadialGradient(x, y, 0, x, y, s);
    sun.addColorStop(0, 'rgba(255,251,208,.42)');
    sun.addColorStop(1, 'rgba(255,251,208,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // Grass tufts
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const color of ['#62b344', '#c0ec7c']) {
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
  // Stepping stones wander down from the gate
  const gx = bx + (gateX + 0.5) * SIZE;
  const sway = Math.min(90, bw * 0.09);
  for (let y = 12, i = 0; y < bh + 20; y += 28, i++) {
    sprite(ctx, i % 3 ? 'stone1' : 'stone2', gx - Math.sin((y / bh) * 4.6) * sway + (i % 2 ? 15 : -15), by + y, between(0.85, 1.02));
  }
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
