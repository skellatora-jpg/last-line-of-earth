// Hand-dressing for authored areas: floor decals, cover clusters, pipes, consoles, fires and battle aftermath.
// The global dressProps pass sprinkles props across the whole map; these place detail exactly where the action is.
import { THREE, G, rand, randi, pick, V3, Tasks } from './core.js';
import { FX } from './fx.js';
import { floorMats } from './props.js';
import { pxStripes, pxCrackDecal, pxOil, pxDirt, pxMarking, pxMetal } from './pixeltex.js';

const DM = {};
const dmat = (k, make) => DM[k] || (DM[k] = make());
const decalMat = map => new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 1 });
const MATS = {
  crack: () => [0, 1, 2].map(i => decalMat(pxCrackDecal(i))), oil: () => decalMat(pxOil()), dirt: () => decalMat(pxDirt()), sand: () => decalMat(pxDirt('#a08860')), mud: () => decalMat(pxDirt('#3a3020')),
  scorch: () => new THREE.MeshBasicMaterial({ map: FX.scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  stripes: () => { const t = pxStripes().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.7 }); },
  mark: () => new THREE.MeshStandardMaterial({ map: pxMarking(), transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.8 }),
  pipe: () => new THREE.MeshStandardMaterial({ color: 0x6a6460, roughness: 0.45, metalness: 0.6 }), pipeR: () => new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.5, metalness: 0.5 }), pipeB: () => new THREE.MeshStandardMaterial({ color: 0x3a5a7a, roughness: 0.5, metalness: 0.5 }),
  panel: () => new THREE.MeshStandardMaterial({ map: pxMetal([70, 66, 80]), roughness: 0.6, metalness: 0.4 }),
  cable: () => new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.8 }),
};
const M = k => dmat(k, MATS[k]);
const W = () => G.world;
const flat = (mat, x, z, w, d, y = 0.03, ry = rand(0, 6.28)) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, y + 0.002 + Math.random() * 0.006, z); m.userData.decor = true; W().root.add(m); return m; };

export const Dress = {
  // one floor decal: kind = scorch | crack | oil | dirt | sand | mud | debris | grate | stain
  decal(kind, x, z, s = 2, y = 0) {
    if (kind === 'debris' || kind === 'grate' || kind === 'stain') { const F = floorMats(); return flat(kind === 'debris' ? pick(F.debris) : F[kind], x, z, s, s, y); }
    const m = M(kind); return flat(Array.isArray(m) ? pick(m) : m, x, z, s, s, y);
  },
  // hazard-stripe band from (x0,z0) to (x1,z1), w wide
  stripes(x0, z0, x1, z1, w = 0.5, y = 0) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); const mat = M('stripes').clone(); mat.map = mat.map.clone(); mat.map.repeat.set(Math.max(1, len / 4), 1); mat.map.needsUpdate = true;
    return flat(mat, (x0 + x1) / 2, (z0 + z1) / 2, len, w, y, -Math.atan2(dz, dx));
  },
  // painted floor line (lane markings, parking bays)
  line(x0, z0, x1, z1, w = 0.18, y = 0) { const dx = x1 - x0, dz = z1 - z0; return flat(M('mark'), (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(dx, dz), w, y, -Math.atan2(dz, dx)); },
  // scatter over a rectangle: { scorch, crack, oil, dirt, sand, mud, debris, grate, stain, rubble, crates, barrels, y }
  area(x0, z0, x1, z1, o = {}) {
    const w = W(), y = o.y || 0;
    for (const k of ['scorch', 'crack', 'oil', 'dirt', 'sand', 'mud', 'debris', 'grate', 'stain']) for (let i = 0; i < (o[k] || 0); i++) {
      const x = rand(x0, x1), z = rand(z0, z1); if (w.solidAt(V3(x, y + 0.3, z))) continue;
      this.decal(k, x, z, k === 'scorch' ? rand(2.5, 5) : k === 'dirt' || k === 'sand' || k === 'mud' ? rand(3, 6) : k === 'grate' ? rand(2, 3) : rand(1.4, 2.8), y);
    }
    for (let i = 0; i < (o.rubble || 0); i++) { const x = rand(x0, x1), z = rand(z0, z1); if (w.isClear(x, z, 1.6, 3)) this.rubble(x, z, y); }
    for (let i = 0; i < (o.crates || 0); i++) { const x = rand(x0, x1), z = rand(z0, z1); if (w.isClear(x, z, 2.2, 4)) this.crates(x, z, randi(2, 4), y); }
    for (let i = 0; i < (o.barrels || 0); i++) { const x = rand(x0, x1), z = rand(z0, z1); if (w.isClear(x, z, 1.8, 4)) this.barrels(x, z, randi(2, 4), y); }
  },
  rubble(x, z, y = 0, n = randi(4, 8)) { const F = floorMats(); for (let j = 0; j < n; j++) { const s = rand(0.2, 0.6); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), F.rubble); m.position.set(x + rand(-1.3, 1.3), y + s * 0.35, z + rand(-1.3, 1.3)); m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); m.castShadow = true; W().root.add(m); } },
  // stack of destructible crates (cover that breaks)
  crates(x, z, n = 3, y = 0, ry = (Math.random() * 4 | 0) * Math.PI / 2) {
    const F = floorMats(), c = Math.cos(ry), s = Math.sin(ry), spots = [[0, 0, 0, 1.2], [1.25, 0, 0.05, 1.1], [0.1, 1.2, 0, 1.0], [-0.1, 0, 1.25, 1.15], [1.2, 1.1, 0.1, 0.9]];
    for (let i = 0; i < Math.min(n, spots.length); i++) { const [a, h, b, sz] = spots[i]; W().addBox(x + a * c - b * s, y + h, z + a * s + b * c, sz, sz, sz, F.crate, { hp: 30, debrisColor: 0x8a6a3a }); }
  },
  // cluster of barrels: red ones explode
  barrels(x, z, n = 3, y = 0, explosive = null) {
    const F = floorMats(); const w = W();
    for (let k = 0; k < n; k++) { const a = k / n * 6.28 + rand(-0.3, 0.3), r = n > 1 ? 0.6 : 0, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, mi = explosive === null ? randi(0, 2) : explosive ? 0 : randi(1, 2);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), [F.barrels[mi], F.lid, F.lid]); b.position.set(bx, y + 0.6, bz); b.castShadow = true; w.root.add(b);
      const dd = { col: w.addCollider(bx - 0.45, y, bz - 0.45, bx + 0.45, y + 1.2, bz + 0.45), mesh: b, hp: 25, maxHp: 25, explosive: mi === 0, color: 0x884433, pos: V3(bx, y + 0.6, bz), size: 1.2 }; dd.col.dd = dd; w.destructibles.push(dd); }
  },
  // straight pipe run (visual) between two points, optional brackets every 3 m
  pipe(a, b, r = 0.15, kind = 'pipe') {
    const d = b.clone().sub(a), len = d.length(); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), M(kind)); m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()); m.userData.decor = true; W().root.add(m);
    for (let t = 1.5; t < len; t += 3) { const f = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, r * 0.3, 4, 8), M('pipe')); f.position.copy(a).addScaledVector(d, t / len); f.quaternion.copy(m.quaternion); f.rotateX(Math.PI / 2); W().root.add(f); }
    return m;
  },
  // bundle of parallel pipes along a wall: from (x0,z0) to (x1,z1) at height y, offset by `out` from the wall line
  pipes(x0, z0, x1, z1, y = 3, n = 3, kinds = ['pipe', 'pipeR', 'pipeB']) { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.42; this.pipe(V3(x0, y + i * 0.38, z0), V3(x1, y + i * 0.38, z1), 0.1 + (i % 2) * 0.06, kinds[i % kinds.length]); } },
  // floor cable from a to b with slight sag sideways
  cable(x0, z0, x1, z1, y = 0) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V3(x0 + (x1 - x0) * t + Math.sin(t * 9) * 0.25, y + 0.06, z0 + (z1 - z0) * t + Math.cos(t * 7) * 0.25)); } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.06, 5), M('cable')); m.userData.decor = true; W().root.add(m); },
  // computer console with a glowing screen, facing ry (0 = screen faces +z)
  console(x, z, ry = 0, color = 0x40d0ff, y = 0) {
    const g = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.8), M('panel')); base.position.y = 0.5; g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.2), M('panel')); top.position.set(0, 1.35, -0.25); top.rotation.x = -0.25; g.add(top);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.65), new THREE.MeshBasicMaterial({ color })); scr.position.set(0, 1.36, -0.13); scr.rotation.x = -0.25; g.add(scr);
    for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), new THREE.MeshBasicMaterial({ color: pick([0xff4030, 0x40ff70, 0xffd040]) })); k.position.set(-0.6 + i * 0.24, 1.02, 0.15); g.add(k); }
    g.position.set(x, y, z); g.rotation.y = ry; W().root.add(g); const c = Math.abs(Math.cos(ry)) > 0.5; W().addCollider(x - (c ? 0.8 : 0.45), y, z - (c ? 0.45 : 0.8), x + (c ? 0.8 : 0.45), y + 1.2, z + (c ? 0.45 : 0.8)); return g;
  },
  // persistent small fire with flicker light and smoke (burning wreckage)
  fire(x, y, z, s = 1, smoke = true) {
    const l = new THREE.PointLight(0xff8a30, 5 * s, 10 * s, 1.6); l.position.set(x, y + 0.8, z); W().root.add(l); const w = W();
    Tasks.run((function* () { while (G.world === w) { l.intensity = (4 + Math.random() * 3) * s; for (let i = 0; i < 2; i++) FX.add.emit(x + rand(-0.4, 0.4) * s, y + 0.2, z + rand(-0.4, 0.4) * s, rand(-0.3, 0.3), rand(1.5, 3) * s, rand(-0.3, 0.3), rand(0.4, 0.8), 0.5 * s, 0.1, 1, rand(0.4, 0.7), 0.1, 1, -1, 1); if (smoke && Math.random() < 0.5) FX.puff(V3(x, y + 1.6 * s, z), 1, [0.2, 0.19, 0.18], 1.2 * s); yield 0.08; } })());
    this.decal('scorch', x, z, 2.5 * s, y);
  },
  // aftermath of a fight: scorch + casings + a dropped helmet and rifle (no bodies)
  aftermath(x, z, y = 0, r = 3) {
    this.decal('scorch', x + rand(-r, r) * 0.4, z + rand(-r, r) * 0.4, rand(2.5, 4), y); for (let i = 0; i < 3; i++) this.decal('debris', x + rand(-r, r), z + rand(-r, r), rand(1.4, 2.2), y);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 5, 0, 6.28, 0, 1.6), new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.8 })); hm.position.set(x + rand(-r, r), y + 0.04, z + rand(-r, r)); hm.rotation.set(rand(0.2, 1.4), rand(0, 6), 0); W().root.add(hm);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.6, metalness: 0.4 })); gun.position.set(x + rand(-r, r), y + 0.05, z + rand(-r, r)); gun.rotation.y = rand(0, 6); W().root.add(gun);
  },
  // a torn, sparking panel (looping sparks + flicker)
  sparks(x, y, z, color = 0xffc070) { const w = W(); const l = new THREE.PointLight(color, 0, 8, 1.6); l.position.set(x, y, z); w.root.add(l);
    Tasks.run((function* () { while (G.world === w) { yield rand(0.6, 2.4); l.intensity = 6; FX.sparks(V3(x, y, z), 12, [1, 0.8, 0.4], 6); yield 0.08; l.intensity = 0; } })()); },
  // short wall-mounted lamp that lights a spot (cheap compared to big point lights)
  lamp(x, y, z, color = 0xffd8a0, i = 5, r = 12) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.4), new THREE.MeshBasicMaterial({ color })); b.position.set(x, y, z); W().root.add(b); const l = new THREE.PointLight(color, i, r, 1.5); l.position.set(x, y - 0.4, z); W().root.add(l); return l; },
};
