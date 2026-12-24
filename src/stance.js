// How a rider stands: the numbers behind the riding pose that come from measurements, kept apart from the pose code itself.
// Knees: 50 to 90 degrees bent all through a carve, about as much in front as behind (Klous, Mueller, Schwameder, ISBS 2007). Landings: the back knee and ankle are bent further
// than the front ones, the back ankle to about 29 degrees and the front one to 12 (McAlpine and others, ISBS 2012, 152 jumps). Arms out to the side are a fault, not a style (PSIA visual cues)
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, DEG } from './util.js'; import { TH, SH } from './skeleton.js';
const a = new V3(), b = new V3(), c = new V3();
// How far the hips are below the body's centre of mass, m: a hand's breadth when upright, little when folded over. The physics say where the mass is; the hips follow from that
export const hipDrop = cr => lerp(.09, .05, smooth(.2, 1, cr));
// How far the shin leans over the toes against the board, radians, for a hip that is `w` away from the ankle. fd, fu: which way the boot points and which way is up for it
export function dorsi(w, fd, fu) {
  const L = clamp(w.length(), Math.abs(TH - SH) + .02, (TH + SH) * .998), k = clamp((SH * SH + L * L - TH * TH) / (2 * SH * L), -1, 1); a.copy(w).normalize(); b.copy(fd).addScaledVector(a, -fd.dot(a)).normalize(); c.copy(a).multiplyScalar(k).addScaledVector(b, Math.sqrt(1 - k * k)); return Math.atan2(c.dot(fd), c.dot(fu));
}
// A boot and its highback let the shin lean forward, hardly back. On the heel edge the calf rests on the highback, on the toe edge the boot is bent as far as it goes
export const boot = (d, heel, toes) => { const lo = lerp(3, 9, toes) * DEG, hi = lerp(29, 22, heel) * DEG; return d < lo ? lo + (d - lo) * .12 : d > hi ? hi + (d - hi) * .3 : d; };
