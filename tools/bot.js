// Runs whole games quickly, without a browser.
import { Game, rng } from '../src/game.js';
import { steer } from '../src/autopilot.js';

// From the smallest phone to the widest screen.
const SIZES = [[10, 9], [13, 19], [24, 14], [30, 11], [46, 32]];

/** Plays one game for up to four minutes of game time and checks the rules hold on every frame. */
export function playGame(seed) {
  const [cols, rows] = SIZES[seed % SIZES.length];
  const g = new Game({ random: rng(seed), cols, rows });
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
    const inside = g.segs.every((s) => s.x >= 0 && s.y >= 0 && s.x < g.cols && s.y < g.rows);
    if (g.segs.length < 2 || !inside || !Number.isFinite(g.headPos().x)) {
      throw new Error(`Broken state in game ${seed}, frame ${f}, level ${g.level}, ${cols} x ${rows}`);
    }
    g.drain();
  }
  return g;
}
