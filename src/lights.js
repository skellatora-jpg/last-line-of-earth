// Light budget. three.js shades every lit pixel against EVERY point light in the scene, and recompiles its shaders
// whenever the number of lights changes. Levels place dozens of small lamps, fires and consoles, most of them nowhere
// near what is on screen, and effects add and remove lights all the time.
// Here the real PointLights are moved to a layer the camera does not draw; each frame the ones that can actually reach
// something in view are copied into a small fixed pool. Same picture, far fewer lights per pixel, no recompile hitches.
import { THREE, G } from './core.js';

const KMAX = 40, HIDE = 31;

// One fixed number of lights for the whole game, so nothing is ever recompiled while playing (each recompile of every
// material froze the picture for seconds). three.js unrolls its light loop, which makes 40 lights very slow to compile and
// to draw; this keeps it a real loop that stops at the first unlit slot, so a pixel only pays for the lamps that are on.
{
  const C = THREE.ShaderChunk, s = C.lights_fragment_begin, a = s.indexOf('#pragma unroll_loop_start'), b = s.indexOf('#pragma unroll_loop_end');
  if (a > 0 && b > a && s.slice(a, b).includes('pointLights[ i ]')) C.lights_fragment_begin = s.slice(0, a) + `
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		if ( pointLight.color.r + pointLight.color.g + pointLight.color.b <= 0.0 ) break;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	` + s.slice(b + '#pragma unroll_loop_end'.length);
  else console.warn('light loop not patched');
}
const pool = [], cand = [], store = [];
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), wp = new THREE.Vector3(), cpv = new THREE.Vector3();
const size = KMAX, own = []; let scene0 = null, lastRoot = null, tick = 0;

// Every lamp is taken off the drawn layer the moment it joins anything, never a frame later: one stray light changes the
// light count and makes three.js rebuild every shader in view, a freeze of seconds.
const add0 = THREE.Object3D.prototype.add;
THREE.Object3D.prototype.add = function (...os) {
  for (const o of os) if (o && o.isPointLight && !o.userData.pool && !o.castShadow) { o.userData.pooled = true; o.layers.set(HIDE); tick = 1e9; }
  return add0.apply(this, os);
};

export const LightPool = {
  stats: { lights: 0, relevant: 0, size: KMAX },
  init(scene) {
    scene0 = scene;
    for (let i = 0; i < KMAX; i++) { const l = new THREE.PointLight(0xffffff, 0, 1, 1.5); l.userData.pool = true; scene.add(l); pool.push(l); }
  },
  update(camera) {
    if (!scene0) return;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const cp = camera.getWorldPosition(cpv); let n = 0, total = 0;
    const wr = G.world && G.world.root && G.world.root.parent === scene0 ? G.world.root : null, full = wr !== lastRoot || ++tick >= 12;
    if (full) { tick = 0; lastRoot = wr; own.length = 0; }
    const visit = o => {
      // three.js draws a see-through two-sided material twice and re-prepares it both times, every frame; flat signs, fields and effects need it once
      const m = o.material; if (m !== undefined && m._pid === undefined && !Array.isArray(m)) { const p = G.renderer.properties.get(m).currentProgram; if (p) m._pid = p.id; }
      if (m !== undefined && m.transparent === true && m.side === THREE.DoubleSide && m.forceSinglePass === false) m.forceSinglePass = true;
      if (!o.isPointLight || o.userData.pool || o.castShadow) return;
      if (inWorld && full) own.push(o);
      if (!o.userData.pooled) { o.userData.pooled = true; o.layers.set(HIDE); }
      total++;
      if (o.intensity <= 0.001) return;
      o.getWorldPosition(wp); const range = o.distance > 0 ? o.distance : Infinity, d = wp.distanceTo(cp);
      if (range !== Infinity) { if (d - range > 320) return; sph.center.copy(wp); sph.radius = range; if (!fr.intersectsSphere(sph)) return; }
      const c = store[n] || (store[n] = { p: new THREE.Vector3(), o: null, s: 0 }); c.p.copy(wp); c.o = o; c.s = range === Infinity ? -1e9 : d - range; cand[n++] = c;
    };
    let inWorld = false; for (const k of scene0.children) if (k !== wr) k.traverseVisible(visit);
    if (wr) { inWorld = true; if (full) wr.traverseVisible(visit); else for (const o of own) { let p = o; while (p && p.visible && p !== scene0) p = p.parent; if (p === scene0) visit(o); } }
    cand.length = n; if (n > size) cand.sort((a, b) => a.s - b.s);
    for (let i = 0; i < size; i++) {
      const l = pool[i], c = cand[i];
      if (c) { const o = c.o; l.position.copy(c.p); l.color.copy(o.color); l.intensity = o.intensity; l.distance = o.distance; l.decay = o.decay; }
      else if (l.intensity !== 0) l.intensity = 0;
    }
    this.stats.lights = total; this.stats.relevant = n; this.stats.size = size;
  },
};
