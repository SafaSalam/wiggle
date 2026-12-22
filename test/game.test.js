import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, rng } from '../src/game.js';
import { COLS, ROWS, GATE_X, LEVELS, START, levelAt } from '../src/levels.js';

const RIGHT = [1, 0]; const LEFT = [-1, 0]; const UP = [0, -1]; const DOWN = [0, 1];
/** A bare board: no enemies, food parked in a corner. */
function bare(seed = 1) {
  const g = new Game({ random: rng(seed) });
  Object.assign(g, { hedges: [], holes: [], mud: [], hive: null, bees: [], gnome: null, mower: null, apple: { x: 0, y: 10 } });
  g.drain();
  return g;
}
const types = (g) => g.drain().map((e) => e.type);

test('moves one square per step and keeps its length', () => {
  const g = bare();
  g.tick();
  assert.deepEqual([g.head.x, g.head.y, g.segs.length], [7, 5, 4]);
});

test('ignores a turn straight back and keeps two quick turns', () => {
  const g = bare();
  g.push(LEFT);
  assert.equal(g.queue.length, 0);
  g.push(UP); g.push(LEFT); g.push(DOWN);
  assert.deepEqual(g.queue, [UP, LEFT]);
});

test('an apple scores 1 and grows the snake; a strawberry scores 3', () => {
  const g = bare();
  g.apple = { x: 7, y: 5 };
  g.berry = { x: 8, y: 5, t: 9 };
  g.tick(); g.tick(); g.apple = { x: 0, y: 10 }; g.tick();
  assert.equal(g.score, 4);
  assert.equal(g.segs.length, 6);
});

test('a wall gives one last chance to turn, then crashes', () => {
  const g = bare();
  while (g.head.x < COLS - 1) g.tick();
  g.tick();
  assert.equal(g.state, 'play');
  assert.ok(types(g).includes('scare'));
  g.push(UP); g.tick();
  assert.equal(g.head.y, 4);
  g.push(RIGHT); g.tick(); g.tick();
  assert.equal(g.state, 'dead');
});

test('following your own tail is safe, biting your body is not', () => {
  const g = bare();
  g.segs = [[5, 5], [5, 6], [6, 6], [6, 5]].map(([x, y]) => ({ x, y }));
  g.dir = RIGHT;
  g.tick();
  assert.deepEqual([g.head.x, g.state], [6, 'play']);
  g.segs = [[5, 5], [5, 6], [6, 6], [6, 5], [7, 5]].map(([x, y]) => ({ x, y }));
  g.tick(); g.tick();
  assert.equal(g.state, 'dead');
});

test('ghost passes through the body but not through hedges', () => {
  const g = bare();
  g.power = { kind: 'ghost', t: 5 };
  g.segs = [[5, 5], [5, 6], [6, 6], [6, 5], [7, 5]].map(([x, y]) => ({ x, y }));
  g.tick();
  assert.equal(g.head.x, 6);
  g.hedges = [{ x: 7, y: 5 }];
  g.tick(); g.tick();
  assert.equal(g.state, 'dead');
});

test('a mole hole sends the head out of the other one, same way', () => {
  const g = bare();
  g.holes = [{ x: 7, y: 5 }, { x: 12, y: 2 }];
  g.tick();
  assert.deepEqual([g.head.x, g.head.y], [12, 2]);
  g.tick();
  assert.deepEqual([g.head.x, g.head.y], [13, 2]);
});

test('mud slows the snake for 2 seconds', () => {
  const g = bare();
  const normal = g.interval;
  g.mud = [{ x: 7, y: 5 }];
  g.tick();
  assert.ok(g.interval > normal);
  g.mudT = 0.01; g.update(0.02);
  assert.equal(g.interval, normal);
});

test('the mower trims the tail but crashes into the head', () => {
  const g = bare();
  g.mower = { phase: 'run', t: 0, row: 5, dir: 1, x: 3 };
  g.mow();
  assert.equal(g.segs.length, 3);
  assert.equal(g.state, 'play');
  g.mower.x = 6; g.mow();
  assert.equal(g.state, 'dead');
});

test('a sting costs 2 segments, once', () => {
  const g = bare();
  g.segs = [8, 7, 6, 5, 4, 3].map((x) => ({ x, y: 5 }));
  g.hive = { x: 8 - 2.7, y: 5 }; g.bees = [{ a: 0 }];
  g.updateBees(0); g.updateBees(0);
  assert.equal(g.segs.length, 4);
});

test('bumping the hive moves it and adds a bee', () => {
  const g = bare();
  g.hive = { x: 7, y: 5 }; g.bees = [{ a: 0 }];
  g.tick();
  assert.equal(g.head.x, 7);
  assert.notDeepEqual(g.hive, { x: 7, y: 5 });
  assert.equal(g.bees.length, 2);
});

test('the gnome only moves when you look away', () => {
  const g = bare();
  g.gnome = { x: 15, y: 5, t: 0 };
  g.updateGnome(5);
  assert.equal(g.gnome.x, 15);
  g.dir = LEFT;
  g.updateGnome(5);
  assert.equal(Math.abs(g.gnome.x - 15) + Math.abs(g.gnome.y - 5), 1);
});

test('snip halves the tail and keeps the score', () => {
  const g = bare();
  g.score = 9;
  g.segs = [9, 8, 7, 6, 5, 4, 3, 2].map((x) => ({ x, y: 5 }));
  g.item = { x: 10, y: 5, t: 5, kind: 'scissors' };
  g.tick();
  assert.deepEqual([g.segs.length, g.score], [4, 9]);
});

test('the magnet pulls nearby food in', () => {
  const g = bare();
  g.power = { kind: 'magnet', t: 5 };
  g.apple = { x: 9, y: 7 };
  g.tick();
  assert.equal(Math.abs(g.apple.x - 7) + Math.abs(g.apple.y - 5), 3);
});

test('the gate opens at the goal and leads to the next level', () => {
  const g = bare();
  g.eaten = g.goal - 1;
  g.apple = { x: 7, y: 5 };
  g.tick();
  assert.ok(g.gateOpen);
  g.segs = [0, 1, 2].map((y) => ({ x: GATE_X, y })); g.dir = UP; g.grow = 0;
  g.tick();
  assert.equal(g.state, 'clear');
  g.next();
  assert.deepEqual([g.level, g.state], [2, 'play']);
});

test('every layout is fair: connected, with clear holes, start and gate', () => {
  for (const [i, lv] of LEVELS.entries()) {
    const wall = new Set([...lv.hedges, lv.gnome].filter(Boolean).map(String));
    const open = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !wall.has(`${x},${y}`);
    const seen = new Set(['6,5']); const todo = [[6, 5]];
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [a, b] of [RIGHT, LEFT, UP, DOWN]) {
        const k = `${x + a},${y + b}`;
        if (open(x + a, y + b) && !seen.has(k)) { seen.add(k); todo.push([x + a, y + b]); }
      }
    }
    assert.equal(seen.size, COLS * ROWS - wall.size, `level ${i + 1} is connected`);
    assert.ok(open(GATE_X, 0), `level ${i + 1} gate is clear`);
    for (const [x, y] of lv.holes) for (const [a, b] of [RIGHT, LEFT, UP, DOWN]) assert.ok(open(x + a, y + b), `level ${i + 1} hole ${x},${y}`);
    for (let x = 3; x < 12; x++) assert.ok(open(x, START.row), `level ${i + 1} start`);
    if (lv.mower) assert.ok(new Game({ random: rng(1) }).mowerRows.call({ hedges: lv.hedges.map(([x, y]) => ({ x, y })), holes: lv.holes.map(([x, y]) => ({ x, y })), hive: null, gnome: null }).length >= 2);
  }
  assert.ok(levelAt(40).stepMs >= 95);
});
