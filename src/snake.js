// Turns the snake's squares into a smooth, tapered body and paints it.
// Pip is a radish: pink at the head, fading to a pale root at the tail.
const SKIN = {
  line: [[138, 23, 70], [150, 84, 104]],
  dark: [[211, 40, 106], [236, 178, 178]],
  base: [[244, 86, 141], [255, 240, 230]],
  light: [[255, 154, 187], [255, 255, 255]],
};
const FLOWERS = [['#ffffff', '#ffc02e'], ['#ffd84d', '#e0702a'], ['#b79bff', '#ffe27a'], ['#8fdcff', '#fff3a8']];

/** Colour at t: 0 is the tail tip, 1 the neck. */
function tone([head, tail], t) {
  const k = Math.max(0, Math.min(1, (t - 0.12) / 0.6));
  return `rgb(${head.map((v, i) => Math.round(tail[i] + (v - tail[i]) * k)).join(',')})`;
}

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Runs of squares from tail to head. A mole hole ends one run and starts the next. */
export function runs(game) {
  const p = game.progress;
  const list = [...game.segs].reverse();
  if (game.tailFrom) list.unshift(game.tailFrom);
  const out = [[{ x: list[0].x, y: list[0].y }]];
  for (let i = 1; i < list.length; i++) {
    const run = out.at(-1);
    const c = list[i];
    let to = c.via ?? c;
    if (i === list.length - 1) to = lerp(run.at(-1), to, p);
    run.push({ x: to.x, y: to.y });
    if (i === 1 && game.tailFrom) run[0] = lerp(run[0], run[1], p);
    if (c.via && i < list.length - 1) out.push([{ x: c.x, y: c.y }]);
  }
  return out;
}

/** Rounds the corners and samples points about every 5 px. */
export function smooth(run, size) {
  const pts = run.map((c) => ({ x: (c.x + 0.5) * size, y: (c.y + 0.5) * size }))
    .filter((c, i, a) => !i || Math.hypot(c.x - a[i - 1].x, c.y - a[i - 1].y) > 0.01);
  const out = [pts[0]];
  const line = (b) => {
    const a = out.at(-1);
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 5));
    for (let i = 1; i <= n; i++) out.push(lerp(a, b, i / n));
  };
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const la = Math.hypot(b.x - a.x, b.y - a.y);
    const lc = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(size / 2, la / 2 + (i === 1 ? la / 2 : 0), i === pts.length - 2 ? lc : lc / 2);
    const s = lerp(b, a, r / la);
    const e = lerp(b, c, r / lc);
    line(s);
    for (let k = 1; k <= 8; k++) out.push(lerp(lerp(s, b, k / 8), lerp(b, e, k / 8), k / 8));
  }
  if (pts.length > 1) line(pts.at(-1));
  return out;
}

function measure(run, start) {
  let d = start;
  return run.map((p, i) => {
    if (i) d += Math.hypot(p.x - run[i - 1].x, p.y - run[i - 1].y);
    const a = run[Math.max(0, i - 2)];
    const b = run[Math.min(run.length - 1, i + 2)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { ...p, d, nx: -(b.y - a.y) / l, ny: (b.x - a.x) / l };
  });
}

function outline(ctx, pts, width, m, ox, oy) {
  const side = (s) => (p) => [p.x + p.nx * width(p.d) * m * s + ox, p.y + p.ny * width(p.d) * m * s + oy];
  const edge = [...pts.map(side(1)), ...pts.map(side(-1)).reverse()];
  ctx.beginPath();
  edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function flower(ctx, x, y, r, [petal, middle], turn) {
  ctx.fillStyle = 'rgba(90,14,44,.28)';
  ctx.beginPath(); ctx.arc(x + 2, y + 3, r, 0, 7); ctx.fill();
  ctx.fillStyle = petal;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * Math.PI) / 3;
    ctx.moveTo(x, y);
    ctx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, 0, 7);
  }
  ctx.fill();
  ctx.fillStyle = middle;
  ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, 7); ctx.fill();
}

/** `sway` rocks the leaves; pass 0 to keep them still. */
export function drawBody(ctx, game, size, flash = false, sway = 0) {
  const W = size * 0.27; // half the body width
  let d = 0;
  const parts = runs(game).map((r) => {
    const m = measure(smooth(r, size), d);
    d = m.at(-1).d;
    return m;
  });
  const total = d;
  const taper = Math.min(size * 2.2, total * 0.6);
  const width = (s) => W * Math.min(1, 0.12 + (s / taper) ** 0.65);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(11,32,48,.26)';
  for (const p of parts) if (p.length > 1) { outline(ctx, p, width, 1, 6, 9); ctx.fill(); }

  const layer = (m, ox, oy, shade) => {
    ctx.lineWidth = 2 * W * m;
    for (const p of parts) {
      const cut = p.findIndex((q) => q.d >= taper);
      const thin = cut < 0 ? p : p.slice(0, cut + 1);
      if (thin.length > 1) {
        const [a, b] = [thin[0], thin.at(-1)];
        const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        const same = Math.hypot(a.x - b.x, a.y - b.y) < 1;
        g.addColorStop(0, shade(a.d / total));
        g.addColorStop(1, shade(b.d / total));
        ctx.fillStyle = same ? shade(b.d / total) : g;
        outline(ctx, thin, width, m, ox * W, oy * W);
        ctx.fill();
      }
      if (cut < 0) continue;
      // Short strokes, each a touch pinker than the last.
      const full = p.slice(cut);
      for (let i = 0; i < full.length - 1; i += 4) {
        const bit = full.slice(i, i + 6);
        ctx.strokeStyle = shade(bit[0].d / total);
        ctx.lineCap = cut === 0 && i === 0 ? 'round' : 'butt';
        ctx.beginPath();
        bit.forEach((q, j) => (j ? ctx.lineTo(q.x + ox * W, q.y + oy * W) : ctx.moveTo(q.x + ox * W, q.y + oy * W)));
        ctx.stroke();
      }
    }
  };

  // One place on the back for every square of body, counted from the neck.
  const spots = [];
  for (let s = total - size * 0.95; s > size * 0.35; s -= size) {
    const p = parts.find((r) => s >= r[0].d && s <= r.at(-1).d);
    const q = p?.find((c) => c.d >= s);
    if (q) spots.push(q);
  }
  const ghost = game.has('ghost');
  if (ghost) ctx.globalAlpha = 0.5;
  spots.forEach((q, i) => {
    const rock = Math.sin(sway * 3 + i) * 0.12;
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(q.x + q.nx * side * W * 0.6, q.y + q.ny * side * W * 0.6);
      ctx.rotate(Math.atan2(q.ny * side, q.nx * side) + rock * side + 0.5 * side);
      ctx.fillStyle = side > 0 ? '#3f9a3a' : '#6cc643';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(size * 0.16, -size * 0.17, size * 0.36, 0);
      ctx.quadraticCurveTo(size * 0.16, size * 0.13, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  });
  const shade = (c) => (t) => tone(c, t);
  layer(1, 0, 0, shade(SKIN.line));
  layer(0.84, -0.01, -0.02, shade(SKIN.dark));
  layer(0.66, -0.09, -0.13, flash ? () => '#ffffff' : shade(SKIN.base));
  layer(0.15, -0.27, -0.4, shade(SKIN.light));

  // Every square grown since the start of the level is in bloom.
  const grown = game.segs.length - 4;
  spots.slice(0, Math.max(0, grown)).forEach((q, i) => {
    const r = Math.min(size * 0.29, width(q.d) * 1.15);
    flower(ctx, q.x, q.y, r, FLOWERS[i % FLOWERS.length], i + Math.sin(sway * 2 + i) * 0.15);
  });
  ctx.restore();
}
