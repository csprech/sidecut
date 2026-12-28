// Map chooser, alternate starts and a guest arriving on the same street after dark.
import assert from 'node:assert/strict';
import { begin, end, page, errs } from './two.mjs';

const options = { q: 'low', size: [960, 540] };
const menu = (p, name) => p.locator('.menu button').filter({ hasText: name }).click();
const ready = (p, loc) => p.waitForFunction(id => g.spec.base.loc === id && app.room.ready > 0 && !app.loading, loc, { timeout: 60000 });
const details = p => p.evaluate(() => [g.spec.base.loc, g.sky.dark, g.T.features.length, g.spec.blocks?.length, g.T.lat ?? 46, g.T.bearing ?? 150]);

try {
  await begin();
  const host = await page('ANNA', options);
  await host.evaluate(() => press('RIDE TOGETHER'));
  await host.evaluate(() => press('OPEN A ROOM'));
  await host.waitForFunction(() => app.room.ready > 0);
  const hash = '#room=' + await host.evaluate(() => app.room.code);
  await host.evaluate(() => { app.ui.clear(); app.ui.open('home'); });
  await menu(host, 'Parks & cities');
  await host.getByRole('button', { name: 'Tokyo at night' }).click();
  await ready(host, 'park-tokyo-night');
  const guest = await page('BEN', { ...options, hash });
  await ready(guest, 'park-tokyo-night');
  assert.deepEqual(await details(guest), await details(host));
  assert.equal((await details(guest))[1], 1);
  // A room's snow is separate from the guest's own saved terrain and markers.
  assert.deepEqual(await guest.evaluate(async () => {
    const key = 'sidecut.work.' + g.spec.id;
    const saved = JSON.stringify({ spawns: [{ x: 4, z: 978, n: 1 }], added: [] });
    localStorage.setItem(key, saved);
    g.dug = true;
    const offered = app.worked;
    await app.clearWork();
    g.dug = false;
    return [offered, localStorage.getItem(key) === saved];
  }), [false, true]);
  await host.evaluate(() => app.pause());
  await host.evaluate(() => g.addSpawn(0, 975, 0));
  await menu(host, 'Start a line');
  await host.getByRole('button', { name: 'Benches' }).click();
  await host.waitForFunction(() => g.mode === 'ride' && Math.abs(g.rider.p.x - 4) < 1);
  await host.waitForFunction(() => g.rider.rail?.owner.p.bench, null, { timeout: 20000 });
  assert.deepEqual(await host.evaluate(() => {
    g.drop();
    return [g.rider.p.x, g.marker, g.spawns.length, g.spec.spawn.x];
  }), [4, null, 1, 0], 'Retry the selected line without deleting the saved marker or changing the default');
  await host.evaluate(() => app.pause());
  await menu(host, 'Start a line');
  await host.getByRole('button', { name: 'Stone ledges' }).click();
  await host.waitForFunction(() => g.rider.rail?.owner.p.coping, null, { timeout: 20000 });
  await host.evaluate(() => app.pause());
  await menu(host, 'Parks & cities');
  await host.getByRole('button', { name: 'Orbit Park by day' }).click();
  await Promise.all([host, guest].map(p => ready(p, 'park-orbit-day')));
  assert.deepEqual(await details(guest), await details(host));
  assert.equal((await details(guest))[1], 0);
  const chooser = guest.locator('.menu button').filter({ hasText: 'Parks & cities' });
  await guest.evaluate(() => app.pause());
  assert.equal(await chooser.count(), 0);
  await host.evaluate(() => app.room.leave());
  await guest.waitForFunction(() => app.room.hosting);
  assert.equal(await chooser.count(), 1, 'The new host can change parks');
  await chooser.click();
  await guest.getByRole('button', { name: 'Orbit Park at night' }).click();
  await ready(guest, 'park-orbit-night');
  assert.equal((await details(guest))[1], 1);
  // Clear before the delayed save fires. Reloading must keep only the marker.
  assert.deepEqual(await guest.evaluate(async () => {
    g.addSpawn(-25, 978, 0);
    g.spec.features.push({ t: 'kicker', x: 12, z: 800, r: 0, p: {}, dug: 1 });
    app.saveSoon();
    await app.clearWork();
    return [app.worked, g.marker?.x, g.spec.base.loc];
  }), [false, -25, 'park-orbit-night']);
  assert.equal(errs, 0);
  console.log('Park starts, late join and host map change passed.');
} finally { await end(); }
