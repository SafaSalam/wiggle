// Keyboard, swipe and on-screen arrows all end up as one call: turn([dx, dy]).
const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};
const SWIPE = 22; // px

export function listen({ area, pad, turn, pause, active }) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP' || (e.code === 'Space' && active())) {
      e.preventDefault();
      if (!e.repeat) pause();
    } else if (KEYS[e.code] && active()) {
      e.preventDefault();
      if (!e.repeat) turn(KEYS[e.code]);
    }
  });

  let from = null;
  area.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    from = { x: e.clientX, y: e.clientY };
  });
  area.addEventListener('pointermove', (e) => {
    if (!from || !active()) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
    from = { x: e.clientX, y: e.clientY }; // one drag can steer several turns
  });
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => { from = null; });

  for (const b of pad.querySelectorAll('button')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); turn(KEYS[b.dataset.key]); });
    b.addEventListener('click', (e) => { if (e.detail === 0) turn(KEYS[b.dataset.key]); }); // keyboard and screen readers
  }
}
