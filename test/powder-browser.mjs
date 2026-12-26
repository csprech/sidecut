// Real game, real terrain, same input twice. Run manually with node test/powder-browser.mjs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright-core';

const port = 5992 + 1000 * (process.env.LANE || 0);
const server = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } });
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Server exited'); })]);
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { navigator.getGamepads = () => []; });
  await page.goto(`http://127.0.0.1:${port}/?test=1&q=high&loc=niseko`);
  await page.waitForFunction(() => window.ok, null, { timeout: 120000 });
  const results = await page.evaluate(() => {
    const { g, I } = window;
    g.mode = 'ride';
    const start = { x: g.T.pathX[2024], z: 1000, h: 0, v: 12 };
    const ride = () => {
      g.drop(start);
      let frames = 0, pack = 0, spray = 0;
      for (let i = 0; i < 90; i++) {
        g.frame(1 / 60, I);
        const q = g.rider.powder;
        if (q) { frames++; pack += q.pack; spray += q.flow; }
      }
      return { frames, pack: pack / frames, spray: spray / frames, speed: g.rider.speed, mode: g.rider.mode };
    };
    const fresh = ride(), repeat = ride();
    window.app.scout.tr = { id: 'test' };
    g.frame(1 / 60, I);
    const tour = !!g.rider.powderBed;
    window.app.scout.tr = null;
    g.others = { frame() {} };
    g.frame(1 / 60, I);
    const online = !!g.rider.powderBed;
    g.others = null;
    return { fresh, repeat, tour, online, tiles: g.powderBed?.tiles.size };
  });
  console.log(results);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  assert.deepEqual(errors, []);
  assert.ok(results.tiles > 0 && results.fresh.frames > 60 && results.repeat.frames > 60);
  assert.ok(results.fresh.pack < .01 && results.repeat.pack > .2);
  assert.ok(results.repeat.spray < results.fresh.spray && results.repeat.speed > results.fresh.speed);
  assert.equal(results.tour, false);
  assert.equal(results.online, false);
  const named = await page.evaluate(async () => {
    const { locSpec } = await import('/src/world.js');
    const { g, app, I } = window;
    const before = g.powderBed;
    await app.load(locSpec('baldface'));
    const clean = before !== g.powderBed && g.powderBed.tiles.size === 0;
    g.mode = 'ride';
    g.drop({ x: -181, z: 930, h: 0, v: 10 });
    for (let i = 0; i < 12; i++) g.frame(1 / 60, I);
    return { id: g.spec.base.loc, named: !!g.run, clean, track: g.powderBed.tiles.size > 0 };
  });
  console.log(named);
  assert.deepEqual(named, { id: 'baldface', named: true, clean: true, track: true });
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
