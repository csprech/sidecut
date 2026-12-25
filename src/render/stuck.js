// Snow on the clothes: one amount per bone, from 0 (clean) to 1 (caked). It comes from the board's spray on boots and shins, from lying or kneeling in it, from
// snowfall on whatever faces up, and it shakes off with movement. Boots and hems hold it longest, hands lose it first. The shader (clothes.js) turns it into specks and clumps.
import { clamp, lerp } from '../util.js'; import { BONES } from '../skeleton.js';
const pick = (k, t, d) => { for (const [r, v] of t) if (r.test(k)) return v; return d; }, each = (t, d) => Float32Array.from(BONES, k => pick(k, t, d));
const LOW = each([[/^(foot|toe)/, 1], [/^calf/, .62], [/^thigh/, .24], [/^pelvis/, .12]], .04), TOP = each([[/^(head|spine2|clav|up|thigh)/, 1], [/^(fore|hand|foot|spine1)/, .7]], .35), HOLD = each([[/^(foot|toe)/, .35], [/^calf/, .6], [/^(hand|fing|tips|thumb)/, 2.6], [/^head/, 1.5]], 1), REST = each([[/^(foot|toe)/, .16], [/^calf/, .07]], 0);
const THICK = each([[/^(pelvis|spine)/, .15], [/^head/, .13], [/^(thigh|calf)/, .11], [/^(up|fore)/, .075], [/^(hand|fing|tips|thumb)/, .055]], 0), ALSO = BONES.map(k => BONES.indexOf(k.replace(/^calf/, 'thigh').replace(/^foreT/, 'fore'))); // a knee belongs to thigh and shin
export class Stuck {
  constructor() { this.a = new Float32Array(REST); }
  // p: where each joint is. ground(x, z): height of the snow. o: powder 0 to 1, go: speed on the board while it is on the snow, slip: sideways speed, speed: of the body, snow: how hard it is snowing, hit: a landing just now
  step(dt, p, ground, o) {
    const a = this.a, go = clamp(o.go / 9), pw = clamp(o.powder), spray = go * (pw * .45 + clamp(o.slip / 6) * .10), low = lerp(.34, 1, pw), packed = lerp(.50, 1, clamp(pw * 1.6)) * (o.go > 1 ? .55 : 1), shake = .010 + .055 * clamp(o.speed / 13);
    for (let i = 0; i < a.length; i++) {
      if (p[i].y < o.sea) { a[i] = -1; continue; } let x = a[i]; if (x < 0) { a[i] = Math.min(0, x + dt * .02); continue; } /* below nothing: wet, drying for a minute */ const L = LOW[i]; x += dt * spray * L * Math.max(0, L * low - x) + dt * o.snow * .06 * TOP[i] * Math.max(0, .50 - x) + (o.hit || 0) * L * lerp(.05, .22, pw) * Math.max(0, 1 - x) - dt * shake * HOLD[i] * Math.max(0, x - REST[i]); a[i] = x;
    }
    for (let i = 0; i < a.length; i++) if (THICK[i] && !(o.sea > -1e8) && a[i] >= 0) { const q = p[i], t = clamp(1 - (q.y - ground(q.x, q.z) - THICK[i]) / .07); if (t > 0) { const d = Math.min(1, dt * t * (o.go > 1 ? .5 : .25 + .8 * Math.min(6, o.speed))); a[i] += d * Math.max(0, packed - a[i]); const j = ALSO[i]; if (j !== i) a[j] += d * .7 * Math.max(0, packed * .85 - a[j]); } } // pressed into the snow
    return a;
  }
}
