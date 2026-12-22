// The board is 20 x 11 squares. (0, 0) is the top left square.
export const COLS = 20;
export const ROWS = 11;

// The gate sits in the top fence, above this column.
export const GATE_X = 16;

export const START = { row: 5, cells: [6, 5, 4, 3], dir: [1, 0] };

export const LEVELS = [
  {
    intro: 'Mind the mower. It sweeps the striped row.',
    goal: 6,
    stepMs: 165,
    hedges: [[3, 2], [4, 2], [5, 2], [3, 3], [14, 8], [15, 8], [15, 7]],
    holes: [[1, 7], [17, 2]],
    mower: true,
  },
  {
    intro: 'Bees! A sting costs you 2 segments.',
    goal: 7,
    stepMs: 155,
    hedges: [[5, 1], [5, 2], [5, 3], [15, 7], [15, 8], [15, 9], [8, 8], [9, 8]],
    holes: [[1, 9], [18, 2]],
    hive: [11, 3],
    bees: 2,
    mower: true,
  },
  {
    intro: 'The gnome moves when you look away.',
    goal: 8,
    stepMs: 148,
    hedges: [[4, 8], [5, 8], [6, 8], [12, 1], [13, 1], [13, 2]],
    holes: [[1, 1], [18, 9]],
    mud: [[9, 2], [10, 8], [3, 5]],
    gnome: [16, 6],
    mower: false,
  },
  {
    intro: 'Everything at once. Good luck.',
    goal: 10,
    stepMs: 140,
    hedges: [[4, 2], [5, 2], [3, 8], [4, 8], [15, 8], [16, 8], [13, 1]],
    holes: [[1, 9], [18, 1]],
    hive: [9, 3],
    bees: 2,
    mud: [[7, 8], [13, 5]],
    gnome: [17, 5],
    mower: true,
  },
];

// After the last level the layouts repeat, a little faster each time round.
export function levelAt(n) {
  const lap = Math.floor((n - 1) / LEVELS.length);
  const base = LEVELS[(n - 1) % LEVELS.length];
  return { ...base, stepMs: Math.max(95, base.stepMs - lap * 15), goal: base.goal + lap * 2 };
}
