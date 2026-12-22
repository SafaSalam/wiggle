// All the rules, with no drawing and no browser APIs.
// Call push() to turn and update(seconds) every frame, then read drain() for what happened.
import { layout } from './levels.js';

export const GRACE = 0.09;      // extra seconds to turn away from a wall
export const CROPS = ['carrot', 'blueberry', 'plum', 'corn'];
export const POWER_SECONDS = { magnet: 8, ghost: 6, clock: 8 };
const POWERS = ['magnet', 'ghost', 'clock', 'scissors'];
const MOWER_WARN = 2.4;
const MOWER_CROSS = 3.4;        // seconds to cross the board
const BEE_SPEED = 0.95;         // radians per second
const MAX_BEES = 5;
const MIN_LENGTH = 3;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (list, x, y) => list.some((c) => c.x === x && c.y === y);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export class Game {
  constructor({ random = Math.random, cols = 24, rows = 14 } = {}) {
    this.random = random;
    this.nextSize = { cols, rows };
    this.events = [];
    this.score = 0;
    this.picked = 0;            // decides which crop comes next
    this.load(1);
  }

  /**
   * Fits the board to a new window size. A small change waits for the next level. A big one lays
   * the level out again and keeps the score, the bites eaten and the snake's length.
   */
  resize(cols, rows) {
    this.nextSize = { cols, rows };
    if (this.state !== 'play' || (Math.abs(cols - this.cols) <= 3 && Math.abs(rows - this.rows) <= 3)) return;
    const { eaten, gateOpen, grow } = this;
    const length = this.segs.length;
    this.load(this.level);
    Object.assign(this, { eaten, gateOpen, grow: Math.max(0, length + grow - this.segs.length) });
  }

  load(n) {
    const { cols, rows } = this.nextSize;
    const lv = layout(n, cols, rows);
    this.cols = cols;
    this.rows = rows;
    this.gateX = lv.gateX;
    this.level = n;
    this.intro = lv.intro;
    this.time = lv.time;
    this.goal = lv.goal;
    this.stepMs = lv.stepMs;
    this.eaten = 0;
    this.state = 'play';
    this.gateOpen = false;

    this.segs = lv.start;
    this.tailFrom = null;       // square the tail is leaving, for smooth drawing
    this.dir = [1, 0];
    this.queue = [];
    this.grow = 0;
    this.acc = 0;
    this.moving = false;
    this.grace = false;

    this.hedges = lv.hedges;
    this.holes = lv.holes;
    this.mud = lv.mud;
    this.hive = lv.hive;
    this.bees = Array.from({ length: lv.hive ? lv.bees : 0 }, (_, i) => ({ a: (i * 2 * Math.PI) / lv.bees }));
    this.gnome = lv.gnome ? { ...lv.gnome, t: 0 } : null;
    this.mower = lv.mower ? { phase: 'wait', t: 3, row: 0, dir: 1, x: 0 } : null;

    this.power = null;          // { kind, t }
    this.mudT = 0;
    this.safeT = 0;             // no second sting straight after the first
    this.berry = null;
    this.item = null;
    this.crop = null;
    this.crop = this.newCrop(4);
    this.emit('level', { level: n });
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  has(kind) { return this.power?.kind === kind; }
  get head() { return this.segs[0]; }
  get interval() { return (this.stepMs / 1000) * (this.mudT > 0 ? 1.8 : 1); }
  /** How far the snake has slid from the last square to this one, 0 to 1. */
  get progress() { return this.moving ? Math.min(1, this.acc / this.interval) : 1; }

  /** Where the head appears to be right now, in squares. */
  headPos() {
    const from = this.segs[1];
    const to = this.head.via ?? this.head;
    const p = this.progress;
    return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p };
  }

  beePos(b) {
    return { x: this.hive.x + Math.cos(b.a) * 2.7, y: this.hive.y + Math.sin(b.a) * 2.1 };
  }

  solid(x, y) {
    return x < 0 || y < 0 || x >= this.cols || y >= this.rows || at(this.hedges, x, y)
      || (this.gnome?.x === x && this.gnome?.y === y);
  }

  taken(x, y) {
    return this.solid(x, y) || at(this.segs, x, y) || at(this.holes, x, y)
      || [this.hive, this.crop, this.berry, this.item].some((c) => c && c.x === x && c.y === y);
  }

  freeCell(away = 3) {
    const list = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.taken(x, y) || at(this.mud, x, y) || dist({ x, y }, this.head) < away) continue;
        const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => this.solid(x + a, y + b)).length;
        if (walls < 3) list.push({ x, y });
      }
    }
    if (!list.length) return away > 0 ? this.freeCell(0) : null;
    return list[Math.floor(this.random() * list.length)];
  }

  /** Ask for a turn. Two turns can wait in line, so quick corners are not lost. */
  push(dir) {
    if (this.state !== 'play' || this.queue.length >= 2) return;
    const last = this.queue.at(-1) ?? this.dir;
    if (dir[0] === last[0] || dir[1] === last[1]) return; // same way, or straight back
    this.queue.push(dir);
  }

  update(dt) {
    if (this.state !== 'play') return;
    const slow = this.has('clock') ? 0.5 : 1;
    this.mudT = Math.max(0, this.mudT - dt);
    this.safeT = Math.max(0, this.safeT - dt);
    if (this.power && (this.power.t -= dt) <= 0) {
      this.emit('powerEnd', { kind: this.power.kind });
      this.power = null;
    }
    for (const k of ['berry', 'item']) if (this[k] && (this[k].t -= dt) <= 0) this[k] = null;

    this.updateMower(dt * slow);
    this.updateBees(dt * slow);
    this.updateGnome(dt * slow);

    this.acc += dt;
    while (this.state === 'play' && this.acc >= this.interval) {
      this.acc -= this.interval;
      this.tick();
    }
  }

  tick() {
    if (this.queue.length) this.dir = this.queue.shift();
    const [dx, dy] = this.dir;
    const x = this.head.x + dx;
    const y = this.head.y + dy;

    if (this.gateOpen && x === this.gateX && y === -1) {
      this.state = 'clear';
      this.emit('clear', { level: this.level });
      return;
    }
    if (this.hive && this.hive.x === x && this.hive.y === y) this.bumpHive();

    let to = { x, y };
    const hole = this.holes.findIndex((h) => h.x === x && h.y === y);
    if (hole >= 0) {
      const out = this.holes[1 - hole];
      to = { x: out.x, y: out.y, via: { x, y } };
    }
    // The last segment moves out of the way unless the snake is growing.
    const body = this.grow > 0 ? this.segs : this.segs.slice(0, -1);
    if (this.solid(x, y) || (!this.has('ghost') && at(body, to.x, to.y))) {
      if (this.grace) return this.crash();
      this.grace = true;
      this.moving = false;
      this.tailFrom = null;
      this.acc = Math.max(0, this.interval - GRACE);
      this.emit('scare');
      return;
    }
    this.grace = false;
    this.moving = true;
    this.segs.unshift(to);
    if (this.grow > 0) { this.grow--; this.tailFrom = null; } else this.tailFrom = this.segs.pop();
    if (hole >= 0) this.emit('hole');

    const { x: hx, y: hy } = this.head;
    if (at(this.mud, hx, hy) && this.mudT <= 0) { this.mudT = 2; this.emit('mud'); }
    if (this.has('magnet')) this.pullFood();
    this.collect();
  }

  collect() {
    const on = (c) => c && c.x === this.head.x && c.y === this.head.y;
    for (const kind of ['crop', 'berry']) {
      if (!on(this[kind])) continue;
      const points = kind === 'crop' ? 1 : 3;
      this[kind] = null;
      this.score += points;
      this.grow++;
      this.eaten++;
      this.emit('eat', { kind, points });
      if (kind === 'crop') this.crop = this.newCrop();
      if (this.eaten % 4 === 0 && !this.berry) this.berry = this.timed(8);
      if (this.eaten % 3 === 0 && !this.item) {
        this.item = this.timed(10);
        if (this.item) this.item.kind = POWERS[Math.floor(this.random() * POWERS.length)];
      }
      if (this.eaten >= this.goal && !this.gateOpen) { this.gateOpen = true; this.emit('gate'); }
    }
    if (on(this.item)) {
      const { kind } = this.item;
      this.item = null;
      if (kind === 'scissors') this.cut(Math.max(MIN_LENGTH, Math.ceil(this.segs.length / 2)));
      else this.power = { kind, t: POWER_SECONDS[kind] };
      this.emit('power', { kind });
    }
  }

  newCrop(away) {
    const c = this.freeCell(away);
    return c && { ...c, look: CROPS[this.picked++ % CROPS.length] };
  }

  timed(t) {
    const c = this.freeCell();
    return c && { ...c, t };
  }

  pullFood() {
    for (const kind of ['crop', 'berry']) {
      const c = this[kind];
      if (!c) continue;
      const dx = this.head.x - c.x;
      const dy = this.head.y - c.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 3) continue;
      const tries = Math.abs(dx) >= Math.abs(dy)
        ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
      for (const [a, b] of tries) {
        const x = c.x + a;
        const y = c.y + b;
        if (!a && !b) continue;
        if ((x === this.head.x && y === this.head.y) || !this.taken(x, y)) { c.x = x; c.y = y; break; }
      }
    }
  }

  cut(length) {
    if (length >= this.segs.length) return;
    const lost = this.segs.splice(length);
    this.tailFrom = null;
    this.emit('cut', { lost });
  }

  bumpHive() {
    this.hive = null;
    // Land well inside the board so the bees keep circling over grass.
    const inside = (c) => c.x > 2 && c.x < this.cols - 3 && c.y > 1 && c.y < this.rows - 2;
    let c = null;
    for (let i = 0; i < 60 && !(c && inside(c)); i++) c = this.freeCell(5);
    this.hive = c ?? { x: this.cols >> 1, y: this.rows >> 1 };
    if (this.bees.length < MAX_BEES) this.bees.push({ a: this.random() * 6.28 });
    this.safeT = Math.max(this.safeT, 1);
    this.emit('hive');
  }

  updateBees(dt) {
    if (!this.hive) return;
    const h = this.headPos();
    for (const b of this.bees) {
      b.a += BEE_SPEED * dt;
      const p = this.beePos(b);
      if (this.safeT > 0 || Math.hypot(p.x - h.x, p.y - h.y) > 0.62) continue;
      this.safeT = 1.6;
      this.emit('sting');
      this.cut(Math.max(MIN_LENGTH, this.segs.length - 2));
    }
  }

  mowerRows() {
    const busy = new Set([...this.hedges, ...this.holes, this.hive, this.gnome].filter(Boolean).map((c) => c.y));
    return Array.from({ length: this.rows }, (_, y) => y).filter((y) => !busy.has(y));
  }

  updateMower(dt) {
    const m = this.mower;
    if (!m) return;
    m.t -= dt;
    if (m.phase === 'wait' && m.t <= 0) {
      const rows = this.mowerRows();
      if (!rows.length) { m.t = 2; return; }
      Object.assign(m, {
        phase: 'warn', t: MOWER_WARN, row: rows[Math.floor(this.random() * rows.length)], dir: this.random() < 0.5 ? 1 : -1,
      });
      m.x = m.dir > 0 ? -2 : this.cols + 1;
      this.emit('mowerWarn');
    } else if (m.phase === 'warn' && m.t <= 0) {
      m.phase = 'run';
      this.emit('mower');
    } else if (m.phase === 'run') {
      m.x += m.dir * (this.cols / MOWER_CROSS) * dt;
      this.mow();
      if (m.x < -2.5 || m.x > this.cols + 1.5) Object.assign(m, { phase: 'wait', t: 3 + this.random() * 3 });
    }
  }

  mow() {
    const m = this.mower;
    const h = this.headPos();
    if (Math.abs(h.y - m.row) < 0.6 && Math.abs(h.x - m.x) < 0.95) return this.crash();
    const i = this.segs.findIndex((s, k) => k > 0 && s.y === m.row && Math.abs(s.x - m.x) < 0.8);
    if (i > 0) this.cut(Math.max(2, i));
  }

  /** True while the snake is heading towards the gnome. */
  gnomeSeen() {
    const g = this.gnome;
    return (g.x - this.head.x) * this.dir[0] + (g.y - this.head.y) * this.dir[1] > 0;
  }

  updateGnome(dt) {
    const g = this.gnome;
    if (!g) return;
    g.t = this.gnomeSeen() ? 0 : g.t + dt;
    if (g.t < 1.5) return;
    g.t = 0;
    const row = this.mower && this.mower.phase !== 'wait' ? this.mower.row : -1;
    const aim = this.crop ?? this.head;
    const moves = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([a, b]) => ({ x: g.x + a, y: g.y + b }))
      .filter((c) => !this.taken(c.x, c.y) && c.y !== row && dist(c, this.head) > 3
        && !this.holes.some((h) => dist(h, c) < 2) && !(c.x === this.gateX && c.y === 0))
      .sort((a, b) => dist(a, aim) - dist(b, aim));
    if (moves[0] && dist(moves[0], aim) > 1) { Object.assign(g, moves[0]); this.emit('gnome'); }
  }

  crash() {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.emit('crash', { score: this.score });
  }

  next() { if (this.state === 'clear') this.load(this.level + 1); }
}
