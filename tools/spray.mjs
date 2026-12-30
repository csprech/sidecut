// Pictures of the snow a board throws, on every kind of snow: node tools/spray.mjs <out.png> [kinds, comma separated or all] [quality] [w] [h]
// One sharp turn after the other on the same piece of slope, only the snow under the board changes. MOVE=slash|carve|brake, AT=seconds after the board is thrown across, HOUR=time of day, SEQ=3 for three moments of each, SIDE=metres to the side
// CHROME=<path to the browser> where there is no installed Chrome. NODRAW=1 only prints how high the snow flies.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import fs from 'fs'; import { PNG } from 'pngjs';
const [out = 'shots/spray.png', only = 'all', q = 'high', w = 640, h = 400] = process.argv.slice(2), E = process.env, port = 5300 + Math.floor(Math.random() * 900), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...E, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
// groomed, loose, icy, and how cold the air is
const KINDS = { ice: [1, 0, .95, -8], hard: [1, 0, .05, -15], packed: [1, 0, .02, -7], soft: [.9, .04, 0, -1], slush: [.5, .05, 0, 7], crust: [0, .75, .75, -4], chopped: [.2, .32, 0, -6], powder: [0, .95, 0, -9] };
const list = Object.keys(KINDS).filter(k => only === 'all' || only.split(',').includes(k)), seq = +(E.SEQ || 1), at = +(E.AT || .55), soft = !!E.CHROME;
const b = await chromium.launch({ ...(soft ? { executablePath: E.CHROME } : { channel: 'chrome' }), headless: true, args: [...(soft ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu']), '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(400000); let bad = 0; p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text()) && bad++ < 8) console.log('[error]', m.text().slice(0, 1800)); }); p.on('pageerror', e => { if (bad++ < 8) console.log('[pageerror]', e.stack.slice(0, 900)); });
const t0 = Date.now(), say = s => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', s); await p.goto(`http://localhost:${port}/?loc=${E.LOC || 'mammoth'}&q=${q}&test=1`); await p.waitForFunction('window.ok', null, { timeout: 400000 }); say('loaded');
await p.evaluate(({ hour }) => {
  const g = window.g, T = g.T, S = T.surface; window.draw = g.e.render; T.surface = function (x, z, o) { S.call(this, x, z, o); const k = window.kind; if (k && !this.hit) { o.groom = k[0]; o.powder = k[1]; o.ice = k[2]; o.rock = false; } return o; };
  const D = T.depthAt; T.depthAt = function (x, z) { const d = D.call(this, x, z); return window.kind?.[1] > .6 ? Math.max(d, .6) : d; }; if (hour) { g.spec.env = { ...g.spec.env, hour }; g.light(); } g.opt.assist = 'standard'; g.cam.view = 0;
}, { hour: +(E.HOUR || 0) });
const rows = [], W = +w, H = +h;
for (const k of list) {
  const run = await p.evaluate(({ k, move, at }) => {
    const g = window.g, R = g.rider, I = window.I, T = g.T; window.kind = k; T.pack = k[3]; T.packed = T.spec; g.e.render = () => { }; g.mode = 'ride'; g.fx.clear(); g.drop({ x: T.pathX[1024 + 700] + 3, z: 700, v: 13 }); let top = 0, slip = 0, last = 0; const vs = [];
    const step = f => { for (const n in I) if (typeof I[n] === 'number') I[n] = 0; I.grab = false; Object.assign(I, f); g.frame(1 / 60, I); };
    for (let i = 0; i < 40; i++) step({}); const n = Math.round(at * 60); for (let i = 0; i < n; i++) { step(move === 'carve' ? { lx: .8 } : move === 'brake' ? { lx: .2, lt: .95 } : { lx: .75, lt: .75 }); slip = Math.max(slip, Math.abs(R.slip)); const F = g.fx, S = F.spray; const hs = []; for (let j = 0; j < F.n; j++) if (F.D[j * 6 + 4] < 6) hs.push(F.P[j * 3 + 1] - T.height(F.P[j * 3], F.P[j * 3 + 2])); if (S) for (let j = 0; j < S.n; j++) hs.push(S.top(j) - T.height(S.P[j * 3], S.P[j * 3 + 2])); hs.sort((a, b) => a - b); top = Math.max(top, hs[Math.floor(hs.length * .97)] || 0); last = hs.length; }
    return { kind: R.snow.kind, mode: R.mode, v: +R.speed.toFixed(1), slip: +slip.toFixed(1), edge: +R.edge.toFixed(2), carveG: +R.carveG.toFixed(2), top: +top.toFixed(2), pieces: last, plume: g.fx.spray?.n, jets: g.fx.grains?.n };
  }, { k: KINDS[k], move: E.MOVE || 'slash', at }); console.log(k.padEnd(8), JSON.stringify(run)); if (E.NODRAW) continue;
  const row = []; for (let s = 0; s < seq; s++) {
    const png = await p.evaluate(({ side, s, look }) => {
      const g = window.g, R = g.rider, e = g.e, c = e.cam, I = window.I; if (s) { e.render = () => { }; for (let i = 0; i < 20; i++) { for (const n in I) if (typeof I[n] === 'number') I[n] = 0; g.frame(1 / 60, I); } } e.render = window.draw;
      if (look !== 'cam') { if (!s) { const v = R.v.clone().setY(0).normalize(), o = v.clone().set(-v.z, 0, v.x).multiplyScalar(side * Math.sign(R.slip || 1)); window.eye = R.p.clone().addScaledVector(v, Math.abs(side) * (look === 'front' ? 1.1 : .55)).add(o); window.eye.y = Math.max(g.T.height(eye.x, eye.z) + 1.0, R.p.y + .3); window.aim = R.p.clone(); aim.y += .75; } c.position.copy(eye); c.up.set(0, 1, 0); c.lookAt(aim); c.fov = 46; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.fx.du.uMove.value.set(0, 0, 0); g.fx.spray?.view?.(c); }
      e.cut = true; const n = e.q.up ? 6 : 1; for (let i = 0; i < n; i++) e.render(0, g.focus, g.ground); return e.r.domElement.toDataURL('image/png').split(',')[1];
    }, { side: +(E.SIDE || 5), s, look: E.LOOK || 'side' }); row.push(PNG.sync.read(Buffer.from(png, 'base64')));
  } rows.push(row); say(k);
}
await b.close(); srv.kill();
if (rows.length) { const cols = seq > 1 ? seq : Math.min(2, rows.length), all = rows.flat(), iw = all[0].width, ih = all[0].height, S = new PNG({ width: cols * iw, height: Math.ceil(all.length / cols) * ih }); all.forEach((a, i) => PNG.bitblt(a, S, 0, 0, iw, ih, (i % cols) * iw, Math.floor(i / cols) * ih)); fs.writeFileSync(out, PNG.sync.write(S)); }
process.exit(0);
