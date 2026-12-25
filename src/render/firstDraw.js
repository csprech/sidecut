// A graphics driver finishes a shader only when something is drawn with it. Left alone, the first slab that broke stopped the picture for nearly half a second, twice, and so did the first helicopter.
// So behind the loading screen everything that can come into view is drawn once, visible or not: one triangle of one copy, cut down to a single pixel, into the kind of picture it is drawn into later.
// e: the engine, more: scenes of single parts, each as [scene, camera, target]
export function firstDraw(e, ground, more = []) {
  const r = e.r, tm = e.tm, up = !!e.q.up; if (up) { tm.warm(ground); tm.hot = true; } const scenes = [[e.scene, e.cam, e.main], [e.shadowScene, e.lcam[0], e.shadow], up && [tm.scene, e.cam, e.vel], e.fxOn && [e.fxScene, e.cam, e.comp], ...more].filter(Boolean);
  const was = r.getRenderTarget(), auto = r.autoClear, back = []; r.autoClear = false;
  for (const [scene, cam, target] of scenes) {
    if (!target) continue; const sc = target.scissor.clone(), on = target.scissorTest;
    scene.traverse(o => {
      if (o === scene) return; back.push([o, 'visible', o.visible], [o, 'frustumCulled', o.frustumCulled]); o.visible = true; o.frustumCulled = false; const g = o.geometry; if (!g) return; if (o.userData.late || !(g.index?.count || g.attributes.position?.count)) { o.visible = false; return; }
      if (!Array.isArray(o.material)) { back.push([g, 'drawRange', g.drawRange]); g.drawRange = { start: 0, count: 3 }; } if (g.isInstancedBufferGeometry) { back.push([g, 'instanceCount', g.instanceCount]); g.instanceCount = 1; } if (o.isInstancedMesh) { back.push([o, 'count', o.count]); o.count = 1; }
    });
    target.scissor.set(0, 0, 1, 1); target.scissorTest = true; r.setRenderTarget(target); r.render(scene, cam); target.scissor.copy(sc); target.scissorTest = on; while (back.length) { const [o, k, v] = back.pop(); o[k] = v; }
  }
  r.autoClear = auto; r.setRenderTarget(was);
}
