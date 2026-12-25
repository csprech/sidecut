// Where a rider looks. The eyes go first: to the next thing on the line, then over its lip before the board gets there, then to the landing. With nothing ahead they rest on the snow about a second and a
// half away, through the turn that is being ridden. Standing still, a rider looks around: down the run, at the others, up the hill, at the bindings
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, damp } from './util.js'; import { edgeAhead } from './steep.js';
const d1 = new V3(), d2 = new V3(), UP = new V3(0, 1, 0);
export class Eyes {
  constructor() { this.reset(); }
  reset() { this.at = null; this.n = 0; this.lead = 0; this.w = 0; this.rest = 0; this.next = 0; this.yaw = this.nod = 0; this.over = 0; }
  scan(R) { // the nearest jump or rail in front, on or close to the line of travel
    const { p, v, ter } = R, sp = Math.hypot(v.x, v.z), dx = v.x / sp, dz = v.z / sp; let best = 60, at = null; for (const o of ter.features || []) {
      const ax = o.x - p.x, az = o.z - p.z; if (Math.abs(ax) > 90 || Math.abs(az) > 90 || (!o.d.lip && !o.rails.length)) continue; let x, y, z, x1, z1, y1;
      if (o.d.lip) { const l = o.d.lip(o.p); [x, z] = o.world(0, l.v); [x1, z1] = o.world(0, l.far + 2); if ((x1 - x) * dx + (z1 - z) * dz < 0) continue; y = ter.height(x, z); y1 = ter.height(x1, z1); }
      else { const q = o.rails[0].pts, a = q[0], b = q[q.length - 1], s = (b[0] - a[0]) * dx + (b[2] - a[2]) * dz > 0 ? [a, b] : [b, a]; [x, y, z] = s[0]; [x1, y1, z1] = s[1]; }
      const t = (x - p.x) * dx + (z - p.z) * dz, u = Math.abs((x - p.x) * dz - (z - p.z) * dx); if (t < -.5 || t > best || u > 2.6 + t * .16) continue; best = t; at = { x, y, z, x1, y1, z1, rail: !o.d.lip };
    } const e = edgeAhead(R); this.at = e && (!at || Math.hypot(e.x - p.x, e.z - p.z) < best - 4) ? e : at; // or the snow itself drops away in front
  }
  // The direction to look in on snow. from: the eyes. trav: +1 nose first, -1 tail first
  snow(R, from, trav, dt, busy, out) {
    const { v, p, f, n, ter } = R, sp = R.speed; if (--this.n < 0) { this.n = 12; if (sp > 2) this.scan(R); else this.at = null; }
    this.lead = damp(this.lead, R.yawRate, 1.8, dt); out.copy(v); if (sp < 1.5) out.lerp(d1.copy(f).multiplyScalar(trav * 2), 1 - sp / 1.5); out.addScaledVector(n, -out.dot(n)).normalize(); out.applyAxisAngle(n, clamp(R.yawRate * .24 + this.lead * .30, -.62, .62) * (1 - busy));
    const L = clamp(sp * 1.5, 7, 30), x = p.x + out.x * L, z = p.z + out.z * L; out.set(x, ter.height(x, z) + .4, z).sub(from).normalize();
    // something ahead: look at where it starts, and as it gets close, over it
    const A = this.at, t = A ? ((A.x - p.x) * v.x + (A.z - p.z) * v.z) / Math.max(4, sp * sp) : 9, w = A ? smooth(3.4, 2.2, t) * smooth(-.15, .02, t) * (1 - busy) : 0; this.w = damp(this.w, w, 5, dt); this.over = A ? smooth(.85, .35, t) : 0;
    if (this.w > .01 && A) { d1.set(A.x, A.y, A.z).sub(from).normalize(); d2.set(A.x1, A.wild ? lerp(A.y + .3, A.y1, smooth(.75, .25, t)) : Math.max(A.y1, A.y + (A.rail ? 0 : .8)), A.z1).sub(from).normalize(); d1.lerp(d2, this.over); out.lerp(d1, this.w * .9).normalize(); }
    // nowhere to go: look around. Every glance is as long and as far as it happens to be
    this.rest = sp < 1 ? this.rest + dt : 0; if (this.rest > 1.1) { this.next -= dt; if (this.next < 0) { this.next = .9 + Math.random() * 2.8; const k = Math.random(); this.yaw = k < .45 ? (Math.random() - .5) * .7 : k < .8 ? (Math.random() - .5) * 2.4 : 0; this.nod = k > .8 ? -.75 : (Math.random() - .6) * .3; } out.applyAxisAngle(UP, this.yaw); out.y += this.nod; out.normalize(); } else this.next = .4;
    return out;
  }
}
