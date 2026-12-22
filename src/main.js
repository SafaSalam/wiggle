import { Game, POWER_SECONDS } from './game.js';
import { Renderer, WIDE, TIGHT } from './render.js';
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
  game = new Game();
  window.wiggle = game;         // handy in the console
  renderer.reset();
  show('play');
  fit();
  handleEvents();
  hud();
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

const LEAF = ['#c3f07a', '#7ecb4b', '#fff6b0'];
const ON = {
  level: (e) => { wait = 0.9; toast(`Level ${e.level}. ${game.intro}`, 3600); },
  eat: (e) => {
    renderer.setMood('eat', 0.3);
    renderer.burst(game.head.x, game.head.y, e.kind === 'apple' ? ['#ee3340', '#ff8a80', '#6fce4e'] : ['#ff4668', '#ffe08a'], 12);
    renderer.pop(game.head.x, game.head.y, `+${e.points}`);
  },
  power: (e) => { renderer.burst(game.head.x, game.head.y, LEAF, 16, 200); toast(POWER_NAMES[e.kind], 1300); },
  gate: () => toast('The gate is open! Go through it.', 3200),
  hole: () => renderer.burst(game.head.x, game.head.y, ['#8a5a34', '#c98f58'], 10),
  mud: () => renderer.burst(game.head.x, game.head.y, ['#6d4527', '#8c5c36'], 10),
  scare: () => renderer.setMood('scared', 0.35),
  sting: () => { renderer.setMood('scared', 0.6); renderer.pop(game.head.x, game.head.y, 'Ouch!'); },
  cut: (e) => e.lost.forEach((s) => renderer.burst(s.x, s.y, ['#6a6cf5', '#98a2ff', '#c3f07a'], 6)),
  hive: () => toast('One more bee!', 1500),
  crash: () => { renderer.shake = 1; wait = 1.1; saveBest(); },
  clear: () => { wait = 0.9; renderer.burst(16, 0, LEAF, 30, 260); },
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
  text('best', `Best ${Math.max(best, game.score)}`);
  const left = Math.max(0, game.goal - game.eaten);
  text('goal', game.gateOpen ? 'The gate is open!' : `${left} more ${left === 1 ? 'opens' : 'open'} the gate`);
  $('bar').style.width = `${Math.min(100, (game.eaten / game.goal) * 100)}%`;
  const p = game.power;
  $('power').hidden = !p;
  if (p) {
    text('powerText', `${POWER_NAMES[p.kind]} ${Math.ceil(p.t)} s`);
    if (!$('powerIcon').src.endsWith(`${p.kind}.svg`)) $('powerIcon').src = `assets/${p.kind}.svg`;
    $('power').style.setProperty('--left', p.t / POWER_SECONDS[p.kind]);
  }
}

function gameOver() {
  text('finalScore', game.score);
  text('finalNote', record ? 'A new best!' : `Best ${best}. You reached level ${game.level}.`);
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
  if (game && screen !== 'start') renderer.draw(game, screen === 'play' ? dt : 0);
  requestAnimationFrame(frame);
}

/** Wide windows show the whole garden with the score on top; small ones crop to the board. */
function fit() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const tight = w < 820 || h < 480;
  document.body.classList.toggle('tight', tight);
  const view = tight ? TIGHT : WIDE;
  const spare = tight ? $('hud').offsetHeight + 12 : 0;
  const width = Math.min(w, ((h - spare) * view.w) / view.h);
  $('stage').style.width = `${Math.floor(width)}px`;
  $('board').style.aspectRatio = `${view.w} / ${view.h}`;
  renderer.resize(view);
}

function setMuted(m) {
  muted = m;
  audio.setMuted(m);
  store.set('muted', m ? '1' : '0');
  for (const b of document.querySelectorAll('[data-mute]')) b.textContent = m ? 'Turn sound on' : 'Turn sound off';
}

function wire() {
  const click = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', f));
  click('[data-play]', start);
  click('[data-resume]', pause);
  click('[data-pause]', pause);
  click('[data-home]', () => { game = null; show('start'); });
  click('[data-help]', () => { back = screen; show('help'); });
  click('[data-back]', () => show(back));
  click('[data-mute]', () => { audio.unlock(); setMuted(!muted); });
  listen({
    area: $('game'), pad: $('pad'), pause, active: () => screen === 'play',
    turn: (d) => { game.push(d); if (wait > 0 && game.state === 'play') wait = 0; },
  });
  window.addEventListener('resize', fit);
  const away = () => { if (screen === 'play' && game.state === 'play') show('pause'); };
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  setMuted(muted);
}

async function boot() {
  wire();
  if (best) { text('startBest', `Best score ${best}`); }
  try {
    await renderer.load((p) => { $('playLabel').textContent = `${Math.round(p * 100)}%`; });
    $('playLabel').textContent = 'Play';
    $('play').disabled = false;
    fit();
    requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    $('playLabel').textContent = 'Play';
    $('startBest').textContent = 'The artwork did not load. Check your connection and reload the page.';
  }
}
boot();
