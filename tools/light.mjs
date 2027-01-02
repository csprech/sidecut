// The same views in every light, to judge a change to sun, sky, fog and lamps: node tools/light.mjs <out prefix> [scenes, comma separated] [quality] [w] [h]
// SET='{"scan":0}' changes single graphics settings. ANGLE=swiftshader draws without a graphics card (slow, but the same picture). Compare two folders of pictures made before and after a change.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process';
const [out, only, q = 'high', w = 1280, h = 720] = process.argv.slice(2), port = 5300 + 1000 * (process.env.LANE || 0) + Math.floor(Math.random() * 400), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
// scene: place (or street spot/day or night), hour, weather, metres along the run, where the camera looks: degrees to the side of the sun and up from level (or 'ride': as in play)
const S = {
  noon: ['mammoth', 12, 'clear', 700, 'ride'], morning: ['mammoth', 8, 'clear', 700, 'ride'], evening: ['mammoth', 17, 'clear', 700, 'ride'],
  sunset: ['mammoth', 17.6, 'broken', 700, [18, 3]], golden: ['mammoth', 16.9, 'broken', 700, [25, 4]], dusk: ['mammoth', 18.1, 'clear', 700, [10, 5]], dawn: ['annapurna', 6.4, 'clear', 700, [25, 3]],
  into: ['mammoth', 15.5, 'broken', 700, [12, 8]], away: ['mammoth', 15.5, 'broken', 700, [160, 0]], side: ['chamonix', 17.3, 'place', 700, [75, -4]],
  fog: ['mammoth', 10, 'fog', 700, [30, 2]], fogride: ['mammoth', 10, 'fog', 700, 'ride'], storm: ['niseko', 12, 'storm', 700, 'ride'], overcast: ['mammoth', 13, 'overcast', 700, [40, 0]], light: ['niseko', 14, 'light', 700, 'ride'], valley: ['verbier', 10.5, 'place', 900, [70, -6]],
  night: ['mammoth', 22, 'clear', 700, [30, 8], true], nightride: ['mammoth', 22, 'clear', 700, 'ride', true], woods: ['whistler', 14, 'clear', -200, [15, 4]],
  toro: ['el-toro/night', null, 'place', null, 'ride'], brooklyn: ['brooklyn-banks/night', null, 'place', null, 'ride'], shibuya: ['shibuya-battleship/night', null, 'place', null, 'ride'], quebec: ['quebec-bridge/night', null, 'place', null, 'ride'], toroday: ['el-toro/day', null, 'place', null, 'ride'], quebecday: ['quebec-bridge/day', null, 'place', null, 'ride'],
};
const b = await chromium.launch({ executablePath: process.env.CHROME, ...(process.env.CHROME ? {} : { channel: 'chrome' }), headless: true, args: [`--use-angle=${process.env.ANGLE || 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio'] }); let n = 0; const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.setDefaultTimeout(600000); p.on('console', m => { if (m.type() !== 'log' && !/X4000|cloneUniforms|404|GPU stall/.test(m.text()) && n++ < 12) console.log('[' + m.type() + ']', m.text().slice(0, 1600)); }); p.on('pageerror', e => { if (n++ < 12) console.log('[pageerror]', e.stack.slice(0, 900)); });
await p.goto(`http://localhost:${port}/?loc=mammoth&q=${q}&test=1`); await p.waitForFunction('window.ok', null, { timeout: 600000 }); if (process.env.SET) await p.evaluate(s => { const g = window.g; g.opt.gfx.custom = { ...g.opt.gfx.custom, ...s }; g.quality(); }, JSON.parse(process.env.SET));
for (const [k, scene] of Object.entries(S).filter(s => !only || only === 'all' || only.split(',').includes(s[0]))) {
  const t0 = Date.now(), info = await p.evaluate(async ([loc, hour, wx, z, view, night]) => {
    const g = window.g, I = window.I; if (window.lit !== loc) { window.lit = loc; const [id, day] = loc.split('/'), { PARKS, parkSpec } = await import('./src/parks.js'), { locSpec } = await import('./src/world.js'); await window.app.load(day ? parkSpec(PARKS.find(q => q.id === id), day === 'night') : locSpec(id)); } const E = g.spec.env; if (hour != null) { E.hour = hour; E.night = !!night; } g.mode = 'ride'; g.setWeather(wx); g.light(); if (z != null) g.drop({ x: g.T.pathX[1024 + z] + 4, z, v: 9 }); else g.drop(); const raf = () => new Promise(r => requestAnimationFrame(r));
    for (let i = 0; i < 24; i++) { g.frame(1 / 60, I); if (i % 4 === 3) await raf(); }
    if (view !== 'ride') { const c = g.e.cam, s = (await import('./src/render/shaders.js')).G.uSun.value, a = Math.atan2(s.z, s.x) + view[0] * Math.PI / 180, e = view[1] * Math.PI / 180; c.position.copy(g.rider.p); c.position.y += 2.2; c.up.set(0, 1, 0); c.lookAt(c.position.x + Math.cos(a), c.position.y + Math.tan(e), c.position.z + Math.sin(a)); c.fov = 62; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.e.cut = true; }
    for (let i = 0; i < 14; i++) { g.e.render(1 / 60, g.focus, g.ground); if (i % 4 === 3) await raf(); } for (let i = 0, m = g.e.matter; m?.on && !m.still && i < 400; i++) { g.e.render(1 / 60, g.focus, g.ground); if (i % 3 === 2) await raf(); } /* until the scans in sight are there */ g.e.r.getContext().finish(); document.getElementById('load').style.display = 'none'; return g.e.gpu;
  }, scene);
  await p.screenshot({ path: `${out}_${k}.png` }); console.log(k, ((Date.now() - t0) / 1000).toFixed(1) + ' s', info);
}
await b.close(); srv.kill(); process.exit(0);
