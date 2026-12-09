// Static batching. A level is a couple of thousand small meshes (walls, crates, kerbs, props) and the renderer pays per
// mesh, twice with shadows. Scenery that has not moved for a while and shares a material is baked into one mesh per
// material per map cell; the originals stay in the scene graph on a layer the camera does not draw, so scripts keep
// working on them. A watchdog looks at every baked original each frame: the moment one is moved, hidden, removed or
// re-skinned, its batch is dissolved and the originals draw again exactly as before. Same pixels, far fewer draw calls.
import { THREE, G } from './core.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HIDE = 30, CELL = 48, STILL = 1.2, SCAN = 0.5, BUDGET = 320, MIN = 2, MAXV = 400000;
const recs = new WeakMap(), noBR = THREE.Object3D.prototype.onBeforeRender;
let world = null, root = null, holder = null, batches = [], nextScan = 0, clock = 0, pending = null, ddSet = new Set();
const OFF = /[?&]nobatch=1/.test(location.search);

const snap = (m, e) => { const w = m.matrixWorld.elements; e[0] = w[0]; e[1] = w[5]; e[2] = w[10]; e[3] = w[12]; e[4] = w[13]; e[5] = w[14]; e[6] = w[1]; e[7] = w[8]; };
const same = (m, e) => { const w = m.matrixWorld.elements; return e[0] === w[0] && e[1] === w[5] && e[2] === w[10] && e[3] === w[12] && e[4] === w[13] && e[5] === w[14] && e[6] === w[1] && e[7] === w[8]; };
// still attached under the level root and visible all the way up
const live = m => { for (let o = m; o !== root; o = o.parent) if (!o || !o.visible) return false; return true; };
const inDestructible = m => { for (let o = m; o && o !== root; o = o.parent) if (ddSet.has(o)) return true; return false; };
function eligible(m) {
  if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.isBatchedMesh || m.userData.batch || m.userData.noBatch) return false;
  const mat = m.material, g = m.geometry;
  if (!mat || Array.isArray(mat) || mat.transparent || !mat.visible || mat.isShaderMaterial) return false;
  if (!g || !g.attributes.position || g.attributes.position.isInterleavedBufferAttribute || Object.keys(g.morphAttributes).length || g.drawRange.count !== Infinity) return false;
  if (m.renderOrder !== 0 || m.layers.mask !== 1 || m.customDepthMaterial || m.onBeforeRender !== noBR || m.frustumCulled === false) return false;
  if (g.attributes.position.count > 20000) return false; // big unique pieces gain nothing
  return true;
}
const sig = g => { let s = g.index ? 'i' : 'n'; for (const k of Object.keys(g.attributes).sort()) { const a = g.attributes[k]; s += '|' + k + a.itemSize + a.array.constructor.name[0] + (a.normalized ? 'n' : ''); } return s; };

function dissolve(b, culprit) {
  for (const r of b.src) { r.batch = null; r.since = clock; if (r.m.layers.mask === (1 << HIDE)) r.m.layers.mask = r.mask; }
  if (culprit) { culprit.moves = (culprit.moves || 0) + 1; if (culprit.moves >= 2) culprit.dyn = true; }
  holder.remove(b.mesh); b.mesh.geometry.dispose(); b.dead = true; Batch.stats.dissolved++;
}
function build(key, list) {
  const m0 = list[0].m, geos = []; let verts = 0;
  for (const r of list) { const g = r.m.geometry.clone(); g.applyMatrix4(r.m.matrixWorld); geos.push(g); verts += g.attributes.position.count; }
  let merged = null; try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
  for (const g of geos) g.dispose();
  if (!merged) { for (const r of list) r.dyn = true; return; }
  const mesh = new THREE.Mesh(merged, m0.material); mesh.castShadow = m0.castShadow; mesh.receiveShadow = m0.receiveShadow; mesh.matrixAutoUpdate = false;
  mesh.userData.batch = true; if (m0.userData.decor) mesh.userData.decor = true; holder.add(mesh);
  const b = { mesh, src: list, dead: false }; batches.push(b);
  for (const r of list) { r.batch = b; r.mask = r.m.layers.mask; r.mat = r.m.material; r.geo = r.m.geometry; snap(r.m, r.e); r.m.layers.set(HIDE); }
  Batch.stats.merged += list.length; Batch.stats.batches++;
}

export const Batch = {
  enabled: !OFF, stats: { merged: 0, batches: 0, dissolved: 0 },
  reset() {
    if (holder) { for (const b of batches) if (!b.dead) { for (const r of b.src) if (r.m.layers.mask === (1 << HIDE)) r.m.layers.mask = r.mask; b.mesh.geometry.dispose(); } G.scene.remove(holder); }
    batches = []; pending = null; holder = null; world = G.world; root = world && world.root && world.root.parent === G.scene ? world.root : null; this.stats = { merged: 0, batches: 0, dissolved: 0 };
    if (root) { holder = new THREE.Group(); holder.matrixAutoUpdate = false; G.scene.add(holder); nextScan = clock + 2.5; }
  },
  update(dt) {
    clock += Math.min(dt, 0.1);
    { const wr = G.world ? G.world.root : null, attached = !!wr && wr.parent === G.scene; if (G.world !== world || (root ? !attached : attached)) this.reset(); }
    if (!root || !holder) return;
    if (!this.enabled) { if (batches.length) { for (const b of batches) if (!b.dead) dissolve(b); batches = []; } return; }
    // watchdog: anything a script touched goes back to drawing on its own
    let dirty = false;
    for (const b of batches) {
      if (b.dead) { dirty = true; continue; }
      for (const r of b.src) { const m = r.m; if (m.material !== r.mat || m.geometry !== r.geo || !live(m) || !same(m, r.e)) { dissolve(b, r); dirty = true; break; } }
    }
    if (dirty) batches = batches.filter(b => !b.dead);
    // carry on with a merge pass that was cut short by the per-frame budget
    if (pending) { let n = 0; while (pending.length && n < BUDGET) { const [key, list] = pending.pop(); if (list.every(r => !r.batch && !r.dyn && live(r.m) && same(r.m, r.e))) { build(key, list); n += list.length; } } if (!pending.length) pending = null; return; }
    if (clock < nextScan) return; nextScan = clock + SCAN;
    ddSet = new Set(); for (const d of world.destructibles || []) if (d.mesh) ddSet.add(d.mesh);
    const groups = new Map();
    root.traverseVisible(m => {
      if (!m.isMesh) return; let r = recs.get(m);
      if (!r) { if (!eligible(m)) { recs.set(m, { dyn: true }); return; } r = { m, e: new Float64Array(8), since: clock, moves: 0, batch: null, dyn: false }; snap(m, r.e); recs.set(m, r); return; }
      if (r.dyn || r.batch) return;
      if (!same(m, r.e)) { snap(m, r.e); r.since = clock; if (++r.moves > 6) r.dyn = true; return; }
      if (clock - r.since < STILL) return;
      if (!eligible(m) || inDestructible(m) || m.matrixWorld.determinant() <= 0) { r.dyn = true; return; }
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const w = m.matrixWorld.elements, c = g.boundingSphere.center;
      const cx = w[0] * c.x + w[4] * c.y + w[8] * c.z + w[12], cz = w[2] * c.x + w[6] * c.y + w[10] * c.z + w[14];
      const key = m.material.uuid + (m.castShadow ? 'c' : '') + (m.receiveShadow ? 'r' : '') + (m.userData.decor ? 'd' : '') + sig(g) + '@' + Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL);
      let l = groups.get(key); if (!l) groups.set(key, l = []); l.push(r);
    });
    const work = []; for (const [key, list] of groups) { if (list.length < MIN) continue; let v = 0, part = []; for (const r of list) { const n = r.m.geometry.attributes.position.count; if (v + n > MAXV && part.length >= MIN) { work.push([key, part]); part = []; v = 0; } part.push(r); v += n; } if (part.length >= MIN) work.push([key, part]); }
    if (work.length) pending = work;
  },
};
