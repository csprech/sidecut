// Use the multiplayer server's versioned paths, including on repeat map changes.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { begin, end, page, errs } from './two.mjs';
import { LOCATIONS, TEMPLATES } from '../src/world.js';
import { parkKeys } from '../src/parks.js';

try {
  await begin({ rate: 100 }); // all files of all mountains at once: more than a visitor ever asks for, or gets
  const p = await page('ASSETS', { q: 'high', size: [1024, 576] });
  const files = readdirSync('assets', { recursive: true, withFileTypes: true })
    .filter(f => f.isFile()).map(f => (f.parentPath + '/' + f.name).replaceAll('\\','/'));
  await p.evaluate(async paths => {
    for (const path of paths) {
      const response = await fetch(path);
      if (!response.ok) throw Error(path + ' HTTP ' + response.status);
      const data = await response.blob();
      if (!data.size) throw Error('Empty asset ' + path);
      try {
        if (path.endsWith('.json')) JSON.parse(await data.text());
        else if (path.endsWith('.woff2')) await new FontFace('Check', await data.arrayBuffer()).load();
        else if (data.type.startsWith('image/')) (await createImageBitmap(data)).close();
      } catch (e) { throw Error(path + ' ' + e); }
    }
  }, files);
  console.log(files.length, 'assets loaded');
  for (const id of [...parkKeys.keys(), ...TEMPLATES.keys(), ...Object.keys(LOCATIONS)]) {
    const loaded = await p.evaluate(async id => {
      const { locSpec, TEMPLATES } = await import('./src/world.js');
      const spec = typeof id === 'number'
        ? { ...TEMPLATES[id].spec(), custom: true, name: TEMPLATES[id].name }
        : locSpec(id);
      await app.go(spec);
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      const gl = g.e.r.getContext();
      return g.spec === spec && g.ready && Number.isFinite(g.rider.p.y) &&
        !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
    }, id);
    assert(loaded, 'Could not render ' + id);
    if (process.env.CAPTURE) {
      await p.waitForFunction(() => getComputedStyle(document.getElementById('load')).opacity === '0');
      await p.screenshot({ path: 'shots/asset-' + id + '.png' });
    }
    console.log(typeof id === 'number' ? TEMPLATES[id].name : id, 'passed');
  }
  assert.equal(errs, 0);
} finally { await end(); }
