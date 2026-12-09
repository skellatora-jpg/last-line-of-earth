// Things that close a street other than a heap of rubble: a pile-up of wrecked vehicles (a city bus and a box truck
// nose to tail, a burnt car thrown on top), and Red Ribbon blast walls (precast concrete T-walls with razor wire).
// Each takes the same arguments as a rubble barricade; Level.blockade adds the collider.
import { THREE, G, rand, pick } from './core.js';
import { buildCar, buildBus, buildTruck } from './vehicles.js';
import { rubbleWall, scorch } from './terrainkit.js';
import { pxConcrete, pxStripes } from './pixeltex.js';

const BUS = 10.4, TRUCK = 7.2;
export function wreckBlock(x, z, len, axis, h) {
  const W = G.world, ax = axis === 'x', at = (t, o) => ax ? [x + t, z + o] : [x + o, z + t], yaw0 = ax ? Math.PI / 2 : 0;
  if (len < TRUCK) { rubbleWall(x, z, len, axis, h); return; }
  const put = (g, t, o, y, ry = 0, rx = 0, rz = 0) => { const [px, pz] = at(t, o); g.position.set(px, y, pz); g.rotation.set(rx, yaw0 + ry, rz); W.root.add(g); return g; };
  const flip = Math.random() < 0.5 ? 1 : -1, busCol = pick([0xe8b020, 0x2a7ac0, 0xd8d4c8, 0xc03a2a]), trCol = pick([0xd8d0c0, 0x4a6a8a, 0x8a5a3a]);
  let used, busT = null, trT = null;
  if (len >= BUS + TRUCK) { used = BUS + TRUCK; const slack = len - used; busT = flip * (-len / 2 + slack * 0.3 + BUS / 2) ; trT = flip * (len / 2 - slack * 0.3 - TRUCK / 2); }
  else if (len >= BUS) { used = BUS; busT = 0; } else { used = TRUCK; trT = 0; }
  if (busT !== null) {
    put(buildBus(busCol, true), busT, rand(-0.15, 0.15), 0, (flip > 0 ? 0 : Math.PI) + rand(-0.04, 0.04));
    // a burnt car that came down on the roof
    put(buildCar(0x555555, true), busT + rand(-2, 2), rand(-0.2, 0.2), 3.05, rand(-0.5, 0.5) + Math.PI / 2, 0, rand(0.1, 0.22));
    W.fires.push({ p: new THREE.Vector3(...((p => [p[0], 4.4, p[1]])(at(busT + rand(-2, 2), 0)))), s: 1.6, t: 0 });
  }
  if (trT !== null) {
    put(buildTruck(trCol, true), trT, rand(-0.15, 0.15), 0, (flip > 0 ? Math.PI : 0) + rand(-0.05, 0.05));
    if (busT === null) W.fires.push({ p: new THREE.Vector3(...((p => [p[0], 3.9, p[1]])(at(trT - 1, 0)))), s: 1.4, t: 0 });
  }
  // what is left at the ends, and the seam between the two, is filled with a low heap of wreckage
  const slack = len - used;
  if (busT !== null && trT !== null) { const [sx, sz] = at((busT + trT) / 2 + flip * (BUS - TRUCK) / 4, 0); rubbleWall(sx, sz, Math.max(1.6, slack * 0.4 + 1.2), axis, 2.6); }
  if (slack > 0.8) { const e = busT !== null && trT !== null ? slack * 0.3 : slack / 2; for (const s of [-1, 1]) { const [ex, ez] = at(s * (len / 2 - e / 2), 0); rubbleWall(ex, ez, e + 0.6, axis, Math.min(h, 3.4)); } }
  const [cx, cz] = at(0, 0); scorch(cx, cz, Math.min(7, len * 0.4));
  // loose tyres and glass on the road
  const tm = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
  for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 6, 12), tm); const [px, pz] = at(rand(-len / 2, len / 2), (Math.random() < 0.5 ? -1 : 1) * rand(2.2, 3.6)); t.position.set(px, 0.18, pz); t.rotation.set(Math.PI / 2 + rand(-0.2, 0.2), 0, rand(0, 3)); t.castShadow = true; W.root.add(t); }
}

let _twM = null, _stM = null, _wireM = null, _redM = null;
export function twallBlock(x, z, len, axis, h) {
  const W = G.world, ax = axis === 'x', at = (t, o) => ax ? [x + t, z + o] : [x + o, z + t], yaw = ax ? 0 : Math.PI / 2;
  if (!_twM) { const t = pxConcrete('#9c9a92').clone(); t.repeat.set(0.5, 0.5); t.needsUpdate = true; _twM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); _wireM = new THREE.MeshStandardMaterial({ color: 0x8a8c90, roughness: 0.4, metalness: 0.8 }); _redM = new THREE.MeshStandardMaterial({ color: 0xa81c16, roughness: 0.8 }); }
  const n = Math.max(1, Math.round(len / 2.4)), seg = len / n, pg = new THREE.BoxGeometry(seg - 0.05, h, 0.42), fg = new THREE.BoxGeometry(seg - 0.05, 0.5, 1.3), rg = new THREE.BoxGeometry(1.1, 0.7, 0.46);
  for (let i = 0; i < n; i++) {
    const t = -len / 2 + (i + 0.5) * seg, o = rand(-0.04, 0.04), [px, pz] = at(t, o), dy = rand(-0.05, 0.02);
    const p = new THREE.Mesh(pg, _twM); p.position.set(px, h / 2 + dy, pz); p.rotation.y = yaw + rand(-0.012, 0.012); p.castShadow = p.receiveShadow = true; W.root.add(p);
    const f = new THREE.Mesh(fg, _twM); f.position.set(px, 0.25, pz); f.rotation.y = yaw; f.castShadow = f.receiveShadow = true; W.root.add(f);
    if (i % 3 === 1 && h > 2.6) { const r = new THREE.Mesh(rg, _redM); r.position.set(px, Math.min(h - 0.9, 2.5), pz); r.rotation.y = yaw; W.root.add(r); } // Red Ribbon marking
  }
  // hazard paint along the foot of the wall, both faces
  if (len > 3) { _stM = _stM || pxStripes(); const tex = _stM.clone(); tex.repeat.set(Math.max(1, Math.round(len / 2)), 1); tex.needsUpdate = true; const s = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.4, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); s.position.set(x, 0.75, z); s.rotation.y = yaw; W.root.add(s); }
  // razor wire coiled along the top
  const rings = Math.max(2, Math.round(len / 0.42)), wire = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.018, 4, 10), _wireM, rings), o3 = new THREE.Object3D();
  for (let k = 0; k < rings; k++) { const [px, pz] = at(-len / 2 + (k + 0.5) * len / rings, 0); o3.position.set(px, h + 0.28, pz); o3.rotation.set(rand(-0.25, 0.25), yaw + Math.PI / 2 + rand(-0.35, 0.35), 0); o3.updateMatrix(); wire.setMatrixAt(k, o3.matrix); }
  W.root.add(wire);
}
