// Real production CSP, local storage, downloads and WebGL. Requires server dependencies and Chrome.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { start } from '../server/server.mjs';

const server = process.env.URL ? null : await start({ host: '127.0.0.1', port: 0, quiet: true });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
  p.on('pageerror', e => { console.error(e); errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error') { console.error(m.text().slice(0, 600)); errors.push(m.text()); } });
  p.on('request', q => { if (q.method() !== 'GET') errors.push(q.method() + ' ' + q.url()); });
  p.setDefaultTimeout(15000);
  const shot = async name => {
    if (process.env.OUT) {
      await p.waitForTimeout(1000);
      await p.screenshot({ path: process.env.OUT + '/' + name + '.jpg', quality: 95 });
    }
  };
  const press = name => p.getByRole('button', { name, exact: true }).click();
  const ready = () => p.waitForFunction(() => window.ok, null, { timeout: 90000 });
  await p.goto((process.env.URL || 'http://127.0.0.1:' + server.port + '/') + '?test=ui&q=high');
  await ready();
  await p.locator('.menu button').filter({ hasText: 'Rider and board' }).click();
  const look = await p.evaluate(() => app.room.look());
  for (const view of ['Goggles','Boots','Bindings']) {
    await press(view);
    await p.waitForFunction(view => g.inspectGear === view, view);
    await shot(view);
  }
  await p.locator('.studioLink').click();
  await p.waitForFunction(() => document.querySelector('.bsName input')?.value === 'Last light');
  await shot('Studio');
  await press('Show bindings');
  assert.equal(await p.locator('.bsPrint canvas').count(), 3);
  await shot('Guide');
  await press('Hide bindings');
  const upload = p.locator('input[type=file]').first(), pack = p.locator('input[type=file]').last();
  await upload.setInputFiles({ name: 'invalid.jpg', mimeType:'image/jpeg', buffer:Buffer.from('<svg/>') });
  await p.waitForFunction(() => document.querySelector('.bsStatus').textContent.includes('PNG'));
  await upload.setInputFiles('assets/img/niseko.webp');
  await p.waitForFunction(() => document.querySelector('.bsName input').value === 'niseko');
  await press('Rotate 90°'); await press('Fit'); await press('Fill');
  const box = await p.locator('.bsPrint canvas').first().boundingBox();
  await p.mouse.move(box.x + box.width/2, box.y + box.height/2);
  await p.mouse.down(); await p.mouse.move(box.x + box.width/2 + 12, box.y + box.height/2); await p.mouse.up();
  await p.locator('.bsName input').fill('My summit');
  await press('Edit base'); await press('Clear image');
  await p.locator('input[type=color]').fill('#12cd78');
  await press('Save and equip');
  await p.waitForFunction(() => g.mesh.design?.name === 'My summit');
  const id = await p.evaluate(() => g.mesh.design.id);
  assert.deepEqual(await p.evaluate(() => app.room.look()), look);
  const check = () => p.evaluate(() => {
    const t = g.mesh.bu.uArt.value;
    return [g.mesh.bu.uCustom.value, t.image.width, ...t.image.getContext('2d').getImageData(575,990,1,1).data];
  });
  assert.deepEqual(await check(), [true,768,18,205,120,255]);
  await shot('Custom');
  const [download] = await Promise.all([p.waitForEvent('download'), press('Export')]);
  assert.equal(download.suggestedFilename(), 'My summit.sidecut-board');
  const buffer = await (await import('node:fs/promises')).readFile(await download.path());
  const data = JSON.parse(buffer);
  assert.ok(data.top.x > .01 && data.top.turn === 1 && data.base.image === '');
  await press('New');
  await pack.setInputFiles({ name: 'bad.sidecut-board', mimeType:'application/json',
    buffer: Buffer.from(JSON.stringify({ ...data, top: { ...data.top, image: 'https://example.invalid/test.jpg' } })) });
  await p.waitForFunction(() => document.querySelector('.bsStatus').textContent.includes('Invalid embedded image'));
  await pack.setInputFiles({ name: download.suggestedFilename(), mimeType:'application/json', buffer });
  await p.waitForFunction(() => document.querySelector('.bsStatus').textContent.includes('Imported'));
  await press('Save and equip');
  await p.waitForFunction(old => g.mesh.design.id !== old, id);
  assert.deepEqual(await check(), [true,768,18,205,120,255]);
  await press('Back');
  await press('Boots'); await shot('Equipped');
  await p.reload(); await ready();
  await p.waitForFunction(() => g.mesh.design?.name === 'My summit');
  assert.deepEqual(await check(), [true,768,18,205,120,255]);
  await p.evaluate(() => { app.ui.open('rider'); app.ui.open('studio'); });
  await p.waitForFunction(() => document.querySelectorAll('.bsList > div').length === 2);
  await p.locator('.bsList .sm').first().click(); await p.locator('.modal button').last().click();
  await p.waitForFunction(() => document.querySelectorAll('.bsList > div').length === 1);
  await press('Back');
  await p.locator('.set').filter({hasText:'Graphic'}).getByLabel('Next').click();
  assert.equal(await p.evaluate(() => g.mesh.bu.uCustom.value || !!localStorage.getItem('sidecut.board')), false);
  assert.deepEqual(errors, []);
  console.log('Gear, import, placement, top/base atlas, network appearance, save, export, reimport, reload, deletion and stock graphics passed.');
} finally { await browser?.close(); await server?.stop(); }
