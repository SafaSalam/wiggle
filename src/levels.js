// Boards come in many sizes, so levels say what they contain and roughly where.
// Spots are fractions of the board: [0, 0] is the top left, [1, 1] the bottom right.
export const MIN_BOARD = { cols: 10, rows: 9 };
export const MAX_BOARD = { cols: 46, rows: 32 };

/** Hedge shapes, as squares from their top left corner. */
const SHAPE = {
  row: [[0, 0], [1, 0], [2, 0]],
  col: [[0, 0], [0, 1], [0, 2]],
  hook: [[0, 0], [1, 0], [2, 0], [0, 1]],
  step: [[1, 0], [0, 1], [1, 1]],
  corner: [[0, 0], [1, 0], [1, 1]],
  pair: [[0, 0], [1, 0]],
  dot: [[0, 0]],
};

// Hedges are placed in order. Any that would block something, or crowd a small board, are left out.
export const LEVELS = [
  {
    time: 'Morning',
    intro: 'Mind the mower. It sweeps the striped row.',
    goal: 6,
    stepMs: 150,
    hedges: [['hook', 0.16, 0.2], ['step', 0.72, 0.72], ['pair', 0.46, 0.14], ['col', 0.42, 0.72], ['corner', 0.62, 0.3], ['row', 0.14, 0.82]],
    holes: [[0.05, 0.68], [0.92, 0.24]],
    mower: true,
  },
  {
    time: 'Golden hour',
    intro: 'Bees! A sting costs you 2 segments.',
    goal: 7,
    stepMs: 142,
    hedges: [['col', 0.24, 0.1], ['col', 0.8, 0.66], ['row', 0.4, 0.8], ['step', 0.1, 0.74], ['dot', 0.36, 0.3], ['hook', 0.62, 0.72]],
    holes: [[0.05, 0.9], [0.95, 0.2]],
    hive: [0.56, 0.3],
    bees: 2,
    mower: true,
  },
  {
    time: 'Sunset',
    intro: 'The gnome moves when you look away.',
    goal: 8,
    stepMs: 135,
    hedges: [['row', 0.2, 0.74], ['corner', 0.6, 0.12], ['col', 0.36, 0.14], ['step', 0.62, 0.7], ['pair', 0.14, 0.24], ['hook', 0.84, 0.74]],
    holes: [[0.05, 0.08], [0.95, 0.88]],
    mud: [[0.47, 0.2], [0.5, 0.76], [0.16, 0.48], [0.74, 0.4]],
    gnome: [0.8, 0.56],
    mower: false,
  },
  {
    time: 'Night',
    intro: 'Everything at once. Good luck.',
    goal: 10,
    stepMs: 128,
    hedges: [['pair', 0.2, 0.18], ['pair', 0.15, 0.76], ['row', 0.76, 0.76], ['dot', 0.7, 0.12], ['col', 0.34, 0.7], ['step', 0.6, 0.78]],
    holes: [[0.05, 0.9], [0.95, 0.12]],
    hive: [0.48, 0.28],
    bees: 2,
    mud: [[0.4, 0.74], [0.68, 0.46], [0.22, 0.42]],
    gnome: [0.86, 0.5],
    mower: true,
  },
];

// After the last level the layouts repeat, a little faster each time round.
export function levelAt(n) {
  const lap = Math.floor((n - 1) / LEVELS.length);
  const base = LEVELS[(n - 1) % LEVELS.length];
  return { ...base, stepMs: Math.max(90, base.stepMs - lap * 13), goal: base.goal + lap * 2 };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Turns a level into real squares on a board of this size. */
export function layout(n, cols, rows) {
  const lv = levelAt(n);
  const startRow = Math.floor(rows / 2);
  const headX = Math.min(6, Math.floor(cols / 2));
  const gateX = cols - 4;       // the gate sits in the top fence, above this column
  const start = [0, 1, 2, 3].map((i) => ({ x: headX - i, y: startRow }));

  const used = [];              // things already placed, with the gap they need around them
  const near = (x, y, gap) => used.some((u) => Math.max(Math.abs(u.x - x), Math.abs(u.y - y)) < Math.max(gap, u.gap));
  const clear = (x, y, gap, edge) => x >= edge && y >= edge && x < cols - edge && y < rows - edge
    && !(y === startRow && x <= headX + 7) && !(x === gateX && y < 3) && !near(x, y, gap);
  /** The free square closest to where the level wants it. */
  const put = ([u, v], gap, edge = 0) => {
    const wx = clamp(Math.round(u * (cols - 1)), edge, cols - 1 - edge);
    const wy = clamp(Math.round(v * (rows - 1)), edge, rows - 1 - edge);
    let bestAt = null;
    let bestD = Infinity;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const d = Math.hypot(x - wx, y - wy);
        if (d < bestD && clear(x, y, gap, edge)) { bestAt = { x, y }; bestD = d; }
      }
    }
    if (bestAt) used.push({ ...bestAt, gap });
    return bestAt;
  };

  const holes = lv.holes.map((p) => put(p, 2));
  const hive = lv.hive ? put(lv.hive, 2, 3) : null;
  const gnome = lv.gnome ? put(lv.gnome, 2, 1) : null;
  const hedges = [];
  for (const [shape, u, v] of lv.hedges) {
    if (hedges.length > cols * rows * 0.05) break;
    const cells = SHAPE[shape].map(([a, b]) => ({ x: Math.round(u * (cols - 1)) + a, y: Math.round(v * (rows - 1)) + b }));
    if (!cells.every((c) => clear(c.x, c.y, 2, 1))) continue;
    hedges.push(...cells);
    used.push(...cells.map((c) => ({ ...c, gap: 2 })));
  }
  const small = cols * rows < 220;
  const mud = (lv.mud ?? []).slice(0, small ? 2 : 9).map((p) => put(p, 1, 1)).filter(Boolean);
  return { ...lv, cols, rows, gateX, start, holes, hive, gnome, mud, hedges };
}
