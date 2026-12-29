// A flat plaza at exactly 115 m used to fill with contour ink and repeated labels.
import assert from 'node:assert/strict';
import { begin, end, page, errs } from './two.mjs';
import { contourLevel } from '../src/mapFit.js';

assert.equal(contourLevel(115 - 1e-12, 115 + 1e-12, 5), null);
assert.equal(contourLevel(114.99, 115.01, 5), 115);
assert.equal(contourLevel(1, -1, 5), 0);

try {
  await begin();
  const p = await page('MAP', { q: 'low', size: [1440, 720] });
  await p.evaluate(() => { app.ui.clear(); app.ui.open('home'); });
  await p.locator('.menu button').filter({ hasText: 'Famous spots' }).click();
  await p.getByRole('button', { name: 'El Toro 20-Stair by day' }).click();
  await p.waitForFunction(() => g.spec.base.loc === 'park-el-toro-day' && !app.loading && g.mode === 'ride');
  await p.keyboard.press('KeyM');
  await p.waitForFunction(() => g.mode === 'map' && !app.map.seq);
  for (const d of [600, 300, 150]) {
    const result = await p.evaluate(async distance => {
      const m = app.map;
      m.x = 0; m.z = 42; m.sm = m.d = distance;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      // Read the map below the UI. The left margin is level at all three scales.
      const t = m.ink.t, pixels = new Uint8Array(32 * 64 * 4);
      g.e.r.readRenderTargetPixels(t, Math.floor(t.width * .1), Math.floor(t.height * .45), 32, 64, pixels);
      const red = pixels.filter((_, i) => i % 4 === 0);
      return { min: Math.min(...red), max: Math.max(...red), labels: m.lv.children.length, interval: m.I };
    }, d);
    assert.equal(result.interval, 1);
    assert.ok(result.min > 0 && result.max < 50, 'Unexpected contour ink on flat ground at ' + d + ' m');
    assert.ok(result.labels <= 1, 'Repeated terrace labels at ' + d + ' m');
  }
  assert.equal(errs, 0);
  console.log('Flat ground stays clear at all three zoom levels.');
} finally { await end(); }
