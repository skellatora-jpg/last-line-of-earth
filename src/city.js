// Dragon Ball-style city builder: rounded pastel towers, dome houses, capsule towers, lollipop trees,
// hover cars, billboards — and the war: burning ruins, craters with attack pods, barricades, collapsed towers.
import { THREE, G, rand, randi, pick, V3, canvasTex, noiseFill } from './core.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FX } from './fx.js';
import { pxFacade, pxRoad, pxWalk, pxGrass, pxConcrete, pxHull } from './pixeltex.js';

const PAL = ['#f4ecd8', '#cfe3f2', '#f6d2c2', '#d8ecd0', '#f8f0c8', '#e4d4ee', '#f2f2f2', '#c8d8e0', '#f8dca8', '#ffe0e8'];
const ACC = [0xe05a3a, 0x3a7ad8, 0x4ab070, 0xf0b030, 0x9a5ad0, 0xff8a40, 0x30b0c0];
const TXC = {};
const tx = (k, fn) => TXC[k] || (TXC[k] = fn());

// facade with ribbon windows (typical of the rounded Dragon Ball skyline); 1 tile = 8m, 2 floors
function facade(base, night, style) {
  return pxFacade(base, night, style);
  return tx(`f${base}${night}${style}`, () => canvasTex(128, 128, (x, w, h) => {
    const c = new THREE.Color(base); noiseFill(x, w, h, [c.r * 255, c.g * 255, c.b * 255], 10);
    for (let f = 0; f < 2; f++) {
      const y = f * 64 + 18;
      if (style === 0) { // continuous ribbon
        x.fillStyle = night ? (Math.random() < 0.5 ? '#ffd88a' : '#1a2238') : '#3e6488'; x.fillRect(0, y, w, 26);
        x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(0, y, w, 4); x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 4; i++) x.fillRect(i * 32, y, 3, 26);
      } else if (style === 1) { // round porthole windows
        for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.arc(i * 32 + 16, y + 13, 12, 0, 7); x.fill(); x.fillStyle = night && Math.random() < 0.45 ? '#ffd88a' : night ? '#1a2238' : '#4a78a0'; x.beginPath(); x.arc(i * 32 + 16, y + 13, 10, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(i * 32 + 12, y + 9, 3, 0, 7); x.fill(); }
      } else { // tall rounded windows
        for (let i = 0; i < 4; i++) { x.fillStyle = night && Math.random() < 0.4 ? '#ffd88a' : night ? '#1a2238' : '#3a6a90'; const X = i * 32 + 8; x.beginPath(); x.moveTo(X, y + 30); x.lineTo(X, y + 8); x.arc(X + 8, y + 8, 8, Math.PI, 0); x.lineTo(X + 16, y + 30); x.fill(); }
      }
      x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, f * 64 + 60, w, 4);
    }
  }, { repeat: true }));
}
function nightEmissive(style) {
  return tx('ne' + style, () => canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffcc77'; for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) if (Math.random() < 0.45) x.fillRect(i * 32 + 4, f * 64 + 20, 24, 22); }, { repeat: true }));
}
function scaleUV(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
function roundedRectShape(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2; r = Math.min(r, w / 2 - 0.01, d / 2 - 0.01);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// vertical rounded box, base at y=0; side UVs in metres/8
function roundedBox(w, d, h, r, segs = 6) {
  const g = new THREE.ExtrudeGeometry(roundedRectShape(w, d, r), { depth: h, bevelEnabled: false, curveSegments: segs });
  g.rotateX(-Math.PI / 2); // extrude along +y
  // rebuild UVs: cylindrical-ish (perimeter distance, height)
  const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); const ny = Math.abs(n.getY(i)); if (ny > 0.9) uv.setXY(i, X / 8, Z / 8); else { const a = Math.atan2(Z, X); uv.setXY(i, a * (w + d) / 2 / Math.PI / 8 * 2, Y / 8); } }
  return g;
}

export function buildCity(W) {
  const S = W.S, night = W.def.sky === 'night', rng = W.rng, R = () => rng();
  const root = W.root;
  const mats = [];
  for (let i = 0; i < 9; i++) {
    const style = i % 3; const m = new THREE.MeshStandardMaterial({ map: facade(PAL[i % PAL.length], night, style), roughness: 0.7, metalness: 0.05 });
    if (night) { m.emissiveMap = nightEmissive(style); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.8; }
    mats.push(m);
  }
  const whiteT = pxConcrete('#ecebe4').clone(); whiteT.repeat.set(0.25, 0.25); whiteT.needsUpdate = true; // subtle panel grain on the white bands and domes
  const white = new THREE.MeshStandardMaterial({ map: whiteT, roughness: 0.45, metalness: 0.1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x6aa8d8, roughness: 0.1, metalness: 0.6, emissive: night ? 0x203050 : 0x000000 });
  const accents = ACC.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
  const burnt = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.95 });
  const add = (mesh, shadow = true) => { mesh.castShadow = shadow; mesh.receiveShadow = true; root.add(mesh); return mesh; };
  W.fires = W.fires || [];

  // ---------- streets: roads, sidewalks, markings, crosswalks ----------
  const roadT = pxRoad();
  const walkT = pxWalk();
  const roadM = new THREE.MeshStandardMaterial({ map: roadT, roughness: 0.92 }), walkM = new THREE.MeshStandardMaterial({ map: walkT, roughness: 0.9 });
  const lineM = new THREE.MeshBasicMaterial({ color: 0xe8d870 }), zebraM = new THREE.MeshBasicMaterial({ color: 0xe8e8e0 });
  const ROADS = []; for (let k = -S + 30; k < S; k += 40) ROADS.push(k);
  W.roads = ROADS;
  const roadGeos = [], walkGeos = [], lineGeos = [], zebraGeos = [];
  const plane = (w, d, x, y, z, tile) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); scaleUV(g, w / tile, d / tile); g.translate(x, y, z); return g; };
  for (const k of ROADS) {
    roadGeos.push(plane(S * 2, 10, 0, 0.02, k, 8), plane(10, S * 2, k, 0.021, 0, 8));
    for (const s of [-1, 1]) { walkGeos.push(plane(S * 2, 3, 0, 0.12, k + s * 6.5, 4), plane(3, S * 2, k + s * 6.5, 0.121, 0, 4)); }
    for (let j = -S; j < S; j += 8) { if (ROADS.some(r => Math.abs(j - r) < 7)) continue; lineGeos.push(plane(3, 0.25, j, 0.03, k, 1), plane(0.25, 3, k, 0.031, j, 1)); }
    for (const k2 of ROADS) for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) { zebraGeos.push(plane(0.6, 3, k2 + i * 1.1, 0.032, k + s * 7, 1), plane(3, 0.6, k2 + s * 7, 0.033, k + i * 1.1, 1)); }
  }
  add(new THREE.Mesh(mergeGeometries(roadGeos), roadM), false); add(new THREE.Mesh(mergeGeometries(walkGeos), walkM), false);
  add(new THREE.Mesh(mergeGeometries(lineGeos), lineM), false); add(new THREE.Mesh(mergeGeometries(zebraGeos), zebraM), false);
  const onRoad = (x, z, m = 0) => ROADS.some(k => Math.abs(x - k) < 8 + m || Math.abs(z - k) < 8 + m);

  // ---------- building kit ----------
  const B = {
    tower(x, z, w, d, h, ruined) {
      const m = pick(mats), r = Math.min(w, d) * rand(0.2, 0.45);
      if (ruined) h *= rand(0.35, 0.6);
      const body = add(new THREE.Mesh(roundedBox(w, d, h, r), m)); body.position.set(x, 0, z);
      // floor bands
      for (let y = 8; y < h - 1; y += rand(8, 16)) { const band = add(new THREE.Mesh(roundedBox(w + 0.5, d + 0.5, 0.5, r + 0.25), ruined ? burnt : white), false); band.position.set(x, y, z); }
      W.addCollider(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2);
      if (ruined) B.ruinTop(x, z, w, d, h, r);
      else {
        const cap = R();
        if (cap < 0.35) { const dm = add(new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) / 2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), white)); dm.position.set(x, h, z); dm.scale.y = 0.6; }
        else if (cap < 0.6) { const pad = add(new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.45, Math.min(w, d) * 0.35, 1.2, 24), pick(accents))); pad.position.set(x, h + 0.6, z); const ant = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6), white)); ant.position.set(x, h + 4, z); const ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }))); ball.position.set(x, h + 7, z); }
        else if (cap < 0.8) { const t2 = add(new THREE.Mesh(roundedBox(w * 0.6, d * 0.6, h * 0.25, r * 0.6), pick(mats))); t2.position.set(x, h, z); const dm = add(new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass)); dm.position.set(x, h * 1.25, z); }
      }
      return h;
    },
    ruinTop(x, z, w, d, h, r) {
      // jagged broken top: slabs, rebar, fire + smoke
      for (let i = 0; i < 7; i++) { const sw = rand(1, w * 0.5), sh = rand(1, 5); const sl = add(new THREE.Mesh(new THREE.BoxGeometry(sw, sh, rand(1, d * 0.5)), i % 2 ? burnt : concrete)); sl.position.set(x + rand(-w, w) * 0.35, h + sh / 2 - 0.5, z + rand(-d, d) * 0.35); sl.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)); }
      for (let i = 0; i < 5; i++) { const rb = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, rand(2, 4)), burnt), false); rb.position.set(x + rand(-w, w) * 0.4, h + 1.5, z + rand(-d, d) * 0.4); rb.rotation.set(rand(-0.6, 0.6), 0, rand(-0.6, 0.6)); }
      const scorch = add(new THREE.Mesh(roundedBox(w + 0.05, d + 0.05, 5, r), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })), false); scorch.position.set(x, h - 5, z);
      W.fires.push({ p: V3(x + rand(-w, w) * 0.25, h + 1, z + rand(-d, d) * 0.25), s: Math.min(w, d) * 0.35, t: 0 });
      // rubble at the base
      for (let i = 0; i < 10; i++) { const s = rand(0.6, 2.2); const rb = add(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 3 ? concrete : burnt)); const a = rand(0, 6.28); rb.position.set(x + Math.cos(a) * (w / 2 + rand(0, 3)), s * 0.4, z + Math.sin(a) * (d / 2 + rand(0, 3))); rb.rotation.set(rand(0, 3), rand(0, 3), 0); }
    },
    dome(x, z, rad, ruined) {
      const h = rand(4, 8), m = pick(mats);
      const cyl = add(new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(rad, rad, h, 32, 1, true), rad * 6.28 / 8, h / 8), m)); cyl.position.set(x, h / 2, z);
      const band = add(new THREE.Mesh(new THREE.TorusGeometry(rad + 0.15, 0.25, 6, 32), pick(accents))); band.rotation.x = Math.PI / 2; band.position.set(x, h, z);
      if (!ruined) { const dm = add(new THREE.Mesh(new THREE.SphereGeometry(rad, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), white)); dm.position.set(x, h, z); const nub = add(new THREE.Mesh(new THREE.SphereGeometry(rad * 0.18, 12, 8), pick(accents))); nub.position.set(x, h + rad, z); }
      else { const dm = add(new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 10, 0, Math.PI * 1.2, 0, Math.PI / 2), burnt)); dm.position.set(x, h, z); dm.rotation.y = rand(0, 6); W.fires.push({ p: V3(x, h, z), s: rad * 0.5, t: 0 }); }
      // door canopy
      const door = add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x334455, roughness: 0.3, metalness: 0.4 }))); const a = rand(0, 6.28); door.position.set(x + Math.cos(a) * rad, 1.3, z + Math.sin(a) * rad); door.rotation.y = -a + Math.PI / 2;
      const i = rad * 0.75; W.addCollider(x - i, 0, z - i, x + i, h + (ruined ? 0 : rad * 0.7), z + i);
    },
    pill(x, z, rad, h) { // iconic capsule tower
      const m = pick(mats);
      const g = scaleUV(new THREE.CapsuleGeometry(rad, h, 8, 24), rad * 6.28 / 8, (h + rad * 2) / 8);
      const c = add(new THREE.Mesh(g, m)); c.position.set(x, h / 2 + rad + 1.5, z);
      const base = add(new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.7, rad * 1.1, 3, 24), white)); base.position.set(x, 1.5, z);
      for (let k = 0; k < 3; k++) { const ring = add(new THREE.Mesh(new THREE.TorusGeometry(rad + 0.1, 0.18, 6, 32), pick(accents)), false); ring.rotation.x = Math.PI / 2; ring.position.set(x, 4 + k * h / 3, z); }
      const i = rad * 0.75; W.addCollider(x - i, 0, z - i, x + i, h + rad * 2 + 1.5, z + i);
    },
    cake(x, z, w, d) { // stepped rounded building
      let y = 0, ww = w, dd = d; const lv = randi(2, 4);
      for (let i = 0; i < lv; i++) { const hh = rand(5, 9); const b = add(new THREE.Mesh(roundedBox(ww, dd, hh, Math.min(ww, dd) * 0.35), pick(mats))); b.position.set(x, y, z); const rim = add(new THREE.Mesh(roundedBox(ww + 0.6, dd + 0.6, 0.5, Math.min(ww, dd) * 0.35 + 0.3), pick(accents)), false); rim.position.set(x, y + hh, z); if (i === 0) W.addCollider(x - ww / 2, 0, z - dd / 2, x + ww / 2, hh, z + dd / 2); else W.addCollider(x - ww / 2, y, z - dd / 2, x + ww / 2, y + hh, z + dd / 2); y += hh; ww *= 0.72; dd *= 0.72; }
    },
  };

  // ---------- city blocks ----------
  const blocks = [];
  for (let i = 0; i < ROADS.length - 1; i++) for (let j = 0; j < ROADS.length - 1; j++) blocks.push([(ROADS[i] + ROADS[j + 0] + 40) / 2 - (ROADS[j] - ROADS[i]) / 2, 0, ROADS[i], ROADS[j]]);
  const lots = [];
  const edges = [-S, ...ROADS, S];
  for (let i = 0; i < edges.length - 1; i++) for (let j = 0; j < edges.length - 1; j++) {
    const x0 = edges[i] + (i === 0 ? 4 : 8.5), x1 = edges[i + 1] - (i === edges.length - 2 ? 4 : 8.5), z0 = edges[j] + (j === 0 ? 4 : 8.5), z1 = edges[j + 1] - (j === edges.length - 2 ? 4 : 8.5);
    if (x1 - x0 < 6 || z1 - z0 < 6) continue;
    // subdivide block into 1-4 lots
    const sx = x1 - x0 > 20 && R() < 0.7 ? 2 : 1, sz = z1 - z0 > 20 && R() < 0.7 ? 2 : 1;
    for (let a = 0; a < sx; a++) for (let b = 0; b < sz; b++) lots.push({ x0: x0 + (x1 - x0) * a / sx, x1: x0 + (x1 - x0) * (a + 1) / sx, z0: z0 + (z1 - z0) * b / sz, z1: z0 + (z1 - z0) * (b + 1) / sz });
  }
  const war = W.def.war ?? 0.6;
  for (const L of lots) {
    const cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2, w = (L.x1 - L.x0) - 2, d = (L.z1 - L.z0) - 2;
    const edge = Math.max(Math.abs(cx), Math.abs(cz)) > S - 22;
    if (W.def.emptyRects && W.def.emptyRects.some(r => cx > r[0] && cx < r[2] && cz > r[1] && cz < r[3])) continue;
    if (!W.isClear(cx, cz, Math.min(w, d) / 2 - 1)) { // open lot: park / plaza fill
      if (W.isClear(cx, cz, 2) && !W.def.noParks) parkLot(cx, cz, w, d); continue;
    }
    const ruined = !edge && R() < 0.22 * war + 0.05;
    const r = R();
    if (W.def.solidLots) { const fw = w + 2, fd = d + 2; if (!edge && R() < 0.3) B.cake(cx, cz, fw, fd); else B.tower(cx, cz, fw, fd, edge ? rand(30, 55) : rand(14, 40), ruined); continue; }
    if (edge) B.tower(cx, cz, w, d, rand(28, 55), false);
    else if (r < 0.2) B.dome(cx, cz, Math.min(w, d) / 2 - 0.5, ruined);
    else if (r < 0.32 && Math.min(w, d) > 9) B.pill(cx, cz, Math.min(w, d) / 2 - 1.2, rand(14, 30));
    else if (r < 0.48) B.cake(cx, cz, w, d);
    else if (r < 0.58 && ruined && !W.def.solidLots) { // fully collapsed: rubble field + fire
      for (let i = 0; i < 16; i++) { const s = rand(0.8, 2.8); const rb = add(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 3 ? concrete : burnt)); rb.position.set(cx + rand(-w, w) * 0.45, s * 0.35, cz + rand(-d, d) * 0.45); rb.rotation.set(rand(0, 3), rand(0, 3), 0); if (s > 1.8) W.addCollider(rb.position.x - s * 0.6, 0, rb.position.z - s * 0.6, rb.position.x + s * 0.6, s, rb.position.z + s * 0.6); }
      const wall = add(new THREE.Mesh(roundedBox(w * 0.8, 1.2, rand(4, 9), 0.5), pick(mats))); wall.position.set(cx, 0, cz - d * 0.3); W.addCollider(cx - w * 0.4, 0, cz - d * 0.3 - 0.6, cx + w * 0.4, 9, cz - d * 0.3 + 0.6);
      W.fires.push({ p: V3(cx, 1, cz), s: 2.5, t: 0 });
    }
    else B.tower(cx, cz, Math.min(w, d * 1.4), Math.min(d, w * 1.4), rand(12, 38), ruined);
  }

  // ---------- parks, trees ----------
  function tree(x, z, kind = R() < 0.6 ? 'lolly' : 'palm') {
    if (kind === 'lolly') { const tr = add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.4, 6), trunkM)); tr.position.set(x, 1.2, z); const s = rand(1.3, 2); const top = add(new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), pick(leafMs))); top.position.set(x, 2.4 + s * 0.8, z); }
    else { const h = rand(5, 8); let px = x, pz = z, lean = rand(-0.25, 0.25); for (let k = 0; k < 5; k++) { const seg = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, h / 5 + 0.05, 6), trunkM)); seg.position.set(px, (k + 0.5) * h / 5, pz); seg.rotation.z = lean; px -= Math.sin(lean) * h / 5; }
      for (let k = 0; k < 7; k++) { const leaf = add(new THREE.Mesh(leafG, leafMs[0]), false); leaf.position.set(px, h, pz); leaf.rotation.set(0.5, k / 7 * 6.28, 0, 'YXZ'); } }
    W.addCollider(x - 0.3, 0, z - 0.3, x + 0.3, 3, z + 0.3);
  }
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 1 });
  const leafMs = [0x4aa848, 0x3a9040, 0x60b850].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  const leafG = (() => { const g = new THREE.PlaneGeometry(0.9, 3.4, 1, 3); g.translate(0, 1.7, 0); g.rotateX(-Math.PI / 2); return g; })();
  const grassM = new THREE.MeshStandardMaterial({ map: pxGrass(), roughness: 1 });
  function parkLot(cx, cz, w, d) {
    const g = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(w, d), w / 4, d / 4), grassM); g.rotation.x = -Math.PI / 2; g.position.set(cx, 0.05, cz); add(g, false);
    for (let i = 0; i < Math.floor(w * d / 60); i++) { const x = cx + rand(-w, w) * 0.42, z = cz + rand(-d, d) * 0.42; if (W.isClear(x, z, 1)) tree(x, z); }
  }
  // street trees and lamps along sidewalks
  const lampM = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.4, metalness: 0.3 });
  const bulbM = new THREE.MeshBasicMaterial({ color: night ? 0xfff0b0 : 0xf0f0e0 });
  for (const k of ROADS) for (let j = -S + 6; j < S - 6; j += 16) for (const s of [-1, 1]) {
    if (ROADS.some(r => Math.abs(j - r) < 10)) continue;
    for (const [x, z] of [[j, k + s * 7], [k + s * 7, j]]) {
      if (!W.isClear(x, z, 0.6) && Math.hypot(x, z) > 5) continue;
      if ((j / 16 | 0) % 2) { const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6, 6), lampM)); pole.position.set(x, 3, z); const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), bulbM), false); head.position.set(x, 6.2, z); W.addCollider(x - 0.15, 0, z - 0.15, x + 0.15, 6, z + 0.15); }
      else if (R() < 0.7) tree(x, z, R() < 0.75 ? 'lolly' : 'palm');
    }
  }

  // ---------- vehicles (hover cars on stands + wrecks) ----------
  const carColors = [0xd84030, 0x3a70d8, 0xf0f0f0, 0x38b060, 0xf0c030, 0xff8ab0, 0x40c8d0];
  for (let i = 0; i < 34; i++) {
    const k = pick(ROADS), along = rand(-S + 8, S - 8), lane = pick([-2.5, 2.5]); const horiz = R() < 0.5;
    const x = horiz ? along : k + lane, z = horiz ? k + lane : along;
    if (!W.isClear(x, z, 2.5)) continue;
    const wreck = R() < 0.35 * war + 0.1;
    const grp = new THREE.Group(); const cc = wreck ? 0x2a2624 : pick(carColors); const cm = new THREE.MeshStandardMaterial({ map: pxHull('#' + new THREE.Color(cc).getHexString(), wreck ? '#3a2a20' : '#ffffff'), metalness: 0.4, roughness: wreck ? 1 : 0.3 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 2.4, 4, 12), cm); body.rotation.x = Math.PI / 2; body.scale.set(1.1, 1, 0.65); body.position.y = 0.9; grp.add(body);
    const cab = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), wreck ? burnt : glass); cab.position.set(0, 1.35, -0.2); cab.scale.set(1, 0.8, 1.3); grp.add(cab);
    for (const sx of [-0.9, 0.9]) { const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 10), cm); pod.rotation.z = Math.PI / 2; pod.position.set(sx, 0.45, 1.1); grp.add(pod); const pod2 = pod.clone(); pod2.position.z = -1.1; grp.add(pod2); }
    grp.position.set(x, 0, z); grp.rotation.y = (horiz ? Math.PI / 2 : 0) + (wreck ? rand(-0.6, 0.6) : 0) + (R() < 0.5 ? Math.PI : 0);
    if (wreck) { grp.rotation.z = rand(-0.3, 0.3); if (R() < 0.5) W.fires.push({ p: V3(x, 1.2, z), s: 1.2, t: 0 }); }
    grp.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); root.add(grp);
    const hw = horiz ? 2.1 : 1.1, hd = horiz ? 1.1 : 2.1;
    const dd = { col: W.addCollider(x - hw, 0, z - hd, x + hw, 1.8, z + hd), mesh: grp, hp: 70, maxHp: 70, explosive: true, color: 0x444444, pos: V3(x, 1, z), size: 3 }; dd.col.dd = dd; W.destructibles.push(dd);
  }

  // ---------- billboards ----------
  const ADS = [['HOI-POI', 'CAPSULES', '#e83a2a'], ['KAME', 'NOODLES', '#f0a020'], ['WORLD', 'TOURNAMENT', '#3a6ad8'], ['STAY CALM', 'RR SECURITY', '#c01818'], ['ORANGE', 'STAR CITY', '#ff7a1a'], ['DINO', 'CAFE', '#30a060']];
  for (let i = 0; i < 10; i++) {
    const L = pick(lots); const x = (L.x0 + L.x1) / 2, z = L.z0 - 0.5; if (!W.isClear(x, z + 3, 2)) continue;
    const ad = pick(ADS); const t = canvasTex(256, 128, (c, w, h) => { c.fillStyle = ad[2]; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 54px Impact, sans-serif'; c.textAlign = 'center'; c.fillText(ad[0], w / 2, 62); c.font = 'bold 30px Impact, sans-serif'; c.fillText(ad[1], w / 2, 104); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); });
    const bm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: night ? 0.9 : 0.25, roughness: 0.6 });
    const h = rand(5, 9); const board = add(new THREE.Mesh(new THREE.PlaneGeometry(6, 3), bm), false); board.position.set(x, h + 1.5, z - 0.2); board.rotation.y = Math.PI;
    for (const sx of [-2, 2]) { const leg = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h), lampM)); leg.position.set(x + sx, h / 2, z); }
  }

  // ---------- the war: craters + attack pods, barricades, smoke ----------
  const podM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.3, metalness: 0.4 });
  const podWin = new THREE.MeshBasicMaterial({ color: 0xc02060 });
  const nCraters = Math.round(4 + war * 10);
  for (let i = 0; i < nCraters; i++) {
    const x = rand(-S + 10, S - 10), z = rand(-S + 10, S - 10), r = rand(3, 6);
    if (!W.isClear(x, z, r * 0.6) && !onRoad(x, z)) continue;
    crater(W, x, z, r, root);
    if (R() < 0.6) { const pod = podMesh(podM, podWin); pod.position.set(x, r * 0.15, z); pod.rotation.set(rand(-0.5, 0.5), rand(0, 6), rand(-0.5, 0.5)); root.add(pod); W.addCollider(x - 1.1, 0, z - 1.1, x + 1.1, 2, z + 1.1); if (R() < 0.4) W.fires.push({ p: V3(x, 1.5, z), s: 0.8, t: 0, smokeOnly: true }); }
  }
  // collapsed tower lying across a road (blocks a lane, makes cover)
  if (war > 0.5) {
    const k = pick(ROADS.filter(r => Math.abs(r) > 20) || ROADS); const x = rand(-S * 0.5, S * 0.5);
    if (W.isClear(x, k, 6)) { const L = 26, wd = 7; const t = add(new THREE.Mesh(roundedBox(wd, wd, L, 2), pick(mats))); t.rotation.z = Math.PI / 2 - 0.12; t.position.set(x + L / 2, 0.5, k); W.addCollider(x, 0, k - wd / 2, x + L, wd * 0.9, k + wd / 2); W.fires.push({ p: V3(x + L * 0.8, wd, k), s: 2.5, t: 0 }); }
  }
  // distant skyline (outside the playable bounds)
  const skyGeos = {};
  for (let i = 0; i < 90; i++) {
    const a = rand(0, 6.28), dist = S + rand(25, 260); const x = Math.cos(a) * dist, z = Math.sin(a) * dist; const kind = R();
    let g; if (kind < 0.4) { g = roundedBox(rand(10, 22), rand(10, 22), rand(20, 90), 4, 3); } else if (kind < 0.65) { const rr = rand(4, 9), hh = rand(20, 60); g = new THREE.CapsuleGeometry(rr, hh, 4, 12); g.translate(0, hh / 2 + rr, 0); } else { const rr = rand(8, 16); g = new THREE.SphereGeometry(rr, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); const c = new THREE.CylinderGeometry(rr, rr, rand(5, 12), 16); c.translate(0, -3, 0); g = mergeGeometries([g.toNonIndexed(), c.toNonIndexed()]); }
    g.translate(x, 0, z); const key = i % 6; (skyGeos[key] = skyGeos[key] || []).push(g.index ? g.toNonIndexed() : g);
    if (R() < 0.2 * war) W.fires.push({ p: V3(x, 30 + rand(0, 30), z), s: 6, t: 0, far: true });
  }
  for (const [k, gs] of Object.entries(skyGeos)) { gs.forEach(g => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); }); const m = mergeGeometries(gs); m.computeVertexNormals(); const mesh = new THREE.Mesh(m, mats[+k]); root.add(mesh); }
}

export function podMesh(podM, podWin) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14, 0, Math.PI * 2, 0.35, Math.PI - 0.35), podM); g.add(body);
  const hatch = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 8, 0, Math.PI * 2, 0, 0.6), podM); hatch.position.set(0.4, 0.9, 0); hatch.rotation.z = -1.1; g.add(hatch);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), podWin); win.position.set(0, 0.3, 1.18); g.add(win);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.3, 16), new THREE.MeshStandardMaterial({ color: 0x555566, metalness: 0.6 })); base.position.y = -1.1; g.add(base);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const craterTex = () => tx('crater', () => canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(15,10,8,0.95)'); g.addColorStop(0.55, 'rgba(40,30,25,0.8)'); g.addColorStop(0.8, 'rgba(60,50,40,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }));
export function crater(W, x, z, r, root) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.6, r * 2.6), new THREE.MeshBasicMaterial({ map: craterTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.06, z); root.add(m);
  const rimM = new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 1, flatShading: true });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + rand(-0.2, 0.2), s = rand(0.5, 1.2); const rb = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rimM); rb.position.set(x + Math.cos(a) * r, s * 0.3, z + Math.sin(a) * r); rb.rotation.set(rand(0, 3), rand(0, 3), 0); rb.castShadow = true; root.add(rb); }
}

// called every frame from World.updateEnv: burning fires & smoke near the camera
export function updateFires(W) {
  if (!W.fires || !W.fires.length) return;
  const cam = G.camera.position, dt = G.dt;
  for (const f of W.fires) {
    const d = cam.distanceTo(f.p); if (!f.far && d > 140) continue;
    f.t -= dt; if (f.t > 0) continue; f.t = f.far ? 0.25 : 0.05 + d / 2000;
    const s = f.s;
    if (!f.smokeOnly && !f.far) for (let i = 0; i < 2; i++) FX.add.emit(f.p.x + rand(-s, s) * 0.6, f.p.y + rand(0, 0.5), f.p.z + rand(-s, s) * 0.6, rand(-0.5, 0.5), rand(2, 4) * (0.6 + s * 0.15), rand(-0.5, 0.5), rand(0.4, 0.9), s * rand(0.6, 1.1), s * 0.15, 1, rand(0.35, 0.6), 0.1, 1, -1, 0.5);
    FX.smoke.emit(f.p.x + rand(-s, s) * 0.4, f.p.y + s * 0.8, f.p.z + rand(-s, s) * 0.4, rand(-0.4, 0.4) + 0.8, rand(2, 4), rand(-0.4, 0.4), rand(3, 6) * (f.far ? 2 : 1), s * 0.8, s * (f.far ? 6 : 3.5), 0.12, 0.11, 0.1, 0.5, -0.3, 0.3);
  }
}
