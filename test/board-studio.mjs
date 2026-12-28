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
  const setting = label => p.locator('.set').filter({ has: p.getByText(label, { exact: true }) });
  const strap = setting('Goggle strap'), head = setting('Head');
  const strapBack = () => p.evaluate(() => {
    const { ms, position } = g.mesh.body.geometry.attributes;
    let back = Infinity;
    for (let i = 0; i < ms.count; i++) if (ms.getX(i) === 8) back = Math.min(back, position.getZ(i));
    return back;
  });
  await press('Goggles');
  assert.equal(await strap.locator('.pick span').textContent(), 'Under helmet');
  const tucked = await strapBack();
  assert.ok(tucked > -.105 && tucked < -.07);
  await shot('Under-helmet');
  await strap.getByLabel('Next').click();
  assert.equal(await strap.locator('.pick span').textContent(), 'Over helmet');
  assert.ok(await strapBack() < -.12);
  assert.equal(await p.evaluate(() => app.room.look().wear.strap), 1);
  await shot('Over-helmet');
  for (const hat of ['Beanie', 'Hood up']) {
    await head.getByLabel('Next').click();
    assert.equal(await head.locator('.pick span').textContent(), hat);
    assert.equal(await strap.isVisible(), false);
  }
  await head.getByLabel('Next').click();
  assert.equal(await strap.isVisible(), true);
  assert.ok(await strapBack() < -.12);
  await press('Gear colors');
  const hex = p.getByLabel('Hex color'), pickColor = async (item, color) => {
    await press(item);
    await hex.fill(color);
  };
  const initial = await hex.inputValue();
  const field = await p.locator('.dyeField').boundingBox();
  await p.mouse.move(field.x + 10, field.y + 10);
  await p.mouse.down();
  await p.mouse.move(field.x + field.width, field.y);
  await p.mouse.up();
  assert.notEqual(await hex.inputValue(), initial);
  await p.getByLabel('Hue', { exact: true }).fill('120');
  assert.equal(await hex.inputValue(), '#00ff00');
  await press('Reset color');
  assert.equal(await hex.inputValue(), initial);
  for (const [label, value] of [['Red', 34], ['Green', 51], ['Blue', 68]]) {
    await p.getByLabel(label, { exact: true }).fill(String(value));
  }
  assert.equal(await hex.inputValue(), '#223344');
  await pickColor('Goggle lens', '#c056ef');
  await pickColor('Goggle frame', '#71dd03');
  await pickColor('Goggle strap', '#ffffff');
  await pickColor('Helmet', '#1265cc');
  await pickColor('Mitts', '#010203');
  const boardAccent = () => p.evaluate(() => g.mesh.bu.uCC.value.toArray());
  const accent = await boardAccent();
  await pickColor('Bindings', '#00ff00');
  assert.deepEqual(await p.evaluate(() => g.mesh.bu.uBinding.value.toArray()), [0,1,0]);
  assert.deepEqual(await boardAccent(), accent);
  await shot('Colors');
  await press('Back');
  const look = await p.evaluate(() => app.room.look());
  assert.equal(look.colors[0], '#223344');
  assert.deepEqual(look.colors.slice(3, 6), ['#010203', '#1265cc', '#c056ef']);
  assert.deepEqual(look.colors.slice(7, 9), ['#71dd03', '#ffffff']);
  assert.equal(look.colors[14], '#00ff00');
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
  assert.deepEqual(await p.evaluate(() => app.room.look().colors), look.colors);
  assert.deepEqual(await p.evaluate(() => g.mesh.bu.uBinding.value.toArray()), [0,1,0]);
  assert.equal(await p.evaluate(() => app.room.look().wear.strap), 1);
  assert.ok(await strapBack() < -.12);
  await p.waitForFunction(() => g.mesh.design?.name === 'My summit');
  assert.deepEqual(await check(), [true,768,18,205,120,255]);
  await p.evaluate(() => app.ui.open('rider'));
  await strap.getByLabel('Previous').click();
  assert.equal(await strapBack(), tucked);
  await setting('Hands').getByLabel('Next').click();
  await head.getByLabel('Next').click();
  await setting('Pack').getByLabel('Next').click();
  await setting('Pattern').getByLabel('Next').click();
  await press('Gear colors');
  await pickColor('Gloves', '#0080ff');
  await pickColor('Beanie', '#123456');
  await pickColor('Hood', '#fedcba');
  await pickColor('Pattern', '#22ee44');
  await pickColor('Bindings', '#040506');
  assert.deepEqual(await check(), [true,768,18,205,120,255]);
  await press('Reset color');
  assert.equal(await p.evaluate(() => g.mesh.bu.uBinding.value.x), -1);
  await press('Back');
  await p.evaluate(() => app.ui.open('studio'));
  await p.waitForFunction(() => document.querySelectorAll('.bsList > div').length === 2);
  await p.locator('.bsList .sm').first().click(); await p.locator('.modal button').last().click();
  await p.waitForFunction(() => document.querySelectorAll('.bsList > div').length === 1);
  await press('Back');
  await p.locator('.set').filter({hasText:'Graphic'}).getByLabel('Next').click();
  assert.equal(await p.evaluate(() => g.mesh.bu.uCustom.value || !!localStorage.getItem('sidecut.board')), false);
  assert.deepEqual(errors, []);
  console.log('Gear, import, placement, top/base atlas, network appearance, save, export, reimport, reload, deletion and stock graphics passed.');
} finally { await browser?.close(); await server?.stop(); }
