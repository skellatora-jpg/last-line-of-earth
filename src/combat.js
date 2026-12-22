// Combat core: team hostility, instanced projectile pool (shared by enemies, allies, player & bullet-hell bosses),
// hitscan, radius damage, pickups.
import { THREE, G, rand, V3, clamp, pick } from './core.js';
import { FX, fxTex } from './fx.js';
import { SFX } from './audio.js';
import { UI_URLS } from './spriteAssets.js';

// ---------- Teams ----------
export const isFriendly = t => t === 'player' || t === 'ally';
export function hostile(a, b) {
  if (a === b) return false;
  if (a === 'env' || b === 'env') return true;
  if (isFriendly(a) && isFriendly(b)) return false;
  if (a === 'civ' || b === 'civ') { const o = a === 'civ' ? b : a; return o === 'ff' || (o === 'rr' && G.rrKillsCivs); }
  if ((a === 'rr' && isFriendly(b)) || (b === 'rr' && isFriendly(a))) return !!G.rrHostile;
  return true; // rr vs ff, ff vs friendly
}

// ---------- Projectiles ----------
const MAXPROJ = 1600;
const projVS = `
  varying vec3 vC; varying vec3 vN; varying vec3 vV;
  void main(){
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #else
      vC = vec3(1.0);
    #endif
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.0);
    vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const projFS = `varying vec3 vC; varying vec3 vN; varying vec3 vV;
  void main(){ float f=abs(dot(vN,vV)); vec3 c = f>0.82 ? vec3(1.0) : (f>0.55 ? mix(vC*1.5, vec3(1.0), 0.45) : (f>0.28 ? vC*1.25 : vC*0.55)); gl_FragColor=vec4(c*1.6,1.0); } // banded pixel-anime ki: white core, coloured rim`;

export class Projectile {
  constructor() { this.p = V3(); this.v = V3(); this.alive = false; }
}
export const Proj = {
  init() {
    const geo = new THREE.SphereGeometry(1, 10, 8);
    const mat = new THREE.ShaderMaterial({ vertexShader: projVS, fragmentShader: projFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAXPROJ); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.renderOrder = 11; this.mesh.count = 0; // nothing drawn until the first update (unset instances sit at the origin, which the title camera stares at)
    G.scene.add(this.mesh);
    // drawn projectile art on top of the glow: a pool of camera-facing sprites, rotated to the flight direction on screen
    this.spr = []; this.sprN = 0;
    for (let i = 0; i < 160; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.1, depthWrite: false, fog: true, toneMapped: false })); s.visible = false; s.renderOrder = 12; G.scene.add(s); this.spr.push(s); }
    this.list = []; for (let i = 0; i < MAXPROJ; i++) this.list.push(new Projectile());
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = V3(); this.c = new THREE.Color(); this.up = V3(0, 0, 1);
    this.count = 0;
  },
  clear() { this.list.forEach(p => p.alive = false); if (this.mesh) this.mesh.count = this.count = 0; if (this.spr) this.spr.forEach(s => s.visible = false); },
  // opts: pos, vel, team, dmg, radius(collision), size(visual), color, life, homing, accel, explode, gravity, owner, pierce, stretch, onHit, kind
  spawn(o) {
    let pr = null; for (let i = 0; i < MAXPROJ; i++) { const k = (this._cur = ((this._cur || 0) + 1) % MAXPROJ); if (!this.list[k].alive) { pr = this.list[k]; break; } }
    if (!pr) return null;
    pr.alive = true; pr.p.copy(o.pos); pr.v.copy(o.vel); pr.team = o.team; pr.dmg = o.dmg ?? 10; pr.r = o.radius ?? 0.3; pr.size = o.size ?? pr.r;
    pr.color = new THREE.Color(o.color ?? 0xff66ff); pr.life = o.life ?? 5; pr.homing = o.homing || 0; pr.accel = o.accel || 0; pr.explode = o.explode || 0;
    pr.gravity = o.gravity || 0; pr.owner = o.owner || null; pr.pierce = o.pierce || 0; pr.stretch = o.stretch ?? 1.6; pr.onHit = o.onHit || null; pr.kind = o.kind || 'ki';
    pr.maxSpeed = o.maxSpeed || 200; pr.hitList = null; pr.age = 0; pr.homingDelay = o.homingDelay || 0; pr.homingTime = o.homingTime ?? 99; pr.trail = o.trail ?? true;
    pr.target = o.target || null; pr.isRocket = !!o.isRocket; pr.curve = o.curve || 0; pr.noWorld = !!o.noWorld;
    return pr;
  },
  update(dt) {
    const W = G.world; let n = 0; const P = G.player;
    let sn = 0; const cam = G.camera; const _a = this._a || (this._a = V3()), _b = this._b || (this._b = V3());
    for (const pr of this.list) {
      if (!pr.alive) continue;
      pr.age += dt; pr.life -= dt; if (pr.life <= 0) { pr.alive = false; continue; }
      // homing toward target (player by default for hostile projectiles)
      if (pr.homing > 0 && pr.age > pr.homingDelay && pr.age < pr.homingDelay + pr.homingTime) {
        let tp = null;
        if (pr.target && !pr.target.dead) tp = pr.target.center ? pr.target.center() : pr.target.pos;
        else if (P && hostile(pr.team, 'player') && !P.dead) tp = P.center();
        if (tp) { const want = tp.clone().sub(pr.p).normalize().multiplyScalar(pr.v.length()); pr.v.lerp(want, clamp(pr.homing * dt, 0, 1)); }
      }
      if (pr.curve) { const s = Math.sin(pr.curve * dt), c = Math.cos(pr.curve * dt); const x = pr.v.x * c - pr.v.z * s; pr.v.z = pr.v.x * s + pr.v.z * c; pr.v.x = x; }
      if (pr.accel) { const sp = pr.v.length(); const ns = clamp(sp + pr.accel * dt, 1, pr.maxSpeed); pr.v.multiplyScalar(ns / sp); }
      if (pr.gravity) pr.v.y -= pr.gravity * dt;
      // fast shots move in short hops, so a bolt at 75 m/s cannot jump over a thin wall or a trooper between two frames
      const hops = Math.min(12, Math.ceil(pr.v.length() * dt / Math.max(0.45, pr.r * 1.5))) || 1; let gone = false;
      for (let k = 0; k < hops; k++) {
        const prev = _a.copy(pr.p); pr.p.addScaledVector(pr.v, dt / hops);
        if (!pr.noWorld && (pr.p.y < 0 || W.solidAt(pr.p))) { this.impact(pr, prev.clone(), null); gone = true; break; }
        if (this.collideEntities(pr)) { gone = true; break; }
      }
      if (gone) continue;
      // render
      const sp = pr.v.length(); this.q.setFromUnitVectors(this.up, pr.v.clone().divideScalar(sp || 1));
      const st = 1 + Math.min(pr.stretch, sp * 0.03) ; this.s.set(pr.size, pr.size, pr.size * st);
      const art = sn < this.spr.length && pr.size >= 0.1 ? projArt(pr) : null;
      if (art) {
        const s = this.spr[sn++]; const tex = fxTex(art); if (s.material.map !== tex) { const first = !s.material.map; s.material.map = tex; if (first) s.material.needsUpdate = true; }
        const asp = tex.userData.aspect || 1, h = pr.size * (art === 'rocket' ? 2.2 : art === 'orb' ? 3.2 : 3); s.scale.set(h * asp, h, 1); s.position.copy(pr.p); s.visible = true;
        _a.copy(pr.p).project(cam); _b.copy(pr.p).addScaledVector(pr.v, 0.05).project(cam); s.material.rotation = Math.atan2((_b.y - _a.y) / cam.aspect * 1, _b.x - _a.x) + Math.PI * 0; // art points right
        this.s.multiplyScalar(0.55);
      }
      this.m.compose(pr.p, this.q, this.s); this.mesh.setMatrixAt(n, this.m); this.mesh.setColorAt(n, pr.color); n++;
      if (pr.trail && Math.random() < 0.8) FX.add.emit(pr.p.x, pr.p.y, pr.p.z, -pr.v.x * 0.04, -pr.v.y * 0.04, -pr.v.z * 0.04, 0.22, pr.size * 1.6, 0.05, pr.color.r, pr.color.g, pr.color.b, 0.7);
    }
    for (let i = sn; i < this.sprN; i++) this.spr[i].visible = false; this.sprN = sn;
    this.mesh.count = n; this.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  },
  collideEntities(pr) {
    const P = G.player;
    if (P && !P.dead && hostile(pr.team, 'player')) {
      if (P.hitSphere(pr.p, pr.r)) { if (P.damage(pr.dmg, pr.p, pr.v, pr.owner)) { } this.impact(pr, pr.p, P); return true; }
    }
    for (const a of G.actors) {
      if (a.dead || !hostile(pr.team, a.team) || a === pr.owner) continue;
      if (a.hitSphere(pr.p, pr.r)) { if (pr.hitList && pr.hitList.includes(a)) continue; a.damage(pr.dmg, pr.p, pr.v, pr.owner, pr.kind); if (pr.pierce > 0) { pr.pierce--; (pr.hitList = pr.hitList || []).push(a); continue; } this.impact(pr, pr.p, a); return true; }
    }
    if (G.structures) for (const st of G.structures) { if (st.dead || !hostile(pr.team, st.team)) continue; const h = st.hitTest(pr.p, pr.r); if (h) { st.damage(pr.dmg, pr.p); this.impact(pr, pr.p, st); return true; } }
    if (isFriendly(pr.team) || pr.team === 'env') for (const b of G.bosses) {
      if (b.dead) continue; const h = b.hitTest(pr.p, pr.r);
      if (h) { b.damage(pr.dmg * h.mult, pr.p, h); this.impact(pr, pr.p, b); return true; }
    }
    return false;
  },
  impact(pr, at, who) {
    pr.alive = false;
    if (pr.explode > 0) { FX.explosion(at, pr.explode, { color: [pr.color.r, pr.color.g, pr.color.b].map(v => Math.min(1, v + 0.2)), noDebris: pr.explode < 3 }); Combat.radiusDamage(at, pr.explode * 1.3, pr.dmg, pr.team, pr.owner, who); }
    else { FX.sparks(at, 5, [pr.color.r, pr.color.g, pr.color.b], 5, 0.12); FX.flash(at, pr.color.getHex(), 6, 0.08, 6); FX.hitSprite(at, pr.color, Math.max(0.5, pr.size * 4)); }
    if (pr.onHit) pr.onHit(pr, at, who);
    // destructible props take damage from projectiles that hit them
    if (!who && G.world) { const c = G.world.solidAt(at) || G.world.solidAt(at.clone().addScaledVector(pr.v, 0.02)); if (c && c.dd) G.world.damageProp(c.dd, pr.dmg, at); }
  },
  // utility: clear hostile projectiles near a point (used by player shockwave)
  clearHostileNear(pos, r, team = 'player') { let k = 0; for (const pr of this.list) if (pr.alive && hostile(pr.team, team) && pr.p.distanceTo(pos) < r) { pr.alive = false; FX.sparks(pr.p, 2, [pr.color.r, pr.color.g, pr.color.b], 3); k++; } return k; },
};

// which drawn projectile fits: rockets by kind, ki bolts by colour (purple orb, blue ki, red laser, else a fireball)
function projArt(pr) {
  if (pr.kind === 'rocket' || pr.isRocket) return 'rocket';
  const c = pr.color; const mx = Math.max(c.r, c.g, c.b);
  if (c.r > 0.5 && c.b > 0.6 && c.g < 0.6) return 'orb';
  if (c.b >= mx - 0.05 && c.r < 0.6) return 'kiBlue';
  if (c.r > 0.8 && c.g < 0.35 && c.b < 0.35) return 'laser';
  return 'fireball';
}

// ---------- Hitscan & area damage ----------
const _o = V3(), _d = V3();
function raySphere(o, d, c, r) { const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z; const b = ox * d.x + oy * d.y + oz * d.z; const cc = ox * ox + oy * oy + oz * oz - r * r; const h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : -1; }

export const Combat = {
  // returns {t, point, normal, actor?, boss?, hitbox?, col?, head?}
  hitscan(origin, dir, maxT, team, ignore) {
    let best = { t: maxT, point: origin.clone().addScaledVector(dir, maxT) };
    const wh = G.world.raycast(origin, dir, maxT); if (wh) best = { t: wh.t, point: wh.point, normal: wh.normal, col: wh.col };
    for (const a of G.actors) {
      if (a.dead || a === ignore || !hostile(team, a.team)) continue;
      const head = a.headPos(); const th = raySphere(origin, dir, head, a.headR);
      if (th > 0 && th < best.t) { best = { t: th, point: origin.clone().addScaledVector(dir, th), actor: a, head: true }; continue; }
      // body: approximate with 2 spheres along the body
      const r = a.radius * 1.1; for (const hy of [0.45, 0.95]) { const c = a.pos.clone(); c.y += hy * a.height; const t = raySphere(origin, dir, c, r * 1.15); if (t > 0 && t < best.t) best = { t, point: origin.clone().addScaledVector(dir, t), actor: a }; }
    }
    if (isFriendly(team)) for (const b of G.bosses) {
      if (b.dead) continue;
      for (const h of b.hitboxes) { if (h.part && h.part.dead) continue; const c = h.world(); const t = raySphere(origin, dir, c, h.r); if (t > 0 && t < best.t) best = { t, point: origin.clone().addScaledVector(dir, t), boss: b, hitbox: h }; }
    }
    if (G.structures) for (const st of G.structures) { if (st.dead || !hostile(team, st.team)) continue; for (const [c, r] of st.spheres()) { const t = raySphere(origin, dir, c, r); if (t > 0 && t < best.t) best = { t, point: origin.clone().addScaledVector(dir, t), structure: st }; } }
    if (G.player && hostile(team, 'player') && G.player !== ignore) { const t = raySphere(origin, dir, G.player.center(), 0.6); if (t > 0 && t < best.t) best = { t, point: origin.clone().addScaledVector(dir, t), player: true }; }
    return best;
  },
  // apply a hitscan result
  applyHit(h, dmg, dir, team, src, kind = 'bullet') {
    if (h.actor) { const m = h.head ? (h.actor.headMult ?? 2) : 1; h.actor.damage(dmg * m, h.point, dir, src, kind, h.head); return h.head ? 'head' : 'body'; }
    if (h.boss) { h.boss.damage(dmg * h.hitbox.mult, h.point, h.hitbox); return h.hitbox.mult > 1 ? 'head' : 'body'; }
    if (h.structure) { h.structure.damage(dmg, h.point); return 'body'; }
    if (h.player) { G.player.damage(dmg, h.point, dir, src); return 'player'; }
    if (h.col && h.col.dd) { G.world.damageProp(h.col.dd, dmg, h.point); return 'prop'; }
    if (h.col) { FX.sparks(h.point, 4, [1, 0.85, 0.5], 6, 0.1); FX.puff(h.point, 1, [0.5, 0.5, 0.5], 0.3); }
    return null;
  },
  radiusDamage(pos, r, dmg, team, src, skip) {
    const P = G.player;
    // walls are cover: a blast on the far side of one does a quarter of its damage
    const from = pos.clone(); from.y += 0.4; const cover = p => !G.world || G.world.lineOfSight(from, p) || G.world.lineOfSight(pos, p) ? 1 : 0.25;
    if (P && !P.dead && hostile(team, 'player') && P !== skip) { const d = P.center().distanceTo(pos); if (d < r) { const k = (1 - d / r) * cover(P.center()); P.damage(dmg * (0.3 + 0.7 * (1 - d / r)) * cover(P.center()), pos, P.center().sub(pos).normalize(), src, true); P.vel.addScaledVector(P.center().sub(pos).normalize(), 10 * k); } }
    for (const a of G.actors) { if (a.dead || !hostile(team, a.team) || a === skip) continue; const d = a.center().distanceTo(pos); if (d < r + a.radius) { const k = 1 - clamp(d / r, 0, 1); a.damage(dmg * (0.35 + 0.65 * k) * cover(a.center()), pos, a.center().sub(pos).normalize(), src, 'explosive'); a.knock(a.center().sub(pos).setY(0.6).normalize().multiplyScalar(12 * k)); } }
    if (isFriendly(team) || team === 'env') for (const b of G.bosses) { if (b.dead) continue; for (const h of b.hitboxes) { if (h.part && h.part.dead) continue; const d = h.world().distanceTo(pos); if (d < r + h.r) { b.damage(dmg * 0.6 * h.mult, pos, h); break; } } }
    if (G.structures) for (const st of G.structures) { if (st.dead || !hostile(team, st.team)) continue; let d = 1e9, sr = st.r; for (const [c, rr] of st.spheres()) { const e = c.distanceTo(pos) - rr; if (e < d) { d = e; sr = rr; } } d += sr; if (d < r + sr) st.damage(dmg * (1 - clamp(d / (r + sr), 0, 0.7)), pos); }
    if (G.world) for (const dd of G.world.destructibles) { if (dd.hp <= 0) continue; const d = dd.pos.distanceTo(pos); if (d < r + dd.size * 0.5) G.world.damageProp(dd, dmg * 0.8, null); }
  },
};
G.combat = Combat;

// ---------- Pickups ----------
const PICK = {
  health: { color: 0x40ff60, size: 0.35, amount: 25 },
  bigHealth: { color: 0x40ff60, size: 0.6, amount: 60 },
  ammo: { color: 0xffcc40, size: 0.35 },
  ki: { color: 0x40b0ff, size: 0.3, amount: 25 },
  armor: { color: 0x60e0ff, size: 0.4, amount: 25 },
  senzu: { color: 0x70ff40, size: 0.3 },
  dragonball: { color: 0xff9a20, size: 0.45 },
  intel: { color: 0xffffff, size: 0.35 },
  weapon: { color: 0xffe080, size: 0.6 },
  bigArmor: { color: 0x40c060, size: 0.55 }, megaArmor: { color: 0xffffff, size: 0.6 }, cells: { color: 0x60c0ff, size: 0.4 }, bullets: { color: 0xffcc40, size: 0.32 },
  luckybag: { color: 0xffd080, size: 0.45 }, radar: { color: 0x60ff80, size: 0.45 },
};
// hand-drawn pickup art (assets/ui_user); weapons use an 8-angle strip so they turn in place
const ART = { health: 'pickup_health', bigHealth: 'pickup_bigHealth', ammo: 'pickup_ammo', ki: 'pickup_ki', armor: 'pickup_armor', senzu: 'pickup_senzu', bigArmor: 'pickup_armor2', megaArmor: 'pickup_armor3', cells: 'pickup_cell', bullets: 'pickup_bullets', luckybag: 'pickup_luckybag', radar: 'pickup_radar' };
// one texture per art key, uploaded to the GPU once: a fresh texture per drop meant an upload stall on every kill
const artCache = {};
function artTexture(key, frames, onAspect) {
  const url = UI_URLS[key]; if (!url) return null;
  let e = artCache[key];
  if (!e) {
    const t = new THREE.Texture(); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.repeat.x = 1 / frames;
    e = artCache[key] = { t, aspect: 0, wait: [] }; const img = new Image();
    img.addEventListener('load', () => { t.image = img; t.needsUpdate = true; e.aspect = img.width / frames / img.height; e.wait.forEach(f => f(e.aspect)); e.wait = []; }); img.src = url;
  }
  if (e.aspect) queueMicrotask(() => onAspect(e.aspect)); else e.wait.push(onAspect);
  if (frames < 2) return e.t; const c = e.t.clone(); c.userData = { own: true }; return c; // spinning weapon strips scroll their own offset; the clone shares the uploaded image
}
// 16x16 pixel-art pickup icons (k = outline). Drawn once to canvases, shown as camera-facing sprites.
const ICON_PAL = { k: '#120c1a', w: '#f4f0e8', g: '#b8b4b0', r: '#e03030', R: '#8a1420', G: '#3ad060', D: '#1c7a3a', y: '#ffd040', Y: '#b07818', o: '#ff9a20', O: '#c05a10', b: '#40b0ff', B: '#1860c0', c: '#a0f0ff', n: '#8a6a2a', N: '#5a4018', s: '#d04020', p: '#d8d0c0', P: '#9a9080' };
const ICONS = {
  health: ['................', '....kkkkkkkk....', '...kwwwwwwwwk...', '..kwwwwrrwwwwk..', '..kwwwwrrwwwwk..', '..kwwrrrrrrwwk..', '..kwwrrrrrrwwk..', '..kwwwwrrwwwwk..', '..kwwwwrrwwwwk..', '..kggggggggggk..', '...kggggggggk...', '....kkkkkkkk....', '................', '................', '................', '................'],
  armor: ['................', '..kkkkkkkkkkkk..', '..kccbbbbbbbbk..', '..kcbbbbbbbbBk..', '..kcbbbwwbbbBk..', '..kcbbwwwwbbBk..', '..kcbbbwwbbbBk..', '..kbbbbbbbbbBk..', '...kbbbbbbbBk...', '...kbbbbbbBBk...', '....kbbbbBBk....', '.....kbbBBk.....', '......kBBk......', '.......kk.......', '................', '................'],
  ammo: ['................', '................', '...kk.kk.kk.....', '..kyYkyYkyYk....', '..kyYkyYkyYk....', '.kkkkkkkkkkkkk..', '.knnnnnnnnnnNk..', '.knyyynnnnnnNk..', '.knnnnnnnnnnNk..', '.knnnkkkknnnNk..', '.knnnkyykNnnNk..', '.knnnkkkkNnnNk..', '.kNNNNNNNNNNNk..', '.kkkkkkkkkkkkk..', '................', '................'],
  ki: ['................', '.....kkkkkk.....', '...kkbbbbbbkk...', '..kbbcccbbbbbk..', '..kbccwwcbbbBk..', '.kbbcwwwcbbbBBk.', '.kbbccwcbbbbBBk.', '.kbbbccbbbbbBBk.', '.kbbbbbbbbbBBBk.', '.kbbbbbbbbBBBBk.', '..kbbbbbbBBBBk..', '..kBbbbBBBBBBk..', '...kkBBBBBBkk...', '.....kkkkkk.....', '................', '................'],
  senzu: ['................', '................', '......kkkkk.....', '....kkGGGGGk....', '...kGGwGGGGDk...', '..kGGwGGGGGDk...', '..kGGGGGGGDDk...', '..kGGGGGGDDk....', '..kGGGGGDDk.....', '..kGGGGDDk......', '...kGDDDk.......', '....kkkk........', '................', '................', '................', '................'],
  dragonball: ['................', '.....kkkkkk.....', '...kkooooookk...', '..kooyyoooooOk..', '..koyyooooooOk..', '.kooyoooroooOOk.', '.koooooorooooOk.', '.koooorrrrroOOk.', '.koooooorooOOOk.', '.kooooorororOOk.', '..koooooooOOOk..', '..kOooooOOOOOk..', '...kkOOOOOOkk...', '.....kkkkkk.....', '................', '................'],
  intel: ['................', '................', '..kkkkkk........', '.kppppppkkkkkk..', '.kpPPPPPppppPk..', '.kppppppppppPk..', '.kpkkkkkkkkpPk..', '.kppppppppppPk..', '.kpkkkkkkpppPk..', '.kppppppppppPk..', '.kpkkkkkkkkpPk..', '.kppppppppsspk..', '.kPPPPPPPPssPk..', '.kkkkkkkkkkkkk..', '................', '................'],
};
ICONS.bigHealth = ICONS.health;
const iconTexCache = {};
function iconTex(type) {
  if (iconTexCache[type]) return iconTexCache[type];
  const rows = ICONS[type] || ICONS.ki, c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  rows.forEach((row, j) => { for (let i = 0; i < 16; i++) { const ch = row[i]; if (ch === '.' || !ICON_PAL[ch]) continue; x.fillStyle = ICON_PAL[ch]; x.fillRect(i, j, 1, 1); } });
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return (iconTexCache[type] = t);
}
let pickGeo = null;
export const Pickups = {
  list: [],
  spawn(type, pos, opts = {}) {
    const d = PICK[type]; const sz = d.size * 2.6; let mesh;
    const artKey = type === 'weapon' ? 'wpick_' + opts.data : ART[type];
    const art = artKey && artTexture(artKey, type === 'weapon' ? 8 : 1, a => mesh.scale.set(sz * Math.max(1, a), sz * Math.min(1, 1 / a) * (type === 'weapon' ? 1 : 1), 1));
    mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: art || iconTex(type), alphaTest: 0.5, fog: true, toneMapped: false }));
    mesh.scale.setScalar(sz); mesh.position.copy(pos); mesh.position.y = Math.max(pos.y, 0.6);
    G.scene.add(mesh);
    const p = { type, mesh, col: new THREE.Color(d.color), pos: mesh.position, vel: opts.vel ? opts.vel.clone() : V3(rand(-2, 2), rand(3, 6), rand(-2, 2)), life: opts.life ?? 25, data: opts.data, t: 0, magnet: type !== 'dragonball' && type !== 'intel' };
    this.list.push(p); return p;
  },
  update(dt) {
    const P = G.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt; p.life -= dt;
      if (G.pickupFloat) p.vel.multiplyScalar(Math.exp(-2.5 * dt)); else p.vel.y -= 14 * dt; p.pos.addScaledVector(p.vel, dt);
      const floor = (G.world ? G.world.groundHeightAt(p.pos.x, p.pos.z, p.pos.y) : 0) + 0.5;
      if (p.pos.y < floor) { p.pos.y = floor; p.vel.set(0, 0, 0);
        if (!p.landed && G.world && !G.pickupFloat) { p.landed = true; const f = V3(p.pos.x, p.pos.y - 0.45, p.pos.z); if (!G.world.roomAt(f.x, f.z, 0.3, 0.8, f.y)) { G.world.collide(f, V3(), 0.5, 0.8); p.pos.x = f.x; p.pos.z = f.z; } } } // landed in a wall or a lamp post: slide out of it
      const bob = Math.sin(p.t * 3) * 0.1; p.mesh.position.y += bob * dt * 3;
      if (p.type === 'weapon') p.mesh.material.map.offset.x = (Math.floor(p.t * 5) % 8) / 8;
      if (Math.random() < 0.15) FX.add.emit(p.pos.x, p.pos.y, p.pos.z, 0, 1, 0, 0.5, 0.2, 0, p.col.r, p.col.g, p.col.b, 0.6);
      if (P && !P.dead) {
        const d = P.center().distanceTo(p.pos);
        if (p.magnet && d < (P.magnetR || 5) && P.wants(p.type)) { const k = P.center().sub(p.pos).normalize().multiplyScalar(18 * dt); p.pos.add(k); }
        if (d < (P.pickR || 1.4) && P.wants(p.type)) { P.collect(p); this.remove(i); continue; }
      }
      if (p.life <= 0) this.remove(i);
      else if (p.life < 3) p.mesh.visible = Math.floor(p.life * 8) % 2 === 0;
    }
  },
  remove(i) { const p = this.list[i]; this.free(p); this.list.splice(i, 1); },
  free(p) { G.scene.remove(p.mesh); const m = p.mesh.material; if (m.map && m.map.userData.own) m.map.dispose(); m.dispose(); },
  clear() { this.list.forEach(p => this.free(p)); this.list = []; },
};
