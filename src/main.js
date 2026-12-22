import { Game } from './game.js';
import { Renderer } from './render.js';
import { steer } from './autopilot.js';
import { listen } from './input.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(`wiggle.${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`wiggle.${k}`, v); } catch { /* private window: play on without saving */ } },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const renderer = new Renderer($('board'), calm.matches);
calm.addEventListener('change', () => { renderer.calm = calm.matches; });

const POWER_NAMES = { magnet: 'Magnet', ghost: 'Ghost', clock: 'Slow time', scissors: 'Snip' };
let game = null;
let screen = 'start';           // start, help, play, pause, over
let back = 'start';             // where the help screen returns to
let best = Number(store.get('best')) || 0;
let muted = store.get('muted') === '1';
let arrows = store.get('arrows') === '1';
let size = null;                // squares that fit this window
let demo = null;                // Pip playing alone behind the start screen
const touch = matchMedia('(pointer: coarse)');
let last = 0;
let wait = 0;                   // short hold before a level starts or a result shows

function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== name;
  if (name !== 'play') document.querySelector(`[data-panel="${name}"] [data-focus]`)?.focus({ preventScroll: true });
}

function start() {
  audio.unlock();
  demo = null;
  game = new Game(size);
  window.wiggle = game;         // handy in the console
  renderer.reset();
  show('play');
  handleEvents();
  hud();
}

function home() {
  game = null;
  renderer.reset();
  text('startBest', best ? `Best score ${best}` : '');
  show('start');
}

/** One frame of the garden behind the start screen. */
function playDemo(dt) {
  if (!demo || demo.state !== 'play') { demo = new Game(size); demo.load(4); renderer.reset(); }
  if (!demo.queue.length) {
    const d = steer(demo);
    if (d) demo.push(d);
  }
  demo.update(dt);
  demo.drain();
  renderer.draw(demo, dt);
}

function pause() {
  if (screen === 'play' && game.state === 'play') show('pause');
  else if (screen === 'pause') show('play');
  else if (screen === 'help') show(back);
}

let toastTimer = 0;
function toast(text, ms = 2600) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}

let bannerTimer = 0;
function banner(title, line) {
  $('bannerTitle').textContent = title;
  $('bannerText').textContent = line;
  $('banner').classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2600);
}

/** Four levels make a day. */
const day = () => Math.ceil(game.level / 4);
const when = () => (day() > 1 ? `Day ${day()}, ${game.time.toLowerCase()}` : game.time);

const LEAF = ['#c3f07a', '#7ecb4b', '#fff6b0'];
const ON = {
  level: (e) => {
    wait = 1.1;
    const hint = touch.matches && e.level === 1 ? 'Swipe to steer. ' : '';
    banner(when(), hint + game.intro);
  },
  eat: (e) => {
    renderer.setMood('eat', 0.3);
    renderer.burst(game.head.x, game.head.y, e.kind === 'crop' ? ['#ff9abb', '#ffffff', '#6fce4e', '#ffd84d'] : ['#ffc933', '#fffbe0'], 14);
    renderer.pop(game.head.x, game.head.y, `+${e.points}`);
  },
  power: (e) => { renderer.burst(game.head.x, game.head.y, LEAF, 16, 200); toast(POWER_NAMES[e.kind], 1300); },
  gate: () => toast('The gate is open! Go through it.', 3200),
  hole: () => renderer.burst(game.head.x, game.head.y, ['#8a5a34', '#c98f58'], 10),
  mud: () => renderer.burst(game.head.x, game.head.y, ['#6d4527', '#8c5c36'], 10),
  scare: () => renderer.setMood('scared', 0.35),
  sting: () => { renderer.setMood('scared', 0.6); renderer.pop(game.head.x, game.head.y, 'Ouch!'); },
  cut: (e) => e.lost.forEach((s) => renderer.burst(s.x, s.y, ['#f4568d', '#ffc2d6', '#6cc643'], 6)),
  hive: () => toast('One more bee!', 1500),
  crash: () => { renderer.shake = 1; wait = 1.1; saveBest(); },
  clear: () => { wait = 0.9; renderer.burst(game.gateX, 0, LEAF, 30, 260); },
};

function handleEvents() {
  for (const e of game.drain()) {
    ON[e.type]?.(e);
    audio.play(e.type);
  }
}

let record = false;
function saveBest() {
  record = game.score > best;
  if (record) { best = game.score; store.set('best', best); }
}

function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }

function hud() {
  if (!game) return;
  text('score', game.score);
  text('best', best || game.score ? `Best ${Math.max(best, game.score)}` : '');
  text('day', `Day ${day()}`);
  text('time', game.time);
  $('hud').dataset.time = game.time;
  const left = game.goal - game.eaten;
  text('goal', game.gateOpen ? 'The gate is open' : `${left} more to open the gate`);
}

const reached = () => `Pip made it to ${game.time.toLowerCase()} on day ${day()}.`;

function gameOver() {
  text('finalScore', game.score);
  text('finalNote', record ? `Your best harvest yet! ${reached()}` : `Best ${best}. ${reached()}`);
  show('over');
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (game && screen === 'play') {
    if (wait > 0) wait -= dt;
    else if (game.state === 'dead') gameOver();
    else if (game.state === 'clear') { game.next(); renderer.reset(); }
    else game.update(dt);
    handleEvents();
    hud();
  }
  if (game) renderer.draw(game, screen === 'play' ? dt : 0);
  else playDemo(screen === 'start' && !calm.matches ? dt : 0);
  requestAnimationFrame(frame);
}

/** Works out how many squares fit the window and tells the game. */
function fit() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  document.body.classList.toggle('arrows', arrows && touch.matches);
  const pad = document.body.classList.contains('arrows') && h > w ? $('pad').offsetHeight + 12 : 0;
  size = renderer.setWindow(w, h, $('hud').offsetHeight, pad);
  game?.resize(size.cols, size.rows);
  demo = null;
}

function setMuted(m) {
  muted = m;
  audio.setMuted(m);
  store.set('muted', m ? '1' : '0');
  for (const b of document.querySelectorAll('[data-mute]')) {
    b.setAttribute('aria-pressed', String(!m));
    const label = b.querySelector('span');
    if (label) label.textContent = m ? 'Sound is off' : 'Sound is on';
  }
}

function setArrows(on) {
  arrows = on;
  store.set('arrows', on ? '1' : '0');
  for (const b of document.querySelectorAll('[data-arrows]')) {
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('span').textContent = on ? 'Arrow buttons are on' : 'Arrow buttons are off';
  }
  fit();
}

function wire() {
  const click = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', f));
  click('[data-play]', start);
  click('[data-resume]', pause);
  click('[data-pause]', pause);
  click('[data-home]', home);
  click('[data-help]', () => { back = screen; show('help'); });
  click('[data-back]', () => show(back));
  click('[data-mute]', () => { audio.unlock(); setMuted(!muted); });
  click('[data-arrows]', () => setArrows(!arrows));
  listen({
    area: $('game'), pad: $('pad'), pause, active: () => screen === 'play',
    turn: (d) => { game.push(d); if (wait > 0 && game.state === 'play') wait = 0; },
  });
  let resizing = 0;
  window.addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(fit, 80); });
  const away = () => { if (screen === 'play' && game.state === 'play') show('pause'); };
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  setMuted(muted);
}

async function boot() {
  wire();
  text('startBest', best ? `Best score ${best}` : '');
  try {
    await renderer.load((p) => { $('playLabel').textContent = `${Math.round(p * 100)}%`; });
    $('playLabel').textContent = 'Play';
    $('play').disabled = false;
    setArrows(arrows);
    $('play').focus({ preventScroll: true });
    requestAnimationFrame(frame);
    document.body.classList.add('ready');
  } catch (e) {
    console.error(e);
    $('playLabel').textContent = 'Play';
    $('startBest').textContent = 'The artwork did not load. Check your connection and reload the page.';
  }
}
boot();
