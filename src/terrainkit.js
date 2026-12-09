// Terrain dressing kit: breaks up straight cliff boxes with jagged rock buttresses and strata ledges, and supplies
// roadside / camp set pieces (lamp posts with real lights, burning barrels, jersey barriers, telephone lines, tents,
// dry brush, dead trees) so open levels read as places rather than corridors.
import { THREE, G, rand, pick, V3, Tasks } from './core.js';
import { pxCrate, pxConcrete, pxRock } from './pixeltex.js';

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
// ---- sandbags: pillow-shaped burlap bags with pinched, tied ends, laid in a staggered brick bond ----
let _bagGeo = null, _bagMat = null;
function bagTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#a89064'; x.fillRect(0, 0, 64, 32);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = 'rgba(70,52,30,0.18)'; x.fillRect(i, 0, 1, 32); }
  for (let j = 0; j < 32; j += 2) { x.fillStyle = 'rgba(255,240,200,0.10)'; x.fillRect(0, j, 64, 1); }
  for (let k = 0; k < 140; k++) { x.fillStyle = `rgba(${60 + Math.random() * 60 | 0},${45 + Math.random() * 40 | 0},25,${Math.random() * 0.25})`; x.fillRect(Math.random() * 64 | 0, Math.random() * 32 | 0, 2, 1); }
  x.fillStyle = 'rgba(60,44,24,0.55)'; x.fillRect(0, 15, 64, 2); // seam
  x.fillStyle = 'rgba(50,36,20,0.6)'; x.fillRect(2, 0, 3, 32); x.fillRect(59, 0, 3, 32); // tied ends
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function sandbagGeo() {
  if (_bagGeo) return _bagGeo;
  const L = 0.86, H = 0.26, D = 0.46, g = new THREE.BoxGeometry(L, H, D, 10, 3, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const nx = x / (L / 2), nz = z / (D / 2), ny = y / (H / 2);
    const pinch = 1 - 0.5 * Math.pow(Math.abs(nx), 5);
    const puff = (1 - nx * nx * 0.6) * (1 - nz * nz * 0.7);
    y = ny * (H / 2) * pinch * (0.75 + 0.35 * puff) - (ny < 0 ? 0 : 0.02 * nx * nx);
    z = nz * (D / 2) * pinch * (0.9 + 0.12 * (1 - ny * ny));
    x = nx * (L / 2) * (1 - 0.08 * (1 - Math.abs(ny)) * (1 - Math.abs(nz)));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); g.translate(0, 0.11, 0); return (_bagGeo = g);
}
export function sandbagMat() { return _bagMat || (_bagMat = new THREE.MeshStandardMaterial({ map: bagTex(), roughness: 1, color: 0xffffff })); }
// one instanced wall of bags along a line: rows high, two bags deep, joints staggered
export function sandbagWall(x, z, len, axis, rows = 5, deep = 2) {
  const W = G.world, perRow = Math.ceil(len / 0.84) + 1, list = [];
  for (let r = 0; r < rows; r++) for (let d = 0; d < deep - (r === rows - 1 ? 1 : 0); d++) for (let i = 0; i < perRow; i++) {
    const t = -len / 2 + (i + (r % 2 ? 0.5 : 0)) * 0.84; if (t > len / 2 - 0.2) continue;
    const off = (d - (deep - 1) / 2) * 0.46 * (r === rows - 1 ? 0 : 1);
    list.push([t + rand(-0.05, 0.05), r * 0.245, off + rand(-0.04, 0.04), rand(-0.08, 0.08), rand(-0.05, 0.05)]);
  }
  const m = new THREE.InstancedMesh(sandbagGeo(), sandbagMat(), list.length); const o = new THREE.Object3D(), col = new THREE.Color();
  list.forEach(([t, y, off, ry, rz], k) => {
    o.position.set(axis === 'x' ? x + t : x + off, y, axis === 'x' ? z + off : z + t); o.rotation.set(0, (axis === 'x' ? 0 : Math.PI / 2) + ry, rz); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    const v = rand(0.82, 1.08); m.setColorAt(k, col.setRGB(v, v * rand(0.96, 1.02), v * rand(0.9, 1)));
  });
  m.castShadow = true; m.receiveShadow = true; W.root.add(m); return m;
}
const bagM = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 1, flatShading: true });
export function sandbagArc(x, z, r, a0, a1) { // half ring of sandbags on a crater lip: cover to crouch behind
  const W = G.world, n = Math.round((a1 - a0) * r / 0.75);
  for (let row = 0; row < 3; row++) for (let i = 0; i <= n - (row % 2); i++) {
    const a = a0 + (i + (row % 2) * 0.5) / n * (a1 - a0), bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
    const b = new THREE.Mesh(sandbagGeo(), sandbagMat()); b.position.set(bx, row * 0.245, bz); b.rotation.y = -a + Math.PI / 2; b.castShadow = true; W.root.add(b);
    if (row === 0) W.addCollider(bx - 0.4, 0, bz - 0.4, bx + 0.4, 0.75, bz + 0.4);
  }
}

// ---- rubble barricade: an uneven heap with slabs, spill-out debris on both sides, rebar and dust ----
const rebarM = new THREE.MeshStandardMaterial({ color: 0x5a3a28, roughness: 0.7, metalness: 0.5 });
// half-width of a heap's footprint for a given height: a wide toe, so the sides slope instead of standing upright
export const heapBase = h => Math.min(3.2, Math.max(1.5, h * 0.5));
// cross-section of a heap as [distance from the ridge / base, height / crest]: gentle toe, steeper shoulder, rounded top
const PROF = [[0.95, 0], [0.62, 0.42], [0.3, 0.78], [0, 0.95]];
const _unit = new THREE.BoxGeometry(1, 1, 1), winM = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.3, metalness: 0.4 });
// A collapsed-building heap: one solid mound of compacted debris, with the big pieces of the building lying on it
// (broken floor slabs, lengths of facade with their window openings, snapped columns) and only a handful of loose
// blocks at its foot. `natural` makes it a rock slide instead: the same mound with boulders on it.
export function rubbleWall(x, z, len, axis, h, natural = false, tint = null) {
  const W = G.world, ax = axis === 'x', at = (t, o) => ax ? [x + t, z + o] : [x + o, z + t];
  // each heap gets a palette: grey office concrete, red brick, pale plaster, or fire-blackened
  const [cc, dc] = tint ? tint : natural ? [0x9a6a4a, 0x5a3a2a] : pick([[0x8e8a82, 0x3a3532], [0x8e8a82, 0x3a3532], [0xa0604a, 0x4a2a22], [0xc0b8a8, 0x6a6258], [0x625e58, 0x221e1c]]);
  const tex = natural ? pxRock() : pxConcrete('#b4b0a8');
  const pieceM = new THREE.MeshStandardMaterial({ map: tex, color: cc, roughness: 0.95 }), darkM = new THREE.MeshStandardMaterial({ color: dc, roughness: 1, flatShading: true });
  const B = heapBase(h), sc = Math.min(1, Math.max(0.4, h / 4.5)); // low heaps get proportionally smaller pieces
  const glassM = tint && tint[2] ? new THREE.MeshStandardMaterial({ color: tint[2], metalness: 0.5, roughness: 0.2, emissive: 0x0a1424 }) : winM;
  const halfW = (y, ch) => { const k = Math.min(0.95, Math.max(0, y / ch)); for (let i = 0; i < 3; i++) if (k <= PROF[i + 1][1]) { const f = (k - PROF[i][1]) / (PROF[i + 1][1] - PROF[i][1]); return B * (PROF[i][0] + (PROF[i + 1][0] - PROF[i][0]) * f); } return 0; };
  // ridge line: an uneven crest that wanders a little off the centre line
  const st = Math.max(2, Math.ceil(len / 1.5)), crest = [], mid = [];
  for (let i = 0; i <= st; i++) { crest.push(Math.max(0.6, h * (0.62 + 0.38 * Math.abs(Math.sin(i * 1.7 + x * 0.3))) * rand(0.9, 1.05))); mid.push(Math.sin(i * 0.9 + z * 0.2) * B * 0.14); }
  const crestAt = t => { const f = Math.min(st - 0.001, Math.max(0, (t + len / 2) / len * st)), i = f | 0, k = f - i; return [crest[i] * (1 - k) + crest[i + 1] * k, mid[i] * (1 - k) + mid[i + 1] * k]; };
  // the mound itself: faceted, textured, solid
  { const rings = [];
    for (let i = 0; i <= st; i++) { const t = -len / 2 + i * len / st, c = crest[i], m = mid[i], r = [];
      for (let k = -3; k <= 3; k++) { const [fo, fy] = PROF[3 - Math.abs(k)], edge = Math.abs(k) === 3, j = edge ? 1 : rand(0.88, 1.12); r.push([t + (edge || i === 0 || i === st ? 0 : rand(-0.3, 0.3)), c * fy * j, m * fy + Math.sign(k) * B * fo * (edge ? rand(0.9, 1.1) : j), t * 0.3, (k + 3) * 0.45]); }
      rings.push(r); }
    const pos = [], uv = [], V = v => { const [px, pz] = at(v[0], v[2]); pos.push(px, v[1], pz); uv.push(v[3], v[4]); };
    for (let i = 0; i < st; i++) { const a = rings[i], b = rings[i + 1]; for (let k = 0; k < 6; k++) { V(a[k]); V(a[k + 1]); V(b[k]); V(b[k]); V(a[k + 1]); V(b[k + 1]); } }
    for (const a of [rings[0], rings[st]]) for (let k = 1; k < 6; k++) { V(a[0]); V(a[k]); V(a[k + 1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(cc).lerp(new THREE.Color(dc), 0.45), roughness: 1, side: THREE.DoubleSide }));
    body.castShadow = body.receiveShadow = true; W.root.add(body); }
  // a spot on the slope: along the heap, which side, how far up
  const spot = (lo, hi) => { const t = rand(-len / 2 + 0.6, len / 2 - 0.6), [ch, m] = crestAt(t), y = rand(lo, hi) * ch, side = Math.random() < 0.5 ? -1 : 1; return { t, y, side, off: m * (y / ch) + side * halfW(y, ch) }; };
  const o = new THREE.Object3D(), col = new THREE.Color(); o.rotation.order = 'YXZ';
  // lay a flat piece (w wide, hh tall, th thick) against the slope, leaning back on the heap by `lean` from upright
  const leanAt = (sp, lean, yaw, roll, out = 0.2) => { const [px, pz] = at(sp.t, sp.off + sp.side * out); o.position.set(px, sp.y, pz); o.rotation.set(-sp.side * lean, (ax ? 0 : Math.PI / 2) + yaw, roll); };
  const inst = (list, material, geo = _unit) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, material, list.length); list.forEach((f, k) => { f(); o.updateMatrix(); m.setMatrixAt(k, o.matrix); const v = rand(0.8, 1.08); m.setColorAt(k, col.setRGB(v, v, v * rand(0.96, 1.02))); }); m.castShadow = m.receiveShadow = true; W.root.add(m); };
  const flat = [], blocks = [];
  if (!natural) {
    // broken floor slabs leaning on the slopes, a few lying flat where they slid off
    for (let k = 0; k < Math.round(len / 2.2); k++) flat.push(() => { const sp = spot(0.2, 0.62); leanAt(sp, rand(0.75, 1.15), rand(-0.4, 0.4), rand(-0.2, 0.2), 0.25); o.scale.set(rand(2.2, 4.2) * sc, rand(2, 3.4) * sc, rand(0.24, 0.36)); });
    for (let k = 0; k < Math.round(len / 4.5); k++) flat.push(() => { const side = Math.random() < 0.5 ? -1 : 1, [px, pz] = at(rand(-len / 2, len / 2), side * rand(B + 0.3, B + 2.2)); o.position.set(px, 0.14, pz); o.rotation.set(Math.PI / 2 + rand(-0.08, 0.08), rand(0, 3), rand(-0.08, 0.08)); o.scale.set(rand(1.4, 2.6), rand(1.2, 2.2), rand(0.2, 0.3)); });
    // snapped columns
    for (let k = 0; k < Math.round(len / 5); k++) flat.push(() => { const sp = spot(0.3, 0.7); leanAt(sp, rand(0.5, 1.25), rand(-0.9, 0.9), rand(-0.3, 0.3), 0.3); o.scale.set(0.5, rand(2.6, 4.6) * sc, 0.5); });
    inst(flat, pieceM);
    // lengths of facade, window openings and all
    for (let k = 0; k < (h < 3 ? 0 : Math.max(len > 6 ? 1 : 0, Math.round(len / 7))); k++) {
      const g = new THREE.Group(), w = rand(2.8, 3.9), hh = rand(2.1, 2.8), n = w > 3.3 ? 2 : 1; const pn = new THREE.Mesh(_unit, pieceM); pn.scale.set(w, hh, 0.28); g.add(pn);
      for (let i = 0; i < n; i++) { const win = new THREE.Mesh(_unit, glassM); win.scale.set(0.95, 1.15, 0.31); win.position.set((i - (n - 1) / 2) * 1.6, 0.1, 0); g.add(win); }
      const sp = spot(0.15, 0.45); leanAt(sp, rand(0.55, 0.95), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.35); g.position.copy(o.position); g.rotation.order = 'YXZ'; g.rotation.copy(o.rotation);
      g.traverse(q => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); W.root.add(g);
    }
  }
  // loose blocks: a few on the slopes, a thin scatter past the toe (a rock slide gets more, and bigger)
  const geo = new THREE.DodecahedronGeometry(1, 0); o.rotation.order = 'XYZ';
  const onSlope = Math.round(len * (natural ? 2.2 : 0.8)), spill = Math.round(len * (natural ? 1.4 : 1.0));
  for (let k = 0; k < onSlope; k++) blocks.push(() => { const sp = spot(0, 0.9), sz = natural ? rand(0.8, 1.9) * (1 - sp.y / (h * 1.6)) : rand(0.45, 1.0); const [px, pz] = at(sp.t, sp.off); o.position.set(px, sp.y + sz * 0.2, pz); o.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); o.scale.set(sz * rand(0.8, 1.25), sz * rand(0.55, 0.9), sz * rand(0.8, 1.25)); });
  for (let k = 0; k < spill; k++) blocks.push(() => { const side = Math.random() < 0.5 ? -1 : 1, d = B * 0.95 + Math.pow(Math.random(), 1.6) * 3.4, sz = Math.max(0.12, rand(0.15, 0.6) * (1.2 - (d - B) / 5)), [px, pz] = at(rand(-len / 2 - 0.5, len / 2 + 0.5), side * d); o.position.set(px, sz * 0.3, pz); o.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); o.scale.set(sz * rand(0.8, 1.25), sz * rand(0.55, 0.9), sz * rand(0.8, 1.25)); });
  inst(blocks.filter((_, k) => k % 3 !== 0), natural ? pieceM : new THREE.MeshStandardMaterial({ color: cc, roughness: 0.95, flatShading: true }), geo); inst(blocks.filter((_, k) => k % 3 === 0), darkM, geo);
  // twisted rebar poking out of the heap
  if (!natural) for (let k = 0; k < Math.round(len / 3); k++) { const sp = spot(0.3, 0.8), [px, pz] = at(sp.t, sp.off * 0.8); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, rand(1.2, 2.4), 4), rebarM); r.position.set(px, sp.y + 0.4, pz); r.rotation.set(rand(-1, 1), rand(0, 3), rand(-1, 1)); W.root.add(r); }
  // dust stain under the spill
  const dw = B * 2 + 7, dust = new THREE.Mesh(new THREE.PlaneGeometry(ax ? len + 4 : dw, ax ? dw : len + 4), new THREE.MeshBasicMaterial({ color: 0x6a645c, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  dust.rotation.x = -Math.PI / 2; dust.position.set(x, 0.03, z); W.root.add(dust);
  if (!natural && h >= 2.5) rubbleJunk(x, z, len, axis, h * 0.85, at);
}
// Man-made wreckage mixed into a rubble heap so it reads as a fallen building rather than a rock pile:
// steel I-beams jutting out at angles, bent pipes, broken window frames with glass, AC units, tyres, a toppled sign.
const steelM = new THREE.MeshStandardMaterial({ color: 0x5e4a40, roughness: 0.55, metalness: 0.6, flatShading: true });
const steelM2 = new THREE.MeshStandardMaterial({ color: 0x3e4a52, roughness: 0.5, metalness: 0.7, flatShading: true });
const pipeM = new THREE.MeshStandardMaterial({ color: 0x8a8c88, roughness: 0.45, metalness: 0.6 });
const frameM = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.6 }), glassM = new THREE.MeshStandardMaterial({ color: 0x5a8ab8, metalness: 0.6, roughness: 0.1, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
const acM = new THREE.MeshStandardMaterial({ color: 0xc8c6be, roughness: 0.6, metalness: 0.2 }), tyreM = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
function iBeam(l, m) { const g = new THREE.Group(); const w = 0.42, t = 0.07; for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, t, l), m); f.position.y = s * (w / 2 - t / 2); g.add(f); } g.add(new THREE.Mesh(new THREE.BoxGeometry(t, w, l), m)); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
export function rubbleJunk(x, z, len, axis, h, at) {
  const W = G.world; at = at || ((t, o) => axis === 'x' ? [x + t, z + o] : [x + o, z + t]); const yaw = axis === 'x' ? 0 : Math.PI / 2;
  // I-beams: lean out of the heap, some resting on the spill
  for (let k = 0; k < Math.max(1, Math.round(len / 4)); k++) {
    const b = iBeam(rand(3, 6.5), Math.random() < 0.6 ? steelM : steelM2); const [px, pz] = at(rand(-len / 2 + 1, len / 2 - 1), rand(-1.5, 1.5));
    b.position.set(px, rand(h * 0.3, h * 0.75), pz); b.rotation.set(rand(-0.7, 0.7), yaw + rand(-1.2, 1.2), rand(-0.5, 0.5)); W.root.add(b);
  }
  // pipes and conduit
  for (let k = 0; k < Math.round(len / 5); k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, rand(1.6, 3.2), 8), pipeM); const [px, pz] = at(rand(-len / 2, len / 2), rand(-2, 2)); p.position.set(px, rand(0.3, h * 0.5), pz); p.rotation.set(rand(0.6, 1.5), rand(0, 3), rand(-0.4, 0.4)); p.castShadow = true; W.root.add(p); }
  // broken window frames (some glass left in)
  for (let k = 0; k < Math.round(len / 6); k++) {
    const g = new THREE.Group(), fw = rand(1.2, 1.8), fh = rand(1.4, 2);
    for (const [w, hh, ox, oy] of [[fw, 0.1, 0, fh / 2], [fw, 0.1, 0, -fh / 2], [0.1, fh, fw / 2, 0], [0.1, fh, -fw / 2, 0], [0.06, fh, 0, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.1), frameM); m.position.set(ox, oy, 0); g.add(m); }
    if (Math.random() < 0.7) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(fw * 0.45, fh * rand(0.4, 0.9)), glassM); gl.position.set(-fw / 4, -fh * 0.1, 0); g.add(gl); }
    const [px, pz] = at(rand(-len / 2, len / 2), (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 2.4)); g.position.set(px, rand(0.4, h * 0.5), pz); g.rotation.set(rand(-1.2, -0.3), rand(0, 6), rand(-0.4, 0.4)); W.root.add(g);
  }
  // AC units, tyres, the odd toppled street sign
  for (let k = 0; k < Math.round(len / 7); k++) { const a = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.7), acM); const [px, pz] = at(rand(-len / 2, len / 2), (Math.random() < 0.5 ? -1 : 1) * rand(1, 3)); a.position.set(px, 0.4, pz); a.rotation.set(rand(-0.3, 0.3), rand(0, 3), rand(-0.5, 0.5)); a.castShadow = true; W.root.add(a); const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 12), steelM2); gr.rotation.z = Math.PI / 2; gr.position.set(0.56, 0, 0); a.add(gr); }
  for (let k = 0; k < Math.round(len / 9); k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.16, 6, 12), tyreM); const [px, pz] = at(rand(-len / 2, len / 2), (Math.random() < 0.5 ? -1 : 1) * rand(1.2, 3.4)); t.position.set(px, 0.2, pz); t.rotation.set(Math.PI / 2 + rand(-0.3, 0.3), 0, rand(0, 3)); W.root.add(t); }
  if (len > 9 && Math.random() < 0.6) { const g = new THREE.Group(); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), pipeM); post.position.y = 1.3; g.add(post); const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.04), new THREE.MeshStandardMaterial({ color: pick([0x2a7a3a, 0xc8a020, 0x2a4a9a, 0xb02020]), roughness: 0.5 })); plate.position.y = 2.5; plate.rotation.z = Math.PI / 4; g.add(plate); const [px, pz] = at(rand(-len / 2, len / 2), (Math.random() < 0.5 ? -1 : 1) * rand(1.5, 3)); g.position.set(px, 0.1, pz); g.rotation.set(rand(1.1, 1.4), rand(0, 6), 0); W.root.add(g); }
}
// ---- desert: wind-rippled sand floor and smooth dunes. Each dune is one smooth mesh; underneath, stacked 0.45 m
// collider slabs follow its contour lines, so you can walk up it like any stepped hill. Rotation is 0 or 90 degrees
// only, because colliders are axis-aligned boxes.
let _sandMat = null;
function sandTex() {
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#c99a5e'; x.fillRect(0, 0, N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const r = Math.sin((j + Math.sin(i * 0.2) * 2.2) * 0.78); // ripples across the wind
    if (r > 0.72) { x.fillStyle = 'rgba(255,226,170,0.35)'; x.fillRect(i, j, 1, 1); } else if (r < -0.8) { x.fillStyle = 'rgba(120,80,40,0.22)'; x.fillRect(i, j, 1, 1); }
    if (hash(i, j, 3) > 0.94) { x.fillStyle = `rgba(${hash(i, j, 5) > 0.5 ? '90,62,34' : '240,214,160'},0.45)`; x.fillRect(i, j, 1, 1); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function sandMat() { return _sandMat || (_sandMat = new THREE.MeshStandardMaterial({ map: sandTex(), roughness: 1 })); }
export function sandFloor(size, pads = []) { // pads: [x0, z0, x1, z1] rectangles that stay paved
  const W = G.world, m = sandMat().clone(); m.map = sandTex(); m.map.repeat.set(size / 5, size / 5);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m); g.rotation.x = -Math.PI / 2; g.position.y = 0.012; g.receiveShadow = true; W.root.add(g);
  for (const [x0, z0, x1, z1] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), W.concMat || new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.9 }));
    p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2); p.receiveShadow = true; W.root.add(p);
  }
}
export function dune(x, z, rx, rz, h) {
  const W = G.world, prof = d => d >= 1 ? 0 : (Math.cos(d * Math.PI) + 1) / 2;
  const seg = Math.max(12, Math.min(40, Math.round(Math.max(rx, rz) / 1.6)));
  const g = new THREE.PlaneGeometry(rx * 2, rz * 2, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), lz = p.getZ(i), d = Math.hypot(lx / rx, lz / rz);
    const ripple = 0.08 * Math.sin(lx * 0.9 + Math.sin(lz * 0.3) * 2) * prof(d);
    p.setY(i, h * prof(d) + ripple - (d >= 0.98 ? 0.06 : 0)); uv.setXY(i, (lx + x) / 5, (lz + z) / 5);
  }
  g.computeVertexNormals();
  const mat = sandMat(); if (!mat.map.wrapS) mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, mat); m.position.set(x, 0, z); m.receiveShadow = true; m.castShadow = h > 3; W.root.add(m);
  const STEP = 0.45;
  for (let k = 1; k * STEP <= h + 0.01; k++) {
    const d = Math.acos(Math.max(-1, Math.min(1, 2 * (k * STEP - STEP * 0.5) / h - 1))) / Math.PI, s = 0.8 * d; if (s < 0.04) break;
    const c = W.addCollider(x - rx * s, (k - 1) * STEP - (k === 1 ? 1 : 0), z - rz * s, x + rx * s, k * STEP, z + rz * s); c.terrain = true;
  }
  return m;
}
// scatter dunes in a ring around (cx, cz), skipping anything near keep points [x, z, r]
export function duneField(cx, cz, r0, r1, n, keep = [], seed = 1) {
  let sd = seed * 9301 + 49297; const R = (a, b) => a + ((sd = (sd * 16807) % 2147483647) / 2147483647) * (b - a);
  const placed = [], S = G.world.S;
  for (let tries = 0; tries < n * 30 && placed.length < n; tries++) {
    const a = R(0, Math.PI * 2), rr = R(r0, r1), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    const edge = Math.max(Math.abs(x), Math.abs(z)) > S - 18; const big = edge ? 1.6 : 1;
    const rx0 = R(9, 18) * big, rz0 = R(6, 11) * big, flip = R(0, 1) < 0.5, rx = flip ? rz0 : rx0, rz = flip ? rx0 : rz0, h = R(2.2, 4.5) * big;
    if (keep.some(([kx, kz, kr]) => Math.abs(x - kx) < rx + kr && Math.abs(z - kz) < rz + kr)) continue;
    if (placed.some(([px, pz, prx, prz]) => Math.abs(x - px) < (rx + prx) * 0.7 && Math.abs(z - pz) < (rz + prz) * 0.7)) continue;
    dune(x, z, rx, rz, h); placed.push([x, z, rx, rz]);
  }
  return placed;
}
