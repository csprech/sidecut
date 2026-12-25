// Many tiles, few draw calls. Tiles lie one after another in a shared buffer, going round the valley; a view takes in a run of neighbours,
// and a run is drawn as one: the count of its first tile is stretched over the rest.
import * as THREE from 'three';
export const around = b => { const c = b.getCenter(new THREE.Vector3()); return Math.atan2(c.x, -c.z); }; // the seam lies up the hill, where the camera seldom looks
const fr = new THREE.Frustum(), pv = new THREE.Matrix4();
export const viewOf = cam => { cam.updateMatrixWorld(); return fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); };
// tiles: { m: mesh, at: first instance, n: how many, box: bounds }. Leaves gaps of a few hundred instances in rather than starting again
export function runs(tiles, view) {
  let head = null, end = 0; for (const t of tiles) { t.m.visible = false; if (!view.intersectsBox(t.box)) continue; if (!head || t.at - end > 400) { head = t; t.m.visible = true; } end = t.at + t.n; head.m.geometry.instanceCount = end - head.at; }
}
