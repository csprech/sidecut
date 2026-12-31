// Where the freeride contest of a big mountain starts and ends: the gate stands where the best line of the face begins, and the finish where the steep ground is over. No interface code here.
// from: the line whose start has the gate. to: another line whose lower part leads to the finish. end: the finish lies here (z), before the long flat way out
const GATES = {
  haines: { from: 'Long rib' }, corbets: { from: 'Corbet’s Couloir', to: 'S&S Couloir' }, palisades: { from: 'McConkey’s', end: -200 }, timberline: { from: 'Mile Canyon' }, meadows: { from: 'Rock Bands' }, portillo: { from: 'Super C' },
  verbier: { from: 'Straight Down' }, chamonix: { from: 'Under the bridge' }, lofoten: { from: 'South gully', end: -440 }, iceland: { from: 'Basalt ribs', end: -340 }, greenland: { from: 'Under the wall' }, toubkal: { from: 'The black couloir' },
  baker: { from: 'Gabl’s' }, kickinghorse: { from: 'Terminator Ridge' }, fieberbrunn: { from: 'East shoulder' }, hakuba: { from: 'The north ridge' },
  bigsky: { from: 'Big Couloir', end: 330 }, stanton: { from: 'South ribs' }, valdisere: { from: 'Couloir de la Table', end: 120 },
  catedral: { from: 'Under the clouds', end: -200 }, gulmarg: { from: 'Shaggy’s Face' }, treble: { from: 'Gunbarrel' }, hemsedal: { from: 'Off the Tinden' }, vail: { from: 'Under High Noon', end: -560 }, zermatt: { from: 'Rothorn direct', end: 60 },
  solden: { from: 'Under the gondola' }, lesarcs: { from: 'Robert Blanc direct' }, snowbird: { from: 'Great Scott' }, sunshine: { from: 'Delirium Dive' }, nozawa: { from: 'Off the Skyline' },
  kamchatka: { from: 'Straight down' }, annapurna: { from: 'East couloir' }, rishiri: { from: 'Straight from the North Peak' }, aoraki: { from: 'The castle' }, antarctica: { from: 'The headwall' },
};
export function gateOf(id, L) {
  const G = GATES[id], a = G && L.runs?.find(r => r.name === G.from), b = G?.to && L.runs.find(r => r.name === G.to); if (!a?.pts) return null; let P = a.pts.map(p => [...p]); if (b) P.push(...b.pts.filter(p => p[1] < P.at(-1)[1] - 15));
  if (G.end !== undefined) { const i = P.findIndex(p => p[1] <= G.end); if (i > 0) { const [ax, az] = P[i - 1], [bx, bz] = P[i], t = (az - G.end) / (az - bz || 1); P = [...P.slice(0, i), [Math.round(ax + (bx - ax) * t), G.end]]; } } return { pts: P, ...(a.h !== undefined ? { h: a.h } : {}) };
}
