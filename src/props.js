// Background props drawn as pixel art: wall posters, hanging banners, graffiti, warning signs, vending machines
// and dropped capsules. Placed after a level's layout exists so they sit on real walls.
import { THREE, G, rand, randi, pick, V3 } from './core.js';
import { pxDebris, pxGrate, pxBarrel, pxCrate, pxSandbag } from './pixeltex.js';
import { brush, deadTree } from './terrainkit.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TEX = {}; const RC = new THREE.Raycaster();
function sheet(key, w, h, draw) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  return (TEX[key] = t);
}
const txt = (x, s, X, Y, size, col, align = 'center') => { x.font = `bold ${size}px monospace`; x.textAlign = align; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, X, Y); };
function wear(x, w, h, n = 40) { // torn corners, grime and fold lines
  for (let i = 0; i < n; i++) { x.fillStyle = `rgba(40,30,20,${Math.random() * 0.18})`; x.fillRect(Math.random() * w | 0, Math.random() * h | 0, 1 + Math.random() * 3 | 0, 1 + Math.random() * 2 | 0); }
  x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(0, h / 2 | 0, w, 1); x.fillRect(w / 2 | 0, 0, 1, h);
  x.clearRect(w - 3, 0, 3, 2); x.clearRect(0, h - 2, 2, 2);
}
function ribbon(x, cx, cy, s, col) { // a ribbon bow emblem
  x.fillStyle = col;
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx - s, cy - s * 0.7); x.lineTo(cx - s, cy + s * 0.7); x.fill();
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + s, cy - s * 0.7); x.lineTo(cx + s, cy + s * 0.7); x.fill();
  x.fillRect(cx - s * 0.25, cy, s * 0.22, s * 1.3); x.fillRect(cx + s * 0.05, cy, s * 0.22, s * 1.2);
  x.beginPath(); x.arc(cx, cy, s * 0.28, 0, 7); x.fill();
}
const ART = {
  wanted: () => sheet('wanted', 48, 64, (x, w, h) => {
    x.fillStyle = '#e8d8b0'; x.fillRect(0, 0, w, h); txt(x, 'WANTED', w / 2, 7, 9, '#5a1a10');
    x.fillStyle = '#c8b890'; x.fillRect(10, 13, 28, 26);
    x.fillStyle = '#e0b090'; x.fillRect(18, 21, 12, 13); x.fillStyle = '#4a5a30'; x.fillRect(16, 17, 16, 6); x.fillStyle = '#202020'; x.fillRect(20, 26, 2, 2); x.fillRect(26, 26, 2, 2);
    x.fillStyle = '#4a5a30'; x.fillRect(14, 34, 20, 5);
    txt(x, 'DESERTER', w / 2, 45, 7, '#3a2a1a'); txt(x, 'K. AKAGI', w / 2, 53, 7, '#3a2a1a'); txt(x, '50,000 Z', w / 2, 60, 6, '#7a2010');
    x.save(); x.translate(37, 40); x.rotate(-0.4); x.strokeStyle = 'rgba(190,20,20,0.7)'; x.lineWidth = 1.5; x.strokeRect(-8, -4, 16, 8); txt(x, 'RR', 0, 0, 7, 'rgba(190,20,20,0.75)'); x.restore();
    wear(x, w, h);
  }),
  rrJoin: () => sheet('rrJoin', 48, 64, (x, w, h) => {
    x.fillStyle = '#b8201a'; x.fillRect(0, 0, w, h); x.fillStyle = '#f0e6d0'; x.fillRect(3, 3, w - 6, 38);
    ribbon(x, w / 2, 18, 10, '#b8201a'); txt(x, 'RED RIBBON', w / 2, 35, 7, '#1a1a1a');
    txt(x, 'JOIN THE', w / 2, 47, 7, '#f0e6d0'); txt(x, 'ARMY', w / 2, 56, 9, '#ffd040'); wear(x, w, h, 30);
  }),
  capsule: () => sheet('capsule', 48, 64, (x, w, h) => {
    x.fillStyle = '#f4f6fa'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a6ad0'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8);
    x.fillStyle = '#d0d6e0'; x.beginPath(); x.arc(17, 26, 8, Math.PI / 2, Math.PI * 1.5); x.fill(); x.fillRect(17, 18, 8, 16);
    x.fillStyle = '#e04040'; x.fillRect(25, 18, 7, 16); x.beginPath(); x.arc(32, 26, 8, -Math.PI / 2, Math.PI / 2); x.fill();
    txt(x, 'CAPSULE', w / 2, 42, 8, '#1a3a80'); txt(x, 'CORP.', w / 2, 50, 8, '#1a3a80'); txt(x, 'LIFE IN A POCKET', w / 2, 60, 4, '#f4f6fa'); wear(x, w, h, 20);
  }),
  evac: () => sheet('evac', 64, 32, (x, w, h) => {
    x.fillStyle = '#1a8a40'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f0f0f0'; x.lineWidth = 1; x.strokeRect(1.5, 1.5, w - 3, h - 3);
    txt(x, 'SHELTER 3', 26, 11, 8, '#f8f8f8'); txt(x, 'EVACUATION ROUTE', w / 2, 24, 5, '#f8f8f8');
    x.fillStyle = '#f8f8f8'; x.fillRect(46, 9, 8, 4); x.beginPath(); x.moveTo(54, 5); x.lineTo(60, 11); x.lineTo(54, 17); x.fill(); wear(x, w, h, 15);
  }),
  danger: () => sheet('danger', 64, 32, (x, w, h) => {
    x.fillStyle = '#f0c020'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#141414'; for (let i = -4; i < 18; i++) { x.beginPath(); x.moveTo(i * 8, 0); x.lineTo(i * 8 + 4, 0); x.lineTo(i * 8 - 2, 6); x.lineTo(i * 8 - 6, 6); x.fill(); x.beginPath(); x.moveTo(i * 8, 26); x.lineTo(i * 8 + 4, 26); x.lineTo(i * 8 - 2, 32); x.lineTo(i * 8 - 6, 32); x.fill(); }
    txt(x, 'DANGER', w / 2, 12, 9, '#141414'); txt(x, 'KI DISCHARGE ZONE', w / 2, 20, 5, '#141414'); wear(x, w, h, 20);
  }),
  graffiti: (k = 'graffiti0') => sheet(k, 128, 40, (x, w, h) => {
    const s = ["EARTH WON'T FALL", 'LAST LINE', 'RESIST!', 'GO HOME ALIENS', 'WE FIGHT ON'][+k.slice(8) || 0];
    x.save(); x.translate(w / 2, h / 2); x.rotate(rand(-0.12, 0.08));
    x.font = `bold ${Math.min(16, Math.floor(118 / (s.length * 0.62)))}px monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 4; x.strokeStyle = 'rgba(15,15,20,0.85)'; x.strokeText(s, 0, 0); x.fillStyle = pick(['#ff5060', '#50d0ff', '#ffd040', '#70ff80']); x.fillText(s, 0, 0);
    x.fillStyle = x.fillStyle; for (let i = 0; i < 6; i++) x.fillRect(rand(-50, 50) | 0, 6, 1, rand(3, 9) | 0);
    x.restore();
  }),
  rrBanner: () => sheet('rrBanner', 24, 64, (x, w, h) => {
    x.fillStyle = '#a81a14'; x.fillRect(0, 0, w, h - 6); x.beginPath(); x.moveTo(0, h - 6); x.lineTo(w / 2, h); x.lineTo(w, h - 6); x.fill();
    x.fillStyle = '#f0e6d0'; x.fillRect(2, 8, w - 4, 20); ribbon(x, w / 2, 16, 6, '#a81a14');
    x.fillStyle = '#e0c040'; x.fillRect(0, 2, w, 2); x.fillRect(0, h - 12, w, 1); txt(x, 'RR', w / 2, 40, 9, '#f0e6d0');
  }),
  ffBanner: () => sheet('ffBanner', 24, 64, (x, w, h) => {
    x.fillStyle = '#3a1a5a'; x.fillRect(0, 0, w, h - 6); x.beginPath(); x.moveTo(0, h - 6); x.lineTo(w / 2, h); x.lineTo(w, h - 6); x.fill();
    x.fillStyle = '#c8b0ff'; x.beginPath(); x.moveTo(w / 2, 10); x.lineTo(w - 4, 22); x.lineTo(w / 2, 34); x.lineTo(4, 22); x.fill();
    x.fillStyle = '#3a1a5a'; x.beginPath(); x.moveTo(w / 2, 15); x.lineTo(w - 8, 22); x.lineTo(w / 2, 29); x.lineTo(8, 22); x.fill();
    x.fillStyle = '#ff60c0'; x.fillRect(w / 2 - 2, 20, 4, 4); x.fillStyle = '#c8b0ff'; x.fillRect(0, 2, w, 1); x.fillRect(3, 40, w - 6, 1); x.fillRect(3, 44, w - 6, 1);
  }),
  vending: () => sheet('vending', 32, 64, (x, w, h) => {
    x.fillStyle = '#d02828'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(2, 2, w - 4, 6); txt(x, 'CC COLA', w / 2, 5, 5, '#d02828');
    x.fillStyle = '#c8f0ff'; x.fillRect(3, 10, 18, 34);
    const cols = ['#ff4040', '#40a0ff', '#ffd040', '#60e070', '#ff80d0'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.fillStyle = pick(cols); x.fillRect(4 + c * 4, 12 + r * 8, 3, 6); x.fillStyle = '#88a0b0'; x.fillRect(4 + c * 4, 18 + r * 8, 3, 1); }
    x.fillStyle = '#202020'; x.fillRect(23, 12, 6, 10); x.fillStyle = '#40ff60'; x.fillRect(24, 13, 4, 2); x.fillStyle = '#909090'; for (let i = 0; i < 6; i++) x.fillRect(23 + (i % 2) * 3, 25 + (i >> 1) * 3, 2, 2);
    x.fillStyle = '#181818'; x.fillRect(4, 48, 24, 8); x.fillStyle = '#a01818'; x.fillRect(0, h - 4, w, 4); wear(x, w, h, 25);
  }),
};

const mats = {};
const art = k => k.startsWith('graffiti') ? ART.graffiti(k) : ART[k]();
const mat = (k, glow) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ map: art(k), transparent: true, alphaTest: 0.4, roughness: 0.9, side: THREE.DoubleSide, emissive: glow ? 0xffffff : 0x000000, emissiveMap: glow ? art(k) : null, emissiveIntensity: glow ? 0.35 : 0, polygonOffset: true, polygonOffsetFactor: -2 }));

// stick a flat sheet onto a random wall face (static colliders tall enough, not doors / destructibles)
function visibleChain(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function onWall(W, kind, w, h, yMin, yMax, minWallH, floor = false) {
  const C = W.colliders.filter(c => !c.noDecor && !c.dd && c.min.y < 0.5 && c.max.y - c.min.y >= minWallH);
  for (let tries = 0; tries < 12 && C.length; tries++) {
    const c = pick(C), face = Math.random() * 4 | 0, nx = [1, -1, 0, 0][face], nz = [0, 0, 1, -1][face];
    const len = nx ? c.max.z - c.min.z : c.max.x - c.min.x; if (len < w + 0.6) continue;
    const along = rand(-len / 2 + w / 2 + 0.2, len / 2 - w / 2 - 0.2), cx = (c.min.x + c.max.x) / 2, cz = (c.min.z + c.max.z) / 2;
    const x = nx ? (nx > 0 ? c.max.x + 0.03 : c.min.x - 0.03) : cx + along, z = nz ? (nz > 0 ? c.max.z + 0.03 : c.min.z - 0.03) : cz + along;
    const y = rand(yMin, Math.min(yMax, c.max.y - h / 2 - 0.1)); if (y < h / 2) continue;
    if (Math.abs(x) > W.S - 2 || Math.abs(z) > W.S - 2) continue;
    if (W.solidAt(V3(x + nx * 0.4, y, z + nz * 0.4))) continue;
    if (floor && (W.solidAt(V3(x + nx * 1.6, 0.5, z + nz * 1.6)) || W.solidAt(V3(x + nx * 4.5, 0.5, z + nz * 4.5)) || [-1.4, 1.4].some(s => W.solidAt(V3(x + nx * 1 + nz * s, 0.5, z + nz * 1 + nx * s))))) continue; // keep lanes and doorways open
    // snap onto the visible surface (building meshes can stand proud of their collision boxes)
    RC.set(V3(x + nx * 4, y, z + nz * 4), V3(-nx, 0, -nz)); RC.far = 8; RC.camera = G.camera;
    const hit = RC.intersectObjects(G.scene.children, true).find(h => !h.object.userData.decor && h.face && h.object.isMesh && !h.object.isSkinnedMesh && visibleChain(h.object) && !h.object.material?.transparent);
    if (!hit) continue; const fn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (fn.x * nx + fn.z * nz < 0.85) continue;
    const sx = hit.point.x + nx * 0.03, sz = hit.point.z + nz * 0.03;
    if (Math.abs(sx) > W.S - 2 || Math.abs(sz) > W.S - 2) continue;
    if (typeof kind === 'function') return kind(sx, y, sz, Math.atan2(nx, nz), c, nx, nz);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(kind === 'graffiti' ? 'graffiti' + (Math.random() * 5 | 0) : kind, kind === 'vending'));
    m.position.set(sx, y, sz); m.userData.decor = true; m.rotation.y = Math.atan2(nx, nz); m.rotation.z = kind === 'graffiti' ? 0 : rand(-0.04, 0.04); W.root.add(m); return m;
  }
  return null;
}
function vending(W, x, z, ry) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.8), new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.5, metalness: 0.3 })); body.position.y = 1; g.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), mat('vending', true)); face.position.set(0, 1, 0.41); g.add(face);
  const l = new THREE.PointLight(0xc8f0ff, 2.5, 6, 1.8); l.position.set(0, 1.3, 1); g.add(l);
  g.position.set(x, 0, z); g.rotation.y = ry; W.root.add(g); W.addCollider(x - 0.6, 0, z - 0.6, x + 0.6, 2, z + 0.6);
}
const capM = [0xffffff, 0xe04040, 0x3080e0, 0xf0c020].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.2 }));
function capsule(W, x, z) { // dropped capsule: two-tone pill lying in the dirt
  const g = new THREE.Group(), cm = pick(capM.slice(1));
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 4, 8), capM[0]); a.position.x = -0.08; a.rotation.z = Math.PI / 2; g.add(a);
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.1, 4, 8), cm); b.position.x = 0.1; b.rotation.z = Math.PI / 2; g.add(b);
  g.position.set(x, 0.12, z); g.rotation.y = rand(0, 6.28); W.root.add(g);
}

// ---- wall fixtures: pipes, vents and lamps break up long flat walls ----
const pipeM = new THREE.MeshStandardMaterial({ color: 0x6a6460, roughness: 0.5, metalness: 0.6 }), ventM = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.6, metalness: 0.5 });
const deco = (W, o) => { o.userData.decor = true; o.traverse(k => { k.userData.decor = true; }); W.root.add(o); return o; };
const FIX = {
  pipe: W => (x, y, z, ry, c) => {
    const g = new THREE.Group(), top = c.max.y - 0.2, r = rand(0.08, 0.16), col = pick([0x6a6460, 0x8a3a2a, 0x3a5a6a]);
    const m = col === 0x6a6460 ? pipeM : new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.5 });
    for (const dx of Math.random() < 0.5 ? [0] : [-0.18, 0.18]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, top, 8), m); p.position.set(dx, top / 2 - y, 0.2); g.add(p); }
    for (let yy = 1.2; yy < top; yy += 2.6) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.3), ventM); b.position.set(0, yy - y, 0.12); g.add(b); }
    g.position.set(x, y, z); g.rotation.y = ry; deco(W, g);
  },
  vent: W => (x, y, z, ry) => {
    const g = new THREE.Group(); const f = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.12), ventM); g.add(f);
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.08), pipeM); s.position.set(0, -0.25 + i * 0.125, 0.06); s.rotation.x = -0.5; g.add(s); }
    g.position.set(x, y, z); g.rotation.y = ry; deco(W, g);
  },
  lamp: (W, color, lit) => (x, y, z, ry) => {
    const g = new THREE.Group(); const cage = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.3), ventM); cage.position.z = 0.15; g.add(cage);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.06), new THREE.MeshBasicMaterial({ color })); bulb.position.set(0, -0.02, 0.31); g.add(bulb);
    if (lit) { const l = new THREE.PointLight(color, 6, 13, 1.7); l.position.set(0, -0.4, 1.0); g.add(l); }
    g.position.set(x, y, z); g.rotation.y = ry; deco(W, g);
  },
};
const FIXTURES = { base: { pipe: 14, vent: 10, lamp: [0xffc070, 10, 6] }, harbor: { pipe: 10, vent: 6, lamp: [0xffb060, 8, 5] }, ship: { pipe: 10, vent: 12, lamp: [0xc080ff, 10, 4] }, city: { pipe: 6, vent: 8, lamp: [0xffd090, 6, 3] } };

// ---- floor-level dressing for hand-built levels: props hug the walls (lanes stay open), decals and rubble on the floor ----
let FM = null;
export function floorMats() {
  if (FM) return FM;
  const dec = o => new THREE.MeshStandardMaterial(Object.assign({ transparent: true, alphaTest: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 1 }, o));
  return (FM = {
    debris: [0, 1, 2].map(i => dec({ map: pxDebris(i) })), grate: new THREE.MeshStandardMaterial({ map: pxGrate(), roughness: 0.6, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }),
    stain: new THREE.MeshBasicMaterial({ color: 0x0c0a08, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
    barrels: ['#b03a2a', '#3a6a8a', '#6a6a40'].map(c => new THREE.MeshStandardMaterial({ map: pxBarrel(c), roughness: 0.6, metalness: 0.3 })), lid: new THREE.MeshStandardMaterial({ color: 0x5a5a60, roughness: 0.5 }),
    crate: new THREE.MeshStandardMaterial({ map: pxCrate(), roughness: 0.9 }), bag: new THREE.MeshStandardMaterial({ map: pxSandbag(), roughness: 1 }),
    pallet: new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 1 }), rubble: new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 1, flatShading: true }),
  });
}
function decalAt(W, m, x, z, s, round) { const g = round ? new THREE.CircleGeometry(s / 2, 9) : new THREE.PlaneGeometry(s, s); const d = new THREE.Mesh(g, m); d.rotation.set(-Math.PI / 2, 0, rand(0, 6.28)); d.position.set(x, 0.025, z); d.userData.decor = true; W.root.add(d); }
const HUG = {
  crates: W => (x, y, z, ry, c, nx, nz) => { const M = floorMats(), px = x + nx * 0.75, pz = z + nz * 0.75; W.addBox(px, 0, pz, 1.2, 1.2, 1.2, M.crate, { hp: 30, debrisColor: 0x8a6a3a }); if (Math.random() < 0.6) W.addBox(px + nz * 1.25, 0, pz + nx * 1.25, 1.1, 1.1, 1.1, M.crate, { hp: 25, debrisColor: 0x8a6a3a }); if (Math.random() < 0.5) W.addBox(px, 1.2, pz, 1.0, 1.0, 1.0, M.crate, { hp: 20, debrisColor: 0x8a6a3a }); },
  barrels: W => (x, y, z, ry, c, nx, nz) => { const M = floorMats(); for (let k = 0, n = randi(2, 4); k < n; k++) { const bx = x + nx * rand(0.5, 1.1) + nz * (k - 1) * 0.95, bz = z + nz * rand(0.5, 1.1) + nx * (k - 1) * 0.95, mi = randi(0, 2); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), [M.barrels[mi], M.lid, M.lid]); b.position.set(bx, 0.6, bz); b.castShadow = true; W.root.add(b); const dd = { col: W.addCollider(bx - 0.45, 0, bz - 0.45, bx + 0.45, 1.2, bz + 0.45), mesh: b, hp: 25, maxHp: 25, explosive: mi === 0, color: 0x884433, pos: V3(bx, 0.6, bz), size: 1.2 }; dd.col.dd = dd; W.destructibles.push(dd); } },
  pallet: W => (x, y, z, ry, c, nx, nz) => { const M = floorMats(), g = new THREE.Group(); const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 1.2), M.pallet); p.position.y = 0.09; g.add(p); for (let k = 0; k < randi(2, 5); k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.45), M.bag); s.position.set(rand(-0.4, 0.4), 0.33 + (k > 2 ? 0.3 : 0), rand(-0.3, 0.3)); s.rotation.y = rand(-0.3, 0.3); g.add(s); } g.position.set(x + nx * 0.8, 0, z + nz * 0.8); g.rotation.y = ry; W.root.add(g); W.addCollider(x + nx * 0.8 - 0.8, 0, z + nz * 0.8 - 0.8, x + nx * 0.8 + 0.8, 0.8, z + nz * 0.8 + 0.8); },
  nature: W => (x, y, z, ry, c, nx, nz) => { const r = Math.random(); if (r < 0.55) brush(x + nx * rand(0.6, 2), z + nz * rand(0.6, 2), rand(0.7, 1.3)); else if (r < 0.8) deadTree(x + nx * 1.4, z + nz * 1.4, rand(2.5, 4)); else { const M = floorMats(); for (let k = 0; k < 5; k++) { const s = rand(0.2, 0.6); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.rubble); m.position.set(x + nx * rand(0.4, 2) + nz * rand(-1, 1), s * 0.35, z + nz * rand(0.4, 2) + nx * rand(-1, 1)); m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); W.root.add(m); } } },
};
const FLOOR = { // [hug props per kind], floor decals, rubble piles
  base: { hug: { crates: 10, barrels: 8, pallet: 6 }, decals: 50, rubble: 6 },
  harbor: { hug: { crates: 12, barrels: 10, pallet: 8 }, decals: 45, rubble: 6 },
  wasteland: { hug: { barrels: 4, nature: 26, crates: 3 }, decals: 30, rubble: 14 },
  ship: { hug: { crates: 6 }, decals: 25, rubble: 0 },
  city: { hug: { barrels: 4, crates: 4 }, decals: 20, rubble: 4 },
};
function dressFloor(W, K = 1) {
  const F = FLOOR[W.theme]; if (!F) return; const M = floorMats(), S = W.S, k = (W.def.bare ? 1 : 0.4) * K;
  for (const [kind, n] of Object.entries(F.hug)) for (let i = 0; i < Math.round(n * k); i++) onWall(W, HUG[kind](W), 2.6, 1, 0.6, 0.6, 1.5, true);
  for (let i = 0; i < F.decals * k; i++) {
    const x = rand(-S + 4, S - 4), z = rand(-S + 4, S - 4); if (W.solidAt(V3(x, 0.3, z))) continue;
    const r = Math.random(); if (r < 0.55) decalAt(W, pick(M.debris), x, z, rand(1.4, 2.6)); else if (r < 0.75 && W.theme !== 'wasteland') decalAt(W, M.grate, x, z, rand(2, 3)); else decalAt(W, M.stain, x, z, rand(0.8, 2.4), true);
  }
  for (let i = 0; i < F.rubble * k; i++) {
    const x = rand(-S + 6, S - 6), z = rand(-S + 6, S - 6); if (!W.isClear(x, z, 1.8, 3)) continue;
    for (let j = 0, n = randi(4, 8); j < n; j++) { const s = rand(0.2, 0.65); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.rubble); m.position.set(x + rand(-1.4, 1.4), s * 0.35, z + rand(-1.4, 1.4)); m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); W.root.add(m); }
  }
}

// ---- architectural trim: pilasters, baseboards, cornices and mid bands on every exposed wall face (merged: 2 draw calls) ----
const TRIM = { base: [0x4a4440, 0x2e2a28], harbor: [0x3e464e, 0x262c32], ship: [0x2c2444, 0x6a40c0], city: null };
function trimWalls(W) {
  const T = TRIM[W.theme]; let total = 0;
  const geoA = [], geoB = [];
  const box = (arr, cx, y, cz, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(cx, y, cz); arr.push(g); };
  for (const c of W.colliders) {
    if (c.noDecor || c.dd || c.min.y > 0.5) continue; const H = c.max.y - c.min.y; if (H < 3) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const len = nx ? c.max.z - c.min.z : c.max.x - c.min.x; if (len < 3) continue;
      const at = nx ? (nx > 0 ? c.max.x : c.min.x) : (nz > 0 ? c.max.z : c.min.z), a = nx ? c.min.z : c.min.x;
      const out = t => nx ? [at + nx * 0.8, t] : [t, at + nz * 0.8];
      const exposed = t => { const [x, z] = out(t); return Math.abs(x) < W.S - 1 && Math.abs(z) < W.S - 1 && !W.solidAt(V3(x, 1, z)); };
      if (!exposed(a + len / 2) && !exposed(a + len * 0.2) && !exposed(a + len * 0.8)) continue;
      total += len; if (!T) continue;
      const strip = (arr, y, h, dep) => { const off = dep / 2; if (nx) box(arr, at + nx * off, y, a + len / 2, dep, h, len); else box(arr, a + len / 2, y, at + nz * off, len, h, dep); };
      strip(geoB, 0.18, 0.36, 0.1);
      if (H < 14) strip(geoA, c.max.y - 0.2, 0.3, 0.22);
      if (H > 6) strip(geoB, 3.3, 0.18, 0.08);
      for (let t = a + rand(1.5, 3); t < a + len - 1; t += rand(4.5, 7)) {
        if (!exposed(t)) continue; const ph = Math.min(H, 14);
        if (nx) box(geoA, at + nx * 0.13, ph / 2, t, 0.26, ph, 0.55); else box(geoA, t, ph / 2, at + nz * 0.13, 0.55, ph, 0.26);
      }
    }
  }
  if (!T) return total;
  const mA = new THREE.MeshStandardMaterial({ color: T[0], roughness: 0.8, metalness: 0.2 });
  const mB = W.theme === 'ship' ? new THREE.MeshBasicMaterial({ color: T[1] }) : new THREE.MeshStandardMaterial({ color: T[1], roughness: 0.9 });
  for (const [arr, m] of [[geoA, mA], [geoB, mB]]) if (arr.length) { const mesh = new THREE.Mesh(mergeGeometries(arr), m); mesh.castShadow = mesh.receiveShadow = true; W.root.add(mesh); }
  return total;
}

// ---- floodlight towers for dark outdoor levels ----
function floodlights(W, n) {
  const S = W.S, poleM = new THREE.MeshStandardMaterial({ color: 0x4a4a50, roughness: 0.6, metalness: 0.5 }), headM = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  const placed = [];
  for (let i = 0; i < 400 && placed.length < n; i++) {
    const x = rand(-S + 10, S - 10), z = rand(-S + 10, S - 10);
    if (!W.isClear(x, z, 2.5, 12) || placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 30)) continue;
    let open = 0; for (let a = 0; a < 8; a++) if (!W.solidAt(V3(x + Math.cos(a * 0.785) * 10, 1, z + Math.sin(a * 0.785) * 10))) open++; if (open < 6) continue; // only in open yards
    let walls = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = W.raycast(V3(x, 1.5, z), V3(dx, 0, dz), 35); if (h && h.col && Math.abs(h.point.x) < S - 3 && Math.abs(h.point.z) < S - 3) walls++; } if (walls < 3) continue; // inside the playable compound, not the perimeter waste
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 10, 8), poleM); pole.position.y = 5; g.add(pole);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.15), poleM); bar.position.y = 9.8; g.add(bar);
    for (const dx of [-0.9, 0, 0.9]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.25), poleM); h.position.set(dx, 10.1, 0.1); h.rotation.x = 0.5; g.add(h); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), headM); f.position.set(dx, 10.0, 0.24); f.rotation.x = 0.5 - Math.PI / 2 + Math.PI / 2; g.add(f); }
    const l = new THREE.PointLight(0xfff0d8, 40, 42, 1.3); l.position.set(0, 9, 1.5); g.add(l);
    g.position.set(x, 0, z); g.rotation.y = rand(0, 6.28); W.root.add(g); W.addCollider(x - 0.3, 0, z - 0.3, x + 0.3, 10, z + 0.3); placed.push([x, z]);
  }
}

const THEMES = {
  city: { wall: [['capsule', 14], ['evac', 8], ['graffiti', 14], ['rrJoin', 6], ['wanted', 3], ['danger', 3]], banner: [['rrBanner', 3]], vending: 7, capsules: 18 },
  base: { wall: [['rrJoin', 10], ['wanted', 8], ['danger', 8], ['graffiti', 3], ['evac', 2]], banner: [['rrBanner', 8]], vending: 3, capsules: 6 },
  wasteland: { wall: [['danger', 6], ['graffiti', 5], ['wanted', 2]], banner: [['ffBanner', 4]], vending: 0, capsules: 12 },
  harbor: { wall: [['capsule', 6], ['danger', 8], ['graffiti', 6], ['rrJoin', 4], ['evac', 4]], banner: [['rrBanner', 3]], vending: 3, capsules: 8 },
  ship: { wall: [], banner: [['ffBanner', 14]], vending: 0, capsules: 0 },
};
const SIZE = { wanted: [0.75, 1.0], rrJoin: [0.75, 1.0], capsule: [0.75, 1.0], evac: [1.6, 0.8], danger: [1.6, 0.8], graffiti: [3.6, 1.12] };

// spread over many frames (a few milliseconds each), so dressing a big map never freezes the picture
export function* dressProps(W) {
  let t0 = performance.now(); const rest = () => performance.now() - t0 > 5;
  const T = THEMES[W.theme]; if (!T || W.def.noDecor) return; const K = Math.min(3.5, Math.max(0.7, trimWalls(W) / 450)); G.scene.updateMatrixWorld(true);
  for (const [k, n] of T.wall) for (let i = 0; i < n * K; i++) { { const [w, h] = SIZE[k]; onWall(W, k, w, h, k === 'graffiti' ? 1.2 : 1.4, k === 'graffiti' ? 2.2 : 2.0, 2.4); } if (rest()) { yield null; if (G.world !== W) return; t0 = performance.now(); } }
  for (const [k, n] of T.banner) for (let i = 0; i < n * K; i++) { onWall(W, k, 1.2, 3.2, 4, 7, 6); if (rest()) { yield null; if (G.world !== W) return; t0 = performance.now(); } }
  dressFloor(W, K);
  const dark = ['night', 'storm'].includes(W.def.sky) && ['base', 'harbor', 'wasteland'].includes(W.theme); if (dark) floodlights(W, 5);
  const F = FIXTURES[W.theme];
  if (F) {
    for (let i = 0; i < F.pipe * K; i++) { onWall(W, FIX.pipe(W), 0.7, 1, 1.2, 1.3, 3.5); if (rest()) { yield null; if (G.world !== W) return; t0 = performance.now(); } }
    for (let i = 0; i < F.vent * K; i++) { onWall(W, FIX.vent(W), 1.4, 0.8, 0.6, 2.6, 2.4); if (rest()) { yield null; if (G.world !== W) return; t0 = performance.now(); } }
    const [lc, ln, lit0] = F.lamp, lit = dark ? lit0 + 4 : lit0; for (let i = 0; i < ln * K; i++) { onWall(W, FIX.lamp(W, lc, i < lit), 0.6, 0.4, 2.6, 3.4, 3.2); if (rest()) { yield null; if (G.world !== W) return; t0 = performance.now(); } }
  }
  const S = W.S;
  for (let i = 0, placed = 0; i < 60 && placed < T.vending; i++) {
    const x = rand(-S + 8, S - 8), z = rand(-S + 8, S - 8); if (!W.isClear(x, z, 2.5, 3)) continue;
    vending(W, x, z, (Math.random() * 4 | 0) * Math.PI / 2); placed++;
  }
  for (let i = 0; i < T.capsules; i++) { const x = rand(-S + 6, S - 6), z = rand(-S + 6, S - 6); if (W.isClear(x, z, 0.5, 1)) capsule(W, x, z); }
  W.gridDirty = true;
}
