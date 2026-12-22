// Plays the game in a real browser and saves pictures. Usage: node tools/shots.mjs <folder>
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const root = new URL('..', import.meta.url);
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const path = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
  try {
    const body = await readFile(new URL(path, root));
    res.writeHead(200, { 'content-type': TYPE[path.split('.').at(-1)] ?? 'text/plain' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const errors = [];

async function run(name, viewport, level, touch = false) {
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(url);
  await page.waitForSelector('#play:not([disabled])', { timeout: 6000 });
  if (level === 1) { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${name}-start.png` }); }
  await page.click('#play');
  if (level === 1) { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}-intro.png` }); }
  await page.evaluate(async (lv) => {
    const { steer } = await import('/src/autopilot.js');
    if (lv > 1) window.wiggle.load(lv);
    window.bot = setInterval(() => {
      const g = window.wiggle;
      const d = g.state === 'play' && !g.queue.length && steer(g);
      if (d) g.push(d);
    }, 8);
  }, level);
  const enough = level === 1 ? 6000 : 9000;
  await page.waitForTimeout(enough);
  await page.screenshot({ path: `${out}/${name}-play.png` });
  const fps = await page.evaluate(() => new Promise((ok) => {
    let n = 0; const t = performance.now();
    const f = () => (performance.now() - t < 1000 ? (n++, requestAnimationFrame(f)) : ok(n));
    f();
  }));
  const st = await page.evaluate(() => ({ screen: document.body.dataset.screen, score: window.wiggle.score, level: window.wiggle.level, len: window.wiggle.segs.length }));
  console.log(name, JSON.stringify(st), `${fps} fps`);
  if (level === 1) {
    if (st.screen === 'over') await page.click('.over:not([hidden]) [data-play]'); // the bot lost early
    await page.evaluate(() => clearInterval(window.bot));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/${name}-pause.png` });
    await page.click('.over:not([hidden]) [data-help]');
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${out}/${name}-help.png` });
    await page.keyboard.press('Escape');
    await page.evaluate(() => { if (document.body.dataset.screen === 'pause') document.querySelector('[data-resume]').click(); });
    await page.waitForFunction(() => document.body.dataset.screen === 'over', null, { timeout: 15000 }).catch(() => errors.push(`${name}: never crashed`));
    await page.screenshot({ path: `${out}/${name}-over.png` });
  }
  await page.close();
}
await Promise.all([
  run('laptop', { width: 1280, height: 680 }, 1), run('phone', { width: 390, height: 780 }, 1, true),
  run('desktop', { width: 1920, height: 960 }, 4), run('tablet', { width: 820, height: 1100 }, 3, true),
  run('landscape', { width: 800, height: 360 }, 2, true), run('panel', { width: 1000, height: 640 }, 2),
]);
await browser.close();
server.close();
console.log(errors.length ? errors : 'no errors');
