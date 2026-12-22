// Short synthesised sounds, so there are no audio files to load.
let ctx = null;
let muted = false;

export function unlock() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch { ctx = null; }
}
export const setMuted = (m) => { muted = m; };

function note(freq, at, len, { type = 'triangle', to = freq, vol = 0.14 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

const SOUNDS = {
  eat: () => { note(520, 0, 0.09, { to: 780 }); note(880, 0.06, 0.1); },
  power: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.06, 0.14)),
  gate: () => [659, 784, 988, 1319].forEach((f, i) => note(f, i * 0.1, 0.24)),
  clear: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.08, 0.3)),
  hole: () => note(260, 0, 0.22, { to: 620, type: 'sine' }),
  mud: () => note(170, 0, 0.25, { to: 90, type: 'sine', vol: 0.2 }),
  cut: () => note(700, 0, 0.13, { to: 240, type: 'square', vol: 0.05 }),
  sting: () => note(980, 0, 0.2, { to: 300, type: 'sawtooth', vol: 0.07 }),
  hive: () => note(150, 0, 0.35, { to: 230, type: 'sawtooth', vol: 0.07 }),
  mowerWarn: () => { note(330, 0, 0.12, { type: 'square', vol: 0.04 }); note(330, 0.2, 0.12, { type: 'square', vol: 0.04 }); },
  mower: () => note(80, 0, 1.4, { to: 110, type: 'sawtooth', vol: 0.05 }),
  crash: () => { note(300, 0, 0.4, { to: 70, type: 'square', vol: 0.08 }); note(180, 0.12, 0.5, { to: 50 }); },
};

export function play(name) {
  if (muted || !ctx || !SOUNDS[name]) return;
  SOUNDS[name]();
}
