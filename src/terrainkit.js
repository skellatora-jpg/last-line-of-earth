// Terrain dressing kit: breaks up straight cliff boxes with jagged rock buttresses and strata ledges, and supplies
// roadside / camp set pieces (lamp posts with real lights, burning barrels, jersey barriers, telephone lines, tents,
// dry brush, dead trees) so open levels read as places rather than corridors.
import { THREE, G, rand, pick, V3, Tasks } from './core.js';
import { pxCrate } from './pixeltex.js';

const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
// a box whose vertices are pushed around by a position hash (shared corners move together, so no cracks)
export function rockGeo(w, h, d, amt = 0.3, seed = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 2, Math.max(2, Math.round(h / 2.5)), 2), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = a => (hash(+x.toFixed(2) + a + seed, +y.toFixed(2), +z.toFixed(2)) - 0.5) * 2;
    const top = y > h / 2 - 1e-3;
    p.setXYZ(i, x + k(1) * amt * Math.min(w, 2), y + k(2) * amt * (top ? 1.6 : 0.5), z + k(3) * amt * Math.min(d, 2));
    const ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i));
    uv.setXY(i, (ax > az ? z : x) / 6, y / 6);
  }
  g.computeVertexNormals(); return g;
}
let rockMats = null;
function rockMaterials(base) {
  if (rockMats && rockMats.base === base) return rockMats.list;
  const map = base.map; if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; }
  const list = [0xffffff, 0xe0c8b8, 0xc8b0a0, 0xf0dcc8].map(c => new THREE.MeshStandardMaterial({ map, color: c, roughness: 0.95, flatShading: true }));
  rockMats = { base, list }; return list;
}

// Level.cliff queues each cliff; once the whole layout exists (so gaps and neighbours are known) every face is dressed.
export function queueCliff(...args) {
  const W = G.world; (W._cliffQ || (W._cliffQ = [])).push(args);
  if (W._cliffQ.length === 1) Tasks.run((function* () { yield 0.05; if (G.world !== W) return; for (const a of W._cliffQ) dressCliff(...a); W._cliffQ = []; })());
}
function dressCliff(x0, z0, x1, z1, h, baseMat) {
  const W = G.world, mats = rockMaterials(baseMat);
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
  const faces = [
    { n: [1, 0], at: maxX, a: minZ, b: maxZ }, { n: [-1, 0], at: minX, a: minZ, b: maxZ },
    { n: [0, 1], at: maxZ, a: minX, b: maxX }, { n: [0, -1], at: minZ, a: minX, b: maxX },
  ];
  for (const f of faces) {
    const [nx, nz] = f.n, len = f.b - f.a; if (len < 4) continue;
    const pt = (t, off) => nx ? [f.at + nx * off, t] : [t, f.at + nz * off];
    const mid = pt((f.a + f.b) / 2, 2.5); if (Math.abs(mid[0]) > W.S - 1 || Math.abs(mid[1]) > W.S - 1) continue;
    if (W.solidAt(V3(mid[0], 1, mid[1]))) continue; // face is buried against another wall
    const far = pt((f.a + f.b) / 2, 9); if (W.solidAt(V3(far[0], 1, far[1]))) continue; // narrow gap (cave mouth, gully): leave it clear
    // buttresses: jagged slabs leaning out of the face, with collision so you can't walk into the rock
    for (let t = f.a + rand(1.5, 3); t < f.b - 2; t += rand(4, 7.5)) {
      const w = Math.min(rand(3, 6.5), (f.b - t) * 2 - 1), dep = rand(1.0, 2.4), hh = h * rand(0.45, 1.08); if (w < 2) continue;
      const [cx, cz] = pt(t, dep / 2 - 0.5), [px, pz] = pt(t, dep + 0.3); if (W.solidAt(V3(px, 1, pz))) continue;
      const m = new THREE.Mesh(rockGeo(nx ? dep : w, hh, nx ? w : dep, 0.32, t), pick(mats));
      m.position.set(cx, hh / 2, cz); m.rotation.y = rand(-0.08, 0.08); m.castShadow = m.receiveShadow = true; W.root.add(m);
      const e = f.at + (nx || nz) * (dep - 0.4), hw = w / 2 - 0.4;
      if (nx) W.addCollider(Math.min(f.at, e), 0, t - hw, Math.max(f.at, e), hh * 0.9, t + hw); else W.addCollider(t - hw, 0, Math.min(f.at, e), t + hw, hh * 0.9, Math.max(f.at, e));
    }
    // strata ledges: broken horizontal lips that kill the ruler-straight lines
    for (const yk of [0.32, 0.58, 0.82]) {
      for (let t = f.a + rand(0, 4); t < f.b - 3; t += rand(7, 14)) {
        const w = Math.min(rand(4, 10), f.b - t - 1); if (w < 2) continue;
        const [cx, cz] = pt(t + w / 2, 0.25);
        const m = new THREE.Mesh(rockGeo(nx ? 0.9 : w, rand(0.5, 1.1), nx ? w : 0.9, 0.22, t * 3 + yk), pick(mats));
        m.position.set(cx, h * yk + rand(-0.6, 0.6), cz); W.root.add(m);
      }
    }
    // scree, dry brush and the odd dead tree along the foot of the wall
    for (let t = f.a + 1; t < f.b - 1; t += rand(2.5, 5)) {
      const off = rand(0.4, 3.2), [x, z] = pt(t, off); if (W.solidAt(V3(x, 0.5, z))) continue;
      const r = Math.random();
      if (r < 0.5) { const s = rand(0.25, 0.7); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), pick(mats)); m.position.set(x, s * 0.35, z); m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); W.root.add(m); }
      else if (r < 0.85) brush(x, z, rand(0.6, 1.2));
      else if (r < 0.93) deadTree(x, z, rand(2.2, 4));
    }
  }
}

// ---- small natural set pieces ----
let brushTex = null;
function brushMat() {
  if (brushTex) return brushTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const bx = 16 + rand(-12, 12); x.strokeStyle = pick(['#8a7040', '#6a5530', '#a08850', '#5a6a30']); x.lineWidth = 1; x.beginPath(); x.moveTo(16 + rand(-3, 3), 24); x.quadraticCurveTo(bx, rand(8, 18), bx + rand(-4, 4), rand(1, 12)); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return (brushTex = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }));
}
export function brush(x, z, s = 1) {
  const W = G.world, m = brushMat();
  for (let k = 0; k < 2; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4 * s, 1.05 * s), m); p.position.set(x, 0.5 * s, z); p.rotation.y = k * Math.PI / 2 + rand(0, 1); W.root.add(p); }
}
const barkM = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1, flatShading: true });
export function deadTree(x, z, h = 3) {
  const W = G.world, g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, h, 5), barkM); trunk.position.y = h / 2; trunk.rotation.z = rand(-0.12, 0.12); g.add(trunk);
  for (let i = 0; i < 4; i++) { const bl = rand(0.7, 1.5); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, bl, 4), barkM); const a = rand(0, 6.28); b.position.set(Math.cos(a) * bl * 0.35, h * rand(0.55, 0.95), Math.sin(a) * bl * 0.35); b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(b); }
  g.position.set(x, 0, z); g.rotation.y = rand(0, 6); W.root.add(g); W.addCollider(x - 0.2, 0, z - 0.2, x + 0.2, h, z + 0.2);
}

// ---- man-made roadside and camp set pieces ----
const poleM = new THREE.MeshStandardMaterial({ color: 0x5a5048, roughness: 0.8 }), metalM = new THREE.MeshStandardMaterial({ color: 0x6a6a70, roughness: 0.5, metalness: 0.5 });
export function lampPost(x, z, facing = 0, lit = true) {
  const W = G.world, g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6, 6), metalM); p.position.y = 3; g.add(p);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.6), metalM); arm.position.set(0, 5.95, 0.75); g.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.6), metalM); head.position.set(0, 5.85, 1.45); g.add(head);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.5), new THREE.MeshBasicMaterial({ color: lit ? 0xffc070 : 0x40382c })); bulb.position.set(0, 5.76, 1.45); g.add(bulb);
  if (lit) { const l = new THREE.PointLight(0xffb060, 9, 18, 1.6); l.position.set(0, 5.4, 1.45); g.add(l); }
  g.position.set(x, 0, z); g.rotation.y = facing; W.root.add(g); W.addCollider(x - 0.15, 0, z - 0.15, x + 0.15, 6, z + 0.15);
}
export function fireBarrel(x, z, light = true) {
  const W = G.world;
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide })); b.position.set(x, 0.5, z); W.root.add(b);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.38, 10), new THREE.MeshBasicMaterial({ color: 0xff8a30 })); glow.rotation.x = -Math.PI / 2; glow.position.set(x, 0.92, z); W.root.add(glow);
  W.addCollider(x - 0.45, 0, z - 0.45, x + 0.45, 1, z + 0.45);
  W.fires.push({ p: V3(x, 1.1, z), s: 0.5, t: 0 });
  if (!light) return; const l = new THREE.PointLight(0xff8030, 7, 12, 1.8); l.position.set(x, 1.8, z); W.root.add(l);
  (W.flicker || (W.flicker = [])).push(l);
}
const jerseyM = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9 });
export function jersey(x, z, rotY = 0, n = 1) { // concrete road barriers, chipped and offset
  const W = G.world;
  for (let i = 0; i < n; i++) {
    const ox = Math.cos(rotY) * i * 2.1, oz = -Math.sin(rotY) * i * 2.1;
    const s = new THREE.Shape(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.12, 0.3); s.lineTo(0.09, 0.85); s.lineTo(-0.09, 0.85); s.lineTo(-0.12, 0.3); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false }); g.translate(0, 0, -1);
    const m = new THREE.Mesh(g, jerseyM); m.position.set(x + ox, 0, z + oz); m.rotation.y = rotY + Math.PI / 2 + rand(-0.06, 0.06); m.castShadow = true; W.root.add(m);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.12), new THREE.MeshBasicMaterial({ color: 0xd04030, side: THREE.DoubleSide })); stripe.position.copy(m.position).setY(0.7); stripe.rotation.y = m.rotation.y + Math.PI / 2; stripe.scale.x = 0.98; W.root.add(stripe);
    W.addCollider(x + ox - 1.05, 0, z + oz - 1.05, x + ox + 1.05, 0.85, z + oz + 1.05);
  }
}
const wireM = new THREE.LineBasicMaterial({ color: 0x1a1612 });
export function telephoneLine(x, z0, z1, step = 22) { // poles with crossbars and sagging wires
  const W = G.world, tops = [];
  for (let z = z0; z <= z1; z += step) {
    const lean = rand(-0.05, 0.05), p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8, 6), poleM); p.position.set(x, 4, z); p.rotation.z = lean; W.root.add(p);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), poleM); bar.position.set(x - lean * 7.5, 7.4, z); W.root.add(bar);
    W.addCollider(x - 0.2, 0, z - 0.2, x + 0.2, 8, z + 0.2); tops.push([x - lean * 7.5, z]);
  }
  for (let i = 0; i < tops.length - 1; i++) for (const dx of [-0.9, 0, 0.9]) {
    const [ax, az] = tops[i], [bx, bz] = tops[i + 1], pts = [];
    for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector3(ax + (bx - ax) * t + dx, 7.5 - Math.sin(t * Math.PI) * 1.1, az + (bz - az) * t)); }
    W.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
  }
}
const tentM = new THREE.MeshStandardMaterial({ color: 0x5a6238, roughness: 1, side: THREE.DoubleSide, flatShading: true });
export function tent(x, z, rotY = 0) {
  const W = G.world, g = new THREE.Group();
  const s = new THREE.Shape(); s.moveTo(-2, 0); s.lineTo(2, 0); s.lineTo(0, 2.4); s.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }), tentM); body.position.z = -2; g.add(body);
  const flap = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6), new THREE.MeshBasicMaterial({ color: 0x1a1a12 })); flap.position.set(0, 0.8, 2.01); g.add(flap);
  g.position.set(x, 0, z); g.rotation.y = rotY; W.root.add(g);
  const c = Math.abs(Math.cos(rotY)) > 0.5; W.addCollider(x - (c ? 2 : 2), 0, z - (c ? 2 : 2), x + 2, 2.2, z + 2);
}
export function crateStack(x, z) {
  const W = G.world, m = new THREE.MeshStandardMaterial({ map: pxCrate(), roughness: 0.9 });
  W.addBox(x, 0, z, 1.2, 1.2, 1.2, m, { hp: 30, debrisColor: 0x8a6a3a }); W.addBox(x + 1.25, 0, z + rand(-0.2, 0.2), 1.2, 1.2, 1.2, m, { hp: 30, debrisColor: 0x8a6a3a });
  if (Math.random() < 0.6) W.addBox(x + 0.6, 1.2, z, 1.1, 1.1, 1.1, m, { hp: 25, debrisColor: 0x8a6a3a });
}
export function roadDebris(x0, z0, x1, z1, n = 30) { // tyre marks, potholes and litter decals on the road
  const W = G.world, dark = new THREE.MeshBasicMaterial({ color: 0x18181a, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  for (let i = 0; i < n; i++) {
    const x = rand(x0, x1), z = rand(z0, z1), r = Math.random();
    const g = r < 0.5 ? new THREE.PlaneGeometry(0.25, rand(3, 9)) : new THREE.CircleGeometry(rand(0.4, 1.1), 7);
    const m = new THREE.Mesh(g, dark); m.rotation.set(-Math.PI / 2, 0, r < 0.5 ? rand(-0.3, 0.3) : rand(0, 6)); m.position.set(x, 0.04, z); W.root.add(m);
  }
}
// called every frame by the world: fire light flicker
export function flickerLights(W, t) { if (W.flicker) for (const [i, l] of W.flicker.entries()) l.intensity = 6 + Math.sin(t * 17 + i * 3) * 1.4 + Math.sin(t * 29 + i) * 1.1; }

// ---- battlefield set pieces: barbed wire, tank traps, scorched shell holes ----
const rustM = new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.8, metalness: 0.5 });
const barbM = new THREE.LineBasicMaterial({ color: 0x2a2420 });
export function barbedWire(x0, z0, x1, z1) { // concertina coil strung between iron pickets
  const W = G.world, dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, px = -uz, pz = ux;
  const loops = Math.max(3, Math.round(len / 0.9)), pts = [];
  for (let k = 0; k <= loops * 14; k++) {
    const t = k / (loops * 14), a = t * loops * 6.283, r = 0.42 + Math.sin(t * 23) * 0.04, along = t * len + Math.sin(a) * 0.12;
    pts.push(new THREE.Vector3(x0 + ux * along + px * Math.cos(a) * r, 0.45 + Math.sin(a) * r + Math.sin(t * 9) * 0.05, z0 + uz * along + pz * Math.cos(a) * r));
  }
  W.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), barbM));
  for (const h of [0.95, 0.15]) W.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, h, z0), new THREE.Vector3((x0 + x1) / 2, h - 0.08, (z0 + z1) / 2), new THREE.Vector3(x1, h, z1)]), barbM));
  for (let s = 0; s <= len + 0.01; s += Math.max(2.4, len / Math.ceil(len / 3))) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 0.07), rustM); p.position.set(x0 + ux * s, 0.55, z0 + uz * s); p.rotation.set(rand(-0.12, 0.12), 0, rand(-0.12, 0.12)); W.root.add(p);
  }
}
export function tankTrap(x, z) { // steel hedgehog: three crossed girders
  const W = G.world, g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), rustM); b.rotation.set(i === 0 ? 0.95 : 0, i * 2.094, i === 0 ? 0 : 0.95); b.castShadow = true; g.add(b); }
  g.children[1].rotation.set(0.95, 0, 0); g.children[2].rotation.set(0, 0, -0.95); g.children[0].rotation.set(0.6, 0.8, 0.6);
  g.position.set(x, 0.75, z); g.rotation.y = rand(0, 6.28); W.root.add(g);
  W.addCollider(x - 0.6, 0, z - 0.6, x + 0.6, 1.3, z + 0.6);
}
let scorchTex = null;
function scorchMap() {
  if (scorchTex) return scorchTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 150; i++) { const a = Math.random() * 6.283, d = Math.pow(Math.random(), 0.6) * 30; x.fillStyle = `rgba(${18 + Math.random() * 20 | 0},${14 + Math.random() * 12 | 0},10,${(1 - d / 32) * 0.35})`; x.fillRect(32 + Math.cos(a) * d | 0, 32 + Math.sin(a) * d | 0, 2 + Math.random() * 3 | 0, 2 + Math.random() * 3 | 0); }
  for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; x.strokeStyle = 'rgba(20,16,12,0.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * 31, 32 + Math.sin(a) * 31); x.stroke(); }
  scorchTex = new THREE.CanvasTexture(c); scorchTex.magFilter = THREE.NearestFilter; return scorchTex;
}
export function scorch(x, z, r) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: scorchMap(), transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.set(-Math.PI / 2, 0, rand(0, 6.28)); m.position.set(x, 0.05, z); G.world.root.add(m);
}
const bagM = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 1, flatShading: true });
export function sandbagArc(x, z, r, a0, a1) { // half ring of sandbags on a crater lip: cover to crouch behind
  const W = G.world, n = Math.round((a1 - a0) * r / 0.75);
  for (let row = 0; row < 2; row++) for (let i = 0; i <= n - row; i++) {
    const a = a0 + (i + row * 0.5) / n * (a1 - a0), bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
    const b = new THREE.Mesh(rockGeo(0.78, 0.3, 0.42, 0.12, bx + bz + row), bagM); b.position.set(bx, 0.15 + row * 0.29, bz); b.rotation.y = -a + Math.PI / 2; b.castShadow = true; W.root.add(b);
    if (row === 0) W.addCollider(bx - 0.4, 0, bz - 0.4, bx + 0.4, 0.6, bz + 0.4);
  }
}
