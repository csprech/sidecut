// A graphics driver finishes a shader only when something is drawn with it. Left alone, the first slab that broke stopped the picture for nearly half a second, twice, and so did the first helicopter.
// So behind the loading screen everything that can come into view is drawn once, visible or not: one triangle of one copy, cut down to a single pixel, into the kind of picture it is drawn into later.
// e: the engine, more: scenes of single parts, each as [scene, camera, target]
// only: this one thing of the main scene and nothing else, when its shader came later than the others
export function firstDraw(e, ground, more = [], only = null) {
  const r = e.r, tm = e.tm, up = !!e.q.up && !only; if (up) { tm.warm(ground); tm.hot = true; } const scenes = only ? [[e.scene, e.cam, e.main]] : [[e.scene, e.cam, e.main], [e.shadowScene, e.lcam[0], e.shadow], up && [tm.scene, e.cam, e.vel], e.fxOn && [e.fxScene, e.cam, e.comp], ...more].filter(Boolean);
  const was = r.getRenderTarget(), auto = r.autoClear, back = []; r.autoClear = false;
  for (const [scene, cam, target] of scenes) {
    if (!target) continue; const sc = target.scissor.clone(), on = target.scissorTest;
    scene.traverse(o => {
      if (o === scene) return; back.push([o, 'visible', o.visible], [o, 'frustumCulled', o.frustumCulled]); o.visible = true; o.frustumCulled = false; const g = o.geometry; if (!g) return; if (o.userData.late || only && o !== only || !(g.index?.count || g.attributes.position?.count)) { o.visible = false; return; }
      if (!Array.isArray(o.material)) { back.push([g, 'drawRange', g.drawRange]); g.drawRange = { start: 0, count: 3 }; } if (g.isInstancedBufferGeometry) { back.push([g, 'instanceCount', g.instanceCount]); g.instanceCount = 1; } if (o.isInstancedMesh) { back.push([o, 'count', o.count]); o.count = 1; }
    });
    target.scissor.set(0, 0, 1, 1); target.scissorTest = true; r.setRenderTarget(target); r.render(scene, cam); target.scissor.copy(sc); target.scissorTest = on; while (back.length) { const [o, k, v] = back.pop(); o[k] = v; }
  }
  r.autoClear = auto; r.setRenderTarget(was);
}
// A shader that only some places or some moments need. It is handed to the driver once the game can be played and built beside it, then drawn once: nobody waits for it behind the loading screen, and nobody waits for it when it is needed. One after another, so that the game keeps its processor
// what: [thing, the shader it will need, what to do when it is there]
export function later(e, ground, what) {
  const r = e.r, draw = (o, m, f) => { const was = o.material; o.material = m; f(); o.material = was; };
  e.later = what.map(([o, m, done]) => { let asked = -1; return () => {
    if (asked !== m.version) { asked = m.version; const t = r.getRenderTarget(); r.setRenderTarget(e.main); draw(o, m, () => r.compile(o, e.cam, e.scene)); r.setRenderTarget(t); return false; } // the settings have been changed meanwhile: then it is another one
    if (!r.properties.get(m).currentProgram.isReady()) return false; o.userData.late = false; draw(o, m, () => firstDraw(e, ground, [], o)); m.userData.made = m.version; done?.(); return true; }; });
}
