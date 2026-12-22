// A simple computer player. It plays behind the start screen, and the tests use it to run whole games.

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const UP = [0, -1];

/** A simple player: walks the shortest safe path to food or the gate. */
export function steer(g) {
  const key = (x, y) => y * g.cols + x;
  const goal = g.gateOpen ? { x: g.gateX, y: 0 } : g.apple;
  const block = new Set(g.segs.slice(0, -1).map((s) => key(s.x, s.y)));
  const row = g.mower && g.mower.phase !== 'wait' ? g.mower.row : -1;
  const ok = (x, y) => !g.solid(x, y) && !block.has(key(x, y)) && !g.holes.some((h) => h.x === x && h.y === y) && !(g.hive?.x === x && g.hive?.y === y);
  if (g.gateOpen && g.head.x === g.gateX && g.head.y === 0) return UP;
  const q = [[g.head.x, g.head.y, null]]; const seen = new Set([key(g.head.x, g.head.y)]);
  let any = null;
  while (q.length) {
    const [x, y, first] = q.shift();
    if (goal && x === goal.x && y === goal.y && first) return first;
    for (const d of DIRS) {
      const nx = x + d[0]; const ny = y + d[1];
      if (!ok(nx, ny) || seen.has(key(nx, ny)) || (!first && ny === row && g.head.y !== row)) continue;
      seen.add(key(nx, ny)); any = first ?? d; q.push([nx, ny, first ?? d]);
    }
  }
  return any;
}
