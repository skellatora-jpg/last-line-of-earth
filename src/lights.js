// Light budget. three.js shades every lit pixel against EVERY point light in the scene, and recompiles its shaders
// whenever the number of lights changes. Levels place dozens of small lamps, fires and consoles, most of them nowhere
// near what is on screen, and effects add and remove lights all the time.
// Here the real PointLights are moved to a layer the camera does not draw; each frame the ones that can actually reach
// something in view are copied into a small fixed pool. Same picture, far fewer lights per pixel, no recompile hitches.
import { THREE, G } from './core.js';

const KMAX = 64, KMIN = 8, STEP = 8, HIDE = 31;
const pool = [], cand = [], store = [];
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), wp = new THREE.Vector3(), cpv = new THREE.Vector3();
let size = KMIN, lastWorld = null, scene0 = null;

export const LightPool = {
  stats: { lights: 0, relevant: 0, size: KMIN },
  init(scene) {
    scene0 = scene;
    for (let i = 0; i < KMAX; i++) { const l = new THREE.PointLight(0xffffff, 0, 1, 1.5); l.userData.pool = true; l.visible = i < size; scene.add(l); pool.push(l); }
  },
  update(camera) {
    if (!scene0) return;
    if (G.world !== lastWorld) { lastWorld = G.world; size = KMIN; for (let i = 0; i < KMAX; i++) pool[i].visible = i < size; }
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const cp = camera.getWorldPosition(cpv); let n = 0, total = 0;
    scene0.traverseVisible(o => {
      if (!o.isPointLight || o.userData.pool || o.castShadow) return;
      if (!o.userData.pooled) { o.userData.pooled = true; o.layers.set(HIDE); }
      total++;
      if (o.intensity <= 0.001) return;
      o.getWorldPosition(wp); const range = o.distance > 0 ? o.distance : Infinity, d = wp.distanceTo(cp);
      if (range !== Infinity) { if (d - range > 320) return; sph.center.copy(wp); sph.radius = range; if (!fr.intersectsSphere(sph)) return; }
      const c = store[n] || (store[n] = { p: new THREE.Vector3(), o: null, s: 0 }); c.p.copy(wp); c.o = o; c.s = range === Infinity ? -1e9 : d - range; cand[n++] = c;
    });
    cand.length = n; if (n > size) cand.sort((a, b) => a.s - b.s);
    // grow the pool in steps when more lights matter at once than it holds (it never shrinks within a level)
    if (n > size && size < KMAX) { size = Math.min(KMAX, Math.ceil(n / STEP) * STEP); for (let i = 0; i < KMAX; i++) pool[i].visible = i < size; }
    for (let i = 0; i < size; i++) {
      const l = pool[i], c = cand[i];
      if (c) { const o = c.o; l.position.copy(c.p); l.color.copy(o.color); l.intensity = o.intensity; l.distance = o.distance; l.decay = o.decay; }
      else if (l.intensity !== 0) l.intensity = 0;
    }
    this.stats.lights = total; this.stats.relevant = n; this.stats.size = size;
  },
};
