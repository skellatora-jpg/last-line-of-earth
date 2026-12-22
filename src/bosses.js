// Modular boss system. A boss = model + movement mode + phases of weighted attack components (bullethell.js).
// Also: Structure — generic damageable/defendable objective object (pylons, shuttles, shield generators...).
import { THREE, G, rand, randi, pick, clamp, damp, V3, Tasks, angleWrap, trash } from './core.js';
import { FX, glowMat } from './fx.js';
import { SFX, creature, Music, shout } from './audio.js';
import { Patterns, pickAttack } from './bullethell.js';
import { SpriteBody, FRAMES, getAtlas } from './sprites.js';
import { makeDropship } from './world.js';
import { UI } from './ui.js';
import { Progress } from './progress.js';

// ---------- Models ----------
const MODELS = {
  sprite(def) { // large pre-rendered sprite boss (Kragg, Nyx, Zorvath)
    const body = new SpriteBody(def.sprite, 0, def.scale || 1.4); const h = body.h * 0.85;
    const grp = body.group;
    const hb = [{ name: 'body', off: V3(0, h * 0.45, 0), r: 0.55 * body.scale + 0.25, mult: 1 }, { name: 'head', off: V3(0, h * 0.82, 0), r: 0.25 * body.scale + 0.12, mult: 1.6 }];
    return { group: grp, hitboxes: hb, sprite: body, height: h, muzzleOff: V3(0, h * 0.6, 0) };
  },
  // flying warship drawn as an 8-direction billboard: one big hull sphere plus a bridge weak spot
  shipSprite(def) {
    const body = new SpriteBody(def.sprite, 0, def.scale || 14); const h = body.h * 0.85; body.shadow.visible = false;
    const hb = [{ name: 'hull', off: V3(0, h * 0.42, 0), r: body.w * 0.3, mult: 1 }, { name: 'bridge', off: V3(0, h * 0.62, 0), r: body.w * 0.1, mult: 1.6 }];
    return { group: body.group, hitboxes: hb, sprite: body, height: h, muzzleOff: V3(0, h * 0.45, 0) };
  },
  carrier() {
    const g = new THREE.Group(); const ship = makeDropship('ff'); ship.scale.setScalar(2.4); g.add(ship);
    const turretMat = new THREE.MeshStandardMaterial({ color: 0x4a3a60, metalness: 0.7, roughness: 0.3 });
    const hb = []; const turrets = [];
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4; const t = new THREE.Group(); t.position.set(Math.cos(a) * 15, -3, Math.sin(a) * 15);
      t.add(turretPod(1.15, 0x4a3a60)); t.position.y = -3.6;
      g.add(t); turrets.push(t); hb.push({ name: 'turret' + i, obj: t, r: 2.6, mult: 1, part: { hp: 650, max: 650, label: 'TURRET' } });
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), glowMat(0xff50ff)); core.position.y = -4; g.add(core);
    hb.push({ name: 'core', obj: core, r: 3.2, mult: 1.5, locked: true });
    return { group: g, hitboxes: hb, turrets, core, height: 0, muzzleOff: V3(0, -4, 0) };
  },
  mech(def) { // Red Ribbon battle mech (Hunter Mk.IX / Voss's Battle Jacket)
    const s = def.mechScale || 1; const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: def.color || 0xa02018, metalness: 0.5, roughness: 0.45 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x55555e, metalness: 0.7, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x25252a, metalness: 0.6, roughness: 0.5 });
    const B = (w, h, d, m, p, parent = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(...p); b.castShadow = true; parent.add(b); return b; };
    const hip = new THREE.Group(); hip.position.y = 3.2 * s; g.add(hip);
    const torso = new THREE.Group(); hip.add(torso);
    B(3.2 * s, 2.2 * s, 2.4 * s, red, [0, 1.4 * s, 0], torso); B(2.4 * s, 0.8 * s, 2 * s, grey, [0, 0.1 * s, 0], torso);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.75 * s, 16, 12), new THREE.MeshStandardMaterial({ color: 0x60c0ff, emissive: 0x1a4060, metalness: 0.2, roughness: 0.05 })); cockpit.position.set(0, 1.6 * s, 1.15 * s); cockpit.scale.set(1.2, 0.8, 0.6); torso.add(cockpit);
    const visor = B(2 * s, 0.2 * s, 0.1 * s, new THREE.MeshBasicMaterial({ color: 0xff2020 }), [0, 2.35 * s, 1.21 * s], torso);
    const legs = [];
    for (const x of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(x * 1.1 * s, 0, 0); hip.add(leg);
      B(0.9 * s, 1.8 * s, 1 * s, grey, [0, -0.9 * s, 0], leg); const shin = new THREE.Group(); shin.position.y = -1.8 * s; leg.add(shin);
      B(1.1 * s, 1.6 * s, 1.2 * s, red, [0, -0.7 * s, 0.1 * s], shin); B(1.4 * s, 0.35 * s, 2 * s, dark, [0, -1.45 * s, 0.3 * s], shin); legs.push({ leg, shin });
      const arm = new THREE.Group(); arm.position.set(x * 2.1 * s, 1.8 * s, 0); torso.add(arm);
      B(0.9 * s, 0.9 * s, 0.9 * s, grey, [0, 0, 0], arm);
      if (x > 0) { const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.4 * s, 2.6 * s, 10), dark); gun.rotation.x = Math.PI / 2; gun.position.set(0, -0.5 * s, 1.1 * s); arm.add(gun); }
      else { B(1 * s, 1 * s, 1.6 * s, red, [0, -0.4 * s, 0.6 * s], arm); for (let i = 0; i < 4; i++) B(0.2 * s, 0.2 * s, 0.1 * s, dark, [((i % 2) - 0.5) * 0.4 * s, -0.25 * s - Math.floor(i / 2) * 0.35 * s, 1.42 * s], arm); }
    }
    const logo = B(0.8 * s, 0.5 * s, 0.05 * s, new THREE.MeshBasicMaterial({ color: 0xffd020 }), [-0.9 * s, 0.9 * s, 1.22 * s], torso);
    const hb = [{ name: 'body', obj: torso, off: V3(0, 1.4 * s, 0), r: 2.0 * s, mult: 1 }, { name: 'cockpit', obj: cockpit, r: 0.9 * s, mult: 2.2 }, { name: 'legs', obj: hip, off: V3(0, -1.5 * s, 0), r: 1.4 * s, mult: 0.6 }];
    return { group: g, hitboxes: hb, legs, torso, hip, height: 5 * s, muzzleOff: V3(0, 4.6 * s, 0), mech: true };
  },
  gunship() {
    const g = new THREE.Group(); const hull = new THREE.MeshStandardMaterial({ color: 0xd8d0e8, metalness: 0.6, roughness: 0.35 }); const acc = new THREE.MeshStandardMaterial({ color: 0x6a2a90, metalness: 0.5, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), hull); body.scale.set(3.2, 0.7, 1.4); g.add(body);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(50, 3, 4), acc); ridge.position.y = 5; g.add(ridge);
    const bridge = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9050c0, emissive: 0x401870, roughness: 0.1 })); bridge.position.y = 6; g.add(bridge);
    const hb = []; const cannons = [];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group(); c.position.set(-21 + i * 14, -5.5, 9); c.add(turretPod(1.45, 0x6a2a90));
      g.add(c); cannons.push(c); hb.push({ name: 'cannon' + i, obj: c, r: 3.2, mult: 1, part: { hp: 900, max: 900, label: 'CANNON' } });
    }
    for (let i = 0; i < 6; i++) { const e = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xc070ff })); e.position.set(-30, rand(-2, 2), rand(-6, 6)); g.add(e); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { group: g, hitboxes: hb, cannons, height: 0, muzzleOff: V3(0, -5, 9) };
  },
  reactor() {
    const g = new THREE.Group(); const core = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 20), glowMat(0xc060ff)); core.position.y = 9; g.add(core);
    const rings = []; for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(6 + i * 1.5, 0.35, 8, 48), new THREE.MeshStandardMaterial({ color: 0x5a4a70, metalness: 0.8, roughness: 0.3, emissive: 0x200a40 })); r.position.y = 9; g.add(r); rings.push(r); }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 4, 16), new THREE.MeshStandardMaterial({ color: 0x3a3048, metalness: 0.7, roughness: 0.4 })); base.position.y = 2; g.add(base);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(7.5, 32, 20), new THREE.MeshBasicMaterial({ color: 0x8040ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })); shield.position.y = 9; g.add(shield);
    const hb = [{ name: 'core', obj: core, r: 4.2, mult: 1.3, locked: true }];
    return { group: g, hitboxes: hb, core, rings, shield, height: 9, muzzleOff: V3(0, 9, 0) };
  },
  oozaru(def) {
    if (getAtlas('oozaru') && getAtlas('oozaru').type === 'oozaru') { const m = MODELS.sprite(Object.assign({}, def, { sprite: 'oozaru', scale: def.scale || 5.5 })); m.muzzleOff = V3(0, m.height * 0.86, 0); m.hitboxes = [{ name: 'body', off: V3(0, m.height * 0.45, 0), r: m.height * 0.22, mult: 1 }, { name: 'head', off: V3(0, m.height * 0.85, 0), r: m.height * 0.1, mult: 1.5 }]; return m; }
    // fallback primitive ape
    const g = new THREE.Group(); const fur = new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 1 }); const skin = new THREE.MeshStandardMaterial({ color: 0xd8a070, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14), fur); body.scale.set(1.2, 1.4, 1); body.position.y = 14; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(3.5, 16, 12), fur); head.position.y = 24; g.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(2, 12, 10), skin); muzzle.position.set(0, 23, 2.6); muzzle.scale.set(1.2, 0.8, 0.8); g.add(muzzle);
    for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2020 })); e.position.set(x * 1.3, 25, 3); g.add(e); const arm = new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 10, 4, 8), fur); arm.position.set(x * 8, 12, 0); arm.rotation.z = x * 0.3; g.add(arm); const leg = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 6, 4, 8), fur); leg.position.set(x * 3.5, 4, 0); g.add(leg); }
    return { group: g, hitboxes: [{ name: 'body', obj: body, r: 7, mult: 1 }, { name: 'head', obj: head, r: 3.5, mult: 1.5 }], height: 26, muzzleOff: V3(0, 23, 3) };
  },
};

// A gun pod that reads as a target from the ground: armoured housing, swivel dome, twin barrels, a red
// targeting band and a pulsing beacon. Hidden when the part is destroyed (the hull keeps a scorched socket).
function turretPod(s = 1, accent = 0x4a3a60) {
  const t = new THREE.Group(); const metal = new THREE.MeshStandardMaterial({ color: 0x3a3a44, metalness: 0.8, roughness: 0.35 }); const acc = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.6, roughness: 0.4 });
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(1.9 * s, 2.3 * s, 1.0 * s, 16), metal); mount.position.y = 0.5 * s; t.add(mount);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7 * s, 18, 12), acc); t.add(dome);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.72 * s, 0.16 * s, 6, 28), new THREE.MeshBasicMaterial({ color: 0xff3030, toneMapped: false })); band.rotation.x = Math.PI / 2; t.add(band);
  for (const x of [-0.55, 0.55]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.36 * s, 3.4 * s, 10), metal); b.rotation.x = Math.PI / 2; b.position.set(x * s, -0.1 * s, 2.2 * s); t.add(b);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * s, 0.4 * s, 0.4 * s, 10), new THREE.MeshBasicMaterial({ color: 0xff60ff, toneMapped: false })); tip.rotation.x = Math.PI / 2; tip.position.set(x * s, -0.1 * s, 3.9 * s); t.add(tip); }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.45 * s, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false })); eye.position.set(0, 0.7 * s, 1.45 * s); t.add(eye);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.6 * s, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })); t.add(beacon);
  t.userData.beacon = beacon; return t;
}

// ---------- Boss ----------
export class Boss {
  constructor(def, pos, opts = {}) {
    this.def = def; this.name = def.name; this.sub = def.sub || ''; this.team = def.team || 'ff'; this.vox = def.vox || 'brute';
    this.maxHp = Math.round((def.hp || 2000) * (G.difficultyBossHp || 1)); this.hp = this.maxHp; this.invulnerable = !!def.invulnerable;
    this.pos = pos.clone(); this.vel = V3(); this.facing = 0; this.dead = false; this.phase = -1; this.attacking = false; this.lastAttack = null;
    const M = MODELS[def.model](def); Object.assign(this, { model: M, group: M.group, sprite: M.sprite || null });
    this.hitboxes = M.hitboxes.map(h => ({ ...h, world: () => { const p = h.obj ? h.obj.getWorldPosition(V3()) : this.pos.clone(); if (h.off) { if (h.obj) p.add(h.off.clone().applyQuaternion(h.obj.getWorldQuaternion(new THREE.Quaternion()))); else p.add(h.off); } return p; } }));
    G.scene.add(this.group); this.group.position.copy(this.pos);
    this.arena = opts.arena || pos.clone(); this.anim = 'idle'; this.animT = 0; this.flashT = 0; this.allyTargetable = def.allyTargetable ?? true;
    this.chargeWidth = def.chargeWidth || 4; this.hover = def.move === 'hover' || def.move === 'air'; this.altitude = def.altitude || 0;
    if (def.move === 'air' && this.sprite) this.sprite.shadow.visible = false;
    // destructible gun parts get an on-screen target marker with their remaining health
    this.partMarks = this.hitboxes.filter(h => h.part).map(h => { const mk = UI.marker(() => h.world(), h.part.label, '#ff4a3a'); return { h, mk, shown: -1 }; });
    G.bosses.push(this); this.onDefeat = opts.onDefeat || null; this.onPhase = opts.onPhase || null;
    if (!opts.dormant) this.start();
  }
  center() { return this.pos.clone().add(V3(0, (this.model.height || 2) * 0.5, 0)); }
  muzzle() { const m = this.pos.clone().add(this.model.muzzleOff || V3(0, 2, 0)); if (this.def.model === 'mech') { m.add(V3(Math.sin(this.facing) * 2, 0, Math.cos(this.facing) * 2)); } return m; }
  setAnim(a) { this.anim = a; this.animT = 0; }
  start() {
    this.started = true; this.enterPhase(0);
    const self = this;
    this.loop = Tasks.run((function* () {
      yield self.def.introDelay ?? 1.0;
      while (!self.dead) {
        const ph = self.def.phases[self.phase]; if (!ph.attacks || !ph.attacks.length) { yield 0.5; continue; }
        const atk = pickAttack(ph.attacks, self.lastAttack); self.lastAttack = atk; self.attacking = true;
        const gen = Patterns[atk.p]; if (gen) yield gen(self, Object.assign({}, ph.base || {}, atk.o || {}));
        self.attacking = false; self.setAnim(self.hover ? 'hover' : 'idle');
        yield (ph.pause ?? 1.0) / (G.difficultyBH || 1);
      }
    })(), this);
  }
  enterPhase(i) {
    if (i === this.phase) return; this.phase = i; const ph = this.def.phases[i];
    if (i > 0) { FX.sphereBlast(this.center(), 8, 0xffffff, 0.6); SFX.play('bigExplosion', this.pos, 0.6); SFX.play('aura', this.pos, 1); creature(this.pos, this.vox, 1.2, 'roar'); shout(this.def.sprite || 'boss', 'laugh', this.pos, 1.3); UI.toast(ph.title || `PHASE ${i + 1}`, '#ff60ff', 1.5); G.shake = 0.6; Progress && G.stats && (G.stats.bossPhases++); }
    if (ph.enter) ph.enter(this);
    if (this.onPhase) this.onPhase(this, i);
  }
  hitTest(p, r) {
    if (this.dead) return null;
    for (const h of this.hitboxes) { if (h.part && h.part.dead) continue; if (h.world().distanceTo(p) < h.r + r) return h; }
    return null;
  }
  damage(dmg, point, hb) {
    if (this.dead) return;
    if (hb && hb.part) { // destructible sub-part
      if (hb.part.dead) return; hb.part.hp -= dmg; this.flashT = 0.05; FX.sparks(point || hb.world(), 6, [1, 0.6, 1], 8);
      if (hb.part.hp <= 0) { hb.part.dead = true; const pm = this.partMarks && this.partMarks.find(m => m.h === hb); if (pm) { pm.mk.remove(); pm.dead = true; } FX.explosion(hb.world(), 5); if (hb.obj) hb.obj.visible = false; UI.toast(`${hb.part.label || 'PART'} DESTROYED`, '#ffb040', 1); this.onPartDestroyed && this.onPartDestroyed(hb); this.def.onPart && this.def.onPart(this, hb); }
      return;
    }
    if (hb && hb.locked && !hb.unlocked) { FX.sparks(point || hb.world(), 3, [0.6, 0.4, 1], 4); UI.toast('SHIELDED', '#a080ff', 0.4); return; }
    this.lastHitT = G.time;
    if (this.invulnerable) { FX.sparks(point || this.center(), 3, [1, 1, 1], 4); if (Math.random() < 0.05) UI.toast('NO EFFECT — FOLLOW THE OBJECTIVE', '#ff8080', 0.8); return; }
    this.hp -= dmg; this.flashT = 0.05; if (point) FX.sparks(point, 4, [1, 0.8, 0.5], 6);
    G.stats && (G.stats.bossDamage += dmg);
    // phase thresholds
    const k = this.hp / this.maxHp; for (let i = this.def.phases.length - 1; i > this.phase; i--) if (k <= this.def.phases[i].at) { this.enterPhase(i); break; }
    if (this.hp <= 0) this.die();
  }
  die() {
    if (this.dead) return; this.dead = true; this.hp = 0; this.loop && this.loop.kill(); this.clearPartMarks(); FX.impactFrame(true); G.freeze(0.3, true);
    const self = this;
    Tasks.run((function* () {
      self.setAnim('death'); creature(self.pos, self.vox, 0.7, 'death'); shout(self.def.sprite || 'boss', 'death', self.pos, 1.4);
      for (let i = 0; i < 8; i++) { const c = self.center().add(V3(rand(-3, 3), rand(-2, 3), rand(-3, 3))); FX.explosion(c, rand(3, 6), { silent: i % 2 === 1 }); yield 0.18; }
      FX.sphereBlast(self.center(), 18, 0xffffee, 1.2); SFX.play('bigExplosion', self.pos, 1.2); G.shake = 1.2;
      if (self.def.fallOnDeath) { let t = 0; while (t < 2.2) { t += G.dt; self.pos.y -= G.dt * (6 + t * 14); self.group.position.copy(self.pos); if (Math.random() < 0.4) FX.explosion(self.center().add(V3(rand(-8, 8), rand(-3, 3), rand(-8, 8))), rand(3, 6), { silent: true }); yield null; } FX.explosion(self.pos.clone().setY(2), 14); SFX.play('bigExplosion', self.pos, 1.2); }
      if (!self.sprite || self.def.removeOnDeath) G.scene.remove(self.group);
      yield 2.0; G.scene.remove(self.group); trash(self.group);
    })());
    Progress.addXP(this.def.xp || 300, this.name + ' DEFEATED');
    if (this.onDefeat) this.onDefeat(this);
  }
  remove() { this.dead = true; this.loop && this.loop.kill(); this.clearPartMarks(); G.scene.remove(this.group); }
  clearPartMarks() { (this.partMarks || []).forEach(m => { if (!m.dead) { m.mk.remove(); m.dead = true; } }); }
  update(dt) {
    this.animT += dt; this.flashT -= dt;
    if (this.partMarks) for (const m of this.partMarks) { if (m.dead) continue; const pct = Math.ceil(m.h.part.hp / m.h.part.max * 100); if (pct !== m.shown) { m.shown = pct; m.mk.label = `${m.h.part.label} ${pct}%`; }
      const bc = m.h.obj && m.h.obj.children[0] && m.h.obj.children[0].userData.beacon; if (bc) bc.material.opacity = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(G.time * 6)); if (pct < 50 && Math.random() < dt * 6) FX.puff(m.h.world(), 1, [0.2, 0.2, 0.2], 1.2); }
    if (!this.dead && this.started) this.move(dt);
    this.group.position.copy(this.pos);
    const P = G.player;
    if (P && !this.dead) { const want = this.def.faceMove && Math.hypot(this.vel.x, this.vel.z) > 2 ? Math.atan2(this.vel.x, this.vel.z) : Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); this.facing += angleWrap(want - this.facing) * Math.min(1, dt * (this.def.turn || 3)); }
    // model animation
    const M = this.model;
    if (this.sprite) {
      let f = FRAMES.idle[0];
      if (this.dead) f = FRAMES.death[Math.min(5, Math.floor(this.animT * 6))];
      else switch (this.anim) {
        case 'throw': f = FRAMES.kiThrow[0]; break; case 'charge': f = FRAMES.charge[0]; break; case 'beam': f = FRAMES.beam[0]; break;
        case 'power': f = FRAMES.powerUp[0]; break; case 'leap': f = FRAMES.leap[0]; break;
        default: f = this.hover || this.pos.y > 1 ? FRAMES.hover[0] : (this.vel.lengthSq() > 1 ? FRAMES.walk[Math.floor(this.animT * 7) % 4] : FRAMES.idle[0]);
      }
      this.sprite.update(this.pos, this.facing, f, dt, 1);
      if (this.flashT > 0) this.sprite.mat.color.setRGB(3, 3, 3);
      if (this.hover || this.pos.y > 1) this.sprite.shadow.position.y = -this.pos.y + 0.05;
      if (!this.dead && (this.anim === 'power' || this.anim === 'charge')) SFX.play('auraPulse', this.pos, 1);
      if (!this.dead && (this.anim === 'power' || this.anim === 'charge' || this.def.aura)) FX.aura(this.center(), this.def.auraColor || [0.9, 0.3, 1], this.def.scale > 3 ? 3 : 1.2);
    } else {
      this.group.rotation.y = this.facing;
      if (M.turrets) { M.turrets.forEach(t => { if (P) { const wp = t.getWorldPosition(V3()); t.lookAt(P.center()); } }); this.group.rotation.y = G.time * 0.1; }
      if (M.core) M.core.material.uniforms && (M.core.material.uniforms.uTime.value = G.time);
      if (M.rings) M.rings.forEach((r, i) => { r.rotation.x = G.time * (0.4 + i * 0.3); r.rotation.y = G.time * (0.3 - i * 0.2); });
      if (M.mech) { const sp = Math.hypot(this.vel.x, this.vel.z); const ph = G.time * sp * 0.6; M.legs.forEach((l, i) => { l.leg.rotation.x = Math.sin(ph + i * Math.PI) * 0.4 * Math.min(1, sp / 4); l.shin.rotation.x = Math.max(0, -Math.sin(ph + i * Math.PI)) * 0.5 * Math.min(1, sp / 4); }); M.hip.position.y = 3.2 * (this.def.mechScale || 1) + Math.abs(Math.sin(ph)) * 0.15; if (sp > 1 && Math.sin(ph) > 0.97) { SFX.play('thud', this.pos, 0.5); G.shake = Math.max(G.shake, 0.08); } }
      if (M.cannons) M.cannons.forEach(c => { if (P) c.lookAt(P.center()); });
      if (this.flashT > 0) this.group.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setRGB(0.6, 0.6, 0.6); });
      else if (this.flashT > -0.1) this.group.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.keepEmissive) o.material.emissive.setRGB(0, 0, 0); });
    }
  }
  move(dt) {
    const P = G.player; if (!P) return; const d = this.def; const mode = d.move || 'ground';
    if (this.charging) return;
    const to = V3(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z); const dist = to.length(); to.normalize();
    const slow = this.attacking ? (d.moveWhileAttacking ?? 0.25) : 1; let wish = V3(); const speed = (d.speed || 4) * slow;
    if (mode === 'ground') { const [a, b] = d.range || [8, 18]; if (dist > b) wish.copy(to); else if (dist < a) wish.copy(to).negate(); else wish.set(-to.z, 0, to.x).multiplyScalar(Math.sin(G.time * 0.5) > 0 ? 1 : -1); }
    else if (mode === 'chase') { wish.copy(to); }
    else if (mode === 'hover' || mode === 'orbit') {
      const c = mode === 'orbit' ? this.arena : P.pos; const r = d.orbitR || 16; const ang = Math.atan2(this.pos.z - c.z, this.pos.x - c.x) + dt * (d.orbitSpeed || 0.35);
      const tgt = V3(c.x + Math.cos(ang) * r, 0, c.z + Math.sin(ang) * r); wish.copy(tgt.sub(this.pos).setY(0)); if (wish.length() > 1) wish.normalize();
      const alt = (d.altitude || 6) + Math.sin(G.time * 0.7) * 1.5; this.pos.y = damp(this.pos.y, alt, 2, dt);
    }
    else if (mode === 'ship') { const tgt = this.arena.clone().add(V3(Math.sin(G.time * 0.15) * 25, 0, Math.cos(G.time * 0.11) * 8)); wish.copy(tgt.sub(this.pos).setY(0)).multiplyScalar(0.1); this.pos.y = damp(this.pos.y, this.arena.y, 1, dt); }
    else if (mode === 'air') { // circle the player in open sky / space, holding a height relative to them
      const r = d.orbitR || 30; this.orbA = (this.orbA ?? Math.atan2(this.pos.z - P.pos.z, this.pos.x - P.pos.x)) + dt * (d.orbitSpeed || 0.3) * (this.orbDir || 1);
      if (Math.random() < dt * 0.08) this.orbDir = -(this.orbDir || 1);
      const tgt = V3(P.pos.x + Math.cos(this.orbA) * r, 0, P.pos.z + Math.sin(this.orbA) * r);
      if (d.leash) { tgt.x = clamp(tgt.x, d.leash[0], d.leash[2]); tgt.z = clamp(tgt.z, d.leash[1], d.leash[3]); }
      wish.copy(tgt.sub(this.pos).setY(0)); if (wish.length() > 1) wish.normalize();
      const alt = clamp(P.pos.y + (d.altOff || 6) + Math.sin(G.time * 0.6) * (d.bob || 3), d.minAlt || 8, d.maxAlt || 190); this.pos.y = damp(this.pos.y, alt, d.climb || 1.2, dt);
    }
    else if (mode === 'static') wish.set(0, 0, 0);
    this.vel.lerp(wish.multiplyScalar(speed), Math.min(1, dt * 3));
    this.pos.addScaledVector(this.vel, dt);
    if (mode === 'ground' && this.sprite && !d.smash && G.world) { this.pos.y = 0; G.world.collide(this.pos, this.vel, 0.7, 2.2, 0.7); } // on foot: round walls, not through them
    if (mode === 'ground' || mode === 'chase') { if (!this.sprite || d.smash || mode === 'chase') this.pos.y = 0; if (G.world) { const S = G.world.S - 4; this.pos.x = clamp(this.pos.x, -S, S); this.pos.z = clamp(this.pos.z, -S, S); }
      if (d.smash) for (const dd of G.world.destructibles) if (dd.hp > 0 && dd.pos.distanceTo(this.pos) < (d.smash)) G.world.destroyProp(dd);
      if (mode === 'chase' && P.center().distanceTo(this.center()) < (d.contactR || 4)) { P.damage(40 * dt * 3, this.center(), to, this); } }
  }
}

// ---------- Structures: objective objects (destroy or defend) ----------
export class Structure {
  constructor(kind, pos, opts = {}) {
    this.kind = kind; this.pos = pos.clone(); this.team = opts.team || 'ff'; this.maxHp = opts.hp || 500; this.hp = this.maxHp; this.dead = false; this.label = opts.label || kind.toUpperCase();
    this.group = new THREE.Group(); this.group.position.copy(pos); this.r = opts.r || 2; this.onDestroy = opts.onDestroy; this.invuln = !!opts.invuln;
    const B = STRUCT[kind] || STRUCT.pylon; B(this.group, this); G.scene.add(this.group);
    this.hitboxes = [{ name: kind, r: this.r, mult: 1, world: () => this.pos.clone().add(V3(0, this.hy || 2, 0)) }];
    (G.structures = G.structures || []).push(this);
    if (opts.collide !== false && G.world) this.col = G.world.addCollider(pos.x - this.r * 0.6, 0, pos.z - this.r * 0.6, pos.x + this.r * 0.6, (this.hy || 2) * 1.6, pos.z + this.r * 0.6);
    if (opts.marker) this.marker = true;
  }
  center() { return this.pos.clone().add(V3(0, this.hy || 2, 0)); }
  // hit volume: a stack of spheres up the whole object (vol = [[y, r], ...]), so the base, column and glowing top all take hits
  spheres() { const v = this.vol || [[this.hy || 2, this.r]]; return v.map(([y, r]) => [this.pos.clone().add(V3(0, y, 0)), r]); }
  hitTest(p, r) { if (this.dead) return null; for (const [c, rr] of this.spheres()) if (c.distanceTo(p) < rr + r) return this.hitboxes[0]; return null; }
  damage(dmg, point) {
    if (this.dead || this.invuln) return; this.hp -= dmg; this.flashT = 0.06; this.hitPulse = 1;
    if (this.mk) this.mk.label = `${this.label} ${Math.max(1, Math.ceil(this.hp / this.maxHp * 100))}%`;
    if (this.team === 'ff' && !this.hinted) { this.hinted = true; UI.toast(`${this.label} TAKING DAMAGE — KEEP FIRING`, '#ff80ff', 1.6); } FX.sparks(point || this.center(), 4, this.team === 'ff' ? [1, 0.5, 1] : [0.6, 0.9, 1], 6);
    if (this.team !== 'ff' && this.hp < this.maxHp * 0.3 && !this.warned) { this.warned = true; UI.toast(`${this.label} CRITICAL!`, '#ff4040', 1.5); SFX.play('alarm'); }
    if (this.hp <= 0) this.destroy();
  }
  destroy() {
    this.dead = true; this.hp = 0; FX.explosion(this.center(), 6); FX.sphereBlast(this.center(), 8, 0xffccaa, 0.6);
    if (this.col && G.world) { const i = G.world.colliders.indexOf(this.col); if (i >= 0) G.world.colliders.splice(i, 1); G.world.gridDirty = true; }
    this.group.visible = false; if (this.onDestroy) this.onDestroy(this);
  }
  update(dt) {
    if (this.dead) return; this.flashT -= dt; if (this.spin) this.spin.rotation.y += dt * 1.5;
    if (this.glow) { this.hitPulse = Math.max(0, (this.hitPulse || 0) - dt * 6); const k = 1 + this.hitPulse * 0.35 + (this.team === 'ff' ? (1 - this.hp / this.maxHp) * Math.max(0, Math.sin(G.time * (6 + 14 * (1 - this.hp / this.maxHp)))) * 0.25 : 0); this.glow.scale.setScalar(k); }
    if (this.glow && this.glow.material.uniforms) this.glow.material.uniforms.uTime.value = G.time;
    if (this.beamUp && Math.random() < 0.5) FX.add.emit(this.pos.x, (this.hy || 2) * 2 + rand(0, 20), this.pos.z, 0, 20, 0, 0.4, 0.6, 0.1, this.team === 'ff' ? 1 : 0.4, 0.5, 1, 1);
  }
  remove() { this.dead = true; G.scene.remove(this.group); }
}
const STRUCT = {
  pylon(g, s) { // Frieza Force pylon / relay / anchor
    const m = new THREE.MeshStandardMaterial({ color: 0x3a2a50, metalness: 0.7, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 1.2, 8), m); base.position.y = 0.6; g.add(base);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 6, 8), m); col.position.y = 4; g.add(col);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), glowMat(0xff50ff)); orb.position.y = 7.6; g.add(orb); s.glow = orb;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.15, 6, 24), new THREE.MeshBasicMaterial({ color: 0xff70ff })); ring.position.y = 7.6; g.add(ring); s.spin = ring; ring.rotation.x = 1.2;
    s.hy = 5; s.r = 2.2; s.beamUp = true; s.vol = [[0.7, 2.3], [2.4, 1.3], [4.2, 1.3], [6, 1.3], [7.6, 2.1]];
  },
  shuttle(g, s) { // evacuation shuttle (defend)
    const ship = makeDropship('gp'); ship.scale.setScalar(0.9); ship.position.y = 2.2; g.add(ship); s.hy = 2.5; s.r = 4;
    const lights = new THREE.PointLight(0x60c0ff, 6, 12); lights.position.y = 3; g.add(lights);
  },
  generator(g, s) { // shield generator (reactor)
    const m = new THREE.MeshStandardMaterial({ color: 0x4a3a60, metalness: 0.8, roughness: 0.3 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 3), m); box.position.y = 2; g.add(box);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), glowMat(0x8040ff)); core.position.y = 4.8; g.add(core); s.glow = core; s.hy = 3; s.r = 2.4;
  },
  relay(g, s) { // comm relay / tower (defend in Act 1)
    const m = new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 4; i++) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 14, 6), m); const a = i / 4 * Math.PI * 2; leg.position.set(Math.cos(a) * 1.2, 7, Math.sin(a) * 1.2); leg.rotation.z = Math.cos(a) * 0.08; leg.rotation.x = -Math.sin(a) * 0.08; g.add(leg); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), new THREE.MeshStandardMaterial({ color: 0xe0e0e0, side: THREE.DoubleSide })); dish.position.y = 14; dish.rotation.x = -0.8; g.add(dish); s.spin = dish;
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2020 })); red.position.y = 15; g.add(red); s.hy = 3; s.r = 2.5;
  },
  powerball(g, s) { // artificial moon (Power Ball) in the sky
    const orb = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 20), glowMat(0xe8f0ff)); orb.position.y = 60; g.add(orb); s.glow = orb;
    const light = new THREE.PointLight(0xc0d8ff, 40, 200, 1); light.position.y = 60; g.add(light); s.hy = 60; s.r = 6; s.invuln = true;
  },
  aagun(g, s) { // Red Ribbon flak battery: sandbagged pit, turntable, twin long barrels (they track the target in the mission)
    const m = new THREE.MeshStandardMaterial({ color: 0x5a5a48, metalness: 0.5, roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0x9a2018, roughness: 0.6 }), bag = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 1 });
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.1, 12), bag); pit.position.y = 0.55; g.add(pit);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 1.4, 10), m); base.position.y = 1.5; g.add(base);
    const head = new THREE.Group(); head.position.y = 2.6; g.add(head); s.head = head;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.4), red); head.add(box);
    for (const x of [-0.55, 0.55]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.2, 6), m); b.rotation.x = Math.PI / 2; b.position.set(x, 0.3, -2.6); head.add(b); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 })); lamp.position.set(0, 0.95, 0.6); head.add(lamp);
    s.hy = 2.4; s.r = 2.6; s.vol = [[1, 3], [2.8, 2]];
  },
  fueltank(g, s) { // big spherical fuel tank on legs: goes up in a fireball
    const m = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, metalness: 0.4, roughness: 0.5 }), red = new THREE.MeshStandardMaterial({ color: 0xa02018, roughness: 0.6 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 12), m); ball.position.y = 6.4; g.add(ball);
    const band = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.25, 6, 24), red); band.rotation.x = Math.PI / 2; band.position.y = 6.4; g.add(band);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 6, 5), red); l.position.set(Math.cos(a) * 3.4, 3, Math.sin(a) * 3.4); g.add(l); }
    s.hy = 6.4; s.r = 4.4; s.vol = [[6.4, 4.5], [2, 3]];
  },
  radar(g, s) { // tracking radar: lattice mast, big turning dish
    const m = new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 9, 5), m); leg.position.set(Math.cos(a) * 1.3, 4.5, Math.sin(a) * 1.3); g.add(leg); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(4, 18, 8, 0, Math.PI * 2, 0, Math.PI / 3), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, side: THREE.DoubleSide })); dish.position.y = 10; dish.rotation.x = -1.1; const pivot = new THREE.Group(); pivot.add(dish); g.add(pivot); s.spin = pivot;
    s.hy = 8; s.r = 3.6; s.vol = [[3, 2], [7, 2], [10, 4]];
  },
  lance(g, s) { // orbital bombardment lance capacitor: a violet core cage on a strut (space mission; built at altitude)
    const m = new THREE.MeshStandardMaterial({ color: 0x4a3a66, metalness: 0.8, roughness: 0.3 });
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 7, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a5a8a, metalness: 0.8, roughness: 0.3, wireframe: true })); g.add(cage);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.8, 16, 12), glowMat(0xc050ff)); g.add(core); s.glow = core;
    for (const y of [-3.8, 3.8]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.8, 8), m); cap.position.y = y; g.add(cap); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.2, 6, 24), new THREE.MeshBasicMaterial({ color: 0xd070ff })); ring.rotation.x = 1.3; g.add(ring); s.spin = ring;
    s.hy = 0.01; s.r = 3.4; s.vol = [[0, 3.4], [-3, 2.6], [3, 2.6]];
  },
  device(g, s) { // generic sabotage device / charge point
    const m = new THREE.MeshStandardMaterial({ color: 0x504860, metalness: 0.6, roughness: 0.4 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2.4, 1.2), m); box.position.y = 1.2; g.add(box);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshBasicMaterial({ color: 0xff4060 })); scr.position.set(0, 1.6, 0.61); g.add(scr); s.hy = 1.2; s.r = 1.6;
  },
};

// ---------- Boss roster (data-driven: compose attack components) ----------
const P = (p, o, w) => ({ p, o, w });
export const BOSSES = {
  rrBattleship: { name: 'CRIMSON SOVEREIGN', sub: 'Red Ribbon Flying Battleship — General Hollis aboard', model: 'shipSprite', sprite: 'rrBattleship', scale: 16, move: 'air', orbitR: 62, orbitSpeed: 0.12, altOff: 10, bob: 4, minAlt: 22, maxAlt: 90, climb: 0.6, speed: 9, turn: 0.8, faceMove: true, hp: 9000, xp: 900, team: 'rr', vox: 'rrRobot', fallOnDeath: true, introDelay: 2.5, moveWhileAttacking: 0.7,
    phases: [
      { at: 1, title: 'BROADSIDE', attacks: [P('broadside', { guns: 7, length: 34, bursts: 4 }, 1.4), P('homing', { count: 10, color: 0xff7020, speed: 14 }), P('fan3d', { rows: 2, cols: 11, spread: 0.45, waves: 3, color: 0xffb040, speed: 24 }), P('summon', { air: true, count: 3, type: ['rrDrone', 'rrDrone', 'rrHeli'] }, 0.6), P('snipe', { count: 3, length: 180, color: 0xffd060 })], pause: 1.2 },
      { at: 0.62, title: 'ENERGY SHIELD — DOWN THE SHIELD DRONES', attacks: [P('helix', { arms: 4, duration: 3.5, color: 0xff5040, speed: 20 }), P('ring', { count: 30, waves: 3, aimY: true, color: 0xff6040 }), P('homing', { count: 12, color: 0xff7020 })], pause: 1.0 },
      { at: 0.3, title: 'MAIN CANNON', enter: b => { b.def.orbitR = 48; }, attacks: [P('beam', { charge: 1.8, duration: 2.6, radius: 3, length: 180, track: 0.7, color: 0xff3020, dmg: 50 }, 1.3), P('broadside', { guns: 9, length: 38, bursts: 5 }), P('sphere3d', { count: 70, waves: 2, color: 0xff5030, speed: 16 }), P('fan3d', { rows: 3, cols: 12, spread: 0.5, waves: 4, color: 0xffa040, speed: 26 })], pause: 0.8 },
    ] },
  frostDemon: { name: 'LORD KRYOST', sub: 'Frost Demon — Governor of the Bombardment Wing', model: 'sprite', sprite: 'frostDemon', scale: 1.9, move: 'air', orbitR: 19, orbitSpeed: 0.55, altOff: 2, bob: 6, minAlt: 10, maxAlt: 190, climb: 2, speed: 18, hp: 8200, xp: 1200, vox: 'ffElite', aura: true, auraColor: [0.8, 0.3, 1], moveWhileAttacking: 0.5,
    phases: [
      { at: 1, attacks: [P('beam', { charge: 0.8, duration: 1.2, radius: 0.7, length: 160, track: 1.4, color: 0xff3080, dmg: 55 }, 1.2), P('fan3d', { rows: 3, cols: 9, spread: 0.5, waves: 3, color: 0xff50c0, speed: 22 }), P('homing', { count: 10, color: 0xc060ff }), P('helix', { arms: 3, duration: 3, color: 0xff60e0 }), P('snipe', { count: 3, length: 160, color: 0xff80e0 })], pause: 0.9 },
      { at: 0.6, title: 'KRYOST UNLEASHED', enter: b => { b.def.speed = 22; }, attacks: [P('sphere3d', { count: 64, waves: 3, color: 0xd050ff }), P('deathball', { charge: 1.6, size: 2.4, burst: 48 }, 1.2), P('beam', { charge: 0.7, duration: 1.4, radius: 0.8, length: 170, track: 1.6, color: 0xff3080, dmg: 60 }), P('summon', { air: true, count: 3, type: 'ffElite', noShadow: true }, 0.5), P('helix', { arms: 5, duration: 3.5, spin: 4, color: 0xff60e0 })], pause: 0.7 },
      { at: 0.25, title: 'PLANET-BREAKER DESPERATION', attacks: [P('deathball', { charge: 1.3, size: 3.2, burst: 64, speed: 11 }, 1.3), P('sphere3d', { count: 80, waves: 3, color: 0xff40ff, speed: 15 }), P('fan3d', { rows: 4, cols: 12, spread: 0.6, waves: 4, color: 0xff50c0, speed: 24 }), P('helix', { arms: 6, duration: 4, spin: 4.5, color: 0xff80ff })], pause: 0.5 },
    ] },
  carrier: { name: 'ASSAULT CARRIER "VORTEX"', sub: 'Frieza Force Siege Platform', model: 'carrier', move: 'ship', hp: 2600, xp: 400, vox: 'ffHeavy', introDelay: 2,
    phases: [
      { at: 1, title: 'DESTROY THE TURRETS', attacks: [P('sweep', { arc: 2.2, duration: 2.5, color: 0xff40ff }), P('homing', { count: 10 }), P('summon', { count: 4, type: ['ffSoldier', 'ffSoldier', 'saibaman'] }), P('rain', { count: 12, color: 0xc050ff }, 0.6), P('mines', { count: 6, color: 0xc050ff, shotColor: 0xff60ff })], pause: 1.4 },
      { at: 0.0, title: 'CORE EXPOSED', attacks: [P('spiral', { arms: 5, duration: 4, speed: 14 }), P('beam', { charge: 1.6, duration: 2.6, radius: 2.2, length: 90 }), P('ring', { count: 28, waves: 3 }), P('summon', { count: 3, type: 'ffHeavy' }, 0.5), P('flower', { petals: 6, waves: 5 }), P('lanes', { count: 5, color: 0xff40ff })], pause: 1.1 },
    ] },
  kragg: { name: 'KRAGG THE BREAKER', sub: 'Frieza Force Demolition Captain', model: 'sprite', sprite: 'kragg', scale: 1.25, move: 'ground', speed: 5.5, range: [6, 14], hp: 3400, xp: 450, vox: 'brute', chargeWidth: 4, smash: 4, aura: false,
    phases: [
      { at: 1, attacks: [P('charge', { count: 2, speed: 38 }, 2), P('nova', { count: 2 }), P('orbs', { count: 3 }), P('aoe', { mode: 'player', count: 4, radius: 4 }), P('slam', { radius: 7 }, 1.2)], pause: 1.0 },
      { at: 0.55, title: 'KRAGG IS ENRAGED', enter: b => { b.def.auraColor = [1, 0.3, 0.1]; b.def.aura = true; }, attacks: [P('charge', { count: 3, speed: 46, ringOnLand: true }, 2), P('nova', { count: 3, speed: 22 }), P('wall', { waves: 2, low: true }), P('rain', { count: 18 }), P('summon', { count: 5, type: 'saibaman' }, 0.6), P('slam', { radius: 8, rings: 2 }, 1.2), P('lanes', { count: 5, color: 0xff5020 })], pause: 0.7 },
      { at: 0.25, title: 'LAST STAND — KRAGG WILL NOT FALL', enter: b => { b.def.speed = 7.5; }, attacks: [P('slam', { radius: 9, rings: 3, time: 0.8 }, 1.6), P('charge', { count: 4, speed: 52, ringOnLand: true }, 1.4), P('lanes', { count: 7, waves: 3, color: 0xff5020 }), P('mines', { count: 8, color: 0xff6020 }), P('nova', { count: 4, speed: 24 }), P('flower', { petals: 6, waves: 4, color: 0xffa030 })], pause: 0.5 },
    ] },
  hunter: { name: 'HUNTER MECH Mk.IX', sub: 'Red Ribbon Pursuit Unit — RUN', model: 'mech', mechScale: 1.5, color: 0x8a1810, move: 'chase', speed: 6.2, hp: 99999, invulnerable: true, team: 'rr', xp: 200, vox: 'rrRobot', contactR: 4.5, smash: 5, chargeWidth: 5, moveWhileAttacking: 0.6, allyTargetable: false,
    phases: [{ at: 1, attacks: [P('homing', { count: 6, color: 0xff6020 }), P('sweep', { arc: 1.4, duration: 1.6, color: 0xffd060 }), P('beam', { charge: 1.3, duration: 1.4, radius: 1.3, track: 0.4, color: 0xff3010 }), P('aoe', { mode: 'player', count: 5, radius: 4, color: 0xff6010 }), P('charge', { count: 1, speed: 30 }, 0.6), P('snipe', { count: 2, color: 0xff6020 }), P('lanes', { count: 3, spacing: 6, waves: 1, color: 0xff6010 }, 0.7)], pause: 1.2 }] },
  nyx: { name: 'CAPTAIN NYX', sub: 'Frieza Force Elite — "The Comet"', model: 'sprite', sprite: 'nyx', scale: 1.15, move: 'hover', altitude: 6, orbitR: 15, orbitSpeed: 0.5, speed: 9, hp: 3800, xp: 500, vox: 'ffElite', aura: true, auraColor: [0.3, 1, 0.9],
    phases: [
      { at: 1, attacks: [P('spiral', { arms: 3, duration: 3.5, color: 0x40ffe0, speed: 15 }), P('homing', { count: 8, color: 0x80fff0 }), P('sweep', { arc: 1.8, duration: 2, color: 0x40e0ff, streams: 2 }), P('ring', { count: 22, waves: 3, color: 0x40ffe0 }), P('snipe', { count: 3, color: 0x80fff0 }), P('flower', { petals: 5, waves: 4, color: 0x40ffe0 })], pause: 0.9 },
      { at: 0.66, title: 'NYX GOES SUPERSONIC', attacks: [P('spiral', { arms: 5, duration: 4, spin: 2.8, color: 0x40ffe0, wobble: true }), P('beam', { charge: 1.2, duration: 2.2, radius: 1.5, color: 0x40ffe0 }), P('wall', { waves: 3, rows: 3, color: 0x60f0ff }), P('homing', { count: 12 }), P('summon', { count: 2, type: 'ffElite' }, 0.5), P('slam', { radius: 6, height: 4, time: 0.8, color: 0x40ffe0 }), P('mines', { count: 6, color: 0x40e0ff, shotColor: 0x80fff0 })], pause: 0.7 },
      { at: 0.3, title: 'COMET STORM', attacks: [P('slam', { radius: 7, height: 4, time: 0.7, rings: 2, color: 0x40ffe0 }), P('flower', { petals: 8, waves: 6, per: 4, color: 0x80ffff }), P('snipe', { count: 5, lock: 0.45, flank: true, color: 0x80fff0 }), P('cross', { duration: 4.5, arms: 3, color: 0x40ffe0 }), P('spiral', { arms: 6, duration: 4, accelSpin: true, color: 0x80ffff }), P('rain', { count: 20, color: 0x40e0ff }), P('beam', { charge: 1.0, duration: 2.6, radius: 1.8, track: 1.0, color: 0x40ffe0 })], pause: 0.6 },
    ] },
  oozaru: { name: 'GORRATH — GREAT APE', sub: 'Saiyan mercenary under an artificial moon — DESTROY THE MOON RELAYS', model: 'oozaru', scale: 9, move: 'ground', speed: 3.2, range: [20, 40], hp: 99999, invulnerable: true, xp: 600, vox: 'giant', smash: 9, chargeWidth: 9, turn: 1.2,
    phases: [{ at: 1, attacks: [P('beam', { charge: 2.0, duration: 2.8, radius: 3.2, length: 160, track: 0.5, color: 0xff60ff, dmg: 60 }, 1.3), P('nova', { count: 2, radius: 55, speed: 20, dmg: 30 }), P('aoe', { mode: 'player', count: 6, radius: 6, delay: 1.4, dmg: 40 }), P('rain', { count: 22, color: 0xa08060 }), P('charge', { count: 1, speed: 28, dmg: 50 }, 0.6), P('lanes', { count: 5, spacing: 8, width: 3.5, color: 0xff60ff }), P('mines', { count: 8, radius: 4.5, color: 0xa08060 })], pause: 1.4 }] },
  gunship: { name: 'TYRANT BARGE', sub: 'Orbital Bombardment Ship — PROTECT THE SHUTTLES', model: 'gunship', move: 'ship', hp: 3600, xp: 600, vox: 'ffHeavy', introDelay: 3,
    phases: [
      { at: 1, title: 'DESTROY THE CANNONS', attacks: [P('rain', { count: 22, color: 0xff60ff }), P('beam', { charge: 1.8, duration: 2.4, radius: 2.4, length: 160, track: 0.4 }), P('homing', { count: 12 }), P('summon', { dropship: true, count: 6, type: ['ffSoldier', 'ffSoldier', 'ffHeavy'] }, 0.8), P('mines', { count: 7, color: 0xff60ff, shotColor: 0xff80ff })], pause: 1.3 },
      { at: 0.45, title: 'HULL BREACH — THE BARGE FIRES EVERYTHING', attacks: [P('rain', { count: 30, color: 0xff60ff }), P('beam', { charge: 1.4, duration: 2.8, radius: 2.6, length: 160, track: 0.7 }, 1.2), P('lanes', { count: 6, waves: 3, color: 0xff40ff }), P('mines', { count: 10, color: 0xff60ff, shotColor: 0xff80ff }), P('homing', { count: 16 }), P('snipe', { count: 4, flank: true, color: 0xff80ff })], pause: 0.8 },
    ] },
  voss: { name: 'SGT. MARA VOSS', sub: 'Red Ribbon "Battle Jacket" Assault Frame', model: 'mech', mechScale: 0.85, color: 0x4a5a2a, move: 'ground', speed: 6, range: [8, 16], hp: 4200, team: 'rr', xp: 650, vox: 'rrRobot', chargeWidth: 3.5, smash: 3,
    phases: [
      { at: 1, attacks: [P('sweep', { arc: 1.6, duration: 2.2, color: 0xffd060, rate: 36 }), P('homing', { count: 8, color: 0xff6020 }), P('charge', { count: 2, speed: 36 }), P('aoe', { mode: 'player', count: 5, radius: 4.5, color: 0xff6010 }), P('lanes', { count: 5, color: 0xffb040 }), P('snipe', { count: 3, color: 0xffd060 })], pause: 0.9 },
      { at: 0.5, title: 'OVERDRIVE ENGAGED', attacks: [P('sweep', { arc: 2.2, duration: 2.6, color: 0xffd060, rate: 44, streams: 2, pingpong: true }), P('wall', { waves: 2, low: true, color: 0xffb040 }), P('beam', { charge: 1.2, duration: 2.0, radius: 1.3, color: 0xff8020 }), P('homing', { count: 12, color: 0xff6020 }), P('summon', { count: 4, type: 'rrTrooper' }, 0.6), P('mines', { count: 7, color: 0xff6010 })], pause: 0.7 },
      { at: 0.22, title: 'CRITICAL DAMAGE — ALL WEAPONS FREE', enter: b => { b.def.speed = 8; }, attacks: [P('lanes', { count: 7, waves: 3, color: 0xffb040 }, 1.3), P('snipe', { count: 5, lock: 0.45, flank: true, color: 0xffd060 }), P('slam', { radius: 7, rings: 2 }), P('sweep', { arc: 2.6, duration: 2.8, color: 0xffd060, rate: 48, streams: 3, pingpong: true }), P('mines', { count: 9, color: 0xff6010 }), P('beam', { charge: 1.0, duration: 2.4, radius: 1.5, track: 0.9, color: 0xff8020 })], pause: 0.5 },
    ] },
  zorvath1: { name: 'ADMIRAL ZORVATH', sub: 'Frieza Force Splinter Commander — SURVIVE', model: 'sprite', sprite: 'zorvath', scale: 1.25, move: 'hover', altitude: 7, orbitR: 18, speed: 10, hp: 99999, invulnerable: true, xp: 400, vox: 'ffElite', aura: true, auraColor: [0.8, 0.2, 1], allyTargetable: false,
    phases: [{ at: 1, attacks: [P('spiral', { arms: 6, duration: 4, color: 0xc040ff, speed: 16 }), P('beam', { charge: 1.4, duration: 2.4, radius: 2.4, color: 0xc040ff, track: 0.9 }), P('rain', { count: 24, color: 0xc040ff }), P('ring', { count: 30, waves: 4, color: 0xc040ff }), P('homing', { count: 14, color: 0xff60ff }), P('cross', { duration: 4, arms: 4, color: 0xc040ff }), P('flower', { petals: 7, waves: 5, color: 0xc040ff }), P('snipe', { count: 4, flank: true, color: 0xff60ff }), P('mines', { count: 8, color: 0xc040ff, shotColor: 0xff60ff })], pause: 0.8 }] },
  reactor: { name: 'MOTHERSHIP REACTOR', sub: 'Destroy the shield generators to expose the core', model: 'reactor', move: 'static', hp: 4000, xp: 700, vox: 'rrRobot',
    phases: [
      { at: 1, title: 'SHIELDS ONLINE', attacks: [P('spiral', { arms: 4, duration: 4.5, speed: 12, color: 0xc060ff }), P('wall', { waves: 3, color: 0xc060ff }), P('cross', { duration: 5, arms: 4, color: 0xc060ff }), P('aoe', { mode: 'random', count: 10, radius: 4, pillar: true, spread: 35 }), P('flower', { petals: 6, waves: 5, color: 0xc060ff }), P('lanes', { count: 5, color: 0xc060ff })], pause: 1.0 },
      { at: 0.5, title: 'CORE CRITICAL', attacks: [P('spiral', { arms: 8, duration: 5, speed: 13, accelSpin: true, color: 0xff60ff }), P('ring', { count: 36, waves: 4 }), P('cross', { duration: 5, arms: 6, spin: 0.8 }), P('homing', { count: 16 }), P('aoe', { mode: 'rings', count: 16, radius: 4, pillar: true }), P('flower', { petals: 8, waves: 6, per: 4, color: 0xff60ff }), P('mines', { count: 10, color: 0xc060ff, shotColor: 0xff60ff }), P('lanes', { count: 7, waves: 3, color: 0xff60ff })], pause: 0.6 },
    ] },
  zorvath2: { name: 'ADMIRAL ZORVATH', sub: 'Final Form — The Last Line', model: 'sprite', sprite: 'zorvath2', scale: 1.3, move: 'hover', altitude: 7, orbitR: 17, speed: 11, hp: 7000, xp: 2000, vox: 'ffElite', aura: true, auraColor: [0.8, 0.2, 1],
    phases: [
      { at: 1, attacks: [P('spiral', { arms: 5, duration: 4, color: 0xc040ff, speed: 16 }), P('beam', { charge: 1.3, duration: 2.4, radius: 2.0, color: 0xc040ff, track: 0.9 }), P('homing', { count: 12 }), P('sweep', { arc: 2, duration: 2, streams: 3, color: 0xff40c0 }), P('flower', { petals: 6, waves: 5, color: 0xc040ff }), P('snipe', { count: 3, flank: true, color: 0xff60ff })], pause: 0.8 },
      { at: 0.66, title: 'SUPERNOVA — DISABLE THE ANCHORS', attacks: [], pause: 1 }, // scripted by mission
      { at: 0.33, title: 'DESPERATION', attacks: [P('cross', { duration: 5, arms: 5, color: 0xc040ff, spin: 0.9 }), P('spiral', { arms: 8, duration: 5, accelSpin: true, color: 0xff40ff }), P('wall', { waves: 3, rows: 4, gaps: 1, wideGaps: true }), P('rain', { count: 30 }), P('beam', { charge: 1.0, duration: 3, radius: 2.6, track: 1.2, color: 0xffffff }), P('slam', { radius: 8, height: 4, time: 0.75, rings: 3, color: 0xff40ff }), P('mines', { count: 10, color: 0xc040ff, shotColor: 0xff60ff }), P('flower', { petals: 9, waves: 6, per: 4, color: 0xff40ff }), P('snipe', { count: 5, lock: 0.42, flank: true })], pause: 0.5 },
    ] },
};
export function spawnBoss(id, pos, opts) { const def = Object.assign({ id }, BOSSES[id], { phases: BOSSES[id].phases.map(p => Object.assign({}, p)) }); return new Boss(def, pos, opts); }
export function updateBosses(dt) {
  for (const b of G.bosses) b.update(dt);
  if (G.structures) G.structures.forEach(s => s.update(dt));
}
export function clearBosses() { G.bosses.forEach(b => b.remove()); G.bosses = []; (G.structures || []).forEach(s => s.remove()); G.structures = []; }
