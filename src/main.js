// Entry point: owns the loop, connects input, world, sound and interface.
import { restoreBoard } from './boardArt.js';
import { Game } from './game.js'; import { LOCATIONS, locSpec, loadBase } from './world.js'; import { Input } from './input.js'; import { Audio } from './audio.js'; import { VIEWS } from './camera.js'; import { SHOTS } from './replay.js';
import { UI, h, rich, fit } from './ui.js'; import { Hud } from './hud.js'; import { Editor } from './editor.js'; import { Lesson, LESSONS } from './lessons.js'; import { MapView } from './map.js'; import { runAt, HARD } from './field.js'; import { loadOpt, saveOpt, mountains, work } from './store.js'; import { clamp } from './util.js'; import { coach, unthrown } from './tricks.js'; import { guard, recall } from './rescue.js'; import { Pace } from './pace.js'; import { probe, choose, correct, look, foresee } from './measure.js'; import { LEVELS, LITE } from './savings.js'; import { Bench } from './bench.js';
import { Scout } from './scout.js'; import { Together } from './together.js'; import { Tour } from './tour.js'; import { runsOf } from './venues.js'; import { OUT } from './terrain.js'; import { LINE, roped } from './render/bounds.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), TEST = Q.has('test'), canvas = $('gl');
const TIPS = ['Look where you want to land. The rider levels toward it.', 'A slow wind-up and a fast throw beats a fast wind-up.', 'Tuck to spin faster. Open up to stop.', 'In a halfpipe, point it further down the hill for speed and further across for time.', 'Pop at the very end of the lip, not on the way up.', 'Press the tail and throw your shoulders to butter out of anything.', 'A small press you can hold looks better than a big one you cannot.', 'Come in low at a rail and its edge stops you. Pop earlier, or higher.', 'Where you throw sets the axis. How hard you throw sets how far you turn.', 'From the middle out is a small throw. From edge to edge is a full one.', 'Hold the left stick to one side above a rail and you land across it.', 'Pump a halfpipe wall: crouch over the flat, stand up as it bends.', 'If an edge washes out, ask for less lean, not more.', 'Save a spawn point above a jump and session it.', 'Found a good spot? Step off and shovel a kicker into it.', 'A kicker needs a steep landing more than it needs height.', 'Land across the slope and the board will catch. Finish the spin or stop early.'];

class App {
  constructor() {
    this.opt = loadOpt(); if (TEST) this.opt.weather = Q.get('wx') || 'place'; if (Q.get('q')) { this.opt.gfx.preset = Q.get('q'); this.opt.gfx.custom = {}; this.opt.gfx.tuned = true; this.opt.gfx.auto = false; } if (LOCATIONS[Q.get('loc')]) this.opt.last = Q.get('loc');
    this.input = new Input(this.opt.input); this.audio = new Audio(this.opt.audio); this.game = new Game(canvas, this.opt); this.gpuName = this.game.e.gpu.replace(/^ANGLE \(|\)$/g, '').split(',').slice(0, 2).join(',').replace(/ Direct3D.*| \(0x.*/, '').replace(/^.*?, /, ''); this.ui = new UI(this); this.hud = new Hud(this); this.editor = new Editor(this); this.map = new MapView(this); this.les = null; this.still = 0; this.testing = false; this.pace = new Pace(this.game, this.opt.gfx); this.ev = [];
    const g = this.game; g.hooks.event = (e, R) => this.event(e, R); g.hooks.edit = dt => this.editor.frame(dt); g.hooks.drop = fresh => { this.hud.clearMsg(); this.fell = false; this.slideSettled = false; this.dunk = 0; if (fresh) { this.score = []; this.finished = false; this.sum = { v: 0, air: 0, falls: 0 }; } };
    g.hooks.inTour = () => !!this.scout?.tr;
    g.hooks.map = dt => this.map.frame(dt); g.hooks.land = () => this.map.grow(); g.hooks.veil = on => { const e = $('fade'); e.style.transition = `opacity ${on ? .2 : .5}s`; e.style.opacity = on ? 1 : 0; }; g.hooks.step = pw => this.audio.step(pw); g.hooks.work = k => { this.audio.work(k); this.input.rumble(k === 'scoop' ? .35 : .1, .25, 60); }; g.hooks.built = ground => { if (this.editor && g.spec.custom) { this.editor.dirty = true; if (ground) this.editor.sculpted = this.editor.painted = true; } if (ground) g.dug = true; this.saveSoon(); }; g.hooks.thud = k => { this.audio.thud(k); this.input.rumble(k, k * .7, 140); }; g.hooks.thrown = why => { this.audio.event({ type: 'bail' }); this.input.rumble(1, .8, 380); this.hud.msg(why, '{a} gets up', 60); };
    guard(this, canvas); addEventListener('visibilitychange', () => { const c = this.audio.c, off = document.hidden; if (off && g.mode === 'ride') this.pause(); if (c && !c.startRendering) (off ? c.suspend() : c.resume()).catch(() => { }); /* the wind would go on howling in a tab nobody looks at */ }); addEventListener('blur', () => { if (g.mode === 'ride' && !TEST) this.pause(); });
    let drag = null; canvas.addEventListener('pointerdown', e => { this.audio.start(); if (g.mode === 'replay' || g.mode === 'ride' && g.on !== 'board') { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } }); canvas.addEventListener('pointermove', e => { if (!drag) return; if (g.mode === 'ride' && g.on === 'foot') { g.walkCam.turn((e.clientX - drag[0]) * .005, (drag[1] - e.clientY) * .004); drag = [e.clientX, e.clientY]; return; } if (g.mode !== 'replay') return; this.orbit((e.clientX - drag[0]) * .006, (drag[1] - e.clientY) * .005); drag = [e.clientX, e.clientY]; }); canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.addEventListener('wheel', e => { if (g.mode === 'replay') this.zoom(-Math.sign(e.deltaY) * .1); }, { passive: true }); canvas.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('keydown', () => this.audio.start(), { once: true });
    this.tour = Tour.load(); this.scout = new Scout(this); this.room = new Together(this);
  }
  // ---- loading
  loader(name, tip, at = '') { const L = $('load'); fit(L.querySelector('h1'), name); L.querySelector('.at').textContent = at; L.querySelector('.tip').textContent = tip || TIPS[Math.random() * TIPS.length | 0]; L.classList.remove('gone'); this.loading = true; }
  step(t) { $('load').querySelector('.step').textContent = t; }
  loaded() { this.scout.survey(); $('load').classList.add('gone'); this.loading = false; this.input.flush(); this.pace.last = 0; this.audio.load(); }
  // the first picture takes longest: the driver is still building shaders and everything goes up to the card. That belongs behind the loading screen, not after it
  async first() { this.map.prime(); for (let i = 0; i < 2; i++) { this.game.frame(1 / 60, this.input.I); await new Promise(r => setTimeout(r)); } }
  async boot() {
    this.loader('Sidecut', TIPS[0]); const g = this.game, first = !this.opt.gfx.tuned; loadBase(this.opt.last).catch(() => { }); /* the mountain's files come in while the shaders are built */ if (!TEST || Q.get('test') === 'ui') requestAnimationFrame(t => this.loop(t)); /* behind the loading screen it only learns how often this screen shows a picture */ await g.init(t => this.step(t), first && this.grade()); restoreBoard(g.mesh); const R = await recall(), there = await this.room.early(); { const s = there || R?.spec || locSpec(this.opt.last), w = s.custom || s.guest ? null : work.load(s.id); s.run = there ? there.run : R?.run ?? this.opt.run; if (w) Object.assign(s, w); g.dug = !!w?.sculpt; await g.load(s, t => this.step(t)); } g.cam.view = this.opt.view % VIEWS.length; this.hud.load(g.T, g.run); if (first) await this.prove(); await this.first();
    if (TEST) { window.g = g; window.app = this; window.I = this.input.I; g.mode = 'ride'; if (Q.get('test') === 'ui') { g.mode = 'menu'; this.ui.open('home'); } } else this.ui.open('home'); this.loaded(); if (there || this.room.asked) this.room.landed(there); else await R?.back(this); window.ok = true;
  }
  // ---- which quality level fits this machine. `auto` stays on until the player picks a level; only then may a loading screen change it
  get size() { const c = this.game.canvas, k = Math.min(devicePixelRatio, this.opt.gfx.dpr ?? 1.5); return Math.max(.1, c.clientWidth * c.clientHeight * k * k / 2073600); }
  get goal() { return 1000 / Math.max(30, Math.min(120, this.opt.gfx.target || 60)); }
  level(preset, lite, top = 3) { Object.assign(this.opt.gfx, { preset, custom: lite ? { ...LITE.custom } : {}, lite: !!lite, auto: true, tuned: true, top }); saveOpt(this.opt); }
  async grade() { try { const v = this.speed = await probe(this.game.e.r), c = choose(v, this.size, this.goal); this.level(c.preset, c.lite); } catch (e) { console.error(e); this.level('medium'); } }
  // a few pictures of the real mountain, still behind the loading screen, show how good that guess was. A machine with more than twice what Ultra needs is let off
  async prove() { const sure = this.speed && this.opt.gfx.preset === 'ultra' && foresee('ultra', this.speed, this.size), g = this.game, gx = this.opt.gfx, idle = { ...this.input.I }, was = g.mode; if (sure && sure.card < this.goal * .4 && sure.main < this.goal * .3) return; for (let k = 0, dir = 0; k < 2; k++) { this.step('Matching graphics to this machine'); g.mode = 'ride'; const m = this.took = await look(g, idle), d = correct({ card: m.card, main: this.speed ? foresee(gx.preset, this.speed).main : m.main, cold: m.main }, gx.preset, this.goal, this.size); g.mode = was; g.e.cut = true; if (!d || d > 0 && dir < 0 || gx.lite || !this.shift(d)) break; dir = d; g.quality(); } } // the browser has not translated the game's own code into its fast form yet, so for the main thread the small measurement counts
  shift(d, top) { const gx = this.opt.gfx, i = LEVELS.indexOf(gx.preset) + d; if (d < 0 ? gx.lite : i > (gx.top ?? 3) && !gx.lite) return false; if (d > 0 && gx.lite) this.level('low', false, top); else this.level(LEVELS[Math.max(0, i)], i < 0, top ?? gx.top); return true; }
  // the last ride showed that this level is too much, or far too little: change it where everything is built anew anyway. Never in the middle of a run, and never when the player chose the level
  regrade() { const gx = this.opt.gfx, d = gx.auto && !this.bench ? this.pace.advice() : 0; if (!d || !this.shift(d, d < 0 ? Math.max(0, LEVELS.indexOf(gx.preset) - 1) : undefined)) return ''; this.game.ready = false; this.game.quality(); return d < 0 ? 'Graphics set lower, so that it runs smoothly.' : 'Graphics set higher. This machine has room for it.'; }
  // two minutes on three mountains, then back to where you were with the result (src/bench.js)
  async benchmark(how) { // how: { places, secs } for a shorter one
    if (this.room.keeps()) return; const g = this.game, back = g.spec; if (this.svT) this.saveWork(); this.audio.engine(0, 0); this.ui.clear(); this.endLesson(); this.testing = false; this.hud.show(false); g.menuPose = false; const line = h('.toast'), b = this.bench = new Bench(this); let r = null; this.ui.root.append(line); this.input.capture = true;
    try { r = await b.run({ ...how, say: (name, part, left) => { line.textContent = `${name}. ${part}, ${left} s left. ${this.input.kind === 'key' ? 'Esc' : 'B'} stops.`; } }); } catch (e) { console.error(e); } line.remove(); await this.load(back.custom && !back.id ? locSpec(this.opt.last) : back); this.bench = null; this.pace.last = 0; this.input.capture = false; g.mode = 'menu'; g.mesh.visible = true; g.e.cut = true; this.hud.show(false); this.hud.clearMsg(); this.ui.open('home'); this.ui.open('settings'); if (r) this.ui.open('bench', this.result = r); else this.ui.toast('Benchmark stopped');
  }
  // the player asks for it in the settings
  async auto() { this.loading = true; this.ui.toast('Measuring this machine', 1500); await new Promise(r => setTimeout(r, 60)); await this.grade(); this.game.quality(); this.loading = false; this.pace.last = 0; }
  async load(spec) { const at = !spec.custom && LOCATIONS[spec.base.loc]; this.loader(spec.name, '', at ? `${at.region}, ${at.elev[0].toLocaleString('en')} to ${at.elev[1].toLocaleString('en')} m` : ''); this.input.capture = false; const news = this.regrade(), w = spec.custom || spec.guest ? null : work.load(spec.id); this.game.dug = !!w?.sculpt; if (w) Object.assign(spec, w); try { await this.game.load(spec, t => this.step(t)); } catch (e) { console.error(e); await this.game.load(locSpec('mammoth'), t => this.step(t)); this.ui.toast('That mountain could not be loaded, so here is Mammoth instead.'); } this.hud.load(this.game.T, this.game.run); await this.first(); this.loaded(); this.room.moved(spec); if (news) this.ui.toast(news, 4000); }

  // ---- flow
  async go(spec, run = 0, drop = null) { if (this.room.keeps(spec)) return; spec.run = run; if (this.svT) this.saveWork(); this.ui.clear(); this.endLesson(); this.testing = false; if (spec.base.type === 'real' && !spec.custom && !spec.guest) { this.opt.last = spec.base.loc; this.opt.run = run; saveOpt(this.opt); } await this.load(spec); const g = this.game, pad = drop && g.T.pads?.find(p => p.id === drop.id); if (drop && !pad) { g.activeDrop = null; g.spawn = { x: drop.x, z: drop.z, h: (drop.yaw || 0) * Math.PI / 180 }; } /* a start on foot or from a lift: no helicopter */ this.ride(undefined, pad); }
  ride(at, pad) { const g = this.game; this.ui.clear(); g.mode = 'ride'; g.mesh.visible = true; this.input.capture = true; this.input.flush(); const hd = pad || !at && !this.les && !TEST && g.activeDrop; if (hd) g.heli.startDrop(hd); else g.drop(at || g.spawn); this.hud.show(true); this.hud.replay(false); if (hd) this.hud.msg('', g.heli.phase === 'hover' ? '{a} jumps out' : '{a} drops in', 3.5); else if (!this.les && !(this.scout.hi && this.scout.free)) this.hud.msg('', 'Lean {ls} to steer, push it forward to get going. {menu} pauses.', 5); this.still = -6; }
  setRun(i) { const g = this.game; g.setRun(i); this.opt.run = g.runI; saveOpt(this.opt); this.hud.load(g.T, g.run); }
  switchTo(i) { this.setRun(i); this.game.activate(null); this.ride(this.game.spawn); }
  best(loc, r) { return this.opt.runs[loc + '/' + r.name]; }
  // what the run was like, for the bottom of the hill
  recap() { const q = this.sum || { v: 0, air: 0, falls: 0 }, b = (this.score || []).reduce((a, t) => !a || t.total > a.total ? t : a, null); return [q.v > 3 && `Top speed ${Math.round(q.v * 3.6)} km/h.`, q.air > .5 && `Longest air ${q.air.toFixed(1)} s.`, b && `Best trick: ${b.name}, ${Math.round(b.total)} points.`, q.v > 3 && (q.falls ? `${q.falls} ${q.falls > 1 ? 'falls' : 'fall'}.` : 'No falls.'), 'You are back at the top.'].filter(Boolean).join(' '); }
  tally(r) { const airs = r.hits === 1 || /pipe/i.test(r.name), seen = {}, top = this.score.filter(t => t.air || !airs).sort((a, b) => b.total - a.total).map(t => { const n = seen[t.name] = (seen[t.name] || 0) + 1; return n > 1 ? { ...t, total: t.total * .75 ** (n - 1), again: true } : t; }).sort((a, b) => b.total - a.total).slice(0, r.hits); return { top, airs, s: Math.round(top.reduce((a, t) => a + t.total, 0) / r.hits) }; }
  // crossing the finish: the best tricks of the run, averaged over how many hits the course has
  finish() {
    { const w = this.scout.now; if (this.scout.finish()) { if (this.scout.now !== w) this.room.ran(this.scout.now.s, this.game.run); return; } } // on a big mountain the judges look at the whole line
    const g = this.game, r = g.run, { top, airs, s } = this.tally(r), key = g.spec.base.loc + '/' + r.name, old = this.opt.runs[key]; this.finished = true; this.room.ran(s, r); const best = g.fromTop && s > (old || 0); if (best) { this.opt.runs[key] = s; saveOpt(this.opt); }
    this.hud.msg(top.length ? `${r.name}: ${s}` : 'Finish', top.length ? `${best && old ? 'Your best here. ' : !best && old ? `Your best here is ${old}. ` : ''}${r.hits > 1 ? `Counts your best ${r.hits} ${airs ? 'airs' : 'tricks'}${top.some(t => t.again) ? ', and a repeated one counts for less' : ''}. ` : ''}Top trick: ${top[0].name}. {y} rides it again.` : 'No tricks landed this time. {y} rides it again.', 9, true);
  }
  resume() { this.ui.clear(); this.game.setup(true); this.game.mode = 'ride'; this.input.capture = true; this.input.flush(); this.hud.show(true); this.pace.last = 0; }
  pause() { if (this.game.mode !== 'ride' || this.loading) return; this.game.mode = 'pause'; this.input.hx.stop(); this.input.capture = false; this.input.flush(); this.hud.show(false); this.ui.open('pause'); }
  // what was shovelled and saved here: built-in mountains keep it beside the mountain, your own mountains keep it inside
  saveSoon() { clearTimeout(this.svT); this.svT = setTimeout(() => this.saveWork(), 900); }
  saveWork() {
    clearTimeout(this.svT); this.svT = 0; const g = this.game, s = g.spec, T = g.T; if (!s || this.loading || s.guest) return; if (s.custom) { if (!s.id || this.testing) return; if (g.dug) { s.sculpt = T.encodeDelta(); s.paint = T.encodePaint(); } mountains.save(s).then(ok => { if (!ok) this.ui.toast('There is no room left in this browser, so this was not saved.'); }).catch(console.error); return; }
    const added = s.features.filter(f => f.dug); if (!added.length && !g.spawns.length && !g.dug) { work.remove(s.id); return; } if (!work.save(s.id, { added, spawns: g.spawns, ...(g.dug ? { sculpt: T.encodeDelta(), paint: T.encodePaint() } : {}) })) this.ui.toast('There is no room left in this browser, so this was not saved.');
  }
  get worked() { const g = this.game; return !g.spec.custom && !g.spec.guest && (g.dug || g.spec.features.some(f => f.dug)); }
  async clearWork() {
    if (!this.worked) return;
    const g = this.game, id = g.spec.id;
    clearTimeout(this.svT);
    this.svT = 0; // go() would otherwise save the old terrain again before reloading.
    g.works.touched = false;
    if (g.spawns.length) work.save(id, { added: [], spawns: g.spawns });
    else work.remove(id);
    await this.go(locSpec(g.spec.base.loc), g.runI);
  }
  async quit() { this.scout.tr = null; if (this.svT) this.saveWork(); this.audio.engine(0, 0); this.ui.clear(); this.endLesson(); this.testing = false; const g = this.game; this.hud.show(false); if (g.spec.custom && !g.spec.id && !this.room.on) { await this.load(locSpec(this.opt.last)); } g.menuPose = false; g.mode = 'menu'; g.mesh.visible = true; g.e.cut = true; this.input.capture = false; this.ui.open('home'); }
  backFrom(name) { if (name === 'pause' || name === 'tour' && this.game.mode === 'pause') this.resume(); }
  // the next run of the freeride tour: to the face if you are not there, and to its gate
  async tourRide() { const id = this.tour.stop; if (this.room.keeps(locSpec(id))) return; const i = runsOf(LOCATIONS[id], this.game.T.pathX).findIndex(r => r.free); let F; try { F = await (await fetch(`./assets/lines/${id}.json`)).json(); } catch (e) { console.error(e); this.ui.toast('The runs of the other riders could not be loaded.'); return; } if (this.game.spec.id === 'loc-' + id && !this.game.dug) { this.scout.join(this.tour, id, F); this.testing = false; this.endLesson(); this.opt.last = id; this.switchTo(i); } else { this.scout.tr = null; const p = locSpec(id); this.scout.wait4 = () => this.scout.join(this.tour, id, F); await this.go(p, i); } }
  results() { this.game.mode = 'pause'; this.input.capture = false; this.input.flush(); this.hud.show(false); this.ui.open('tour'); }
  screen(name) {
    const riderMenu = name === 'rider' || name === 'colors';
    // Send one finished look to the room, never a stream of slider positions.
    if (this.game.riderMenu && !riderMenu && name !== 'studio') this.room.shareLook();
    this.game.inspectGear = null;
    this.game.riderMenu = riderMenu;
    this.game.menuCam = riderMenu ? { yaw: 4.75, d: 4.0, h: .05, x: -1.2, fov: 40, y: .06, swing: .95, fill: 1.5 } : { yaw: .3, d: 4.6, h: .3, x: -1, fov: 40, y: .2, swing: .1, fill: 0 };
  }
  async lesson(i) { if (this.room.keeps()) return; const L = LESSONS[i], at = L.loc || 'mammoth'; this.ui.clear(); this.testing = false; if (this.game.spec.id !== 'loc-' + at) { this.opt.last = at; saveOpt(this.opt); await this.load(locSpec(at)); } if (L.event) this.setRun(this.game.runs.findIndex(r => L.event.test(r.name))); this.game.settle(true); this.les = new Lesson(i); this.game.mode = 'ride'; this.game.mesh.visible = true; this.input.capture = true; this.input.flush(); this.les.start(this.game); this.hud.show(true); this.hud.lesson(this.les); }
  endLesson() { this.les = null; this.game?.settle(false); this.hud.lesson(null); this.game?.home(); }
  replay() { const g = this.game; if (!g.startReplay()) return; this.ui.clear(); this.input.flush(); this.hud.show(false); this.hud.replay(true); this.input.capture = true; g.works.hide(); this.audio.engine(0, 0); document.activeElement?.blur?.(); }
  endReplay() { const g = this.game; if (g.mode !== 'replay') return; g.mode = 'ride'; g.cam.snap = g.walkCam.snap = true; g.e.cut = true; g.fx.clear(); g.sled.draw(); this.audio.engine(0, 0); this.hud.replay(false); this.hud.show(true); this.input.flush(); }
  rate(d) { const R = [.1, .25, .5, 1], r = this.game.rp, i = R.indexOf(r.rate); r.rate = R[(i + d + 4) % 4]; }
  orbit(x, y) { const r = this.game.rp; if (r.auto) { const f = this.game.free; r.cam = this.game.shotCam = 'Orbit'; r.zoom = 1; this.game.film.live = null; f.from(this.game.e.cam); r.yaw = f.yaw; r.pitch = clamp(f.pitch, -1.2, .3); r.dist = clamp(f.p.distanceTo(this.game.focus), 2.5, 9); } r.yaw += x; r.pitch = clamp(r.pitch + y, -1.4, .5); }
  shot(d = 1) { const g = this.game, r = g.rp, n = SHOTS[(SHOTS.indexOf(r.cam) + d + SHOTS.length) % SHOTS.length]; r.zoom = 1; if (n === 'Orbit') this.orbit(0, 0); else r.cam = g.shotCam = n; g.e.cut = true; }
  zoom(k) { const r = this.game.rp; if (r.auto) r.zoom = clamp(r.zoom * (1 + k), .5, 4); else r.dist = clamp(r.dist * (1 - k), 1.6, 40); }
  seek(t, play = false) { const r = this.game.rp; r.t = clamp(t, 0, r.len); r.play = play; if (r.t < r.from) r.from = r.t; }
  // to the trick before or after this moment, with a little of the run-in
  jump(d) { const r = this.game.rp, L = r.marks.map(m => Math.max(0, m.a - 1.6)), i = d < 0 ? L.findLastIndex(t => t < r.t - .8) : L.findIndex(t => t > r.t + .05); if (i >= 0) this.seek(L[i], r.play); else if (d < 0) this.seek(0, r.play); }
  fork(spec) { const g = this.game, live = spec === g.spec && g.dug ? { sculpt: g.T.encodeDelta(), paint: g.T.encodePaint() } : {}; return { ...spec, ...live, spawns: structuredClone((spec.spawns || []).filter(s => Math.abs(s.x) < 500 && Math.abs(s.z) < 1010)), id: undefined, custom: true, name: spec.custom ? spec.name : spec.name + ' remix', features: spec.features ? structuredClone(spec.features.filter(f => !f.dug || Math.abs(f.x) < 505 && Math.abs(f.z) < 1018)) /* your own mountain is the first field */ : spec.features, env: { ...spec.env }, trees: { ...spec.trees }, groom: { ...spec.groom }, base: { ...spec.base } }; }
  async edit(spec) { if (this.room.keeps()) return; if (this.svT) this.saveWork(); this.game.heli.reset(); this.game.park(); if (this.game.sled) this.game.sled.visible = false; this.audio.engine(0, 0); this.ui.clear(); this.endLesson(); this.hud.show(false); if (spec) await this.load(spec); this.testing = false; this.editor.open(!!spec); }
  test(at) { this.testing = true; this.editor.close(); this.ride(at); this.hud.msg('', 'Test ride. {b} takes you back to the editor.', 4); }

  // ---- things that happen on the snow
  event(e, R) {
    this.audio.event(e, R); this.ev.push(e); const r = this.input; if (this.sum) { if (e.type === 'land') this.sum.air = Math.max(this.sum.air, e.air); else if (e.type === 'bail') this.sum.falls++; }
    if (e.type === 'land' && e.air > .5) this.advise(R); if (e.type === 'wet' && !(this.dunk > 0) && !this.fell) { this.dunk = 1.2; const k = { sea: 'In the sea', fjord: 'In the fjord', lake: 'In the lake' }[this.game.spec.water?.kind || 'sea']; this.hud.msg(k, `The water stopped you. Back to ${this.spot}.`, 60); } r.hx.event(e, R); if (e.type === 'land' || e.type === 'railOn' || e.type === 'bail') r.letGo();
    if (e.type === 'whumpf') this.hud.msg('Whumpf', 'The snow dropped a little under you. There is a weak layer below.', 3);
    else if (e.type === 'cracks') this.hud.msg('The snow is cracking', 'It sounds hollow. One more hard landing or slash here can set it off.', 3.4);
    else if (e.type === 'slab') this.hud.msg('Slab release', `${{ landing: 'Your landing broke it loose. ', slash: 'Your slash broke it loose. ' }[e.by] || ''}Ride out to the side. {rb} pulls the airbag.`, 3.6);
    else if (e.type === 'slabOut') this.hud.msg('You rode out of it', '', 2.2);
    else if (e.type === 'airbag') this.hud.msg('Airbag deployed', 'Keeps you high in the slide', 3.2);
    else if (e.type === 'bail') { const sl = this.game.T.slides.feel.d > .04 || /sluff|avalanche|slab/.test(e.why || ''); this.hud.msg(e.why, sl ? (this.game.bagT > 0 ? `Airbag deployed. {y} goes back to ${this.spot}` : `{rb} pulls airbag, {y} goes back to ${this.spot}`) : this.testing ? `{a} gets up, {y} goes back to ${this.spot}, {b} opens the editor` : `{a} gets up, {y} goes back to ${this.spot}`, 60, false, sl ? '' : coach(e.why, e.res)); }
  }
  // after a jump where the throw came to nothing: why. Not every time
  advise(R) { const t = unthrown(R), now = performance.now(); if (!t || now - (this.said || -1e9) < 9000 || this.les?.done) return; const n = this.tips ||= {}; if ((n[t] = (n[t] || 0) + 1) > (this.les ? 9 : 4)) return; this.said = now; this.hud.msg('', t, 4); }
  get spot() { return this.game.marker ? 'your spawn point' : this.game.run ? 'the start' : 'the top'; }
  land(t) {
    if (t.more) { const q = this.score?.at(-1); if (q) Object.assign(q, { name: t.name, total: t.total }); return this.hud.trick(t, this.game.out.line || [t]); } // the same trick, with what the feet did after it
    this.room.trick(t); this.score?.push({ name: t.name, total: t.total, air: t.amp > 0 }); const o = this.opt, b = o.book[t.name] ||= { n: 0, best: 0 }, S = o.style; b.n++; const pb = t.total > b.best && b.n > 1; b.best = Math.max(b.best, t.total); if (t.rail) S.rail++; else if (/Butter|Press/.test(t.name)) S.butter++; else { if (t.rot >= 180) S.spin++; if (/Cork|Rodeo|Misty|Flip|flip|Wildcat|Tamedog|Off-axis/.test(t.name)) S.flip++; if (t.g?.length) S.grab++; } if (/^(Switch|Cab|Half Cab)/.test(t.name)) S.switch++; saveOpt(o);
    this.hud.trick(pb ? { ...t, land: t.land + ', your best yet' } : t, this.game.out.line || [t]);
  }
  lessonDone() { const L = this.les; this.opt.lessons[L.L.id] = true; saveOpt(this.opt); this.input.rumble(.2, .6, 200); const last = L.i === LESSONS.length - 1; this.hud.msg('Got it', last ? 'That is everything. The rest is practice. {a} rides on.' : `{a} starts “${LESSONS[L.i + 1].name}”, or keep riding this one.`, 60); }

  // ---- per frame
  rideInput(I, dt) {
    const g = this.game, p = this.input, R = g.rider; if (p.take('menu')) { this.pause(); return; } if (p.lost) { p.lost = false; this.pause(); this.ui.toast('Controller disconnected'); return; }
    if (g.on === 'heli') { if (p.take('up')) { g.heli.cancel(); this.map.open(); return; } if (p.take('a')) g.heli.skip(true); return; }
    if (p.take('view')) { this.replay(); return; } if (p.take('b') && this.testing) { this.edit(null); return; } if (p.take('y')) { g.drop(); return; } if (p.take('up')) { if (this.les) g.drop(g.spawn); else this.map.open(); return; } if (p.take('down') && !this.les) this.spawnHere();
    if (this.dunk > 0 && (this.dunk -= dt) <= 0) { this.dunk = 0; this.fade(() => g.drop()); } if (this.scout.riding(p) || this.room.riding(p)) return;
    const alt = I.alt && !this.alt0; this.alt0 = I.alt; if (p.take('x')) { this.swap(); return; } if (this.off > 0) { this.off -= dt; if (g.on === 'sled') { I.lt = 1; I.rt = 0; if (g.dismount()) this.off = 0; } else if (g.on !== 'board' || R.mode === 'bail') this.off = 0; else { if (R.mode === 'ground') { I.lt = 1; I.lx = I.ly = 0; } if (g.stepOff() === 'ok') { this.off = 0; this.audio.work('pat'); } } } if (g.on === 'foot' && this.foot(p, alt)) return; if (g.on === 'fall') { if (p.take('a')) this.wantUp = true; if (this.wantUp && g.bailT > .7) { this.wantUp = false; g.standUp(); } return; }
    if (g.on === 'board') { this.still = g.rider.speed < .6 && g.rider.mode === 'ground' ? this.still + dt : Math.min(this.still, 0); if (this.still > 3 && !this.les && !this.tipped) { this.tipped = true; this.hud.msg('', '{x} steps off your board, so you can walk around and shovel a jump. {up} opens the mountain map.', 7); } }
    const c = (p.take('right') ? 1 : 0) - (p.take('left') ? 1 : 0); if (c) { g.cam.view = this.opt.view = (g.cam.view + c + VIEWS.length) % VIEWS.length; g.cam.snap = true; g.e.cut = true; saveOpt(this.opt); this.hud.msg('', VIEWS[g.cam.view].name + ' camera', 1.4); }
    const a = p.take('a'); if (a && this.les?.done) { const i = this.les.i + 1; if (i < LESSONS.length) this.lesson(i); else { this.endLesson(); this.hud.clearMsg(); } return; }
    { const sl = g.T.slides, caught = R.mode === 'bail' && (g.rag.wet > .04 || /sluff|avalanche|slab/.test(R.why || ''));
      if (g.bagT <= 0 && (caught || R.mode === 'ground' && (sl.feel.d > .08 || sl.feel.swept > .35 || sl.feel.plate >= 0)) && (I.grab || p.take('rb'))) g.pullBag();
      if (R.mode !== 'bail') { this.wantUp = false; this.slideSettled = false; }
      else { const moving = caught && g.rag.speed > .9 && (sl.plates.moving > 0 || sl.at(g.rag.x[0].x, g.rag.x[0].z).h > .06);
        if (caught && !moving && g.bailT > .9 && !this.slideSettled) { this.slideSettled = true; this.hud.msg(g.buried > .25 ? `Buried ${g.buried.toFixed(1)} m` : g.bagT > 0 ? 'On the surface' : 'Slide stopped', g.buried > .25 ? `{a} digs out, {y} goes back to ${this.spot}` : `{a} gets up, {y} goes back to ${this.spot}`, 60); }
        if (a) this.wantUp = true; /* pressed too early still counts: you get up as soon as you can */ if (this.wantUp && g.bailT > .7 && (!moving || g.bailT > 1.8)) { this.wantUp = false; g.recover(); return; } } }
    this.edge(dt);
  }
  // Past the side of the field the mountain goes on. At the rope you are told, and well beyond it you are fetched. Past the bottom the run ends when you have run it out
  edge(dt) {
    if (this.fell) return; if (this.game.land.on) return this.farRim();
    const g = this.game, h = g.here, o = g.T.beyond(h.x, h.z), foot = -1003 - h.z, low = foot > 0 && Math.abs(h.x) < 512, down = h.down; if (this.fell) return; if (o < 120) this.rim = false; if (foot < 0) { this.low = false; this.slow = 0; }
    if (!low && o > LINE - 34 && !this.rim && !down) { this.rim = true; const lifts = roped(g.spec); this.hud.msg(lifts ? 'Ski area boundary' : 'Last wands', `${lifts ? 'Nobody checks the snow beyond the rope' : 'The guide goes no further'}. Turn back toward the runs, or press {y} to go back to ${this.spot}.`, 6); }
    if (low && !this.low && !down && g.on !== 'foot') { this.low = true; this.hud.msg('Bottom of the run', 'Let it run out.', 3); } if (low && !down && g.on === 'board') this.slow = h.speed < 2.5 ? (this.slow || 0) + dt : 0;
    if (g.on === 'foot' || g.on === 'heli' || down || !(o > OUT || low && this.slow > .7)) return; this.fetch(low ? 'Bottom of the run' : 'Brought back');
  }
  // where the whole mountain is open there is no rope. Only where the survey ends, kilometres out, somebody comes and gets you
  // riding onto a run of the resort: it says which one
  trail(dt) {
    const g = this.game, L = g.land; this.trT = (this.trT || 0) + dt; if (this.trT < .4) return; const D = this.trT; this.trT = 0; if (!L.on || g.on === 'foot' || g.on === 'heli' || this.les || g.run && L.inside0(g.here) || g.rider.mode === 'bail') { this.trN = null; return; }
    const h = g.here, r = runAt(L.B, h.x, h.z), n = r?.n || ''; if (n !== this.trN) { this.trN = n; this.trS = 0; return; } this.trS += D; if (n && n !== this.trOn && this.trS > .7 && h.speed > 2) { this.trOn = n; this.hud.msg(n, HARD[r.d][0].toUpperCase() + HARD[r.d].slice(1), 2.6); } if (!n && this.trS > 12) this.trOn = null;
  }
  farRim() {
    const g = this.game, h = g.here, r = g.land.room(h.x, h.z); if (r > 420) this.rim = false; else if (r < 330 && !this.rim && !h.down) { this.rim = true; this.hud.msg('The map ends here', `You have ridden right across it. Turn back, or press {y} to go back to ${this.spot}.`, 6); }
    if (r < 70 && g.on !== 'heli' && !h.down) this.fetch('Brought back');
  }
  fetch(why) {
    const g = this.game; { this.fell = true; const say = this.recap(); if (g.activeDrop && !this.les && (g.activeDrop || !g.spec.lifts)) { this.hud.msg('Helicopter inbound', '{a} skips to the top', 4); g.heli.startPickup(() => this.fade(() => { if (g.activeDrop) g.heli.startDrop(g.activeDrop); else g.drop(g.spawn); this.hud.msg('Back at the top', say, 6, true); })); } else this.fade(() => { g.drop(g.spawn); this.hud.msg(why, say, 6, true); }); }
  }
  spawnHere() { const s = this.game.setMarker(); if (!s) return; this.hud.msg('', `Spawn point ${s.n} saved. {y} brings you back here, {up} shows them all.`, 3); if (this.audio.on) this.audio.ring(880, .25, .06); this.saveSoon(); }
  swap() { // step off, strap in, or get off the snowmobile
    const g = this.game; if (this.les) { this.hud.msg('', 'Leave the lesson first, then you can get off your board. {menu} pauses.', 3); return; } this.hud.clearMsg();
    if (g.on === 'board') { const r = g.stepOff(); if (r === 'fast' && !(this.off > 0)) { this.off = 6; this.hud.msg('', 'Stopping to step off. {x} again keeps riding.', 2.6); } else if (r === 'fast') this.off = 0; else if (r === 'ok') this.audio.work('pat'); }
    else if (g.on === 'foot') { g.strapIn(); this.audio.work('pat'); this.hud.msg('', 'Strapped in. Push {ls} forward to set off.', 2.5); } else if (g.on === 'sled' && !g.dismount()) { if (g.sled.speed < 6) this.off = 3; /* nearly stopped: it brakes the rest by itself, also where the slope is steep */ else this.hud.msg('', 'Slow down to get off. {lt} brakes.', 2.2); }
  }
  foot(p, alt) {
    const g = this.game, W = g.walk; if (p.take('a')) { W.tool = !W.tool; W.act = -1; if (!W.tool) { g.works.settle(); g.works.hide(); } this.audio.tick(); }
    if (W.tool) { const c = (p.take('right') || p.kind !== 'key' && p.take('rb') ? 1 : 0) - (p.take('left') ? 1 : 0); if (c) { g.works.cycle(c); this.audio.tick(); } p.take('r3'); return false; }
    if (alt) { const r = g.callSled(); if (r === 'call') { this.hud.msg('', 'Your snowmobile is here. {lb} next to it gets on.', 3.5); if (this.audio.on) this.audio.puff(700, .5, .4, .3); } else { this.audio.tick(); this.hud.msg('', '{rt} drives, {lt} brakes and reverses, {ls} steers, {x} gets off.', 4); } return true; }
    p.take('left'); p.take('right'); return false;
  }
  fade(f) { const e = $('fade'); e.style.transition = 'opacity .28s'; e.style.opacity = 1; setTimeout(() => { f(); e.style.transition = 'opacity .5s'; e.style.opacity = 0; }, 300); }
  replayInput(I, dt) {
    const g = this.game, p = this.input, r = g.rp; if (p.take('b') || p.take('menu') || p.take('view')) { this.endReplay(); return; } if (p.take('a')) r.play = !r.play; const key = p.kind === 'key'; if (p.take('x') || key && p.take('right')) this.shot(1); { const u = p.take('up'), d = p.take('down'); /* T is the one before and M the one after */ if (key ? d : u) this.jump(-1); if (key ? u : d) this.jump(1); } p.hit.left = p.hit.right = false;
    { const f = (p.held.right || p.k.has('Period') || p.tap.has('Period') ? 1 : 0) - (p.held.left || p.k.has('Comma') || p.tap.has('Comma') ? 1 : 0); if (!f) this.fs = 0; else { if (!this.fs || this.fs > .4) this.seek(r.t + f / 60); this.fs = (this.fs || 0) + dt; } } // one picture at a time, or held down
    if (p.kind !== 'key') { if (p.take('lb')) this.rate(-1); if (p.take('rb')) this.rate(1); } else { if (p.k.has('KeyQ')) { p.k.delete('KeyQ'); this.rate(-1); } if (p.k.has('KeyE')) { p.k.delete('KeyE'); this.rate(1); } }
    if (Math.abs(I.lx) > .15) this.seek(r.t + I.lx * Math.abs(I.lx) * dt * 3); if (Math.hypot(I.rx, I.ry) > .15) this.orbit(I.rx * dt * 2, I.ry * dt * 1.4); const z = I.rt - I.lt; if (Math.abs(z) > .1) this.zoom(z * dt * 1.4); this.hud.updateReplay();
  }
  loop(t) {
    requestAnimationFrame(q => this.loop(q)); if (this.bench) return; const P = this.pace, el = P.due(t, this.loading || document.hidden); if (!el) return; this.game.late = clamp(el / 1000 - .1, 0, .15); /* a slow computer drops frames, it does not slow gravity down */ P.begin(); this.tick(Math.min(el / 1000, .1)); P.end(el);
  }
  tick(dt) {
    const g = this.game, I = this.input.poll(dt); if (this.ui.active) this.ui.update(dt); else if (g.mode === 'ride') this.rideInput(I, dt); else if (g.mode === 'replay') this.replayInput(I, dt); else if (g.mode === 'map') this.map.input(I, dt); if (this.loading) return; this.ev.length = 0;
    const active = g.mode === 'ride' && !this.ui.active; if (!this.ui.solid || this.room.on) g.frame(dt, I); this.ui.late?.(); if (active && g.mode === 'ride') { const tr = g.out.trick, rv = g.out.review; if (tr) this.land(tr); if (rv) { this.hud.review(rv); g.out.review = null; } if (g.run && !this.finished && !this.les && g.on === 'board' && g.rider.mode === 'ground' && g.run.done(g.rider.p.x, g.rider.p.z)) this.finish(); if (g.on === 'board' && this.les?.update(g.rider, dt, this.ev, tr)) this.lessonDone(); this.trail(dt); if (g.on === 'board') { if (this.sum) this.sum.v = Math.max(this.sum.v, g.rider.speed); } this.hud.update(dt, I); g.out.trick = null; }
    this.scout.tick(dt, active && g.mode === 'ride');
    this.input.riding = g.mode === 'ride' && g.on === 'board'; this.input.feel(active && this.input.riding ? g.rider : null, dt, g.T, g.rag); this.audio.frame(this, dt);
  }
}

const app = new App(); app.boot().catch(e => {
  console.error(e); const L = $('load'); L.classList.remove('gone'); fit(L.querySelector('h1'), 'Cannot start'); L.querySelector('.step').textContent = document.createElement('canvas').getContext('webgl2') ? 'Something failed while starting. Reload to try again.' : 'It needs WebGL 2 with hardware acceleration. Update the browser or turn on hardware acceleration in its settings.'; L.querySelector('.tip').textContent = '';
});
