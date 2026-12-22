// Turns the snake's squares into a smooth, tapered body and paints it.
const SPOT_GAP = 36;
const SKIN = { line: '#2b2a86', dark: '#4745cf', base: '#6a6cf5', light: '#98a2ff', spot: '#c3f07a', spotIn: '#7ecb4b' };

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

export function drawBody(ctx, game, size, flash = false) {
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

  const layer = (m, ox, oy, color) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * W * m;
    for (const p of parts) {
      const cut = p.findIndex((q) => q.d >= taper);
      const thin = cut < 0 ? p : p.slice(0, cut + 1);
      if (thin.length > 1) { outline(ctx, thin, width, m, ox * W, oy * W); ctx.fill(); }
      if (cut < 0) continue;
      const full = p.slice(cut);
      ctx.lineCap = cut === 0 ? 'round' : 'butt';
      ctx.beginPath();
      full.forEach((q, i) => (i ? ctx.lineTo(q.x + ox * W, q.y + oy * W) : ctx.moveTo(q.x + ox * W, q.y + oy * W)));
      ctx.stroke();
    }
  };
  if (game.has('ghost')) ctx.globalAlpha = 0.62;
  layer(1, 0, 0, SKIN.line);
  layer(0.88, -0.01, -0.02, SKIN.dark);
  layer(0.7, -0.09, -0.13, flash ? '#fff' : SKIN.base);
  layer(0.16, -0.27, -0.4, SKIN.light);

  // Spots keep their distance from the head, so they travel with the body.
  for (const p of parts) {
    let i = 0;
    for (let s = total - Math.floor((total - p[0].d) / SPOT_GAP) * SPOT_GAP; s < Math.min(p.at(-1).d + 0.01, total - 20); s += SPOT_GAP) {
      while (i < p.length - 1 && p[i].d < s) i++;
      const q = p[i];
      const w = width(q.d);
      ctx.save();
      ctx.translate(q.x - w * 0.06, q.y - w * 0.1);
      ctx.rotate(Math.atan2(q.nx, -q.ny));
      for (const [color, a, b] of [[SKIN.spot, 0.42, 0.54], [SKIN.spotIn, 0.2, 0.3]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, w * b, w * a, 0, 0, 7);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
