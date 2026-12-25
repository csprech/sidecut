// Where the mountains are on the earth: position, kind, snow climate, time of day and sun. No drawing here, so tests can use it without a browser.
import { FACTS } from './profiles.js';
const RAD = Math.PI / 180;

// what a place is for. A place file can say kind itself; otherwise a contest venue, a hill with a groomed run, or everything else
export const KINDS3 = [['park', 'Park'], ['contest', 'Contest'], ['big', 'Big mountain']];
export const kindOf = L => L.kind || (/^(wild|x|oly)$/.test(L.set) ? 'contest' : L.spec?.groom?.width > 0 ? 'park' : 'big');

// snow climates as avalanche services use them (Roch 1949, LaChapelle 1966, McClung and Schaerer 2006), and polar for the ice caps. In a few words what that means for a rider
export const CLIMATES = { maritime: ['Maritime', 'Deep and heavy. Sticks to steep ground and settles fast.'], transitional: ['Transitional', 'Between sea and inland: deep, colder, layered.'], continental: ['Continental', 'Thin, cold and dry. Weak layers last for weeks.'], polar: ['Polar', 'Cold and hard, carved by wind.'] };
// time zone and snow climate. New places can give tz and climate in their own file
const AT = {
  mammoth: ['America/Los_Angeles', 'maritime'], laax: ['Europe/Zurich', 'transitional'], whistler: ['America/Vancouver', 'maritime'], niseko: ['Asia/Tokyo', 'maritime'], thompson: ['America/Anchorage', 'maritime'], jackson: ['America/Denver', 'transitional'], baldface: ['America/Vancouver', 'transitional'],
  selector: ['America/Denver', 'transitional'], montana: ['America/Vancouver', 'transitional'], aspen: ['America/Denver', 'continental'], livigno: ['Europe/Rome', 'continental'], genting: ['Asia/Shanghai', 'continental'], phoenix: ['Asia/Seoul', 'continental'], rosa: ['Europe/Moscow', 'maritime'],
  haines: ['America/Juneau', 'maritime'], corbets: ['America/Denver', 'transitional'], palisades: ['America/Los_Angeles', 'maritime'], timberline: ['America/Los_Angeles', 'maritime'], meadows: ['America/Los_Angeles', 'maritime'], portillo: ['America/Santiago', 'transitional'], verbier: ['Europe/Zurich', 'transitional'], chamonix: ['Europe/Paris', 'transitional'],
  lofoten: ['Europe/Oslo', 'maritime'], iceland: ['Atlantic/Reykjavik', 'maritime'], greenland: ['America/Nuuk', 'polar'], toubkal: ['Africa/Casablanca', 'transitional'], kamchatka: ['Asia/Kamchatka', 'maritime'], annapurna: ['Asia/Kathmandu', 'continental'], rishiri: ['Asia/Tokyo', 'maritime'], aoraki: ['Pacific/Auckland', 'maritime'], antarctica: ['America/Punta_Arenas', 'polar'],
};
export const climateOf = (id, L) => CLIMATES[L.climate] || CLIMATES[AT[id]?.[1]] || CLIMATES.transitional;
// latitude and longitude in radians, and the compass direction of the way down
export function whereIs(id, L) { const at = FACTS[id]?.at || [L.lat, L.lon ?? 0, 0]; return { lat: (L.lon != null ? L.lat : at[0]) * RAD, lon: (L.lon ?? at[1]) * RAD, bearing: at[2] || 0 }; }

// direction from the middle of the earth to the sun, fixed to the turning earth. Good to about a hundredth of a degree (low precision formulas of the Astronomical Almanac)
export function sunAt(t = Date.now()) {
  const d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * RAD, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD, dec = Math.asin(Math.sin(e) * Math.sin(l)), lon = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) - (280.46061837 + 360.98564736629 * d) * RAD;
  return [Math.cos(dec) * Math.cos(lon), Math.cos(dec) * Math.sin(lon), Math.sin(dec)];
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; export const compass = deg => COMPASS[Math.round((deg % 360 + 360) % 360 / 45) % 8];
// how high the sun stands over a place and from where it shines, in degrees
export function sunOver(lat, lon, t = Date.now()) {
  const s = sunAt(t), sl = Math.sin(lat), cl = Math.cos(lat), so = Math.sin(lon), co = Math.cos(lon), up = cl * co * s[0] + cl * so * s[1] + sl * s[2], e = -so * s[0] + co * s[1], n = -sl * co * s[0] - sl * so * s[1] + cl * s[2];
  return { alt: Math.asin(up) / RAD, az: (Math.atan2(e, n) / RAD + 360) % 360 };
}
// the next time the sun crosses the horizon (its upper edge, with the bend of the air: -0.83 degrees), or null when it does not within a day
export function sunTurns(lat, lon, t = Date.now()) {
  const up = q => sunOver(lat, lon, q).alt > -.833, was = up(t); for (let i = 1; i <= 144; i++) { let b = t + i * 6e5; if (up(b) === was) continue; let a = b - 6e5; while (b - a > 2e4) { const m = (a + b) / 2; if (up(m) === was) a = m; else b = m; } return { t: b, rises: !was }; } return null;
}
const fmt = {}; export function clockAt(id, L, t = Date.now()) { const tz = L.tz || AT[id]?.[0]; try { return (fmt[tz] ||= new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).format(t); } catch { const m = Math.round(t / 6e4 + whereIs(id, L).lon / RAD * 4), q = (m % 1440 + 1440) % 1440; return `${String(q / 60 | 0).padStart(2, '0')}:${String(q % 60).padStart(2, '0')}`; } }
export function sunLine(id, L, t = Date.now()) { const { lat, lon } = whereIs(id, L), s = sunOver(lat, lon, t), n = sunTurns(lat, lon, t); if (s.alt > -.833) return `${Math.max(0, Math.round(s.alt))}° up, ${compass(s.az)}`; return n ? `Down until ${clockAt(id, L, n.t)}` : 'Down all day'; }
export const dark = (q, t = Date.now()) => sunOver(q.lat, q.lon, t).alt < -.833; // the sun is down there
const dms = (v, a, b) => { const q = Math.abs(v) / RAD, d = Math.floor(q), m = Math.floor((q - d) * 60); return `${d}°${String(m).padStart(2, '0')}′ ${v < 0 ? b : a}`; }; export const coords = (lat, lon) => `${dms(lat, 'N', 'S')}  ${dms(lon, 'E', 'W')}`;
export const far = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a.lat) * Math.sin(b.lat) + Math.cos(a.lat) * Math.cos(b.lat) * Math.cos(a.lon - b.lon))); // km over the ground
