// Hand-authored level toolkit (classic Build/Doom-style level design on top of the procedural themes):
// colour keys + locked doors, breakable secret walls, secret areas with fanfare, triggers, ambush closets,
// enterable interiors, barricades/blockades that shape a looping route.
import { THREE, G, rand, V3, canvasTex, noiseFill, trash } from './core.js';
import { FX, glowMat } from './fx.js';
import { SFX } from './audio.js';
import { UI } from './ui.js';
import { spawn } from './actors.js';
import { podMesh, crater } from './city.js';
import { brickTex, metalTex, rockTex } from './world.js';
import { pxConcrete, pxTileFloor } from './pixeltex.js';
import { Tasks } from './core.js';
import { queueCliff, sandbagWall, rubbleWall, heapBase } from './terrainkit.js';
import { wreckBlock, twallBlock } from './roadblocks.js';
import { Pickups } from './combat.js';
import { Dress } from './dress.js';

const KEYC = { red: 0xff3030, blue: 0x3a90ff, yellow: 0xffd030 };
const crackTex = () => canvasTex(128, 128, (x, w, h) => {
  noiseFill(x, w, h, [150, 142, 130], 16); x.strokeStyle = 'rgba(20,15,10,0.85)'; x.lineWidth = 2;
  for (let k = 0; k < 5; k++) { x.beginPath(); let px = 64, py = 64; x.moveTo(px, py); for (let i = 0; i < 6; i++) { px += rand(-22, 22); py += rand(-22, 22); x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.arc(64, 64, 10, 0, 7); x.fill();
}, { repeat: true });

export const Level = {
  items: [],
  reset() { this.items = []; this.blocks = []; this.fitted = false; G.keys = new Set(); this.updateKeysHUD(); if (G.stats) { G.stats.secrets = 0; G.stats.secretsTotal = 0; } },
  // A barricade that stops short of the wall beside it is not a barricade. Once the level exists, close any gap of a few
  // metres between each end and the nearest solid thing (kerbs, pavements, the slot beside a building).
  fitBlocks() {
    const W = G.world; let n = 0;
    for (const b of (this.blocks || []).slice()) {
      if (b.style === 'sandbag' || b.h < 3) continue; const ax = b.axis === 'x' ? 1 : 0, az = 1 - ax;
      for (const sd of [-1, 1]) {
        const ex = b.x + ax * sd * (b.len / 2 + 0.05), ez = b.z + az * sd * (b.len / 2 + 0.05); let t = 99;
        for (const y of [0.8, 1.8]) for (const off of [-0.9, 0, 0.9]) { const hit = W.raycast(V3(ex + az * off, y, ez + ax * off), V3(ax * sd, 0, az * sd), 12); t = Math.min(t, hit ? hit.t : 99); }
        if (t < 0.35 || t > 9) continue; const gl = t + 0.5; this.blockade(b.x + ax * sd * (b.len / 2 + gl / 2), b.z + az * sd * (b.len / 2 + gl / 2), gl, b.axis, b.h, b.style, true); n++;
      }
    }
    this.fitted = true; this.fitCount = n; W.gridDirty = true;
  },
  update(dt) {
    const P = G.player; if (!P) return;
    if (!this.fitted && (this.blocks || []).length) this.fitBlocks();
    for (const it of this.items) if (!it.done && it.update) it.update(dt, P);
  },
  updateKeysHUD() { const e = document.getElementById('keys'); if (!e) return; e.innerHTML = [...(G.keys || [])].map(k => `<i style="background:#${KEYC[k].toString(16).padStart(6, '0')}"></i>`).join(''); },

  // glowing keycard; picking it up can spring an ambush via onPick
  key(color, pos, onPick, opts = {}) {
    const g = new THREE.Group(); const c = KEYC[color];
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.06), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 })); g.add(card);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 6, 32), glowMat(c, 0.8)); ring.rotation.x = Math.PI / 2; ring.position.y = -0.6; g.add(ring);
    const light = new THREE.PointLight(c, 6, 9); g.add(light);
    g.position.copy(pos).setY(pos.y + 1.1); G.world.root.add(g);
    let mk = null; const showMk = () => { if (!mk) mk = UI.marker(() => g.position, color.toUpperCase() + ' KEY', '#' + c.toString(16).padStart(6, '0')); }; if (!opts.hidden) showMk();
    const it = { done: false, reveal: showMk, update(dt, P) {
      g.rotation.y += dt * 2; g.position.y = pos.y + 1.1 + Math.sin(G.time * 3) * 0.12;
      if (Math.random() < 0.3) FX.add.emit(g.position.x, g.position.y, g.position.z, rand(-0.5, 0.5), rand(0.5, 1.5), rand(-0.5, 0.5), 0.6, 0.25, 0, ((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1);
      if (P.center().distanceTo(g.position) < 1.8) { this.done = true; G.world.root.remove(g); mk && mk.remove(); G.keys.add(color); Level.updateKeysHUD(); SFX.play('pickupBig'); UI.banner(`${color.toUpperCase()} KEYCARD`, 'Opens matching security doors'); onPick && onPick(); }
    } };
    this.items.push(it); return it;
  },

  // sliding door / gate. axis 'x' = door spans along X (blocks movement in Z)
  door(x, z, width, height, axis, opts = {}) {
    const W = G.world, thick = 0.8; const col = opts.key ? KEYC[opts.key] : 0x8a8a90;
    // blast-door leaf texture: ribbed steel plate, hazard chevrons top and bottom, bolted key-colour lock panel
    const hex = '#' + col.toString(16).padStart(6, '0');
    const leafTex = canvasTex(64, 64, (c, w, h) => {
      c.fillStyle = '#5a5e6c'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) { c.fillStyle = '#747a8a'; c.fillRect(0, y, w, 2); c.fillStyle = '#3a3d48'; c.fillRect(0, y + 6, w, 2); }
      for (let i = 0; i < 400; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.07)'; c.fillRect(Math.random() * w | 0, Math.random() * h | 0, 1, 1); }
      for (const y0 of [0, h - 10]) { c.fillStyle = '#16161c'; c.fillRect(0, y0, w, 10); c.fillStyle = '#f0b020'; for (let x = -10; x < w + 10; x += 12) for (let k = 0; k < 8; k++) c.fillRect(x + k, y0 + 1 + k, 5, 1); c.fillStyle = '#16161c'; c.fillRect(0, y0, w, 1); c.fillRect(0, y0 + 9, w, 1); }
      c.fillStyle = '#16161c'; c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h); c.fillStyle = '#8a90a2'; c.fillRect(2, 10, 1, h - 20);
      c.fillStyle = '#16161c'; c.fillRect(16, 22, 32, 22); c.fillStyle = '#2c2e3a'; c.fillRect(18, 24, 28, 18); c.fillStyle = hex; c.fillRect(20, 26, 24, 4); c.fillRect(20, 36, 24, 4);
      c.fillStyle = hex; c.fillRect(29, 31, 6, 4); c.fillStyle = '#16161c'; c.fillRect(31, 32, 2, 2); // lock glyph
      c.fillStyle = '#c8ccd8'; for (const [bx, by] of [[5, 14], [57, 14], [5, 48], [57, 48], [5, 31], [57, 31]]) { c.fillRect(bx, by, 2, 2); c.fillStyle = '#16161c'; c.fillRect(bx, by + 2, 2, 1); c.fillStyle = '#c8ccd8'; }
    }); leafTex.magFilter = THREE.NearestFilter; leafTex.minFilter = THREE.NearestFilter; leafTex.generateMipmaps = false;
    const mat = new THREE.MeshStandardMaterial({ map: leafTex, metalness: 0.45, roughness: 0.55, emissive: 0xffffff, emissiveMap: leafTex, emissiveIntensity: 0.16 });
    const gw = axis === 'x' ? width : thick, gd = axis === 'x' ? thick : width;
    const mesh = new THREE.Group(); mesh.position.set(x, height / 2, z); W.root.add(mesh);
    const leaves = Math.max(2, Math.round(width / Math.max(3, height * 0.7))), lw = width / leaves;
    for (let i = 0; i < leaves; i++) { const o = -width / 2 + lw * (i + 0.5); const leaf = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? lw - 0.06 : thick, height, axis === 'x' ? thick : lw - 0.06), mat); leaf.position.set(axis === 'x' ? o : 0, 0, axis === 'x' ? 0 : o); leaf.castShadow = leaf.receiveShadow = true; mesh.add(leaf); }
    // hazard threshold painted on the floor so a doorway reads as a doorway from a distance
    const thr = new THREE.Mesh(new THREE.PlaneGeometry(axis === 'x' ? width : 2.4, axis === 'x' ? 2.4 : width), new THREE.MeshBasicMaterial({ map: canvasTex(32, 8, (c, w, h) => { c.fillStyle = '#18181c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0a418'; for (let x = -8; x < w + 8; x += 8) for (let k = 0; k < 8; k++) c.fillRect(x + k, k, 4, 1); }, { repeat: true }), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    thr.material.map.magFilter = THREE.NearestFilter; thr.material.map.repeat.set(axis === 'x' ? Math.round(width / 2.4) : 1, 1); if (axis !== 'x') { thr.material.map.rotation = Math.PI / 2; thr.material.map.repeat.set(Math.round(width / 2.4), 1); }
    thr.rotation.x = -Math.PI / 2; thr.position.set(x, 0.03, z); W.root.add(thr);
    // frame with key colour strips
    const fm = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.7, roughness: 0.4 });
    const strip = new THREE.MeshBasicMaterial({ color: col });
    const lampMat = new THREE.MeshBasicMaterial({ color: opts.startOpen ? 0x40ff70 : 0xff3020 }); // red = sealed, green = open
    for (const s of [-1, 1]) {
      const px = axis === 'x' ? x + s * (width / 2 + 0.5) : x, pz = axis === 'x' ? z : z + s * (width / 2 + 0.5);
      const post = new THREE.Mesh(new THREE.BoxGeometry(1, height + 1.5, 1.2), fm); post.position.set(px, (height + 1.5) / 2, pz); post.castShadow = true; W.root.add(post);
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.05, height + 1.2, 0.2), strip); st.position.set(px, (height + 1.2) / 2, pz); if (axis !== 'x') st.rotation.y = Math.PI / 2; W.root.add(st);
      W.addCollider(px - 0.5, 0, pz - 0.6, px + 0.5, height + 1.5, pz + 0.6);
      for (const f of [-1, 1]) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), lampMat); lamp.position.set(px + (axis === 'x' ? 0 : f * 0.62), Math.min(height - 0.4, 2.6), pz + (axis === 'x' ? f * 0.62 : 0)); W.root.add(lamp); }
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? width + 2 : 1.2, 1, axis === 'x' ? 1.2 : width + 2), fm); lintel.position.set(x, height + 1, z); W.root.add(lintel);
    const c = W.addCollider(x - gw / 2, 0, z - gd / 2, x + gw / 2, height, z + gd / 2); c.noDecor = true;
    let openK = 0, warnT = 0;
    if (opts.startOpen) { W.colliders.splice(W.colliders.indexOf(c), 1); openK = 1; mesh.position.y = height * 1.5 - 0.3; }
    // A door only means something if it is the only way through. Once the level around it exists, flood-fill the walkable
    // ground from one side to the other; if there is a way round, wall off both flanks up to whatever solid thing is nearest.
    let sealed = false; const ax = axis === 'x' ? 1 : 0, az = 1 - ax;
    // security field above the door and its flanking walls while it is shut, so a jetpack is no way round either
    const fields = [], fieldMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      map: canvasTex(8, 16, (cx, w, h) => { cx.fillStyle = '#404040'; cx.fillRect(0, 0, w, h); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, 2); cx.fillStyle = '#a0a0a0'; cx.fillRect(0, 8, w, 1); }, { repeat: true }) });
    fieldMat.map.magFilter = THREE.NearestFilter;
    // it only shows where you are close to it; from across the map a stack of lines in the sky reads as a glitch
    fieldMat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vFld;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvFld = mvPosition.xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vFld;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(6.0, 14.0, length(vFld));');
    };
    const addField = (cx, cz, len) => { const y0 = height + 1.5, up = W.raycast(V3(cx, y0 + 0.1, cz), V3(0, 1, 0), 40), fh = Math.min(22, up ? up.t - 0.05 : 22); if (fh < 0.8) return; const g = new THREE.PlaneGeometry(len, fh); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 2, uv.getY(i) * fh / 2);
      const m = new THREE.Mesh(g, fieldMat); m.position.set(cx, y0 + fh / 2, cz); if (!ax) m.rotation.y = Math.PI / 2; W.root.add(m);
      const fc = { min: V3(cx - (ax ? len / 2 : 0.4), y0, cz - (ax ? 0.4 : len / 2)), max: V3(cx + (ax ? len / 2 : 0.4), y0 + fh, cz + (ax ? 0.4 : len / 2)), field: true }; fields.push({ m, fc }); if (!d.open) { W.colliders.push(fc); W.gridDirty = true; } else m.visible = false; };
    const setFields = on => { for (const f of fields) { f.m.visible = on; const i = W.colliders.indexOf(f.fc); if (on && i < 0) W.colliders.push(f.fc); if (!on && i >= 0) W.colliders.splice(i, 1); } W.gridDirty = true; };
    const bypass = () => {
      const doors = Level.items.filter(i => i.isDoor), added = doors.map(o => o.col).filter(cc => !W.colliders.includes(cc)); for (const cc of added) W.colliders.push(cc); W.gridDirty = true; // every door counts as shut
      const p = V3(), s1 = (px, pz) => { if (Math.abs(px) > W.S || Math.abs(pz) > W.S) return true; p.set(px, 0.7, pz); if (W.solidAt(p)) return true; p.y = 1.6; return !!W.solidAt(p); };
      const sol = (px, pz) => s1(px, pz) || s1(px + 0.33, pz) || s1(px - 0.33, pz) || s1(px, pz + 0.33) || s1(px, pz - 0.33);
      const A = [Math.round(x + az * 3), Math.round(z + ax * 3)], B = [Math.round(x - az * 3), Math.round(z - ax * 3)];
      const seen = new Map([[A[0] * 4096 + A[1], -1]]), q = [A]; let found = -1;
      for (let qi = 0; qi < q.length && q.length < 60000; qi++) {
        const [cx, cz] = q[qi]; if (cx === B[0] && cz === B[1]) { found = qi; break; }
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (cx + dx) * 4096 + cz + dz; if (seen.has(k) || sol(cx + dx, cz + dz) || sol(cx + dx * 0.5, cz + dz * 0.5) || sol(cx + dx * 0.25, cz + dz * 0.25) || sol(cx + dx * 0.75, cz + dz * 0.75)) continue; seen.set(k, qi); q.push([cx + dx, cz + dz]); }
      }
      let path = null; if (found >= 0) { path = []; for (let i = found; i >= 0; i = seen.get(q[i][0] * 4096 + q[i][1])) path.push(q[i]); }
      for (const cc of added) W.colliders.splice(W.colliders.indexOf(cc), 1); W.gridDirty = true;
      return path;
    };
    // Everything low enough to hop with the jetpack that stands between the two sides of this door gets the same field on top.
    const guard = () => {
      const doors = Level.items.filter(i => i.isDoor), added = doors.map(o => o.col).filter(cc => !W.colliders.includes(cc)); for (const cc of added) W.colliders.push(cc); W.gridDirty = true;
      const p = V3(), s1 = (px, pz) => { if (Math.abs(px) > W.S || Math.abs(pz) > W.S) return true; p.set(px, 0.7, pz); if (W.solidAt(p)) return true; p.y = 1.6; return !!W.solidAt(p); };
      const sol = (px, pz) => s1(px, pz) || s1(px + 0.33, pz) || s1(px - 0.33, pz) || s1(px, pz + 0.33) || s1(px, pz - 0.33);
      const flood = (sx, sz) => { const seen = new Set([sx * 4096 + sz]), q = [[sx, sz]]; for (let qi = 0; qi < q.length && q.length < 60000; qi++) { const [cx, cz] = q[qi]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (cx + dx) * 4096 + cz + dz; if (seen.has(k) || sol(cx + dx, cz + dz) || sol(cx + dx * 0.5, cz + dz * 0.5)) continue; seen.add(k); q.push([cx + dx, cz + dz]); } } return seen; };
      const A = flood(Math.round(x + az * 3), Math.round(z + ax * 3)), B = flood(Math.round(x - az * 3), Math.round(z - ax * 3));
      for (const cc of added) W.colliders.splice(W.colliders.indexOf(cc), 1); W.gridDirty = true;
      if (A.size < 4 || B.size < 4) return;
      const list = W.colliders.filter(o => !o.field && !o.terrain && o !== c && o.max.y < 30 && o.max.y > 1.4 && o.min.y < 1 && o.max.x - o.min.x < 90 && o.max.z - o.min.z < 90);
      for (const o of list) {
        const x0 = Math.floor(o.min.x) - 1, x1 = Math.ceil(o.max.x) + 1, z0 = Math.floor(o.min.z) - 1, z1 = Math.ceil(o.max.z) + 1; let hA = false, hB = false;
        for (let i = x0; i <= x1 && !(hA && hB); i++) for (const j of [z0, z1]) { const k = i * 4096 + j; if (A.has(k)) hA = true; if (B.has(k)) hB = true; }
        for (let j = z0; j <= z1 && !(hA && hB); j++) for (const i of [x0, x1]) { const k = i * 4096 + j; if (A.has(k)) hA = true; if (B.has(k)) hB = true; }
        if (!hA || !hB) continue;
        const cx = (o.min.x + o.max.x) / 2, cz = (o.min.z + o.max.z) / 2, y0 = o.max.y, up = W.raycast(V3(cx, y0 + 0.1, cz), V3(0, 1, 0), 50), top = Math.min(46, up ? y0 + up.t - 0.05 : 46), fh = top - y0; if (fh < 1.5) continue; p.set(cx, y0 + 1, cz); W.gridDirty = true; const ab = W.solidAt(p); if (ab && ab.field) continue;
        const sx = o.max.x - o.min.x, sz = o.max.z - o.min.z, m = new THREE.Mesh(new THREE.BoxGeometry(sx, fh, sz), fieldMat); const g = m.geometry, uv = g.attributes.uv, nrm = g.attributes.normal; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(nrm.getX(i)) > 0.5 ? sz : sx) / 2, uv.getY(i) * fh / 2);
        m.position.set(cx, y0 + fh / 2, cz); W.root.add(m);
        const fc = { min: V3(o.min.x, y0, o.min.z), max: V3(o.max.x, top, o.max.z), field: true }; fields.push({ m, fc }); if (!d.open) W.colliders.push(fc); else m.visible = false; d.guards = (d.guards || 0) + 1;
      }
      W.gridDirty = true;
    };
    const seal = () => {
      if (opts.noSeal) return;
      addField(x, z, width + 2);
      Tasks.run((function* () { yield 0.6; guard(); })()); // after flank walls and barricade fitting have settled
      const wm = new THREE.MeshStandardMaterial({ map: pxConcrete('#8c8a84'), roughness: 0.9 }), wh = height + 1.5, line = ax ? z : x, mid = ax ? x : z;
      for (let n = 0; n < 8; n++) {
        const path = bypass(); if (!path) return;
        // where does the way round cross the door's own line? plug that gap from solid to solid
        let best = null, bd = 1e9; for (const [cx, cz] of path) { const along = ax ? cx : cz, across = ax ? cz : cx; if (Math.abs(along - mid) < width / 2 + 1) continue; const dd = Math.abs(across - line); if (dd < bd) { bd = dd; best = along; } }
        if (best === null || bd > 1.5 || Math.abs(best - mid) > W.S * 2) { console.warn('door still bypassable', x, z); return; }
        const o = V3(ax ? best : line, 1.2, ax ? line : best); let lo = best, hi = best;
        for (const sd of [-1, 1]) { const hit = W.raycast(o, V3(ax * sd, 0, az * sd), 60), t = Math.min(hit ? hit.t : 60, 60) + 0.4; if (sd < 0) lo = best - t; else hi = best + t; }
        if (lo < mid && hi > mid) { if (best > mid) lo = mid + width / 2 + 0.98; else hi = mid - width / 2 - 0.98; } // never wall across the doorway itself
        const len = hi - lo, cc = (lo + hi) / 2, cx = ax ? cc : line, cz = ax ? line : cc;
        W.addBox(cx, 0, cz, ax ? len : 0.8, wh, ax ? 0.8 : len, wm, { tile: 4 });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(ax ? len : 1, 0.3, ax ? 1 : len), fm); cap.position.set(cx, wh + 0.15, cz); W.root.add(cap);
        const band = new THREE.Mesh(new THREE.BoxGeometry(ax ? len : 0.86, 0.5, ax ? 0.86 : len), strip); band.position.set(cx, wh - 0.6, cz); W.root.add(band);
        addField(cx, cz, len); W.gridDirty = true; d.wings = (d.wings || 0) + 1;
      }
      if (bypass()) console.warn('door still bypassable', x, z);
    };
    const d = { isDoor: true, x, z, axis, width, height, col: c, hex: opts.key ? hex : '#ffc83a', open: !!opts.startOpen, locked: !!opts.locked, done: false, mesh,
      closeNow() { if (!this.open) return; lampMat.color.set(0xff3020); this.open = false; setFields(true); this.open = false; this.done = false; this.locked = true; openK = 0; mesh.position.y = height / 2; W.colliders.push(c); W.gridDirty = true; SFX.play('clang', mesh.position, 1); G.shake = Math.max(G.shake, 0.3); FX.puff(mesh.position.clone().setY(0.3), 8, [0.5, 0.5, 0.5], 1.5); },
      openNow() { if (this.open) return; lampMat.color.set(0x40ff70); setFields(false); this.open = true; SFX.play('clang', mesh.position, 0.8); SFX.play('objective'); const i = W.colliders.indexOf(c); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true; opts.onOpen && opts.onOpen(); },
      update(dt, P) {
        if (!sealed) { sealed = true; seal(); }
        if (!this.open && fields.length) fieldMat.map.offset.y -= dt * 0.5;
        if (this.open) { openK = Math.min(1, openK + dt * 0.8); mesh.position.y = height / 2 + openK * (height - 0.3); if (openK >= 1 && !opts.keepAlive) this.done = !opts.autoClose; return; }
        const dist = Math.hypot(P.pos.x - x, P.pos.z - z);
        if (dist < Math.max(5, width * 0.4) && !this.locked && !opts.scripted) {
          if (!opts.key || G.keys.has(opts.key)) this.openNow();
          else if (G.time > warnT) { warnT = G.time + 2.5; UI.toast(`${opts.key.toUpperCase()} KEYCARD REQUIRED`, '#' + col.toString(16).padStart(6, '0'), 2); SFX.play('empty'); }
        }
      } };
    this.items.push(d); return d;
  },

  // destructible wall hiding something; any damage type breaks it
  breakWall(x, y, z, w, h, d, onBreak) {
    const W = G.world; const m = new THREE.MeshStandardMaterial({ map: crackTex(), roughness: 0.95 });
    W.addBox(x, y, z, w, h, d, m, { hp: 45, debrisColor: 0x9a9080, tile: 3 });
    const dd = W.destructibles[W.destructibles.length - 1]; dd.onDestroy = () => { FX.puff(dd.pos, 12, [0.6, 0.55, 0.5], 2); onBreak && onBreak(); };
    return dd;
  },

  // secret area: enter the volume -> fanfare + reward
  secret(pos, r, reward) {
    if (G.stats) G.stats.secretsTotal = (G.stats.secretsTotal || 0) + 1;
    const it = { done: false, update(dt, P) { if (P.pos.distanceTo(pos) < r) { this.done = true; G.stats.secrets++; SFX.play('levelUp'); UI.banner('SECRET FOUND!', `${G.stats.secrets} / ${G.stats.secretsTotal} secrets`, 2.5); reward && reward(); } } };
    this.items.push(it); return it;
  },
  trigger(pos, r, fn, opts = {}) {
    const it = { done: false, update(dt, P) { const d = opts.flat ? Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) : P.pos.distanceTo(pos); if (d < r) { this.done = true; fn(); } } };
    this.items.push(it); return it;
  },

  // enterable interior: walls with openings, ceiling, interior lights. openings: [{side:'n'|'s'|'e'|'w', at:offset, w, h}]
  room(cx, cz, w, d, h, openings = [], opts = {}) {
    const W = G.world; const Y = opts.y || 0;
    const wallM = opts.wallMat || new THREE.MeshStandardMaterial({ map: pxConcrete('#' + new THREE.Color(opts.color || 0xc8c0b0).getHexString()), roughness: 0.85 });
    const floorM = new THREE.MeshStandardMaterial({ map: pxTileFloor().clone(), roughness: 0.7 }); floorM.map.needsUpdate = true;
    floorM.map.repeat.set(w / 3, d / 3);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, Y + 0.08, cz); fl.receiveShadow = true; W.root.add(fl);
    const T = 0.6;
    const sides = { n: { z: cz - d / 2, len: w, axis: 'x' }, s: { z: cz + d / 2, len: w, axis: 'x' }, w: { x: cx - w / 2, len: d, axis: 'z' }, e: { x: cx + w / 2, len: d, axis: 'z' } };
    for (const [k, s] of Object.entries(sides)) {
      const ops = openings.filter(o => o.side === k).map(o => [o.at - o.w / 2, o.at + o.w / 2, o.h || 3.4]).sort((a, b) => a[0] - b[0]);
      let cur = -s.len / 2; const segs = [];
      for (const [a, b, oh] of ops) { segs.push([cur, a, 0, h]); segs.push([a, b, oh, h]); cur = b; }
      segs.push([cur, s.len / 2, 0, h]);
      for (const [a, b, y0, y1] of segs) {
        if (b - a < 0.05 || y1 - y0 < 0.05) continue; const L = b - a, mid = (a + b) / 2;
        if (s.axis === 'x') W.addBox(cx + mid, Y + y0, s.z, L, y1 - y0, T, wallM, { tile: 4 }); else W.addBox(s.x, Y + y0, cz + mid, T, y1 - y0, L, wallM, { tile: 4 });
      }
    }
    const roof = opts.noRoof ? null : W.addBox(cx, Y + h, cz, w + T, 0.6, d + T, opts.roofMat || wallM, { tile: 4 });
    const lightM = new THREE.MeshBasicMaterial({ color: 0xfff6dd });
    for (let i = 0; i < Math.max(1, Math.round(w * d / 120)); i++) { const lx = cx + rand(-w, w) * 0.3, lz = cz + rand(-d, d) * 0.3; const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.5), lightM); p.position.set(lx, Y + h - 0.08, lz); W.root.add(p); if (i < 2 && !opts.dark) { const l = new THREE.PointLight(opts.light || 0xfff0d0, opts.lightI || 10, Math.max(w, d) * 0.9, 1.4); l.position.set(lx, Y + h - 0.6, lz); W.root.add(l); if (opts.flicker) Level.items.push({ done: false, update() { l.intensity = Math.random() < 0.06 ? 0.5 : (opts.lightI || 10) * (0.8 + Math.random() * 0.2); } }); } }
    return { cx, cz, w, d, h, y: Y, top: Y + h + 0.6 };
  },
  // hidden monster closet: a panel hides enemies until open() is called (or the player trips the trigger)
  closet(x, z, axis, types, n, opts = {}) {
    const W = G.world; const pw = opts.w || 4, ph = opts.h || 3.5;
    const m = new THREE.MeshStandardMaterial({ color: opts.color || 0xd8d0c0, roughness: 0.8 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? pw : 0.5, ph, axis === 'x' ? 0.5 : pw), m); mesh.position.set(x, ph / 2, z); W.root.add(mesh);
    const c = W.addCollider(x - (axis === 'x' ? pw / 2 : 0.25), 0, z - (axis === 'x' ? 0.25 : pw / 2), x + (axis === 'x' ? pw / 2 : 0.25), ph, z + (axis === 'x' ? 0.25 : pw / 2)); c.noDecor = true;
    const behind = V3(x + (axis === 'x' ? 0 : (opts.dir || 1) * 2), 0, z + (axis === 'x' ? (opts.dir || 1) * 2 : 0));
    const it = { done: false, opened: false,
      open() { if (this.opened) return; this.opened = true; this.done = true; const i = W.colliders.indexOf(c); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true;
        FX.explosion(mesh.position.clone(), 2.5, { silent: true }); FX.puff(mesh.position, 10, [0.6, 0.55, 0.5], 1.5); SFX.play('debris', mesh.position); W.root.remove(mesh);
        for (let k = 0; k < n; k++) { const a = spawn(Array.isArray(types) ? types[k % types.length] : types, behind.clone().add(V3(rand(-1.2, 1.2), 0, rand(-1.2, 1.2)))); a.alertNow && a.alertNow(); } },
      update(dt, P) { if (opts.triggerPos && P.pos.distanceTo(opts.triggerPos) < (opts.triggerR || 4)) this.open(); } };
    this.items.push(it); return it;
  },
  // barricade line (jersey barriers, sandbags, wrecks) — shapes the route; low ones can be jetted over
  blockade(x, z, len, axis, h = 4.5, style = 'rubble', fill = false, tint = null) {
    const W = G.world; if (!fill) (this.blocks = this.blocks || []).push({ x, z, len, axis, h, style });
    const conc = new THREE.MeshStandardMaterial({ color: 0x8e8a82, roughness: 0.95 }), burnt = new THREE.MeshStandardMaterial({ color: 0x2c2826, roughness: 1, flatShading: true });
    const sand = new THREE.MeshStandardMaterial({ color: 0xb09868, roughness: 1 });
    const n = Math.ceil(len / 2.2);
    if (style === 'sandbag') sandbagWall(x, z, len, axis, 6, 2);
    else if (style === 'rubble' || style === 'rock') rubbleWall(x, z, len, axis, h, style === 'rock', tint);
    else if (style === 'wreck') wreckBlock(x, z, len, axis, h);   // bus and truck pile-up
    else if (style === 'twall') twallBlock(x, z, len, axis, h);   // Red Ribbon blast wall
    else for (let i = 0; i < n; i++) {
      const t = -len / 2 + (i + 0.5) * len / n; const px = axis === 'x' ? x + t : x, pz = axis === 'x' ? z : z + t;
      for (let l = 0; l < Math.ceil(h / 1.6); l++) { const s = rand(0.9, 1.6); const rb = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), Math.random() < 0.4 ? burnt : conc); rb.position.set(px + rand(-0.6, 0.6), l * 1.3 + s * 0.4, pz + rand(-0.6, 0.6)); rb.rotation.set(rand(0, 3), rand(0, 3), 0); rb.castShadow = true; W.root.add(rb); }
    }
    // the collider reaches out to the toe of a heap, so you stop at its foot instead of wading into it
    const hh = style === 'sandbag' ? 1.5 : h, hw = style === 'sandbag' || style === 'twall' ? 0.6 : style === 'wreck' ? 1.5 : style === 'rubble' || style === 'rock' ? Math.max(1.2, heapBase(h) * 0.75) : 1.2;
    if (axis === 'x') W.addCollider(x - len / 2, 0, z - hw, x + len / 2, hh, z + hw); else W.addCollider(x - hw, 0, z - len / 2, x + hw, hh, z + len / 2);
  },
  // a barricade that can be blown open later in the mission: everything it builds is recorded so open() takes away exactly
  // that (and nothing else). It is not auto-fitted, so give it a length that runs into the buildings either side.
  gate(x, z, len, axis, h = 6, style = 'rubble') {
    const W = G.world, m0 = W.root.children.length, c0 = W.colliders.length;
    this.blockade(x, z, len, axis, h, style, true);
    const meshes = W.root.children.slice(m0), cols = W.colliders.slice(c0);
    return { open: false, pos: V3(x, 0, z), openUp(fx = true) {
      if (this.open) return; this.open = true;
      cols.forEach(o => { const i = W.colliders.indexOf(o); if (i >= 0) W.colliders.splice(i, 1); }); meshes.forEach(m => W.root.remove(m)); W.gridDirty = true;
      if (!fx) return;
      FX.explosion(V3(x, 1.5, z), 8); SFX.play('bigExplosion', V3(x, 1, z)); G.shake = Math.max(G.shake, 1);
      for (let i = 0; i < 24; i++) FX.debris.spawn(V3(x + (axis === 'x' ? rand(-len / 2, len / 2) : 0), rand(1, 4), z + (axis === 'z' ? rand(-len / 2, len / 2) : 0)), V3(rand(-6, 6), rand(3, 10), rand(-6, 6)), rand(0.3, 1), 0x8e8a82);
      for (let k = 0; k < 8; k++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.4, 0.9), 0), this._rubM || (this._rubM = new THREE.MeshStandardMaterial({ color: 0x8e8a82, roughness: 1 }))); r.position.set(x + (axis === 'x' ? rand(-len / 2, len / 2) : rand(-3, 3)), 0.3, z + (axis === 'z' ? rand(-len / 2, len / 2) : rand(-3, 3))); W.root.add(r); }
    } };
  },
  // simple steps up to a ledge (accessible route; grapple/jet are faster)
  stairs(x, z, dirX, dirZ, height, width = 3) {
    const W = G.world; const m = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.9 });
    const steps = Math.ceil(height / 0.5);
    for (let i = 0; i < steps; i++) { const px = x + dirX * i * 0.8, pz = z + dirZ * i * 0.8; W.addBox(px, 0, pz, dirX ? 0.8 : width, (i + 1) * 0.5, dirZ ? 0.8 : width, m, { tile: 2 }); }
  },
  // Saiyan-style attack pod: streaks in from the sky, craters, cracks open, an enemy climbs out
  podDrop(at, type, opts = {}) {
    const W = G.world; const from = at.clone().add(V3(rand(-40, 40), 120, rand(-40, 40)));
    if (!opts.noTele) FX.teleCircle(at, 2.2, 1.0, 0xff3060);
    const podM = Level._podM || (Level._podM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.3, metalness: 0.4 }));
    const winM = Level._winM || (Level._winM = new THREE.MeshBasicMaterial({ color: 0xc02060 }));
    const pod = podMesh(podM, winM); pod.position.copy(from); W.root.add(pod);
    const dur = opts.dur || 1.0;
    return Tasks.run((function* () {
      let t = 0; SFX.play('distantBoom', at, 0.5); SFX.play('podFall', at, 0.9);
      while (t < dur) { t += G.dt; const k = Math.min(1, t / dur); pod.position.lerpVectors(from, at.clone().setY(1), k * k); for (let i = 0; i < 3; i++) FX.add.emit(pod.position.x, pod.position.y, pod.position.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.5, 2.2, 0.3, 1, 0.5, 0.2, 1); FX.smoke.emit(pod.position.x, pod.position.y, pod.position.z, 0, 0, 0, 2, 1, 3, 0.3, 0.28, 0.26, 0.6); yield null; }
      pod.position.set(at.x, 0.3, at.z); pod.rotation.set(rand(-0.4, 0.4), rand(0, 6), rand(-0.4, 0.4));
      FX.explosion(at.clone().setY(0.8), 4, { color: [1, 0.6, 0.3] }); FX.shockwave && FX.shockwave(at, 8, 0xffaa66, 0.5); G.shake = Math.max(G.shake, 0.4 / Math.max(1, G.camera.position.distanceTo(at) / 15));
      const hole = new THREE.Group(); W.root.add(hole); crater(W, at.x, at.z, 3, hole);
      const holes = W.podHoles || (W.podHoles = []); holes.push(hole); if (holes.length > 14) { const old = holes.shift(); W.root.remove(old); trash(old); } // long battles do not fill the ground with rubble
      if (type) { yield 0.7; SFX.play('clang', at, 0.6); const a = spawn(type, at.clone().add(V3(rand(-1, 1), 0, rand(-1, 1))), opts.actorOpts); opts.onSpawn && opts.onSpawn(a); }
      // the empty pod does not litter the level for the rest of the fight: 25 seconds after landing it sinks away in a puff
      yield (opts.linger ?? 25) - (type ? 0.7 : 0);
      FX.puff(pod.position.clone().setY(0.8), 10, [0.8, 0.8, 0.85], 1.6); let k = 0;
      while (k < 1) { k += G.dt / 0.6; const e = Math.max(0.001, 1 - k); pod.scale.setScalar(e); pod.position.y = 0.3 - k * 0.6; yield null; }
      if (pod.parent) pod.parent.remove(pod); trash(pod);
    })());
  },
  // ---------------- extra primitives (missions 2-12) ----------------
  mat(color, o = {}) { const tex = !o.plain && !o.map && !o.transparent; delete o.plain; return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, tex ? { map: pxConcrete('#c4c2bc') } : {}, o)); },
  rock() { return this._rock || (this._rock = new THREE.MeshStandardMaterial({ map: rockTex(), roughness: 0.95 })); },
  brick() { return this._brick || (this._brick = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.9 })); },
  metal(tint = [150, 145, 135], o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ map: metalTex(tint), roughness: 0.6, metalness: 0.4 }, o)); },
  // axis-aligned solid from corners
  box(x0, z0, x1, z1, h, mat, o = {}) { return G.world.addBox((x0 + x1) / 2, o.y || 0, (z0 + z1) / 2, Math.abs(x1 - x0), h, Math.abs(z1 - z0), mat, Object.assign({ tile: 4 }, o)); },
  // canyon / cliff wall: rock box + boulder silhouette on top
  cliff(x0, z0, x1, z1, h, opts = {}) {
    const W = G.world, m = this.rock(); this.box(x0, z0, x1, z1, h, m, { tile: 6 }); if (!opts.plain) queueCliff(x0, z0, x1, z1, h, m);
    const bm = W.boulderMat || m; const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)); const n = Math.ceil(len / 5);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; const s = rand(2, 4.5); const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 3 ? m : bm); b.position.set(x + rand(-1, 1), h + rand(-1, s * 0.6), z + rand(-1, 1)); b.rotation.set(rand(0, 3), rand(0, 3), 0); b.castShadow = true; W.root.add(b); }
    if (!opts.noBase) for (let i = 0; i < n; i++) { const t = rand(0, 1); const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; const s = rand(1, 2.2); const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), bm); b.position.set(x, s * 0.4, z); b.rotation.set(rand(0, 3), rand(0, 3), 0); W.root.add(b); }
  },
  // spawn a group at explicit points (no random placement through walls)
  group(types, pts, opts = {}) { return pts.map((p, i) => spawn(Array.isArray(types) ? types[i % types.length] : types, p.clone ? p.clone() : V3(p[0], 0, p[1]), opts)); },
  // walk an actor along waypoints (no navmesh: authored routes)
  walk(a, pts, done) {
    let i = 0, best = 1e9, t = 0, tries = 0, backing = false; const W = { done: false };
    const next = () => { backing = false; if (i >= pts.length) { W.done = true; done && done(a); return; } a.goal = pts[i++].clone(); a.onArrive = next; best = 1e9; t = 0; };
    // stuck recovery: no progress for 3s -> back up to the previous waypoint; repeated -> hop to the current one
    W.update = (dt) => { if (a.dead || a.removed || !a.goal) { W.done = a.dead || a.removed; return; } const d = Math.hypot(a.pos.x - a.goal.x, a.pos.z - a.goal.z); if (d < best - 0.4) { best = d; t = 0; } else t += dt;
      if (t > 3) { t = 0; best = 1e9; tries++; if (tries >= 3 || i < 2) { a.pos.set(a.goal.x, a.pos.y + 0.5, a.goal.z); tries = 0; } else if (!backing) { backing = true; const cur = a.goal; a.goal = pts[i - 2].clone(); a.onArrive = () => { backing = false; a.goal = cur; a.onArrive = next; best = 1e9; }; } } };
    a.follow = null; next(); this.items.push(W);
  },
  // moving platform / lift: carries the player because collide() snaps onto tops that rise < step per frame
  lift(x, z, w, d, y0, y1, opts = {}) {
    const W = G.world; const m = opts.mat || this.metal([120, 118, 130]);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), m); mesh.castShadow = mesh.receiveShadow = true; W.root.add(mesh);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.12, d + 0.05), new THREE.MeshBasicMaterial({ color: opts.color || 0xffc020 })); mesh.add(stripe); stripe.position.y = 0.2;
    const c = W.addCollider(x - w / 2, y0 - 0.5, z - d / 2, x + w / 2, y0, z + d / 2); c.noDecor = true;
    let y = y0, target = y0, waitT = 0;
    const it = { done: false, y: () => y, mesh, isLift: true, x, z, y0, y1,
      go(to) { target = to; }, up() { target = y1; }, down() { target = y0; },
      update(dt, P) {
        const onIt = P.pos.x > c.min.x - 0.3 && P.pos.x < c.max.x + 0.3 && P.pos.z > c.min.z - 0.3 && P.pos.z < c.max.z + 0.3 && Math.abs(P.pos.y - y) < 0.7;
        if (opts.auto !== false) { if (onIt && P.grounded) { waitT += dt; if (waitT > 0.6) target = Math.abs(y - y0) < 0.1 ? y1 : (Math.abs(y - y1) < 0.1 ? y0 : target); } else waitT = 0; }
        if (opts.loop) { if (Math.abs(y - target) < 0.05) { waitT += dt; if (waitT > (opts.pause || 2)) { target = target === y1 ? y0 : y1; waitT = 0; } } }
        const sp = opts.speed || 4; const dy = Math.max(-sp * dt, Math.min(sp * dt, target - y)); if (Math.abs(dy) > 1e-4) { y += dy; c.min.y = y - 0.5; c.max.y = y; if (onIt && dy > 0) { P.pos.y = Math.max(P.pos.y, y); if (P.vel.y < 0) P.vel.y = 0; } if (Math.abs(target - y) < 0.01) W.gridDirty = true; }
        mesh.position.set(x, y - 0.25, z);
      } };
    mesh.position.set(x, y0 - 0.25, z); this.items.push(it); return it;
  },
  // damaging floor: acid / fire / electric. Toggleable (electric floors pulse)
  hazard(x, z, w, d, dps, opts = {}) {
    const W = G.world; const col = opts.color || (opts.type === 'fire' ? 0xff6020 : opts.type === 'electric' ? 0x60c0ff : 0x60ff40);
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); pl.rotation.x = -Math.PI / 2; pl.position.set(x, (opts.y || 0) + 0.06, z); W.root.add(pl);
    const light = new THREE.PointLight(col, 4, Math.max(w, d)); light.position.set(x, (opts.y || 0) + 1.5, z); W.root.add(light);
    let tick = 0;
    const it = { done: false, on: true, mesh: pl, update(dt, P) {
      if (opts.pulse) { const ph = (G.time % opts.pulse) / opts.pulse; this.on = ph < 0.5; m.opacity = this.on ? 0.6 + Math.sin(G.time * 30) * 0.2 : (ph > 0.85 ? 0.3 : 0.08); light.intensity = this.on ? 6 : 0.5; }
      else m.opacity = 0.45 + Math.sin(G.time * 4 + x) * 0.1;
      if (this.on && Math.random() < 0.25) FX.add.emit(x + rand(-w, w) / 2, (opts.y || 0) + 0.2, z + rand(-d, d) / 2, 0, rand(1, 3), 0, 0.5, 0.4, 0.1, ((col >> 16) & 255) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255, 1);
      tick -= dt;
      if (this.on && tick <= 0 && P.grounded && Math.abs(P.pos.x - x) < w / 2 && Math.abs(P.pos.z - z) < d / 2 && Math.abs(P.pos.y - (opts.y || 0)) < 0.6) { tick = 0.4; P.damage(dps * 0.4, P.center(), null, null, true); }
    } };
    this.items.push(it); return it;
  },
  // low gravity volume (hull breach / anti-grav bay)
  lowGrav(x0, z0, x1, z1, scale = 0.35) {
    const it = { done: false, inside: false, update(dt, P) { const inn = P.pos.x > x0 && P.pos.x < x1 && P.pos.z > z0 && P.pos.z < z1; if (inn !== this.inside) { this.inside = inn; G.gravScale = inn ? scale : 1; if (inn) UI.toast('LOW GRAVITY', '#c0a0ff', 1.5); } } };
    this.items.push(it); return it;
  },
  // building that collapses into the street (shrinking arena): telegraph shake, sink + dust, leaves a rubble block
  collapse(x, z, w, d, h, opts = {}) {
    const W = G.world; const m = opts.mat || new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.8 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, h / 2, z); mesh.castShadow = mesh.receiveShadow = true; W.root.add(mesh);
    const c = W.addCollider(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2); c.noDecor = true;
    return { mesh, *fall(dir = V3(0, 0, 1)) {
      SFX.play('distantBoom', mesh.position, 1); FX.teleCircle && FX.teleCircle(V3(x + dir.x * h * 0.5, 0, z + dir.z * h * 0.5), Math.max(w, d) * 0.6, 2.0, 0xff4020);
      let t = 0; while (t < 2) { t += G.dt; mesh.position.x = x + Math.sin(t * 40) * 0.15; if (Math.random() < 0.3) FX.smoke.emit(x + rand(-w, w) / 2, rand(0, h), z + rand(-d, d) / 2, 0, -1, 0, 3, 1.5, 4, 0.5, 0.48, 0.44, 0.6); yield null; }
      SFX.play('bigExplosion', mesh.position, 0.8); G.shake = Math.max(G.shake, 0.8);
      const ax = V3(dir.z, 0, -dir.x); t = 0; while (t < 1.4) { t += G.dt; const k = Math.min(1, t / 1.4); mesh.position.set(x + dir.x * h * 0.5 * k, h / 2 * (1 - k * 0.6), z + dir.z * h * 0.5 * k); mesh.setRotationFromAxisAngle(ax, k * k * Math.PI / 2); for (let i = 0; i < 4; i++) FX.smoke.emit(mesh.position.x + rand(-6, 6), rand(0, 4), mesh.position.z + rand(-6, 6), rand(-3, 3), 2, rand(-3, 3), 4, 2.5, 6, 0.55, 0.5, 0.46, 0.7); yield null; }
      // damage anything under it, swap collider for the fallen footprint
      const fx = x + dir.x * h * 0.5, fz = z + dir.z * h * 0.5, fw = dir.x ? h : w, fd = dir.z ? h : d;
      for (const a of G.actors) if (!a.dead && Math.abs(a.pos.x - fx) < fw / 2 && Math.abs(a.pos.z - fz) < fd / 2) a.damage(9999, a.center(), null, null, 'explode');
      const P = G.player; if (P && Math.abs(P.pos.x - fx) < fw / 2 && Math.abs(P.pos.z - fz) < fd / 2) { P.damage(60, P.center(), null, null, true); P.pos.x += (P.pos.x > fx ? 1 : -1) * (fw / 2 + 1) * (dir.x ? 0 : 1); P.pos.z += (P.pos.z > fz ? 1 : -1) * (fd / 2 + 1) * (dir.z ? 0 : 1); }
      const i = W.colliders.indexOf(c); if (i >= 0) W.colliders.splice(i, 1); W.addCollider(fx - fw / 2, 0, fz - fd / 2, fx + fw / 2, Math.min(w, d) * 0.9, fz + fd / 2);
      crater(W, fx, fz, Math.max(fw, fd) * 0.4, W.root); W.fires.push({ p: V3(fx, 2, fz), s: 3, t: 0 });
    } };
  },
  // rotating alarm beacons; on(true/false)
  alarm(points) {
    const W = G.world; const lights = points.map(p => { const g = new THREE.Group(); const l = new THREE.SpotLight(0xff2010, 0, 30, 0.5, 0.5); l.position.set(0, 0, 0); const tgt = new THREE.Object3D(); tgt.position.set(1, -0.4, 0); g.add(tgt); l.target = tgt; g.add(l); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x601010 })); g.add(bulb); g.position.copy(p); W.root.add(g); return { g, l, bulb }; });
    const it = { done: false, active: false, on(v = true) { this.active = v; lights.forEach(o => { o.l.intensity = v ? 40 : 0; o.bulb.material.color.setHex(v ? 0xff3020 : 0x601010); }); if (v) SFX.play('alarm'); },
      update(dt) { if (!this.active) return; lights.forEach(o => o.g.rotation.y += dt * 5); } };
    this.items.push(it); return it;
  },
  // simple sign / landmark label floating text sprite
  sign(text, pos, color = '#ffd040', size = 1) {
    // painted lettering only: no black backing slab hanging in the air (those blocked the view in rooms and cutscenes)
    const t = canvasTex(512, 128, (x, w, h) => { x.clearRect(0, 0, w, h); let px = 60; x.font = `900 ${px}px sans-serif`; while (x.measureText(text).width > w - 24 && px > 20) { px -= 2; x.font = `900 ${px}px sans-serif`; }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = 'rgba(8,8,14,0.9)'; x.strokeText(text, w / 2, h / 2 + 2); x.fillStyle = color; x.fillText(text, w / 2, h / 2 + 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4 * size, 1 * size), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true, alphaTest: 0.25, depthWrite: false })); m.position.copy(pos); G.world.root.add(m); return m;
  },
  dress: Dress,
  pickups(list) { for (const [k, x, y, z, data] of list) Pickups.spawn(k, V3(x, y, z), { life: 1e9, vel: V3(), data }); },
  // open water north of shoreZ: piers/boats are safe; falling in = splash, damage, back to the last dry spot
  water(shoreZ, safe = []) {
    let last = null;
    const it = { done: false, update(dt, P) {
      const wet = P.pos.z < shoreZ && P.pos.y < 0.3 && !safe.some(r => P.pos.x > r[0] && P.pos.x < r[2] && P.pos.z > r[1] && P.pos.z < r[3]);
      if (!wet) { if (P.grounded) last = P.pos.clone(); return; }
      FX.puff(P.pos.clone(), 16, [0.7, 0.85, 1], 2); SFX.play('slide'); P.damage(15, P.center(), null, null, true);
      if (last) P.pos.copy(last); else P.pos.z = shoreZ + 2; P.vel.set(0, 0, 0); UI.toast('SPLASH! Stay on the piers', '#80c0ff', 1.5);
    } };
    this.items.push(it); return it;
  },
  // capture zone generator: stand inside to fill; progress decays outside. yield* Level.capture(...)
  *capture(pos, r, secs, label = 'CAPTURING') {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.3, r, 48), new THREE.MeshBasicMaterial({ color: 0x60c0ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.copy(pos).setY(pos.y + 0.1); G.world.root.add(ring);
    const mk = UI.marker(() => pos.clone().setY(pos.y + 3), label, '#60c0ff'); let k = 0;
    while (k < 1) { const P = G.player; const inn = P && Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) < r && Math.abs(P.pos.y - pos.y) < 3; k = Math.max(0, Math.min(1, k + (inn ? 1 / secs : -0.5 / secs) * G.dt)); ring.material.color.setHex(inn ? 0x60ff90 : 0x60c0ff); UI.objectiveSub(`${label}: <b>${Math.floor(k * 100)}%</b>`); yield null; }
    G.world.root.remove(ring); mk.remove(); SFX.play('objective');
  },
};
