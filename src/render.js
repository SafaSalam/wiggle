// Draws the game over the garden. Lengths are in artwork units: one square is SIZE wide.
import { POWER_SECONDS } from './game.js';
import { drawBody } from './snake.js';
import { SIZE, TIMES, boardFor, place, paintGarden } from './scenery.js';

// name: [width, height, x of centre, y of centre]
const SPRITES = {
  carrot: [68, 68, 34, 36], blueberry: [68, 68, 34, 36], plum: [68, 68, 34, 36], corn: [68, 68, 34, 36],
  berry: [68, 68, 34, 36],
  magnet: [88, 88, 42, 42], ghost: [88, 88, 42, 42], clock: [88, 88, 42, 42], scissors: [88, 88, 42, 42],
  mower: [152, 100, 78, 48], bee: [72, 76, 36, 40], hive: [92, 92, 44, 44],
  hole: [80, 72, 40, 36], mole: [80, 92, 40, 54], mud: [112, 72, 56, 36], gnome: [80, 112, 36, 74],
  hedge1: [78, 80, 32, 36], hedge2: [78, 80, 32, 36], hedge3: [78, 80, 32, 36],
  'gate-closed': [96, 100, 48, 88], 'gate-open': [96, 100, 48, 88], butterfly: [60, 60, 28, 28],
  tree1: [180, 172, 84, 80], tree2: [180, 172, 84, 80], tree3: [180, 172, 84, 80],
  blossom1: [188, 180, 88, 84], blossom2: [188, 180, 88, 84],
  'rose-pink': [62, 64, 29, 30], 'rose-white': [62, 64, 29, 30],
  'tulip-red': [56, 70, 28, 64], 'tulip-yellow': [56, 70, 28, 64], 'tulip-pink': [56, 70, 28, 64],
  lavender: [56, 70, 28, 64], daisy: [56, 54, 28, 48], 'daisy-pink': [56, 54, 28, 48],
  stone1: [56, 42, 26, 18], stone2: [56, 42, 26, 18],
  'pip-idle': [200, 230, 100, 160], 'pip-eat': [200, 230, 100, 160], 'pip-scared': [200, 230, 100, 160],
  'pip-dizzy': [200, 230, 100, 160], 'pip-power': [200, 230, 100, 160],
};
const HEAD = 0.41;
const BRIGHT = /^(pip|carrot|blueberry|plum|corn|berry|magnet|ghost|clock|scissors|bee|butterfly)/;
const BLOOMS = [['#ff7fb4', '#ffe27a'], ['#ffd84d', '#e0702a'], ['#ffffff', '#ffc02e'], ['#b79bff', '#ffe27a']];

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
    this.place = null;
  }

  async load(onProgress) {
    const names = Object.keys(SPRITES);
    let done = 0;
    await Promise.all(names.map(async (n) => {
      this.images[n] = await loadImage(`assets/${n}.svg`);
      onProgress?.(++done / names.length);
    }));
  }

  cx(x) { return this.place.x + (x + 0.5) * SIZE; }
  cy(y) { return this.place.y + (y + 0.5) * SIZE; }

  /** Tell the renderer how big the window is and how much to keep clear for the controls. */
  setWindow(w, h, top, bottom) {
    Object.assign(this, { w, h, top, bottom });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.garden = null;
    return boardFor(w, h, top, bottom);
  }

  /** Vector art is slow to redraw every frame, so each piece is painted once per size. */
  fit(game) {
    if (this.garden && this.cols === game.cols && this.rows === game.rows && this.day === game.time) return;
    this.day = game.time;
    this.look = TIMES[game.time];
    this.cols = game.cols;
    this.rows = game.rows;
    this.place = place(game.cols, game.rows, this.w, this.h, this.top, this.bottom);
    this.scale = this.place.scale * this.dpr;
    for (const [n, [pw, ph]] of Object.entries(SPRITES)) {
      const c = document.createElement('canvas');
      const k = (n.startsWith('pip') ? 0.6 : 1) * this.scale;
      c.width = Math.max(1, Math.ceil(pw * k));
      c.height = Math.max(1, Math.ceil(ph * k));
      const g = c.getContext('2d');
      g.drawImage(this.images[n], 0, 0, pw * k, ph * k);
      if (this.look.dim && !BRIGHT.test(n)) { // obstacles pick up the colour of the light
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = this.look.dim;
        g.fillRect(0, 0, c.width, c.height);
      }
      this.cache[n] = c;
    }
    this.garden = document.createElement('canvas');
    this.garden.width = this.canvas.width;
    this.garden.height = this.canvas.height;
    const g = this.garden.getContext('2d');
    g.scale(this.scale, this.scale);
    paintGarden(g, this.place, game.cols, game.rows, game.gateX, (ctx, n, x, y, k) => {
      const [w, h, ox, oy] = SPRITES[n];
      ctx.drawImage(this.cache[n], x - ox * k, y - oy * k, w * k, h * k);
    }, game.time);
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
      this.bits.push({ x: this.cx(x), y: this.cy(y), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: 0.5 + Math.random() * 0.35, r: 3 + Math.random() * 4, color: colors[i % colors.length] });
    }
  }

  pop(x, y, text) { this.pops.push({ x: this.cx(x), y: this.cy(y) - 66, text, t: 0 }); }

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
    const { ctx } = this;
    this.fit(game);
    this.time += dt;
    const t = this.time;
    const bob = (s) => (this.calm ? 0 : Math.sin(t * 3 + s) * 3);
    this.shake = Math.max(0, this.shake - dt * 3);
    if (this.mood.t > 0 && (this.mood.t -= dt) <= 0) this.mood.name = 'idle';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.garden, 0, 0);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (this.shake && !this.calm) ctx.translate(Math.sin(t * 70) * 9 * this.shake, Math.cos(t * 57) * 7 * this.shake);
    this.sprite(game.gateOpen ? 'gate-open' : 'gate-closed', this.cx(game.gateX), this.place.y + 8);
    this.vine(game, dt);
    if (this.look.lamps) this.glow(game, t);
    if (game.gateOpen) this.gateArrow(game, t);

    for (const m of game.mud) this.sprite('mud', this.cx(m.x), this.cy(m.y), { k: 0.6 });
    this.mowerLane(game, t);
    const peek = Math.floor(t / 3.2) % 3; // the mole looks out of one hole, then the other
    game.holes.forEach((h, i) => {
      const near = game.segs.some((s) => Math.abs(s.x - h.x) + Math.abs(s.y - h.y) < 3);
      this.sprite(peek === i && !near ? 'mole' : 'hole', this.cx(h.x), this.cy(h.y), { k: 0.84 });
    });

    ctx.save();
    ctx.translate(this.place.x, this.place.y);
    drawBody(ctx, game, SIZE, game.safeT > 0.9 && Math.floor(t * 16) % 2 === 0, this.calm ? 0 : t);
    ctx.restore();

    // Standing things, back to front.
    const things = game.hedges.map((h, i) => [h.y, () => this.sprite(`hedge${(i % 3) + 1}`, this.cx(h.x), this.cy(h.y))]);
    const food = (name, c, key, k) => {
      if (!c) { delete this.soft[key]; return; }
      const s = this.ease(key, c, dt);
      const grow = this.calm ? 1 : Math.min(1, (t - s.born) * 5);
      const fade = c.t !== undefined && c.t < 2.5 && Math.floor(t * 7) % 2 ? 0.35 : 1;
      const [x, y] = [this.cx(s.x), this.cy(s.y)];
      const halo = ctx.createRadialGradient(x, y, 6, x, y, 44); // keeps food easy to spot in any light
      halo.addColorStop(0, 'rgba(255,253,230,.75)');
      halo.addColorStop(1, 'rgba(255,253,230,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - 44, y - 44, 88, 88);
      things.push([s.y, () => this.sprite(name, x, y + bob(s.x), { k: k * grow, alpha: fade })]);
    };
    food(game.crop?.look ?? 'carrot', game.crop, 'crop', 1);
    food('berry', game.berry, 'berry', 1);
    food(game.item?.kind, game.item, 'item', 0.72);
    if (game.hive) {
      const s = this.ease('hive', game.hive, dt);
      things.push([s.y, () => this.sprite('hive', this.cx(s.x), this.cy(s.y))]);
    }
    if (game.gnome) {
      const s = this.ease('gnome', game.gnome, dt);
      const hop = Math.min(18, Math.hypot(s.x - game.gnome.x, s.y - game.gnome.y) * 40);
      things.push([s.y, () => this.sprite('gnome', this.cx(s.x), this.cy(s.y) - hop, { k: 0.9 })]);
    }
    things.push([game.headPos().y + 0.1, () => this.head(game)]);
    things.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());

    this.mower(game, t);
    if (game.hive) {
      for (const b of game.bees) {
        const p = game.beePos(b);
        this.sprite('bee', this.cx(p.x), this.cy(p.y) - 6 + bob(b.a * 4), { k: 0.86, flip: Math.sin(b.a) > 0 ? -1 : 1 });
      }
    }
    if (!this.calm) {
      const f = t * 0.25;
      const { x, y, w, h } = this.place;
      this.sprite('butterfly', x + w * (0.5 + Math.sin(f) * 0.47), y + h * (0.5 + Math.sin(f * 2.3) * 0.38), { k: 0.72, r: Math.sin(f * 3) * 0.4, sy: 0.75 + 0.25 * Math.sin(t * 13), alpha: 0.95 });
    }
    if (this.look.lamps) this.fireflies(t);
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
    ctx.ellipse(this.cx(h.x) + 9, this.cy(h.y) + 15, 29, 18, 0, 0, 7);
    ctx.fill();
    if (game.power) {
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      const left = game.power.t / POWER_SECONDS[game.power.kind];
      for (const [color, part] of [['rgba(18,60,40,.35)', 1], ['#fff3a8', left]]) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(this.cx(h.x), this.cy(h.y), 46, -Math.PI / 2, -Math.PI / 2 + part * Math.PI * 2);
        ctx.stroke();
      }
    }
    if (game.has('magnet')) {
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 4;
      ctx.setLineDash([4, 14]);
      ctx.lineCap = 'round';
      ctx.lineDashOffset = this.calm ? 0 : this.time * 30;
      ctx.beginPath();
      ctx.arc(this.cx(h.x), this.cy(h.y), 62, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    this.sprite(`pip-${mood}`, this.cx(h.x), this.cy(h.y) - 6, {
      k: HEAD * bump, flip: this.flip, r: game.dir[1] * 0.1 * this.flip, alpha: game.has('ghost') ? 0.7 : 1,
    });
  }

  /** The vine on the fence is the progress bar: one bud opens for each bite. */
  vine(game, dt) {
    const { ctx } = this;
    const x0 = this.place.x - 10;
    const x1 = this.cx(game.gateX) - 62;
    const y = (x) => this.place.y - 30 + Math.sin((x - x0) / 46) * 8;
    if (this.vineFor !== game.level || this.grown > game.eaten) { this.vineFor = game.level; this.grown = game.eaten; }
    this.grown = this.calm ? game.eaten : Math.min(game.eaten, this.grown + dt * 2.5);
    const at = (n) => x0 + ((x1 - x0) * n) / game.goal;
    const line = (to, color, w) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y(x0));
      for (let x = x0; x <= to; x += 8) ctx.lineTo(x, y(x));
      ctx.stroke();
    };
    ctx.lineCap = ctx.lineJoin = 'round';
    line(x1, '#5e7f52', 5);
    const done = at(Math.min(game.goal, this.grown));
    if (this.grown > 0) { line(done, '#1f6b34', 10); line(done, '#5cc04a', 6); }
    ctx.beginPath();
    for (let x = x0 + 24, i = 0; x < done - 6; x += 24, i++) { ctx.moveTo(x, y(x)); ctx.ellipse(x + 5, y(x) + (i % 2 ? 9 : -9), 9, 5, i % 2 ? 0.7 : -0.7, 0, 7); }
    ctx.fillStyle = '#5cc04a';
    ctx.fill();
    for (let n = 1; n <= game.goal; n++) {
      const x = at(n) - 4;
      const open = Math.max(0, Math.min(1, (this.grown - n + 0.35) / 0.35));
      const r = 21 * (open < 1 ? open : 1);
      ctx.fillStyle = '#2f7a35';
      ctx.beginPath(); ctx.ellipse(x, y(x), 8, 11, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff9cc8';
      ctx.beginPath(); ctx.ellipse(x, y(x) - 7, 5, 6, 0, 0, 7); ctx.fill();
      if (!r) continue;
      if (this.look.lamps) this.light(x, y(x), 80, 0.5);
      const [petal, middle] = BLOOMS[n % BLOOMS.length];
      for (const [color, grow, dy] of [['rgba(14,48,34,.35)', 1.05, 4], [petal, 1, 0]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) { ctx.moveTo(x, y(x) + dy); ctx.arc(x + Math.cos(k * 1.047) * r * 0.62, y(x) + dy + Math.sin(k * 1.047) * r * 0.62, r * 0.46 * grow, 0, 7); }
        ctx.fill();
      }
      ctx.fillStyle = middle;
      ctx.beginPath(); ctx.arc(x, y(x), r * 0.36, 0, 7); ctx.fill();
    }
  }

  light(x, y, r, strength) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,214,120,${strength})`);
    g.addColorStop(0.5, `rgba(255,190,100,${strength * 0.35})`);
    g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  /** Night: Pip, the food and a row of lanterns light the lawn. */
  glow(game, t) {
    const h = game.headPos();
    const flicker = this.calm ? 0 : Math.sin(t * 5) * 0.02;
    this.light(this.cx(h.x), this.cy(h.y), 300, 0.46 + flicker);
    for (const c of [game.crop, game.berry, game.item]) if (c) this.light(this.cx(c.x), this.cy(c.y), 130, 0.4);
    if (game.hive) this.light(this.cx(game.hive.x), this.cy(game.hive.y), 130, 0.22);
    const { ctx, place: p } = this;
    for (const x of [p.x - 20, p.x + p.w + 20]) {
      for (let y = p.y + 90; y < p.y + p.h; y += 260) {
        this.light(x, y, 190, 0.5 + flicker);
        ctx.fillStyle = '#3a2a44';
        ctx.beginPath(); ctx.roundRect(x - 13, y - 19, 26, 38, 8); ctx.fill();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath(); ctx.roundRect(x - 8, y - 11, 16, 24, 6); ctx.fill();
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath(); ctx.ellipse(x, y + 3, 4, 7, 0, 0, 7); ctx.fill();
      }
    }
  }

  fireflies(t) {
    const { place: p } = this;
    for (let i = 0; i < 14; i++) {
      const s = this.calm ? i * 9 : t * 0.16 + i * 9;
      const x = p.x + p.w * (0.5 + 0.48 * Math.sin(s * (1 + (i % 3) * 0.2) + i));
      const y = p.y + p.h * (0.5 + 0.46 * Math.sin(s * 1.3 + i * 2.1));
      const on = 0.5 + 0.5 * Math.sin((this.calm ? 0 : t) * 2 + i * 1.7);
      this.light(x, y, 26, 0.25 + on * 0.6);
    }
  }

  gateArrow(game, t) {
    const { ctx } = this;
    const y = this.place.y + 34 - (this.calm ? 0 : Math.abs(Math.sin(t * 4)) * 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(this.cx(game.gateX) - 14, y + 14); ctx.lineTo(this.cx(game.gateX), y); ctx.lineTo(this.cx(game.gateX) + 14, y + 14);
    ctx.stroke();
  }

  mowerLane(game, t) {
    const m = game.mower;
    if (!m || m.phase === 'wait') return;
    const { ctx } = this;
    const y = this.cy(m.row);
    const hot = m.phase === 'warn' && !this.calm ? 0.16 + 0.12 * Math.sin(t * 9) : 0.24;
    ctx.fillStyle = `rgba(255,248,170,${hot})`;
    ctx.fillRect(this.place.x, y - SIZE / 2, game.cols * SIZE, SIZE);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    const slide = this.calm ? 0 : (t * 60) % SIZE;
    for (let i = 0; i < game.cols; i++) {
      const x = m.dir > 0 ? this.place.x + i * SIZE + slide : this.place.x + game.cols * SIZE - i * SIZE - slide;
      if (x < this.place.x + 14 || x > this.place.x + game.cols * SIZE - 14) continue;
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
    ctx.rect(this.place.x, this.place.y - 20, game.cols * SIZE, game.rows * SIZE + 20);
    ctx.clip();
    this.sprite('mower', this.cx(m.x), this.cy(m.row) + (this.calm ? 0 : Math.sin(t * 40)), { flip: m.dir });
    ctx.restore();
    if (!this.calm && Math.random() < 0.5 && m.x > 0 && m.x < game.cols - 1) this.burst(m.x - m.dir * 0.6, m.row, ['#93d868', '#5fae42'], 1, 90);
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
    ctx.font = '900 40px Grandstander, "Trebuchet MS", sans-serif';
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
