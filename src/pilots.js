// Mission-specific player controllers that replace on-foot FPS play:
//  GunshipPlayer — a stolen Red Ribbon attack gunship: hover/strafe flight, chin chain-gun, rocket pods, flares.
//  SaiyanPlayer  — Okran, a Saiyan in open space: free 6-DOF flight, alternating ki blasts, a held Kamehameha,
//                  a gathered ki bomb, a dash-punch and a rage power-up; first-person hands from the hand-drawn sheet.
// Both keep the base Player's health, shields, pickups, damage and kill bookkeeping.
import { THREE, G, Input, rand, clamp, damp, V3, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX, shout } from './audio.js';
import { Proj, Combat, hostile } from './combat.js';
import { UI } from './ui.js';
import { Player, buildViewmodel, VM_Z, VM_FLOOR } from './player.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
// camera-space point → world
function camPoint(x, y, z) { return G.camera.localToWorld(V3(x, y, z)); }
function lookDir(yaw, pitch) { return V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }

// beam / sweep damage along a ray: actors, bosses, structures and props within `rad` of the line
function sweep(o, f, len, rad, dmg, src, kind = 'beam') {
  for (const a of G.actors) { if (a.dead || !hostile('player', a.team)) continue; const c = a.center(); const t = c.clone().sub(o).dot(f); if (t < 0 || t > len) continue; if (o.clone().addScaledVector(f, t).distanceTo(c) < rad + a.radius) a.damage(dmg, c, f, src, kind); }
  for (const b of G.bosses) { if (b.dead) continue; for (const h of b.hitboxes) { if (h.part && h.part.dead) continue; const c = h.world(); const t = c.clone().sub(o).dot(f); if (t > 0 && t < len && o.clone().addScaledVector(f, t).distanceTo(c) < h.r + rad) { b.damage(dmg * h.mult * 0.7, c, h); break; } } }
  if (G.structures) for (const st of G.structures) { if (st.dead || !hostile('player', st.team)) continue; for (const [c, r] of st.spheres()) { const t = c.clone().sub(o).dot(f); if (t > 0 && t < len && o.clone().addScaledVector(f, t).distanceTo(c) < r + rad) { st.damage(dmg, c); break; } } }
}

// ======================================================================= GUNSHIP
export class GunshipPlayer extends Player {
  constructor(pos, yaw) {
    super(pos, yaw);
    for (const k in this.vms) this.vms[k].visible = false;
    this.radius = 1.7; this.standH = this.height = 2.2; this.eye = 1.3;
    this.maxHp = this.hp = 520 + 30 * this.skill('vitality'); this.maxShield = this.shield = 160 + 20 * this.skill('shield');
    this.weapons = []; this.ammo = { rockets: 38 }; this.rocketMax = 38; this.rocketT = 0; this.flareT = 0; this.gunSide = 0; this.rocketSide = 0; this.heat = 0; this.overheat = false;
    this.magnetR = 16; this.pickR = 4; this.maxDash = 2; this.dashes = 2;
    this.minAlt = 3; this.maxAlt = 95; this.pitch = -0.12;
    this.buildCockpit();
    this.rotor = 0;
  }
  weaponDef() { return { name: this.overheat ? 'CHAIN GUN — OVERHEAT' : 'CHAIN GUN + ROCKETS', ammo: 'rockets', slot: 0 }; }
  wants(type) { if (type === 'health' || type === 'bigHealth' || type === 'senzu') return this.hp < this.maxHp; if (type === 'ammo' || type === 'bullets' || type === 'cells') return this.ammo.rockets < this.rocketMax; if (type === 'armor' || type === 'bigArmor' || type === 'megaArmor') return this.shield < this.maxShield; return type === 'dragonball' || type === 'intel'; }
  collect(p) {
    if (p.type === 'health' || p.type === 'bigHealth' || p.type === 'senzu') { this.hp = Math.min(this.maxHp, this.hp + (p.type === 'health' ? 60 : 160)); G.healFlash = 0.5; SFX.play('pickup'); UI.toast('HULL REPAIRED', '#70ff90', 0.8); return; }
    if (p.type === 'ammo' || p.type === 'bullets' || p.type === 'cells') { this.ammo.rockets = Math.min(this.rocketMax, this.ammo.rockets + 10); SFX.play('pickup'); UI.toast('+10 ROCKETS', '#ffcc40', 0.8); return; }
    if (p.type === 'armor' || p.type === 'bigArmor' || p.type === 'megaArmor') { this.shield = Math.min(this.maxShield, this.shield + 60); SFX.play('shieldUp'); return; }
    super.collect(p);
  }
  buildCockpit() {
    const g = new THREE.Group(); this.cockpit = g; this.vmRoot.add(g);
    const M = (c, e = 0) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: e > 0, opacity: e || 1 });
    const frame = M(0x1c1a1e), panel = M(0x2a2622), trim = M(0x6a1a14);
    const add = (geo, mat, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.renderOrder = 996; g.add(m); return m; };
    // dashboard along the bottom with the instrument hood, two MFDs and warning lamps
    add(new THREE.BoxGeometry(3.2, 0.3, 0.05), panel, 0, -0.33, -0.62);
    add(new THREE.BoxGeometry(1.0, 0.05, 0.05), frame, 0, -0.165, -0.6);
    add(new THREE.BoxGeometry(3.2, 0.015, 0.05), trim, 0, -0.182, -0.61);
    this.mfdL = add(new THREE.PlaneGeometry(0.2, 0.13), M(0x103a20), -0.3, -0.235, -0.59); this.mfdR = add(new THREE.PlaneGeometry(0.2, 0.13), M(0x103a20), 0.3, -0.235, -0.59);
    this.lamps = [-0.1, -0.03, 0.04, 0.11].map((x, i) => add(new THREE.PlaneGeometry(0.035, 0.025), M(i === 3 ? 0xff3020 : 0xffb030), x, -0.205, -0.59));
    // canopy frame: two forward pillars and a top bow
    add(new THREE.BoxGeometry(0.05, 1.4, 0.05), frame, -0.76, 0.1, -0.6, -0.38); add(new THREE.BoxGeometry(0.05, 1.4, 0.05), frame, 0.76, 0.1, -0.6, 0.38);
    add(new THREE.BoxGeometry(3.2, 0.05, 0.05), frame, 0, 0.45, -0.62);
    // MFD bars: altitude (left) and heat (right)
    this.altBar = add(new THREE.PlaneGeometry(0.16, 0.02), M(0x60ff80), -0.3, -0.235, -0.585); this.heatBar = add(new THREE.PlaneGeometry(0.16, 0.02), M(0xffa040), 0.3, -0.235, -0.585);
    // gunsight reticle ring (the HUD's own crosshair sits inside it)
    const ring = add(new THREE.RingGeometry(0.035, 0.038, 32), M(0x60ff80, 0.7), 0, 0, -0.6); this.sight = ring;
  }
  movement(dt) {
    const K = c => !this.frozen && Input.down(c);
    this.pitch = clamp(this.pitch, -1.1, 0.45); // the canopy frame: you can look down at the ground war but not straight up through the rotor
    const fwd = V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = V3(); if (K('KeyW')) wish.add(fwd); if (K('KeyS')) wish.sub(fwd); if (K('KeyD')) wish.add(right); if (K('KeyA')) wish.sub(right);
    if (wish.lengthSq()) wish.normalize();
    const boost = K('ShiftLeft') && K('KeyW');
    const up = (K('Space') ? 1 : 0) - (K('ControlLeft') || K('KeyC') ? 1 : 0);
    const spd = boost ? 38 : 24;
    const k = Math.min(1, 2.2 * dt);
    this.vel.x += (wish.x * spd - this.vel.x) * k; this.vel.z += (wish.z * spd - this.vel.z) * k; this.vel.y += (up * 14 - this.vel.y) * Math.min(1, 3 * dt);
    if (!this.frozen && (Input.hit('KeyQ') || Input.mousePressed[3] || Input.mousePressed[4]) && this.dashes > 0) { const d = wish.lengthSq() ? wish.clone() : right.clone().multiplyScalar(Math.random() < 0.5 ? 1 : -1); this.dashes--; this.vel.addScaledVector(d, 30); this.iframes = 0.35; this.dashT = 0.2; SFX.play('dash'); this.fovKick = 8; UI.toast('EVASIVE', '#a0e0ff', 0.4); }
    this.dashT -= dt;
    const steps = Math.ceil(this.vel.length() * dt / 0.5) || 1; let res;
    for (let i = 0; i < steps; i++) { this.pos.addScaledVector(this.vel, dt / steps); res = G.world.collide(this.pos, this.vel, this.radius, this.height, 0.2); if (res.wall && this.vel.length() > 16) { this.damage(12, this.center(), null, null, true); this.vel.multiplyScalar(-0.3); SFX.play('thud'); G.shake = 0.4; } }
    const gh = G.world.groundHeightAt(this.pos.x, this.pos.z, this.pos.y + 1);
    if (this.pos.y < gh + this.minAlt) { this.pos.y = damp(this.pos.y, gh + this.minAlt, 6, dt); if (this.vel.y < 0) this.vel.y = 0; }
    if (this.pos.y > this.maxAlt) { this.pos.y = this.maxAlt; if (this.vel.y > 0) this.vel.y = 0; UI.toast('CEILING — AA RADAR LOCK ABOVE', '#ff8040', 0.5); }
    this.grounded = false; this.strafe = (K('KeyD') ? 1 : 0) - (K('KeyA') ? 1 : 0); this.fwdIn = (K('KeyW') ? 1 : 0) - (K('KeyS') ? 1 : 0);
    // rotor drone and downwash
    this.rotor += dt; this.jetLoop.set(this.frozen ? 0 : 0.22, 380 + this.vel.length() * 9);
    if (this.pos.y - gh < 14 && Math.random() < 0.5) { const a = rand(0, 6.28); FX.add.emit(this.pos.x + Math.cos(a) * 4, gh + 0.4, this.pos.z + Math.sin(a) * 4, Math.cos(a) * 8, 0.5, Math.sin(a) * 8, 0.6, 1.5, 0.3, 0.7, 0.65, 0.55, 0.6); }
  }
  combat(dt) {
    if (this.frozen) return;
    // chain gun: two barrels under the nose, overheats under sustained fire
    this.heat = Math.max(0, this.heat - dt * (this.overheat ? 30 : 22)); if (this.overheat && this.heat <= 0) { this.overheat = false; UI.toast('GUN COOLED', '#60ff80', 0.6); }
    if (Input.mouse[0] && !this.overheat && this.fireT <= 0 && G.state === 'play') {
      this.fireT = 1 / 14; this.heat += 4.6; if (this.heat >= 100) { this.overheat = true; SFX.play('empty'); UI.toast('CHAIN GUN OVERHEAT', '#ff6040', 1); }
      const o = this.eyePos(), f = this.forward(); const d = f.clone(); const s = 0.018; d.x += rand(-s, s); d.y += rand(-s, s); d.z += rand(-s, s); d.normalize();
      const h = Combat.hitscan(o, d, 320, 'player', null); const r = Combat.applyHit(h, 15 * this.dmgMult(), d, 'player', this, 'bullet');
      this.gunSide ^= 1; const mz = camPoint(this.gunSide ? 0.9 : -0.9, -1.4, -1.6); FX.tracer(mz, h.point, 0xffe0a0, 0.06, 0.06);
      if (!h.actor && !h.boss && !h.structure && h.point.y < 0.6) { FX.puff(h.point, 1, [0.6, 0.55, 0.45], 0.8); if (Math.random() < 0.3) FX.sparks(h.point, 3, [1, 0.8, 0.4], 5); }
      if (r === 'head' || r === 'body') G.stats.hits++; G.stats.shots++; this.lastShot = G.time; SFX.play('minigun', null, 0.55); this.kick = 0.02; this.vmLight.intensity = 3;
    }
    // rockets: alternate pods, light homing on whatever is under the sight
    this.rocketT -= dt; if (this.rocketT < -1.6 && this.ammo.rockets < this.rocketMax * 0.5) { this.rocketT = 0; this.ammo.rockets++; } // pods slowly re-arm to half
    if (Input.mouse[2] && this.rocketT <= 0 && G.state === 'play') {
      if (this.ammo.rockets <= 0) { if (Input.mousePressed[2]) { SFX.play('empty'); UI.toast('ROCKET PODS EMPTY', '#ff6040', 0.8); } }
      else {
        this.rocketT = 0.22; this.ammo.rockets--; this.rocketSide ^= 1;
        const o = this.eyePos(), f = this.forward(); const h = Combat.hitscan(o, f, 300, 'player', null);
        const mz = camPoint(this.rocketSide ? 1.6 : -1.6, -1.2, -1.2); const d = h.point.clone().sub(mz).normalize();
        Proj.spawn({ pos: mz, vel: d.multiplyScalar(70), team: 'player', dmg: 130 * this.dmgMult(), radius: 0.5, size: 0.4, color: 0xff9040, explode: 6, owner: this, kind: 'explosive', life: 5, isRocket: true, target: h.actor || h.boss || h.structure || null, homing: h.actor || h.boss || h.structure ? 3 : 0 });
        SFX.play('rocket', null, 0.7); this.kick = 0.05; G.stats.shots++; this.lastShot = G.time;
      }
    }
    // flares: burn every incoming projectile around the ship
    this.flareT -= dt;
    if ((Input.hit('KeyF') || Input.hit('KeyG')) && this.flareT <= 0) { this.flareT = 7; const n = Proj.clearHostileNear(this.center(), 30); for (let i = 0; i < 10; i++) { const c = this.center(); FX.add.emit(c.x, c.y - 1, c.z, rand(-12, 12), rand(-10, 2), rand(-12, 12), 1.5, 1.4, 0.6, 1, 0.8, 0.4, 1); } SFX.play('kiShot'); UI.toast(n ? `FLARES — ${n} MISSILES SPOOFED` : 'FLARES', '#ffd080', 0.9); }
    else if ((Input.hit('KeyF') || Input.hit('KeyG')) && this.flareT > 0) UI.toast(`FLARES RELOADING ${Math.ceil(this.flareT)}s`, '#a0a0a0', 0.5);
    if (Input.hit('KeyV')) this.ultimate();
  }
  ultimate() { // "Last Line" on the gunship = a full rocket ripple
    if (this.ult < 100) { UI.toast('SALVO NOT READY — KILLS CHARGE IT', '#ffd040', 0.6); return; }
    this.ult = 0; const self = this; UI.toast('— RIPPLE SALVO —', '#ffe060', 1.2);
    Tasks.run((function* () { for (let i = 0; i < 16; i++) { const o = self.eyePos(), f = self.forward(); const mz = camPoint(i % 2 ? 1.6 : -1.6, -1.2, -1.2); const d = f.clone(); d.x += rand(-0.06, 0.06); d.y += rand(-0.04, 0.04); d.z += rand(-0.06, 0.06); Proj.spawn({ pos: mz, vel: d.normalize().multiplyScalar(75), team: 'player', dmg: 160, radius: 0.5, size: 0.4, color: 0xff9040, explode: 7, owner: self, kind: 'explosive', life: 5, isRocket: true }); SFX.play('rocket', null, 0.5); yield 0.07; } })());
  }
  updateCamera(dt) {
    const cam = G.camera; const S = G.settings;
    const ep = this.eyePos(); cam.position.copy(ep);
    if (G.shake > 0) { const s = G.shake * (S.shake ?? 1) * 0.2; cam.position.x += rand(-s, s); cam.position.y += rand(-s, s); G.shake = Math.max(0, G.shake - dt * 2.2); }
    this.tilt = damp(this.tilt, -(this.strafe || 0) * 0.14, 3, dt); this.nose = damp(this.nose || 0, -(this.fwdIn || 0) * 0.05, 3, dt);
    this.kick = damp(this.kick, 0, 12, dt);
    cam.rotation.set(this.pitch + this.nose + Math.sin(this.rotor * 30) * 0.0015, this.yaw, this.tilt);
    this.fovKick = damp(this.fovKick, 0, 5, dt); cam.fov = damp(cam.fov, (S.fov || 95) * 0.9 + this.fovKick + Math.max(0, Math.hypot(this.vel.x, this.vel.z) - 24) * 0.4, 6, dt); cam.updateProjectionMatrix();
    // cockpit sits at a fixed camera-space depth; scale it with the field of view so the frame stays on the screen edges
    const half = Math.tan(cam.fov * Math.PI / 360) * 0.6, sx = Math.max(1, cam.aspect / 1.78);
    this.cockpit.scale.set(half / 0.55 * sx, half / 0.55, 1); this.cockpit.position.set(Math.sin(this.rotor * 22) * 0.002, this.kick * -0.2, 0);
    const alt = clamp((this.pos.y - this.minAlt) / (this.maxAlt - this.minAlt), 0.02, 1), heat = clamp(this.heat / 100, 0.02, 1);
    this.altBar.scale.x = alt; this.altBar.position.x = -0.38 + 0.08 * alt; this.heatBar.scale.x = heat; this.heatBar.position.x = 0.22 + 0.08 * heat;
    this.heatBar.material.color.setHex(this.overheat ? 0xff3020 : heat > 0.7 ? 0xffd040 : 0xffa040);
    const warn = this.hp < this.maxHp * 0.3; this.lamps[3].material.color.setHex(warn && Math.sin(G.time * 10) > 0 ? 0xff2010 : 0x401008);
    this.lamps[0].material.color.setHex(this.flareT <= 0 ? 0x60ff60 : 0x204020); this.lamps[1].material.color.setHex(this.ammo.rockets > 0 ? 0xffb030 : 0x402a10); this.lamps[2].material.color.setHex(this.dashes > 0 ? 0x60c0ff : 0x102030);
    this.vmLight.intensity = damp(this.vmLight.intensity, 0, 20, dt);
  }
  damage(dmg, point, dir, src, splash) { return super.damage(dmg * 0.8, point, dir, src, splash); }
  revive() { super.revive(); this.crashed = false; this.heat = 0; this.overheat = false; this.pos.y = Math.max(this.pos.y, 18); }
  update(dt) {
    if (this.dead) { this.vel.y -= 20 * dt; this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 0.5) { if (!this.crashed) { this.crashed = true; FX.explosion(this.pos.clone().setY(1), 9); SFX.play('bigExplosion'); } this.pos.y = 0.5; this.vel.set(0, 0, 0); } else if (Math.random() < 0.5) FX.smoke.emit(this.pos.x, this.pos.y + 2, this.pos.z, 0, 3, 0, 2, 3, 6, 0.15, 0.13, 0.12, 0.8); G.camera.position.copy(this.eyePos()); G.camera.rotation.z += dt * 2.5; return; }
    super.update(dt);
  }
}

// ======================================================================= SAIYAN IN SPACE
const HANDS = ['kiHands', 'restHands', 'kameHands', 'bombHands', 'punchHands'];
export class SaiyanPlayer extends Player {
  constructor(pos, yaw) {
    super(pos, yaw);
    for (const k in this.vms) this.vms[k].visible = false;
    this.hands = {}; for (const h of HANDS) { const m = buildViewmodel(h); m.visible = false; this.vmRoot.add(m); this.hands[h] = m; }
    this.maxHp = this.hp = 260 + 30 * this.skill('vitality'); this.maxShield = this.shield = 120 + 25 * this.skill('shield');
    this.maxKi = 160 + 25 * this.skill('ki'); this.ki = this.maxKi; this.weapons = []; this.cur = 'kiHands';
    this.radius = 0.5; this.faceSet = 'sface_'; this.magnetR = 9; this.pickR = 2.2; this.maxDash = 3; this.dashes = 3;
    this.shotN = 0; this.act = null; this.actT = 0; this.kame = 0; this.bomb = 0; this.rage = 0; this.punchT = 0;
    this.vmMode = 'kiHands'; this.vmF = 0;
  }
  weaponDef() { return { name: this.act === 'kame' ? 'KAMEHAMEHA' : this.act === 'bomb' ? 'KI BOMB' : this.rage > 0 ? 'KI BLAST — RAGE' : 'KI BLAST', ammo: null, slot: 0 }; }
  faceOverride() {
    const r = this.hp / this.maxHp;
    if (this.rage > 0) return r < 0.5 ? 9 : 8;
    if (r < 0.2) return 6; if (r < 0.5) return 5;
    if (this.act === 'kame' || this.act === 'bomb' || this.act === 'kameFire') return 10;
    if (G.time - this.lastShot < 0.25 || G.time - this.punchT < 0.4) return 3;
    if (G.time - this.lastDamageT < 0.4) return 4;
    return null; // calm glances handled by the HUD (0..2)
  }
  dmgMult() { return super.dmgMult() * (this.rage > 0 ? 1.8 : 1); }
  wants(type) { if (type === 'ammo' || type === 'bullets' || type === 'cells') return this.ki < this.maxKi; return super.wants(type); }
  collect(p) { if (p.type === 'ammo' || p.type === 'bullets' || p.type === 'cells') { this.ki = Math.min(this.maxKi, this.ki + 30); SFX.play('pickup'); return; } super.collect(p); }
  movement(dt) {
    const K = c => !this.frozen && Input.down(c);
    const f = this.forward(), right = V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = V3().crossVectors(right, f).normalize();
    const wish = V3(); if (K('KeyW')) wish.add(f); if (K('KeyS')) wish.sub(f); if (K('KeyD')) wish.add(right); if (K('KeyA')) wish.sub(right);
    if (K('Space')) wish.add(up); if (K('ControlLeft') || K('KeyC')) wish.sub(up);
    if (wish.lengthSq()) wish.normalize();
    const boost = K('ShiftLeft'); const spd = (boost ? 34 : 18) * (this.act === 'kameFire' ? 0.25 : this.act ? 0.6 : 1);
    const k = Math.min(1, (wish.lengthSq() ? 4 : 2.2) * dt); this.vel.lerp(wish.multiplyScalar(spd), k);
    if (boost && wish.lengthSq() && Math.random() < 0.6) { const c = this.center(); FX.add.emit(c.x + rand(-1, 1), c.y + rand(-1, 1), c.z + rand(-1, 1), -this.vel.x * 0.3, -this.vel.y * 0.3, -this.vel.z * 0.3, 0.3, 0.5, 0.1, 0.6, 0.85, 1, 0.6); }
    // flash-step: a burst of speed with afterimages and invulnerability
    if (!this.frozen && (Input.hit('KeyQ') || Input.mousePressed[3] || Input.mousePressed[4]) && this.dashes > 0) { const d = wish.lengthSq() ? wish.clone().normalize() : f.clone(); this.dashes--; this.dashT = 0.16; this.iframes = 0.3; this.vel.copy(d.multiplyScalar(60)); SFX.play('teleport'); FX.zip(this.center(), 2.5); this.fovKick = 12; FX.speedLines(1); G.stats.dashes++; }
    this.dashT -= dt; if (this.dashT <= 0 && this.vel.length() > 40) this.vel.multiplyScalar(Math.exp(-6 * dt));
    const steps = Math.ceil(this.vel.length() * dt / 0.3) || 1;
    for (let i = 0; i < steps; i++) { this.pos.addScaledVector(this.vel, dt / steps); G.world.collide(this.pos, this.vel, this.radius, this.height, 0.1); }
    this.pos.y = clamp(this.pos.y, 2, 196); this.grounded = false;
    this.strafe = (K('KeyD') ? 1 : 0) - (K('KeyA') ? 1 : 0);
    this.ki = Math.min(this.maxKi, this.ki + (this.rage > 0 ? 14 : 5) * dt);
    this.jetLoop.set(boost && wish.lengthSq() ? 0.15 : 0.04, 900 + this.vel.length() * 15);
  }
  handPoint(side) { return camPoint(side * 0.22, -0.26, -0.7); }
  combat(dt) {
    if (this.frozen) { this.act = null; return; }
    this.rage = Math.max(0, this.rage - dt); if (this.rage > 0) SFX.play('auraPulse', null, 0.7);
    const o = this.eyePos(), f = this.forward();
    // ---- Kamehameha: hold right mouse to cup and charge, release to fire straight ahead
    if (this.act === null && Input.mousePressed[2]) { if (this.ki < 40) UI.toast('NOT ENOUGH KI', '#40b0ff', 0.6); else { this.act = 'kame'; this.kame = 0; SFX.play('kameCharge'); shout('okran', 'charge'); } }
    if (this.act === 'kame') {
      this.kame += dt; this.ki = Math.max(0, this.ki - 14 * dt);
      const hp = camPoint(0, -0.18, -0.9); if (Math.random() < 0.8) FX.add.emit(hp.x + rand(-0.3, 0.3), hp.y + rand(-0.3, 0.3), hp.z + rand(-0.3, 0.3), rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.25, 0.25 + this.kame * 0.2, 0, 0.5, 0.85, 1, 1);
      if (!Input.mouse[2] || this.kame > 2.6 || this.ki <= 0) { this.fireKame(Math.min(1, this.kame / 1.6)); }
      return;
    }
    if (this.act === 'kameFire') { this.actT -= dt; this.updateKame(dt); if (this.actT <= 0) { this.act = null; this.kameBeam = null; } return; }
    // ---- ki bomb: hold G to gather above the hands, release to hurl
    if (this.act === null && Input.hit('KeyG')) { if (this.ki < 45) UI.toast('NOT ENOUGH KI', '#40b0ff', 0.6); else { this.act = 'bomb'; this.bomb = 0; this.ki -= 45; SFX.play('railCharge'); } }
    if (this.act === 'bomb') {
      this.bomb += dt; const c = camPoint(0, 0.02 + this.bomb * 0.05, -1.2); if (Math.random() < 0.7) FX.add.emit(c.x + rand(-1, 1), c.y + rand(-1, 1), c.z + rand(-1, 1), 0, 0, 0, 0.3, 0.3, 0, 0.6, 0.9, 1, 1);
      if (!Input.down('KeyG') || this.bomb > 2.2) {
        const k = 0.5 + Math.min(1, this.bomb / 1.6) * 0.8; const tgt = Combat.hitscan(o, f, 300, 'player', null).point; const from = camPoint(0, 0.1, -1.6); const d = tgt.clone().sub(from).normalize();
        Proj.spawn({ pos: from, vel: d.multiplyScalar(30), team: 'player', dmg: 220 * k * this.dmgMult(), radius: 0.9 * k, size: 1.1 * k, color: 0x70c8ff, explode: 7 + 5 * k, owner: this, kind: 'explosive', life: 6, pierce: 2 });
        SFX.play('plasma'); shout('okran', 'ha'); this.act = 'bombThrow'; this.actT = 0.3; this.kick = 0.2; G.stats.shots++; this.lastShot = G.time;
      }
      return;
    }
    if (this.act === 'bombThrow' || this.act === 'punch') { this.actT -= dt; if (this.actT <= 0) this.act = null; if (this.act === 'bombThrow') return; }
    // ---- melee: dash-punch the nearest enemy in front
    if (Input.hit('KeyF') && this.act === null) this.punch();
    // ---- rage (V): the meter fills from kills
    if (Input.hit('KeyV')) { if (this.ult < 100) UI.toast('RAGE NOT READY — KILLS CHARGE IT', '#ffd040', 0.6); else { this.ult = 0; this.rage = 14; G.stats.ults++; UI.shout('RAAAAGH!', '#ffd040'); UI.toast('— SAIYAN RAGE —', '#ffe060', 1.4); SFX.play('aura'); SFX.play('charge', null, 0.6); FX.sphereBlast(this.center(), 12, 0xffe080, 0.5); shout('okran', 'charge'); this.invuln = true; setTimeout(() => { this.invuln = false; }, 900); } }
    // ---- ki blasts: left and right hand alternate
    if (Input.mouse[0] && this.fireT <= 0 && G.state === 'play' && this.act === null) {
      this.fireT = this.rage > 0 ? 1 / 12 : 1 / 8; this.shotN++; const side = this.shotN % 2 ? 1 : -1;
      const tgt = Combat.hitscan(o, f, 250, 'player', null); const from = this.handPoint(side); const d = tgt.point.clone().sub(from).normalize(); const s = 0.02; d.x += rand(-s, s); d.y += rand(-s, s); d.normalize();
      const gold = this.rage > 0 || side > 0;
      Proj.spawn({ pos: from, vel: d.multiplyScalar(80), team: 'player', dmg: 17 * this.dmgMult(), radius: 0.35, size: 0.22, color: gold ? 0xffd860 : 0x60c0ff, explode: this.rage > 0 ? 2 : 0, homing: 2.2, target: tgt.actor || tgt.boss || null, owner: this, kind: 'ki', life: 3 });
      SFX.play('kiShot', null, 0.6); this.lastShot = G.time; G.stats.shots++; this.kick = 0.03; this.vmLight.color.set(gold ? 0xffd860 : 0x60c0ff); this.vmLight.intensity = 4;
    }
  }
  fireKame(c) {
    this.act = 'kameFire'; this.kameC = c; this.actT = 1.1 + c * 1.6; this.kameT = 0;
    SFX.play('beam'); FX.impactFrame(true); FX.speedLines(1); UI.shout('KAMEHAMEHA!!', '#9fd8ff'); shout('okran', 'beam'); G.stats.shots++; this.lastShot = G.time;
    const from = camPoint(0, -0.2, -1.4); this.kameBeam = FX.beam(from, from.clone().addScaledVector(this.forward(), 150), 0.6 + c * 1.6, 0x70c8ff, this.actT);
  }
  updateKame(dt) {
    this.kameT += dt; const o = this.eyePos(), f = this.forward();
    const wh = G.world.raycast(o, f, 220); const len = wh ? wh.t : 220; const end = o.clone().addScaledVector(f, len);
    if (this.kameBeam) { this.kameBeam.from.copy(camPoint(0, -0.2, -1.4)); this.kameBeam.to.copy(end); }
    G.shake = Math.max(G.shake, 0.18); this.vel.addScaledVector(f, -6 * dt); // recoil pushes you back
    sweep(o, f, len, 1.2 + this.kameC * 1.6, (180 + 260 * this.kameC) * dt * this.dmgMult(), this);
    if (wh && wh.col && wh.col.dd) G.world.damageProp(wh.col.dd, 300 * dt, end);
    if (Math.random() < 0.25) FX.explosion(end, 2.5 + this.kameC * 2, { silent: Math.random() < 0.7, noDebris: true });
    Proj.clearHostileNear(o.clone().addScaledVector(f, 12), 10);
  }
  punch() {
    this.act = 'punch'; this.actT = 0.3; this.punchT = G.time; this.punchN = (this.punchN || 0) + 1; SFX.play('melee');
    const o = this.eyePos(), f = this.forward(); let best = null, bd = 14;
    for (const a of G.actors) { if (a.dead || !hostile('player', a.team)) continue; const to = a.center().sub(o); const d = to.length(); if (d < bd && to.normalize().dot(f) > 0.6) { bd = d; best = a; } }
    let bossHit = null; for (const b of G.bosses) { if (b.dead) continue; for (const h of b.hitboxes) { const to = h.world().sub(o); const d = to.length() - h.r; if (d < bd && to.normalize().dot(f) > 0.6) { bd = d; bossHit = [b, h]; best = null; } } }
    const tgtPos = best ? best.center() : bossHit ? bossHit[1].world() : null;
    if (tgtPos && bd > 2.5) { const to = tgtPos.clone().sub(o); const dist = to.length(); FX.zip(this.center(), 2.5); this.pos.addScaledVector(to.normalize(), dist - 2.2); this.iframes = 0.3; SFX.play('vanish', null, 0.6); }
    if (best) { const fin = best.stagger; best.damage(fin ? 9999 : (120 + 40 * this.skill('kiai')) * this.dmgMult(), best.center(), f, this, 'melee'); best.knock(f.clone().multiplyScalar(22)); FX.kiBurst(best.center(), [1, 0.85, 0.5], 20, 8, 0.3); FX.star(best.center(), 0xfff0c0, 3, 0.2); G.shake = 0.3; if (fin) { SFX.play('smash'); UI.toast('FINISHER', '#ffb040', 0.6); G.stats.finishers++; } }
    else if (bossHit) { bossHit[0].damage(140 * bossHit[1].mult * this.dmgMult(), bossHit[1].world(), bossHit[1]); FX.kiBurst(bossHit[1].world(), [1, 0.85, 0.5], 24, 8, 0.3); G.shake = 0.35; }
    if (G.structures) for (const st of G.structures) { if (st.dead || !hostile('player', st.team)) continue; for (const [c, r] of st.spheres()) if (c.distanceTo(this.eyePos()) < r + 3) { st.damage(160, c); break; } }
    this.kick = -0.2;
  }
  // which hand strip and frame to show
  handFrame() {
    const t = G.time;
    // kameHands: frames 0-7 are the charge (the ball grows between the cupped hands), 8-15 the beam
    if (this.act === 'kame') { const k = this.kame || 0; return ['kameHands', k < 0.2 ? 0 : k < 0.45 ? 1 : k < 0.75 ? 2 : 3 + Math.floor(t * 10) % 2]; }
    if (this.act === 'kameFire') { const k = this.kameT; if (k < 0.07) return ['kameHands', 8]; if (k < 0.16) return ['kameHands', 9]; if (this.actT < 0.1) return ['kameHands', 15]; if (this.actT < 0.28) return ['kameHands', 13]; return ['kameHands', 10 + Math.floor(t * 14) % 3]; }
    if (this.act === 'bomb') return ['bombHands', 1 + Math.min(6, Math.floor(this.bomb / 1.6 * 7))];
    if (this.act === 'bombThrow') return ['bombHands', 7];
    if (this.act === 'punch') return ['punchHands', (this.punchN % 2) * 3 + Math.min(2, Math.floor((0.3 - this.actT) / 0.3 * 4))]; // right, then left
    const since = t - this.lastShot;
    // ki blasts (fourth hands sheet): one hand throws at a time, left then right (frames 0/5 = left, 3/6 = right),
    // then both hands smoke for a moment; frame 2 is both hands open at rest.
    if (since < 0.15) return ['kiHands', this.shotN % 2 ? ((this.shotN >> 1) % 2 ? 6 : 3) : ((this.shotN >> 1) % 2 ? 5 : 0)];
    if (since < 0.5) return ['kiHands', 7];
    return ['kiHands', 2];
  }
  updateCamera(dt) {
    const cam = G.camera; const S = G.settings;
    cam.position.copy(this.eyePos());
    if (G.shake > 0) { const s = G.shake * (S.shake ?? 1) * 0.2; cam.position.x += rand(-s, s); cam.position.y += rand(-s, s); cam.position.z += rand(-s, s); G.shake = Math.max(0, G.shake - dt * 2.2); }
    this.tilt = damp(this.tilt, -(this.strafe || 0) * 0.06, 5, dt); this.kick = damp(this.kick, 0, 10, dt);
    cam.rotation.set(this.pitch, this.yaw, this.tilt);
    this.fovKick = damp(this.fovKick, 0, 5, dt); cam.fov = damp(cam.fov, (S.fov || 95) + this.fovKick + Math.min(12, Math.max(0, this.vel.length() - 18) * 0.5), 6, dt); cam.updateProjectionMatrix();
    // hands
    const [strip, fr] = this.handFrame();
    for (const h of HANDS) this.hands[h].visible = h === strip;
    const vm = this.hands[strip]; vm.userData.setFrame(fr);
    const half = Math.tan(cam.fov * Math.PI / 360) * -VM_Z, scr = half * 2;
    const sc = scr * 0.62; vm.scale.setScalar(sc);
    const swayX = clamp(-Input.mdx * 0.0006, -0.05, 0.05), swayY = clamp(Input.mdy * 0.0006, -0.05, 0.05);
    this.vmSway = this.vmSway || V3(); this.vmSway.x = damp(this.vmSway.x, swayX, 10, dt); this.vmSway.y = damp(this.vmSway.y, swayY, 10, dt);
    const bob = Math.sin(G.time * 2) * 0.006;
    const lift = strip === 'kiHands' || strip === 'kameHands' || strip === 'restHands' ? VM_FLOOR * scr * 0.5 : 0;
    // a throwing hand moves out to its own side and a little down, so its glowing ball is not under the crosshair
    const side = strip === 'kiHands' ? (fr === 0 || fr === 5 ? -1 : fr === 3 || fr === 6 ? 1 : 0) : 0;
    vm.position.set(this.vmSway.x * 1.2 + side * sc * 0.24, -half + lift - Math.abs(side) * sc * 0.13 + bob + this.vmSway.y * 1.2 - this.kick * 0.3 - (strip === 'punchHands' ? 0.02 : 0), VM_Z);
    vm.rotation.set(0, 0, -this.vmSway.x);
    vm.userData.mat.color.setRGB(this.rage > 0 ? 1.35 : 1, this.rage > 0 ? 1.2 : 1, this.rage > 0 ? 0.75 : 1);
    if (this.rage > 0 && Math.random() < 0.5) { const p = camPoint(rand(-0.9, 0.9), rand(-0.6, -0.2), -1.2); FX.add.emit(p.x, p.y, p.z, 0, 1.5, 0, 0.4, 0.12, 0, 1, 0.85, 0.3, 1); }
    this.vmLight.intensity = damp(this.vmLight.intensity, this.act === 'kame' || this.act === 'kameFire' || this.act === 'bomb' ? 5 : 0, 12, dt);
    if (this.act) this.vmLight.color.set(0x70c8ff);
  }
  update(dt) {
    if (this.dead) { for (const h of HANDS) this.hands[h].visible = false; G.camera.position.copy(this.eyePos()); G.camera.rotation.z = damp(G.camera.rotation.z, 0.9, 1.5, dt); this.pos.addScaledVector(this.vel, dt); this.vel.multiplyScalar(Math.exp(-dt)); return; }
    super.update(dt);
  }
}
