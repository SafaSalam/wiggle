// Draws the garden. World units match the artwork: 1280 x 800, with 56 px squares.
import { COLS, ROWS, GATE_X } from './levels.js';
import { drawBody } from './snake.js';

export const SIZE = 56;
export const OX = 80;
export const OY = 136;
export const WIDE = { x: 0, y: 0, w: 1280, h: 800 };
export const TIGHT = { x: 60, y: 62, w: 1160, h: 716 }; // phones: just the board and its edges

// name: [width, height, x of centre, y of centre]
const SPRITES = {
  apple: [68, 68, 34, 36], berry: [68, 68, 34, 36],
  magnet: [88, 88, 42, 42], ghost: [88, 88, 42, 42], clock: [88, 88, 42, 42], scissors: [88, 88, 42, 42],
  mower: [152, 100, 78, 48], bee: [72, 76, 36, 40], hive: [92, 92, 44, 44],
  hole: [80, 72, 40, 36], mole: [80, 92, 40, 54], mud: [112, 72, 56, 36], gnome: [80, 112, 36, 74],
  hedge1: [78, 80, 32, 36], hedge2: [78, 80, 32, 36], hedge3: [78, 80, 32, 36],
  'gate-closed': [96, 100, 48, 88], 'gate-open': [96, 100, 48, 88], butterfly: [60, 60, 28, 28],
  'pip-idle': [200, 230, 100, 160], 'pip-eat': [200, 230, 100, 160], 'pip-scared': [200, 230, 100, 160],
  'pip-dizzy': [200, 230, 100, 160], 'pip-power': [200, 230, 100, 160],
};
const HEAD = 0.46;
const cx = (x) => OX + (x + 0.5) * SIZE;
const cy = (y) => OY + (y + 0.5) * SIZE;

function loadImage(src) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

export class Renderer {
  constructor(canvas, calm) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.calm = calm;           // reduced motion
    this.images = {};
    this.cache = {};
    this.bits = [];
    this.pops = [];
    this.shake = 0;
    this.time = 0;
    this.mood = { name: 'idle', t: 0 };
    this.soft = {};             // smoothed positions for things that hop between squares
    this.flip = 1;
    this.view = WIDE;
  }

  async load(onProgress) {
    const names = ['garden', ...Object.keys(SPRITES)];
    let done = 0;
    await Promise.all(names.map(async (n) => {
      this.images[n] = await loadImage(`assets/${n}.svg`);
      onProgress?.(++done / names.length);
    }));
  }

  /** Vector art is slow to redraw every frame, so each piece is painted once per screen size. */
  resize(view) {
    this.view = view;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(this.canvas.clientWidth * dpr);
    if (!w) return;
    const scale = w / view.w;
    this.canvas.width = w;
    this.canvas.height = Math.round(view.h * scale);
    if (scale === this.scale && this.cache.garden) return;
    this.scale = scale;
    const paint = (img, pw, ph) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(pw * scale));
      c.height = Math.max(1, Math.ceil(ph * scale));
      c.getContext('2d').drawImage(img, 0, 0, pw * scale, ph * scale);
      return c;
    };
    this.cache = { garden: paint(this.images.garden, 1280, 800) };
    for (const [n, [pw, ph]] of Object.entries(SPRITES)) {
      const k = n.startsWith('pip') ? 0.6 : 1;
      this.cache[n] = paint(this.images[n], pw * k, ph * k);
    }
  }

  sprite(name, x, y, { k = 1, r = 0, flip = 1, sy = 1, alpha = 1 } = {}) {
    const [w, h, ox, oy] = SPRITES[name];
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    if (r) ctx.rotate(r);
    ctx.scale(k * flip, k * sy);
    ctx.drawImage(this.cache[name], -ox, -oy, w, h);
    ctx.restore();
  }

  setMood(name, t) { this.mood = { name, t }; }

  burst(x, y, colors, n = 12, speed = 150) {
    for (let i = 0; i < (this.calm ? 4 : n); i++) {
      const a = Math.random() * 6.28;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.bits.push({ x: cx(x), y: cy(y), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: 0.5 + Math.random() * 0.35, r: 3 + Math.random() * 4, color: colors[i % colors.length] });
    }
  }

  pop(x, y, text) { this.pops.push({ x: cx(x), y: cy(y) - 30, text, t: 0 }); }

  reset() { this.bits = []; this.pops = []; this.soft = {}; this.shake = 0; this.mood = { name: 'idle', t: 0 }; }

  /** Eases towards the target; jumps if it is far away (a new item, not a hop). */
  ease(key, c, dt) {
    const s = this.soft[key];
    if (!s || Math.hypot(s.x - c.x, s.y - c.y) > 2.2) this.soft[key] = { x: c.x, y: c.y, born: this.time };
    else {
      const k = 1 - Math.exp(-dt * 14);
      s.x += (c.x - s.x) * k;
      s.y += (c.y - s.y) * k;
    }
    return this.soft[key];
  }

  draw(game, dt) {
    const { ctx, view } = this;
    if (!this.cache.garden) return;
    this.time += dt;
    const t = this.time;
    const bob = (s) => (this.calm ? 0 : Math.sin(t * 3 + s) * 3);
    this.shake = Math.max(0, this.shake - dt * 3);
    if (this.mood.t > 0 && (this.mood.t -= dt) <= 0) this.mood.name = 'idle';

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.translate(-view.x, -view.y);
    if (this.shake && !this.calm) ctx.translate(Math.sin(t * 70) * 9 * this.shake, Math.cos(t * 57) * 7 * this.shake);
    ctx.drawImage(this.cache.garden, 0, 0, 1280, 800);
    this.sprite(game.gateOpen ? 'gate-open' : 'gate-closed', cx(GATE_X), OY + 8);
    if (game.gateOpen) this.gateArrow(t);

    for (const m of game.mud) this.sprite('mud', cx(m.x), cy(m.y), { k: 0.6 });
    this.mowerLane(game, t);
    const peek = Math.floor(t / 3.2) % 3; // the mole looks out of one hole, then the other
    game.holes.forEach((h, i) => {
      const near = game.segs.some((s) => Math.abs(s.x - h.x) + Math.abs(s.y - h.y) < 3);
      this.sprite(peek === i && !near ? 'mole' : 'hole', cx(h.x), cy(h.y), { k: 0.84 });
    });

    ctx.save();
    ctx.translate(OX, OY);
    drawBody(ctx, game, SIZE, game.safeT > 0.9 && Math.floor(t * 16) % 2 === 0);
    ctx.restore();

    // Standing things, back to front.
    const things = game.hedges.map((h, i) => [h.y, () => this.sprite(`hedge${(i % 3) + 1}`, cx(h.x), cy(h.y))]);
    const food = (name, c, key, k) => {
      if (!c) { delete this.soft[key]; return; }
      const s = this.ease(key, c, dt);
      const grow = this.calm ? 1 : Math.min(1, (t - s.born) * 5);
      const fade = c.t !== undefined && c.t < 2.5 && Math.floor(t * 7) % 2 ? 0.35 : 1;
      things.push([s.y, () => this.sprite(name, cx(s.x), cy(s.y) + bob(s.x), { k: k * grow, alpha: fade })]);
    };
    food('apple', game.apple, 'apple', 0.95);
    food('berry', game.berry, 'berry', 0.95);
    food(game.item?.kind, game.item, 'item', 0.72);
    if (game.hive) {
      const s = this.ease('hive', game.hive, dt);
      things.push([s.y, () => this.sprite('hive', cx(s.x), cy(s.y))]);
    }
    if (game.gnome) {
      const s = this.ease('gnome', game.gnome, dt);
      const hop = Math.min(18, Math.hypot(s.x - game.gnome.x, s.y - game.gnome.y) * 40);
      things.push([s.y, () => this.sprite('gnome', cx(s.x), cy(s.y) - hop, { k: 0.9 })]);
    }
    things.push([game.headPos().y + 0.1, () => this.head(game)]);
    things.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());

    this.mower(game, t);
    if (game.hive) {
      for (const b of game.bees) {
        const p = game.beePos(b);
        this.sprite('bee', cx(p.x), cy(p.y) - 6 + bob(b.a * 4), { k: 0.86, flip: Math.sin(b.a) > 0 ? -1 : 1 });
      }
    }
    if (!this.calm) {
      const f = t * 0.25;
      this.sprite('butterfly', 640 + Math.sin(f) * 520, 420 + Math.sin(f * 2.3) * 230, { k: 0.72, r: Math.sin(f * 3) * 0.4, sy: 0.75 + 0.25 * Math.sin(t * 13), alpha: 0.95 });
    }
    this.effects(dt);
  }

  head(game) {
    const { ctx } = this;
    const h = game.headPos();
    if (game.dir[0]) this.flip = game.dir[0];
    const mood = game.state === 'dead' ? 'dizzy' : this.mood.name !== 'idle' ? this.mood.name : game.power ? 'power' : 'idle';
    const bump = mood === 'eat' ? 1 + Math.sin(Math.min(1, this.mood.t / 0.3) * Math.PI) * 0.14 : 1;
    ctx.fillStyle = 'rgba(11,32,48,.24)';
    ctx.beginPath();
    ctx.ellipse(cx(h.x) + 9, cy(h.y) + 18, 34, 22, 0, 0, 7);
    ctx.fill();
    if (game.has('magnet')) {
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 4;
      ctx.setLineDash([4, 14]);
      ctx.lineCap = 'round';
      ctx.lineDashOffset = this.calm ? 0 : this.time * 30;
      ctx.beginPath();
      ctx.arc(cx(h.x), cy(h.y), 62, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    this.sprite(`pip-${mood}`, cx(h.x), cy(h.y) - 6, {
      k: HEAD * bump, flip: this.flip, r: game.dir[1] * 0.1 * this.flip, alpha: game.has('ghost') ? 0.7 : 1,
    });
  }

  gateArrow(t) {
    const { ctx } = this;
    const y = OY + 34 - (this.calm ? 0 : Math.abs(Math.sin(t * 4)) * 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx(GATE_X) - 14, y + 14); ctx.lineTo(cx(GATE_X), y); ctx.lineTo(cx(GATE_X) + 14, y + 14);
    ctx.stroke();
  }

  mowerLane(game, t) {
    const m = game.mower;
    if (!m || m.phase === 'wait') return;
    const { ctx } = this;
    const y = cy(m.row);
    const hot = m.phase === 'warn' && !this.calm ? 0.16 + 0.12 * Math.sin(t * 9) : 0.24;
    ctx.fillStyle = `rgba(255,248,170,${hot})`;
    ctx.fillRect(OX, y - SIZE / 2, COLS * SIZE, SIZE);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    const slide = this.calm ? 0 : (t * 60) % SIZE;
    for (let i = 0; i < COLS; i++) {
      const x = m.dir > 0 ? OX + i * SIZE + slide : OX + COLS * SIZE - i * SIZE - slide;
      if (x < OX + 14 || x > OX + COLS * SIZE - 14) continue;
      ctx.moveTo(x - 5 * m.dir, y - 9); ctx.lineTo(x + 4 * m.dir, y); ctx.lineTo(x - 5 * m.dir, y + 9);
    }
    ctx.stroke();
  }

  mower(game, t) {
    const m = game.mower;
    if (!m || m.phase !== 'run') return;
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(OX, OY - 20, COLS * SIZE, ROWS * SIZE + 20);
    ctx.clip();
    this.sprite('mower', cx(m.x), cy(m.row) + (this.calm ? 0 : Math.sin(t * 40)), { flip: m.dir });
    ctx.restore();
    if (!this.calm && Math.random() < 0.5 && m.x > 0 && m.x < COLS - 1) this.burst(m.x - m.dir * 0.6, m.row, ['#93d868', '#5fae42'], 1, 90);
  }

  effects(dt) {
    const { ctx } = this;
    this.bits = this.bits.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 420 * dt;
      ctx.globalAlpha = 1 - b.t / b.life;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    }
    this.pops = this.pops.filter((p) => (p.t += dt) < 0.9);
    ctx.font = '900 34px Grandstander, "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, (0.9 - p.t) * 3);
      const y = p.y - p.t * (this.calm ? 0 : 46);
      ctx.lineWidth = 8; ctx.strokeStyle = '#2b2a86'; ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = '#ffffff'; ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }
}
