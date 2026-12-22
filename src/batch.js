// Static batching. A level is a couple of thousand small meshes (walls, crates, kerbs, props) and the renderer pays per
// mesh, twice with shadows. Scenery that has not moved for a while and shares a material is baked into one mesh per
// material per map cell; the originals stay in the scene graph on a layer the camera does not draw, so scripts keep
// working on them. A watchdog looks at every baked original each frame: the moment one is moved, hidden, removed or
// re-skinned, its batch is dissolved and the originals draw again exactly as before. Same pixels, far fewer draw calls.
import { THREE, G } from './core.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HIDE = 30, CELL = 80, DCELL = 32, STILL = 1.2, SCAN = 0.5, BUDGET = 320, MIN = 2, MAXV = 400000;
const recs = new WeakMap(), noBR = THREE.Object3D.prototype.onBeforeRender;
let turn = 0, world = null, root = null, holder = null, batches = [], nextScan = 0, clock = 0, pending = null, ddSet = new Set();
const OFF = /[?&]nobatch=1/.test(location.search);

const snap = (m, e) => { const w = m.matrixWorld.elements; e[0] = w[0]; e[1] = w[5]; e[2] = w[10]; e[3] = w[12]; e[4] = w[13]; e[5] = w[14]; e[6] = w[1]; e[7] = w[8]; };
const same = (m, e) => { const w = m.matrixWorld.elements; return e[0] === w[0] && e[1] === w[5] && e[2] === w[10] && e[3] === w[12] && e[4] === w[13] && e[5] === w[14] && e[6] === w[1] && e[7] === w[8]; };
const place = (m, l) => { const p = m.position, q = m.quaternion, s = m.scale; l[0] = p.x; l[1] = p.y; l[2] = p.z; l[3] = q.x; l[4] = q.y; l[5] = q.z; l[6] = q.w; l[7] = s.x; l[8] = s.y; l[9] = s.z; };
const still = (m, l) => { const p = m.position, q = m.quaternion, s = m.scale; return l[0] === p.x && l[1] === p.y && l[2] === p.z && l[3] === q.x && l[4] === q.y && l[5] === q.z && l[6] === q.w && l[7] === s.x && l[8] === s.y && l[9] === s.z; };
const giveBack = r => { if (r.m.layers.mask === (1 << HIDE)) r.m.layers.mask = r.mask; if (r.auto) { r.m.matrixAutoUpdate = true; r.auto = false; } };
// still attached under the level root and visible all the way up
const live = m => { for (let o = m; o !== root; o = o.parent) if (!o || !o.visible) return false; return true; };
const inDestructible = m => { for (let o = m; o && o !== root; o = o.parent) if (ddSet.has(o)) return true; return false; };
function eligible(m) {
  if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.isBatchedMesh || m.userData.batch || m.userData.noBatch) return false;
  const mat = m.material, g = m.geometry;
  if (!mat) return false; const ms = Array.isArray(mat) ? mat : [mat];
  for (const q of ms) if (!q || q.transparent || !q.visible || q.isShaderMaterial) return false;
  if (ms === mat && (!g || !g.groups.length || !g.index)) return false;
  if (!g || !g.attributes.position || g.attributes.position.isInterleavedBufferAttribute || Object.keys(g.morphAttributes).length || g.drawRange.count !== Infinity) return false;
  if (m.renderOrder !== 0 || m.layers.mask !== 1 || m.customDepthMaterial || m.onBeforeRender !== noBR || m.frustumCulled === false) return false;
  if (g.attributes.position.count > 20000) return false; // big unique pieces gain nothing
  return true;
}
const sig = g => { let s = g.index ? 'i' : 'n'; for (const k of Object.keys(g.attributes).sort()) { const a = g.attributes[k]; s += '|' + k + a.itemSize + a.array.constructor.name[0] + (a.normalized ? 'n' : ''); } return s; };

// Materials made separately but looking the same can share one mesh. Levels clone the same texture with a different repeat
// for every wall size, so the repeat is baked into the merged geometry's UVs and only the picture itself has to match.
const NOB = THREE.Material.prototype.onBeforeCompile, MAPS = ['normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap', 'envMap', 'displacementMap'];
const bakeable = m => !!m.map && !m.map.isVideoTexture && m.map.matrixAutoUpdate && !m.map.channel && !MAPS.some(k => m[k]);
const looks = m => {
  if (m.onBeforeCompile !== NOB || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial) || m.isMeshPhysicalMaterial || m.clippingPlanes) return m.uuid;
  let s = m.type + m.side + ',' + m.color.getHex() + ',' + (m.emissive ? m.emissive.getHex() + '*' + m.emissiveIntensity : '') + ',' + m.roughness + ',' + m.metalness + ',' + m.flatShading + m.vertexColors + m.fog + m.toneMapped + m.depthWrite + m.depthTest + m.wireframe + m.alphaTest + ',' + m.polygonOffset + m.polygonOffsetFactor + m.polygonOffsetUnits + ',' + m.shadowSide + m.blending + m.colorWrite + m.opacity;
  for (const k of MAPS) if (m[k]) s += k + m[k].uuid;
  if (m.map) { const t = m.map; s += bakeable(m) ? 'b' + t.source.uuid + t.wrapS + t.wrapT + t.magFilter + t.minFilter + t.anisotropy + t.colorSpace + t.flipY + t.generateMipmaps : 'm' + t.uuid; }
  return s;
};
// what a script could change on a material that is standing in for others: seen the same frame, and the batch lets go of it
const look = m => { const t = m.map; return { m, c: m.color ? m.color.getHex() : 0, e: m.emissive ? m.emissive.getHex() : 0, i: m.emissiveIntensity, o: m.opacity, t, v: t ? t.version : 0, x: t ? t.offset.x : 0, y: t ? t.offset.y : 0, rx: t ? t.repeat.x : 0, ry: t ? t.repeat.y : 0, vis: m.visible, tr: m.transparent }; };
const sameLook = l => { const m = l.m, t = m.map; return (m.color ? m.color.getHex() : 0) === l.c && (m.emissive ? m.emissive.getHex() : 0) === l.e && m.emissiveIntensity === l.i && m.opacity === l.o && t === l.t && m.visible === l.vis && m.transparent === l.tr && (!t || (t.version === l.v && t.offset.x === l.x && t.offset.y === l.y && t.repeat.x === l.rx && t.repeat.y === l.ry)); };
const protos = new Map();
function proto(key, m) {
  let p = protos.get(key); if (p) return p; p = m.clone();
  if (bakeable(m)) { const t = m.map.clone(); t.offset.set(0, 0); t.repeat.set(1, 1); t.rotation = 0; t.center.set(0, 0); t.needsUpdate = true; p.map = t; p.userData = { ownMap: true }; } else p.userData = {};
  protos.set(key, p); return p;
}
// the part of a many-sided object that uses one of its materials, as a geometry of its own
function part(g, gr) {
  const ix = g.index.array, map = new Map(), idx = [], end = Math.min(ix.length, gr.start + gr.count); for (let i = gr.start; i < end; i++) { let n = map.get(ix[i]); if (n === undefined) map.set(ix[i], n = map.size); idx.push(n); }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], z = a.itemSize, arr = new a.array.constructor(map.size * z); for (const [from, to] of map) for (let c = 0; c < z; c++) arr[to * z + c] = a.array[from * z + c]; o.setAttribute(k, new THREE.BufferAttribute(arr, z, a.normalized)); }
  o.setIndex(idx); return o;
}

function dissolve(b, culprit) {
  if (b.dead) return; b.dead = true;
  holder.remove(b.mesh); b.mesh.geometry.dispose(); Batch.stats.dissolved++;
  if (culprit) { culprit.moves = (culprit.moves || 0) + 1; if (culprit.moves >= 2) culprit.dyn = true; }
  for (const p of b.src) { const r = p.r, all = r.bs; r.bs = []; r.batch = null; r.since = clock; giveBack(r); for (const o of all) if (o !== b) dissolve(o); }
}
// list: pieces { r: record, mat, gr: geometry group or null }
function build(key, list) {
  const m0 = list[0].r.m, shared = list.every(p => p.mat === list[0].mat), bake = !shared && bakeable(list[0].mat), geos = [];
  for (const p of list) {
    const m = p.r.m, g = p.gr ? part(m.geometry, p.gr) : m.geometry.clone(); g.clearGroups(); g.applyMatrix4(m.matrixWorld);
    if (bake && g.attributes.uv) { const t = p.mat.map; t.updateMatrix(); const e = t.matrix.elements, src = g.attributes.uv, uv = new Float32Array(src.count * 2); for (let i = 0; i < src.count; i++) { const u = src.getX(i), v = src.getY(i); uv[i * 2] = e[0] * u + e[3] * v + e[6]; uv[i * 2 + 1] = e[1] * u + e[4] * v + e[7]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    geos.push(g);
  }
  let merged = null; try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
  for (const g of geos) g.dispose();
  if (!merged) { for (const p of list) { for (const o of [...p.r.bs]) dissolve(o); p.r.dyn = true; } return; }
  const mesh = new THREE.Mesh(merged, shared ? list[0].mat : proto(looks(list[0].mat), list[0].mat)); mesh.castShadow = m0.castShadow; mesh.receiveShadow = m0.receiveShadow; mesh.matrixAutoUpdate = false;
  mesh.userData.batch = true; if (m0.userData.decor) mesh.userData.decor = true; holder.add(mesh);
  const b = { mesh, src: list, dead: false, looks: shared ? [] : [...new Set(list.map(p => p.mat))].map(look) }; batches.push(b);
  for (const p of list) { const r = p.r; r.bs.push(b); if (r.bs.length < r.need) continue; r.batch = b; r.mask = r.m.layers.mask; r.mat = r.m.material; r.geo = r.m.geometry; snap(r.m, r.e); r.m.layers.set(HIDE); place(r.m, r.l || (r.l = new Float64Array(10))); if (r.m.matrixAutoUpdate) { r.auto = true; r.m.matrixAutoUpdate = false; } Batch.stats.merged++; }
  Batch.stats.batches++;
}

export const Batch = {
  enabled: !OFF, stats: { merged: 0, batches: 0, dissolved: 0 },
  reset() {
    if (holder) { for (const b of batches) if (!b.dead) { b.dead = true; for (const { r } of b.src) giveBack(r); b.mesh.geometry.dispose(); } G.scene.remove(holder); }
    for (const p of protos.values()) { if (p.userData.ownMap) p.map.dispose(); p.dispose(); } protos.clear();
    batches = []; pending = null; holder = null; world = G.world; root = world && world.root && world.root.parent === G.scene ? world.root : null; this.stats = { merged: 0, batches: 0, dissolved: 0 };
    if (root) { root.matrixAutoUpdate = false; /* the level itself never moves: without this every object in it is recomputed every frame */ holder = new THREE.Group(); holder.matrixAutoUpdate = false; G.scene.add(holder); nextScan = clock + 2.5; }
  },
  update(dt) {
    clock += Math.min(dt, 0.1);
    { const wr = G.world ? G.world.root : null, attached = !!wr && wr.parent === G.scene; if (G.world !== world || (root ? !attached : attached)) this.reset(); }
    if (!root || !holder) return;
    if (!this.enabled) { if (batches.length) { for (const b of batches) if (!b.dead) dissolve(b); batches = []; } return; }
    // watchdog: anything a script touched goes back to drawing on its own
    let dirty = false;
    turn = (turn + 1) % 4; // a quarter of them each frame: anything that moves is noticed within four frames
    for (let i = 0; i < batches.length; i++) {
      const b = batches[i]; if (b.dead) { dirty = true; continue; } if (i % 4 !== turn) continue;
      for (const { r } of b.src) { if (!r.batch) continue; const m = r.m; if (m.material !== r.mat || m.geometry !== r.geo || !still(m, r.l) || !live(m) || !same(m, r.e)) { dissolve(b, r); dirty = true; break; } }
      if (!b.dead) for (const l of b.looks) if (!sameLook(l)) { for (const p of b.src) if (p.mat === l.m) p.r.dyn = true; dissolve(b); dirty = true; break; }
    }
    if (dirty) batches = batches.filter(b => !b.dead);
    // carry on with a merge pass that was cut short by the per-frame budget
    if (pending) { let n = 0; while (pending.length && n < BUDGET) { const [key, list] = pending.pop(); if (list.every(({ r }) => !r.batch && !r.dyn && live(r.m) && same(r.m, r.e))) { build(key, list); n += list.length; } else for (const { r } of list) for (const o of [...r.bs]) dissolve(o); } if (!pending.length) pending = null; return; }
    if (clock < nextScan) return; nextScan = clock + SCAN;
    ddSet = new Set(); for (const d of world.destructibles || []) if (d.mesh) ddSet.add(d.mesh);
    const groups = new Map(), seen = new Map();
    root.traverseVisible(m => {
      if (!m.isMesh) return; let r = recs.get(m);
      if (!r) { if (!eligible(m)) { recs.set(m, { dyn: true }); return; } r = { m, e: new Float64Array(8), since: clock, moves: 0, batch: null, bs: [], need: 1, dyn: false }; snap(m, r.e); recs.set(m, r); return; }
      if (r.dyn || r.batch) return;
      if (!same(m, r.e)) { snap(m, r.e); r.since = clock; if (++r.moves > 6) r.dyn = true; return; }
      if (clock - r.since < STILL) return;
      if (!eligible(m) || m.matrixWorld.determinant() <= 0) { r.dyn = true; return; }
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const w = m.matrixWorld.elements, c = g.boundingSphere.center;
      const cx = w[0] * c.x + w[4] * c.y + w[8] * c.z + w[12], cz = w[2] * c.x + w[6] * c.y + w[10] * c.z + w[14];
      const dd = inDestructible(m), cell = dd ? DCELL : CELL; // breakable things go in small batches of their own, so breaking one disturbs little
      const tail = (m.castShadow ? 'c' : '') + (m.receiveShadow ? 'r' : '') + (m.userData.decor ? 'd' : '') + (dd ? 'x' : '') + sig(g) + '@' + Math.floor(cx / cell) + ',' + Math.floor(cz / cell);
      const put = (mat, gr) => { let k = seen.get(mat); if (!k) seen.set(mat, k = looks(mat)); k += tail; let l = groups.get(k); if (!l) groups.set(k, l = []); l.push({ r, mat, gr }); };
      if (Array.isArray(m.material)) { const gs = g.groups.filter(q => q.count > 0 && m.material[q.materialIndex]); r.need = gs.length; for (const q of gs) put(m.material[q.materialIndex], q); } else { r.need = 1; put(m.material, null); }
    });
    const work = []; for (const [key, list] of groups) { if (list.length < MIN && list[0].r.need === 1) continue; let v = 0, some = []; for (const p of list) { const n = p.gr ? p.gr.count : p.r.m.geometry.attributes.position.count; if (v + n > MAXV && some.length) { work.push([key, some]); some = []; v = 0; } some.push(p); v += n; } if (some.length) work.push([key, some]); }
    if (work.length) pending = work;
  },
};
