// Sound of an AS350B helicopter, worked out sample by sample from what the rotors and turbine are doing.
// Figures from Airbus/EASA data sheets and NASA/TM-20160006369: 3-blade main rotor at 390 rpm (19.5 Hz blade pass, ~4 Pa bipolar BVI slap pulses), 2-blade tail rotor at 2086 rpm (69.5 Hz blade pass), Arriel turboshaft whine (~3.7 kHz) and gearbox mesh (~1.25 kHz).
const BL = 32, TAU = Math.PI * 2, C = 328;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, side = az => (.65 + .35 * Math.cos(az)) / .851;

export class HeliSound {
  constructor(sr = 48000) {
    this.sr = sr; this.phM = 0; this.phT = 0; this.phE = 0; this.phG = 0; this.env = 0; this.gl = 1; this.gr = 1;
    this.lp1 = 0; this.lp2 = 0; this.sw1 = 0; this.sw2 = 0; this.ws1 = 0; this.ws2 = 0; this.bvi1 = 0; this.bvi2 = 0; this.dc = 0;
    this.del = new Float32Array(256); this.di = 0; this.itd = 0; this.dop = 1; this.fc = 8000; this.gn = 0; this.ld = 1; this.sl = 0; this.wg = 0;
  }
  reset() { this.lp1 = this.lp2 = this.sw1 = this.sw2 = this.ws1 = this.ws2 = this.bvi1 = this.bvi2 = this.dc = 0; this.del.fill(0); this.env = 0; }
  // p: Synth parameter array, idx: index of P.heliSpin (followed by heliLoad, heliSlap, heliDist, heliRad, heliAz, heliAgl). at: the place (place.js) that brings it to the ears; without one it is panned here
  run(p, idx, dt, fs, wn, aL, aR, send, at) {
    const spin = clamp(p[idx], 0, 1.3), dist = Math.max(2, p[idx + 3]);
    const want = spin > .05 && dist < 1600 ? smooth(.05, .25, spin) : 0;
    this.env += (want - this.env) * (1 - Math.exp(-dt / .04));
    if (this.env < 1e-4) return;
    const sr = this.sr, load = clamp(p[idx + 1], .1, 2.2), slap = clamp(p[idx + 2], 0, 1.5), vRad = clamp(p[idx + 4], -95, 95), az = p[idx + 5], agl = Math.max(0, p[idx + 6]);
    const k = 1 - Math.exp(-dt / .03);
    this.dop += (clamp(C / Math.max(80, C + vRad), .72, 1.38) - this.dop) * k;
    this.ld += (load - this.ld) * k; this.sl += (slap - this.sl) * k;
    const att = 1 / (1 + Math.pow(dist / 26, 1.05)) * (1 - smooth(950, 1550, dist));
    this.gn += (att * this.env - this.gn) * k;
    const fcT = clamp(10500 / (1 + dist / 13 + (dist / 76) ** 2), 180, 10500);
    this.fc += (fcT - this.fc) * k;
    const washWant = smooth(24, 3, agl) * smooth(48, 8, dist) * Math.sqrt(this.ld) * spin;
    this.wg += (washWant - this.wg) * k;
    const glT = side(az + .96), grT = side(az - .96), itdT = clamp(Math.sin(az) * .00028 * sr, -24, 24);
    this.gl += (glT - this.gl) * .06; this.gr += (grT - this.gr) * .06; this.itd += (itdT - this.itd) * .06;

    const rate = spin * this.dop * fs, fM = 19.5 * rate, fT = 69.5 * rate, fE = (3680 + 260 * clamp(this.ld - .5, 0, 1.2)) * rate, fG = (1240 + 45 * this.ld) * rate;
    const dM = fM / sr, dT = fT / sr, dE = TAU * Math.min(fE, sr * .44) / sr, dG = TAU * Math.min(fG, sr * .44) / sr;
    const lpK = 1 - Math.exp(-TAU * this.fc / sr), swLo = 1 - Math.exp(-TAU * 1350 * fs / sr), swHi = 1 - Math.exp(-TAU * 280 * fs / sr), wsLo = 1 - Math.exp(-TAU * 240 * fs / sr), bviLo = 1 - Math.exp(-TAU * 1800 * fs / sr), bviHi = 1 - Math.exp(-TAU * 140 * fs / sr);
    const loadK = .55 + .55 * this.ld, slapAmt = .14 + .22 * clamp(this.ld - .6, 0, 1.4) + 1.45 * this.sl, turbK = (1 - smooth(120, 420, dist)) * (.014 + .011 * this.ld), tailK = .105 * (.55 + .55 * this.ld) * (1 - smooth(260, 800, dist)), swishK = .15 * (.6 + .5 * this.ld) * (1 - smooth(90, 280, dist));
    let phM = this.phM, phT = this.phT, phE = this.phE, phG = this.phG, lp1 = this.lp1, lp2 = this.lp2, sw1 = this.sw1, sw2 = this.sw2, ws1 = this.ws1, ws2 = this.ws2, bvi1 = this.bvi1, bvi2 = this.bvi2, dc = this.dc, di = this.di;
    const del = this.del, gl = this.gl, gr = this.gr, itd = this.itd, g = this.gn * 1.15, wg = this.wg * .24;

    for (let j = 0; j < BL; j++) {
      phM += dM; if (phM >= 1) phM -= 1;
      phT += dT; if (phT >= 1) phT -= 1;
      phE += dE; if (phE >= TAU) phE -= TAU;
      phG += dG; if (phG >= TAU) phG -= TAU;
      const n = wn[j];
      // Main rotor thickness + loading thump (19.5 Hz fundamental + shaped harmonics)
      const aM = TAU * phM, thump = (Math.sin(aM) * .62 + Math.sin(2 * aM - .45) * .34 + Math.sin(3 * aM - .9) * .16 + Math.sin(4 * aM - 1.3) * .07) * .30 * loadK;
      // Bipolar BVI slap pulse: sharp ~4.3 ms positive-then-negative pressure spike once per blade pass
      const u = phM < .085 ? phM / .085 : 1, pulse = phM < .085 ? Math.sin(TAU * u) * Math.exp(-u * 2.4) : 0;
      bvi1 += (pulse - bvi1) * bviLo; bvi2 += (bvi1 - bvi2) * bviHi;
      const bvi = (bvi1 - bvi2) * slapAmt * .85;
      // Broadband trailing-edge blade swish modulated at 19.5 Hz
      sw1 += (n - sw1) * swLo; sw2 += (sw1 - sw2) * swHi;
      const swish = (sw1 - sw2) * (.35 + .65 * Math.pow(.5 + .5 * Math.cos(aM - .8), 2.2)) * swishK;
      // Tail rotor 2-blade buzz at 69.5 Hz + harmonics
      const aT = TAU * phT, tail = (Math.sin(aT) * .55 + Math.sin(2 * aT + .3) * .32 + Math.sin(3 * aT + .6) * .16 + Math.sin(4 * aT) * .08) * tailK;
      // Arriel turbine whine + transmission gear mesh
      // Passing blades shade the turbine. Keep gearbox mesh audible at low power.
      const turb = (Math.sin(phE) * .55 + Math.sin(phG) * .45) * turbK * (.88 + .12 * Math.cos(aM));
      // Ground outwash broadband rumble near the snow
      ws1 += (n - ws1) * wsLo; ws2 += (ws1 - ws2) * wsLo;
      const wash = ws2 * wg * (.82 + .28 * Math.cos(aM));
      // Sum, DC block, and 2-pole distance air-absorption lowpass
      const raw = thump + bvi + swish + tail + turb + wash;
      dc += (raw - dc) * .002;
      const clean = raw - dc;
      lp1 += (clean - lp1) * lpK; lp2 += (lp1 - lp2) * lpK;
      const sig = lp2 * g;
      if (at) { at.x[j] += sig; send[j] += sig * .75; continue; }
      // Short stereo ITD delay + cardioid azimuth panning + valley reverb send
      del[di & 255] = sig;
      const dL = 16 + itd, dR = 16 - itd;
      const iL = Math.floor(di - dL), fL = (di - dL) - iL, sL = del[iL & 255] * (1 - fL) + del[(iL + 1) & 255] * fL;
      const iR = Math.floor(di - dR), fR = (di - dR) - iR, sR = del[iR & 255] * (1 - fR) + del[(iR + 1) & 255] * fR;
      aL[j] += sL * gl; aR[j] += sR * gr; send[j] += sig * .75;
      di++;
    }
    this.phM = phM; this.phT = phT; this.phE = phE; this.phG = phG; this.lp1 = lp1; this.lp2 = lp2; this.sw1 = sw1; this.sw2 = sw2; this.ws1 = ws1; this.ws2 = ws2; this.bvi1 = bvi1; this.bvi2 = bvi2; this.dc = dc; this.di = di;
  }
}
