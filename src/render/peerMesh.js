// Another rider. Close by he is the same figure as your own, with cloth that moves by itself; further off he is drawn with the coarse net the clothes were made from, in one go, and his cloth rests.
// Whoever comes nearer to the lens than an arm's length dissolves, so that nobody ever stands in the picture.
import * as THREE from 'three'; import { RiderMesh } from './riderMesh.js'; import { smooth } from '../util.js';
const veil = s => { const a = 'void main(){', i = s.lastIndexOf(a); return s.slice(0, i) + 'uniform float uGone; ' + a + ' if (uGone > 0. && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < uGone) discard;' + s.slice(i + a.length); };
export const NEAR = 16, MID = 55, SHADE = 130;
export class PeerMesh extends RiderMesh {
  constructor(engine, setup, like) {
    super(engine, setup, like, veil); this.gone = { value: 0 }; this.u.uGone = this.bu.uGone = this.gone; for (const m of [...this.mats[0], this.mats[1], this.bmat]) m.uniforms.uGone = this.gone;
    this.far = new THREE.Mesh(new THREE.BufferGeometry(), this.mats[1]); this.far.frustumCulled = false; this.far.visible = false; engine.scene.add(this.far); this.clock = 0; this.wait = 0; this.near = true; this.ball = new THREE.Sphere(new THREE.Vector3(), 1.6); this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.visible = false;
  }
  sculpt(w, fine) { super.sculpt(w, fine); this.far.geometry = this.bc.m.geometry; }
  // d: the pose; dt: seconds; q: how far from the lens; cam: the camera of this picture
  show(d, dt, speed, q, cam) {
    const near = q < (this.near ? NEAR * 1.15 : NEAR), mid = q < MID; this.near = near; this.clock += Math.min(dt, .05); this.rest = near ? false : mid ? (this.wait = (this.wait + 1) % 3) !== 0 : true; this.apply(d, this.clock, speed); this.ball.center.set(d[0], d[1], d[2]); this.fr.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = q < 12 || this.fr.intersectsSphere(this.ball);
    this.gone.value = 1 - smooth(.75, 1.5, q); const in_ = this.gone.value < .99; this.body.visible = in_ && seen && near; this.far.visible = in_ && seen && !near; this.board.visible = in_ && seen && q < 400; this.bc.mesh = this.dc.mesh = SHOWN; this.bc.maxC = this.dc.maxC = q < 40 ? 2 : 3; this.bc.minC = this.dc.minC = q < 40 ? 0 : 1; SHOWN.visible = true; if (q > SHADE || !in_) this.bc.mesh = this.dc.mesh = HIDDEN; return in_ && seen;
  }
  swing(t) { if (!this.rest) super.swing(t); else if (t - this.t > .09) this.t = t - .05; }
  hide() { this.visible = false; this.near = true; }
  set visible(x) { if (this.far) this.far.visible = false; this.body.visible = this.board.visible = x; if (this.bc) this.bc.mesh = this.dc.mesh = x ? SHOWN : HIDDEN; }
  free() { const e = this.e; for (const o of [this.body, this.far, this.board]) e.scene.remove(o); e.uncast(this.bc); e.uncast(this.dc); this.begin = null; this.body.geometry.dispose(); this.far.geometry.dispose(); this.board.geometry.dispose(); this.ct.dispose(); for (const m of [...this.mats[0], this.mats[1], this.bmat, this.dep, this.bdep]) m.dispose(); }
}
const SHOWN = { visible: true }, HIDDEN = { visible: false }; // whether a shadow is cast does not hang on whether the rider himself is in the picture
