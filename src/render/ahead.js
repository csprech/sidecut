// Builds the shaders of everything that can come into view, all at the same time and before the first picture. One after the other they take seconds the first time somebody opens the game.
// Asked again while a mountain loads: what is known already costs nothing, and what only this place has (rocks, the helicopter) is built side by side as well.
// A thing marked `late` has no shape yet and is left out: for a shape without normals three.js would build one shader now and another one when the real shape comes.
// more: scenes of single parts, each as [scene, camera, target]. flat: materials that fill a picture
import * as THREE from 'three';
const TRI = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export function ahead(e, more = [], flat = []) {
  const r = e.r, old = r.getRenderTarget(), late = []; e.resize(); if (!e.main || !e.shadow) return; const build = (s, c, t) => { s.traverse(o => { if (o.userData.late) { late.push(o, o.material); o.material = null; } }); r.setRenderTarget(t); r.compile(s, c); while (late.length) { const m = late.pop(); late.pop().material = m; } };
  build(e.scene, e.cam, e.main); build(e.shadowScene, e.lcam[0], e.shadow); if (e.q.up && e.vel) build(e.tm.scene, e.cam, e.vel); for (const [s, c, t] of more) build(s, c, t); if (flat.length) { const s = new THREE.Scene(); for (const m of flat) s.add(new THREE.Mesh(TRI, m)); build(s, e.cam, e.comp); } r.setRenderTarget(old);
}
