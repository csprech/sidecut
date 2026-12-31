// Signs and big screens hang a finger's width in front of a wall, a pole or their own back. Seen from far away they must stay in front of it, at every place and at every height above the sea.
// Looks at the signs of a place from 30 to 250 m, each through a window 12 m wide, draws them once with exact distances and once as the game does, and counts how much of them is covered by what in truth lies behind.
// Usage: node test/signs.mjs [places]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process';
const places = (process.argv[2] || 'breck,timberline').split(','), port = 5987 + 1000 * (process.env.LANE || 0), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); let bad = 0; const check = (n, ok, x = '') => { console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + ' ' + x); if (!ok) bad++; };
p.on('pageerror', e => check('no error on the page', false, String(e.stack).slice(0, 400)));

const look = async far => {
  const THREE = await import('three'), { K } = await import('/src/render/build.js'), { e, props: { pm } } = window.g, r = e.r, W = 480, H = 270, name = Object.fromEntries(Object.entries(K).map(([a, b]) => [b, a])), kinds = [K.print, K.screen];
  // the same shapes twice: `exact` writes the distance itself as the depth and leaves thin bars as thin as they are
  const wide = { value: 0 }, made = exact => new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { ...pm.defines }, uniforms: { ...pm.uniforms, uPxl: wide }, vertexShader: pm.vertexShader, fragmentShader: `varying vec3 vP; varying vec4 vT; uniform vec3 uCam; void main(){ float k = floor(vT.x + .5), d = distance(vP, uCam); if (k == ${K.net}. || k == ${K.grate}.) discard; gl_FragColor = vec4(k + 1., d, 0., 1.); ${exact ? 'gl_FragDepth = min(d/70000., 1.);' : ''} }` }), M = [made(true), made(false)];
  const S = new THREE.Scene(), seen = new Set(), list = [], spots = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(); S.matrixWorldAutoUpdate = false;
  for (const o of e.scene.children) {
    const A = o.geometry?.attributes, P = A?.position; if (o.material !== pm || o.isInstancedMesh || !P?.count || seen.has(P)) continue; seen.add(P); const q = new THREE.BufferGeometry(); for (const k in A) q.setAttribute(k, A[k]); q.setIndex(o.geometry.index); const m = new THREE.Mesh(q, M[0]); m.frustumCulled = m.matrixAutoUpdate = false; m.matrixWorld.copy(o.matrixWorld); S.add(m); list.push(m);
    for (let i = 0; i < P.count; i++) { const k = Math.round(A.tx.getX(i)); if (!kinds.includes(k)) continue; const c = new THREE.Vector3(); let size = 0; for (let j = 0; j < 4; j++) { v.fromBufferAttribute(P, i + j); size = Math.max(size, j ? v.distanceTo(n) : 0); if (!j) n.copy(v); c.addScaledVector(v, .25); } n.fromBufferAttribute(A.normal, i); i += 3; if (size < .5 || Math.abs(n.y) > .8) continue; const id = [k, Math.round(c.x / 9), Math.round(c.y / 6), Math.round(c.z / 9), Math.round(n.x), Math.round(n.z)].join(), w = spots.get(id); if (!w || w.size < size) spots.set(id, { c, n: n.clone(), size }); } // one sign out of every 9 m, front and back
  }
  const all = [...spots.values()], L = all.filter((_, i) => i % Math.ceil(all.length / 60) === 0), T = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }), cam = new THREE.PerspectiveCamera(50, W / H, .12, 60000), px = [new Float32Array(W * H * 4), new Float32Array(W * H * 4)], eye = pm.uniforms.uCam.value, was = eye.clone(); let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const out = far.map(d => { const N = {}, B = {}, by = {}; for (const { c, n } of L) for (let t = 0; t < 3; t++) {
    const a = (R() - .5) * 1.7, x = n.x * Math.cos(a) - n.z * Math.sin(a), z = n.x * Math.sin(a) + n.z * Math.cos(a), l = Math.hypot(x, z); cam.position.set(c.x + x / l * d, c.y + 1 + R() * d * .16, c.z + z / l * d); cam.lookAt(c); cam.fov = 2 * Math.atan(6 * H / W / d) * 57.2958; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); eye.copy(cam.position);
    M.forEach((m, i) => { wide.value = i ? 7e-4 : 0; for (const o of list) o.material = m; r.setRenderTarget(T); r.setClearColor(0, 0); r.clear(true, true, false); r.render(S, cam); r.readRenderTargetPixels(T, 0, 0, W, H, px[i]); });
    const [a0, a1] = px; for (let i = 0; i < a0.length; i += 4) { const k = a0[i] - 1; if (!kinds.includes(k)) continue; N[k] = (N[k] || 0) + 1; if (!a1[i] || a1[i + 1] > a0[i + 1] * 1.000002 + .0015) { B[k] = (B[k] || 0) + 1; const w = name[a1[i] - 1] || 'nothing', q = by[k] ||= {}; q[w] = (q[w] || 0) + 1; } } }
    return { d, part: kinds.filter(k => N[k]).map(k => [name[k], 100 * (B[k] || 0) / N[k], Object.entries(by[k] || {}).sort((a, b) => b[1] - a[1])[0]?.[0]]) }; });
  eye.copy(was); for (const m of M) m.dispose(); const led = new Uint16Array(4); if (e.screens) r.readRenderTargetPixels(e.led, e.led.width >> 1, e.led.height >> 1, 1, 1, led); T.dispose(); r.setRenderTarget(null); return { signs: all.length, looked: L.length, out, screens: e.screens, led: [...led] };
};

let seen = 0;
for (const loc of places) {
  await p.goto(`http://localhost:${port}/?q=low&loc=${loc}&test=1`); await p.waitForFunction('window.ok', null, { timeout: 180000 }); await p.evaluate(`(async()=>{for(let i=0;i<12;i++){g.frame(1/60,I);await new Promise(r=>requestAnimationFrame(r))}})()`);
  const q = await p.evaluate(look, [30, 100, 250]); console.log(`     ${loc}: ${q.looked} of ${q.signs} signs`); seen += q.looked;
  for (const { d, part } of q.out) for (const [k, v, what] of part) check(`${loc}: every ${k} covers what is behind it from ${d} m`, v < .5, `${v.toFixed(2)}% does not${v >= .005 ? ': there you see mostly ' + what : ''}`);
  if (q.screens) check(`${loc}: the big screens have a picture`, q.led.slice(0, 3).some(v => v > 0), q.led.join(' '));
}
check('there were signs to look at', seen > 0, String(seen)); console.log(bad ? `${bad} failed` : 'signs: all good'); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
