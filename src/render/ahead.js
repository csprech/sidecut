// Builds the shaders of everything that can come into view, all at the same time and before the first picture. One after the other they take seconds the first time somebody opens the game.
export function ahead(e) {
  const r = e.r, old = r.getRenderTarget(); e.resize(); if (!e.main || !e.shadow) return; r.setRenderTarget(e.main); r.compile(e.scene, e.cam); r.setRenderTarget(e.shadow); r.compile(e.shadowScene, e.lcam[0]); r.setRenderTarget(old);
}
