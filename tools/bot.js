// A simple computer player, used by the tests to run whole games quickly.
import { Game, rng } from '../src/game.js';
import { COLS, ROWS, GATE_X } from '../src/levels.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const UP = [0, -1];

/** A simple player: walks the shortest safe path to food or the gate. */
export function steer(g) {
  const key = (x, y) => y * COLS + x;
  const goal = g.gateOpen ? { x: GATE_X, y: 0 } : g.apple;
  const block = new Set(g.segs.slice(0, -1).map((s) => key(s.x, s.y)));
  const row = g.mower && g.mower.phase !== 'wait' ? g.mower.row : -1;
  const ok = (x, y) => !g.solid(x, y) && !block.has(key(x, y)) && !g.holes.some((h) => h.x === x && h.y === y) && !(g.hive?.x === x && g.hive?.y === y);
  if (g.gateOpen && g.head.x === GATE_X && g.head.y === 0) return UP;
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


/** Plays one game for up to four minutes of game time and checks the rules hold on every frame. */
export function playGame(seed) {
  const g = new Game({ random: rng(seed) });
  let last = '';
  for (let f = 0; f < 60 * 240 && g.state !== 'dead'; f++) {
    if (g.state === 'clear') g.next();
    const now = `${g.head.x},${g.head.y},${g.gateOpen}`;
    if (!g.queue.length && (now !== last || g.grace)) { // think once per square
      last = now;
      const d = steer(g);
      if (d) g.push(d);
    }
    g.update(1 / 60);
    const inside = g.segs.every((s) => s.x >= 0 && s.y >= 0 && s.x < COLS && s.y < ROWS);
    if (g.segs.length < 2 || !inside || !Number.isFinite(g.headPos().x)) {
      throw new Error(`Broken state in game ${seed}, frame ${f}, level ${g.level}`);
    }
    g.drain();
  }
  return g;
}
