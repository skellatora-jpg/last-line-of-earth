// Player: fast FPS movement (sprint, slide, dash, grapple, wall-jump, ground-pound), shields, ki abilities, weapons.
import { THREE, G, Input, rand, clamp, lerp, damp, V3, Tasks } from './core.js';
import { FX, glowMat } from './fx.js';
import { SFX, loopSound, creature, shout } from './audio.js';
import { Proj, Combat, Pickups, hostile } from './combat.js';
import { UI } from './ui.js';
import { Progress } from './progress.js';
import { WEAPON_URLS, WEAPON_META } from './spriteAssets.js';

// ---------- Weapons ----------
export const WEAPONS = {
  blaster: { name: 'Ki Gauntlet', slot: 1, single: true, ammo: null, rate: 7, dmg: 11, kind: 'proj', speed: 75, color: 0x50c8ff, spread: 0.01, homing: 1.5, sfx: 'kiShot', desc: 'Captured Frieza Force wrist emitter. Infinite, fast, light homing.' },
  rifle: { name: 'RR-9 Service Rifle', slot: 2, ammo: 'rifle', mag: 30, reload: 1.4, rate: 10, dmg: 16, kind: 'hitscan', spread: 0.012, sfx: 'rifle', tracer: 0xffd890, desc: 'Red Ribbon issue automatic. Accurate, reliable, headshots x2.' },
  scatter: { name: 'Brakk Double-Barrel', slot: 3, ammo: 'shells', mag: 2, reload: 1.3, single: true, rate: 1.35, dmg: 13, pellets: 11, kind: 'hitscan', spread: 0.075, sfx: 'scatter', tracer: 0xffaa60, desc: 'Brutal close-range pellet cannon.' },
  plasma: { name: 'Plasma Launcher', slot: 4, ammo: 'cells', mag: 4, reload: 1.8, single: true, rate: 1.5, dmg: 110, kind: 'proj', speed: 48, color: 0xc060ff, explode: 4.5, sfx: 'plasma', desc: 'Frieza Force siege launcher. Explosive bolts.' },
  rail: { name: 'CC Ki-Rail', slot: 5, ammo: 'rail', mag: 5, reload: 1.8, single: true, rate: 1.1, dmg: 220, kind: 'rail', charge: 0.5, sfx: 'rail', desc: 'Capsule Corp charge rifle. Hold to charge, pierces everything.' },
  cannon: { name: 'RR Charge Cannon', slot: 6, ammo: 'cells', ammoCost: 3, mag: 6, reload: 2.0, single: true, rate: 0.7, dmg: 112, kind: 'chargeOrb', speed: 34, color: 0xff5040, sfx: 'cannon', desc: 'Red Ribbon heavy energy cannon. Hold to grow a massive plasma orb.' },
  smg: { name: 'Hornet SMG', slot: 7, ammo: 'rifle', mag: 40, reload: 1.3, rate: 18, dmg: 9, kind: 'hitscan', spread: 0.03, sfx: 'smg', tracer: 0xffd890, desc: 'Compact bullet hose. Shares rifle ammo.' },
  rocket: { name: 'RR Bazooka', slot: 8, ammo: 'rockets', mag: 1, reload: 1.5, rate: 1.2, dmg: 240, kind: 'proj', speed: 42, color: 0xff9040, explode: 6.5, size: 0.3, sfx: 'rocket', single: true, desc: 'One rocket, one very bad day for whoever it hits.' },
  minigun: { name: 'Thunder Minigun', slot: 9, ammo: 'rifle', mag: 120, reload: 2.4, rate: 24, dmg: 11, kind: 'hitscan', spread: 0.045, spin: 0.35, sfx: 'minigun', tracer: 0xffe0a0, desc: 'Spins up, then shreds. Shares rifle ammo.' },
  flamer: { name: 'Dragon Breath Flamer', slot: 10, ammo: 'fuel', mag: 80, reload: 2.2, rate: 15, dmg: 8, kind: 'flame', range: 13, cone: 0.2, burn: 14, burnT: 3.5, sfx: 'flamer', desc: 'Throws a cone of burning fuel. Short range, hits everything in the cone, and whatever it touches keeps burning. Weak against machines.' },
};
export const slotKey = W => 'Digit' + (W.slot % 10);
const AMMO_MAX = { rifle: 300, shells: 48, cells: 40, rail: 24, rockets: 12, fuel: 320 };
const AMMO_PICK = { rifle: 60, shells: 10, cells: 8, rail: 5, rockets: 2, fuel: 60 };

// 2D pixel-art viewmodels from the hand-drawn gun sheet (tools/sprites/import_guns.py): a strip of 8 frames
// (0 idle straight ahead, 1 firing, 2 cycling, 3-6 reload, 7 settle), drawn as a camera-space quad centred low on screen.
export const VM_Z = -0.5;
const VM_PX = 0.0058;     // one sheet pixel, as a fraction of the screen height
export const VM_FLOOR = 0.19;    // the weapon rests on the top edge of the HUD's bottom panel (and tucks under it)
const VM_GLOW = { blaster: 0x50c8ff, rifle: 0xffcc66, scatter: 0xffaa50, plasma: 0xc060ff, rail: 0x40e0ff, cannon: 0xff5040, smg: 0xffcc66, rocket: 0xff9040, minigun: 0xffcc66, flamer: 0xff7020 };
export function buildViewmodel(id) {
  const g = new THREE.Group(); const meta = WEAPON_META[id] || { cw: 100, ch: 76, n: 8, muzzle: [50, 10] };
  const tex = new THREE.Texture(); const img = new Image();
  img.onload = () => { tex.image = img; tex.needsUpdate = true; }; img.src = WEAPON_URLS[id];
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const aspect = meta.cw / meta.ch; const geo = new THREE.PlaneGeometry(aspect, 1); geo.translate(0, 0.5, 0); // origin at bottom centre
  const quad = new THREE.Mesh(geo, mat); quad.renderOrder = 998; g.add(quad);
  const glowC = VM_GLOW[id] || 0xffcc66;
  const muzzle = V3((meta.muzzle[0] / meta.cw - 0.5) * aspect, 1 - meta.muzzle[1] / meta.ch, 0.01);
  const flash = new THREE.Object3D(); flash.visible = false; g.add(flash); // the firing frame carries its own flash art
  const uv = geo.attributes.uv; let cur = -1;
  const setFrame = f => { if (f === cur) return; cur = f; const u0 = f / meta.n, u1 = (f + 1) / meta.n; uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0); uv.needsUpdate = true; };
  setFrame(0);
  g.userData = { flash, muzzle, glow: glowC, quad, mat, coil: null, ch: meta.ch, setFrame };
  return g;
}
let _flashTex; function flashTex() { // pixel-art muzzle burst: 24x24 texels, 8-point star, banded white/yellow/orange
  if (_flashTex) return _flashTex; const N = 24, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const im = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = i - N / 2 + 0.5, dy = j - N / 2 + 0.5, r = Math.hypot(dx, dy) / (N / 2), a = Math.atan2(dy, dx);
    const spike = Math.pow(Math.abs(Math.cos(a * 4)), 6) * 0.75 + Math.pow(Math.abs(Math.cos(a * 4 + Math.PI / 4)), 10) * 0.35;
    const t = (0.32 + spike) - r; if (t <= 0) continue; const k = (j * N + i) * 4;
    const col = t > 0.3 ? [255, 255, 240] : t > 0.14 ? [255, 214, 90] : [255, 120, 30];
    im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return (_flashTex = t); }

// ---------- Player ----------
export class Player {
  constructor(pos, yaw = 0) {
    this.pos = pos.clone(); this.vel = V3(); this.yaw = yaw; this.pitch = 0; this.team = 'player';
    this.radius = 0.42; this.standH = 1.8; this.height = 1.8; this.eye = 1.62;
    this.dead = false; this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
    const s = k => this.skill(k);
    this.maxHp = 100 + 20 * s('vitality'); this.hp = this.maxHp;
    this.maxShield = 50 + 25 * s('shield'); this.shield = this.maxShield; this.shieldDelay = 0;
    this.maxFuel = 100 + 35 * s('jet'); this.fuel = this.maxFuel;
    this.maxDash = 2 + s('dash'); this.dashes = this.maxDash; this.dashT = 0; this.dashRecharge = 0; this.iframes = 0;
    this.ki = 60; this.maxKi = 100 + 25 * s('ki'); this.ult = 0;
    this.slideT = 0; this.sliding = false; this.pounding = false; this.jetting = false; this.jetTime = 0;
    this.grapple = null; this.weapons = G.wish === 'arsenal' ? Object.keys(WEAPONS) : Progress.unlockedWeapons(); this.ammo = Object.assign({}, G.save.ammoStart || { rifle: 180, shells: 20, cells: 16, rail: 10 });
    this.mag = {}; for (const w in WEAPONS) if (WEAPONS[w].mag) this.mag[w] = WEAPONS[w].mag; this.reloadT = 0; this.reloadDur = 1; this.lastShot = -9; this.spinT = 0;
    this.cur = this.weapons.includes('rifle') ? 'rifle' : this.weapons[0]; this.fireT = 0; this.charge = 0; this.swapT = 0;
    this.bobT = 0; this.landDip = 0; this.recoil = 0; this.kick = 0; this.tilt = 0; this.fovKick = 0;
    this.vmRoot = new THREE.Group(); G.camera.add(this.vmRoot); this.vms = {};
    for (const w of Object.keys(WEAPONS)) { const m = buildViewmodel(w); m.visible = false; this.vmRoot.add(m); this.vms[w] = m; }
    this.vmLight = new THREE.PointLight(0xffcc88, 0, 6); G.camera.add(this.vmLight); this.vmLight.position.set(0.2, -0.1, -0.8);
    this.rope = null; this.jetLoop = loopSound('jet'); this.lastDamageT = 0; this.kills = 0; this.multiKill = 0; this.multiT = 0;
    this.selectWeapon(this.cur, true); this.cloaked = false; this.invuln = false; this.frozen = false;
  }
  skill(k) { return (G.save && G.save.skills && G.save.skills[k]) || 0; }
  center() { return V3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
  eyePos() { return V3(this.pos.x, this.pos.y + this.eye - (this.standH - this.height), this.pos.z); }
  forward() { return V3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  hitSphere(p, r) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z; if (dx * dx + dz * dz > (this.radius + r) ** 2) return false; return p.y > this.pos.y - r && p.y < this.pos.y + this.height + r; }
  dispose() { G.camera.remove(this.vmRoot); G.camera.remove(this.vmLight); this.jetLoop.stop(); if (this.rope) { G.scene.remove(this.rope); this.rope = null; } }

  wants(type) {
    if (type === 'health' || type === 'bigHealth') return this.hp < this.maxHp;
    if (type === 'armor') return this.shield < this.maxShield * 1.5;
    if (type === 'ki') return this.ki < this.maxKi;
    if (type === 'weapon' || type === 'luckybag' || type === 'radar') return true;
    if (type === 'bigArmor' || type === 'megaArmor') return this.shield < this.maxShield * 1.5;
    if (type === 'cells') return (this.ammo.cells || 0) < AMMO_MAX.cells * this.ammoMult() || (this.ammo.rail || 0) < AMMO_MAX.rail * this.ammoMult();
    if (type === 'bullets') return (this.ammo.rifle || 0) < AMMO_MAX.rifle * this.ammoMult();
    if (type === 'ammo') return Object.keys(AMMO_MAX).some(k => (this.ammo[k] || 0) < AMMO_MAX[k] * this.ammoMult());
    return true;
  }
  ammoMult() { return 1 + 0.25 * this.skill('ammo'); }
  collect(p) {
    switch (p.type) {
      case 'health': this.hp = Math.min(this.maxHp, this.hp + 25); G.healFlash = 0.4; SFX.play('pickup'); break;
      case 'bigHealth': this.hp = Math.min(this.maxHp, this.hp + 60); G.healFlash = 0.7; SFX.play('pickupBig'); break;
      case 'armor': this.shield = Math.min(this.maxShield * 1.5, this.shield + 25); SFX.play('shieldUp'); break;
      case 'ki': this.ki = Math.min(this.maxKi, this.ki + 25); SFX.play('pickup'); break;
      case 'ammo': for (const k in AMMO_MAX) this.ammo[k] = Math.min(AMMO_MAX[k] * this.ammoMult(), (this.ammo[k] || 0) + AMMO_PICK[k]); SFX.play('pickup'); UI.toast('+AMMO', '#ffcc40'); break;
      case 'senzu': this.hp = this.maxHp; this.shield = this.maxShield; this.ki = this.maxKi; this.fuel = this.maxFuel; G.healFlash = 1; SFX.play('senzu'); UI.toast('SENZU BEAN — fully restored!', '#70ff40'); G.stats.senzu++; break;
      case 'weapon': { const id = p.data, W = WEAPONS[id]; if (!W) break;
        if (W.ammo) this.ammo[W.ammo] = Math.min(AMMO_MAX[W.ammo] * this.ammoMult(), (this.ammo[W.ammo] || 0) + (W.mag || 10) * 2);
        if (!this.weapons.includes(id)) { Progress.unlockWeapon(id); UI.toast('NEW WEAPON — ' + W.name.toUpperCase() + '  [' + (W.slot % 10) + ']', '#ffe080', 2.2); SFX.play('pickupBig'); }
        else { UI.toast('+' + W.name.toUpperCase() + ' AMMO', '#ffcc40'); SFX.play('pickup'); } break; }
      case 'bigArmor': this.shield = Math.min(this.maxShield * 1.5, this.shield + 50); SFX.play('shieldUp'); UI.toast('+50 ARMOR', '#60ff90'); break;
      case 'megaArmor': this.shield = this.maxShield * 1.5; SFX.play('pickupBig'); UI.toast('SAIYAN BATTLE ARMOR — MAX ARMOR', '#ffffff'); break;
      case 'cells': for (const k of ['cells', 'rail']) this.ammo[k] = Math.min(AMMO_MAX[k] * this.ammoMult(), (this.ammo[k] || 0) + AMMO_PICK[k] * 1.5); SFX.play('pickup'); UI.toast('+ENERGY CELLS', '#60c0ff'); break;
      case 'bullets': this.ammo.rifle = Math.min(AMMO_MAX.rifle * this.ammoMult(), (this.ammo.rifle || 0) + 30); SFX.play('pickup'); break;
      case 'luckybag': { this.hp = Math.min(this.maxHp, this.hp + 20); this.ki = Math.min(this.maxKi, this.ki + 30); for (const k in AMMO_MAX) this.ammo[k] = Math.min(AMMO_MAX[k] * this.ammoMult(), (this.ammo[k] || 0) + AMMO_PICK[k]); Progress.addXP(40); SFX.play('pickupBig'); UI.toast('LUCKY BAG — supplies and +40 XP', '#ffd080'); break; }
      case 'radar': { SFX.play('radarPing'); setTimeout(() => SFX.play('radarPing'), 700); setTimeout(() => SFX.play('radarPing'), 1400); const hid = Pickups.list.filter(q => q.type === 'dragonball' || q.type === 'intel');
        if (!hid.length) { UI.toast('DRAGON RADAR — nothing on this map', '#60ff80'); break; }
        UI.toast('DRAGON RADAR — ' + hid.length + ' signal' + (hid.length > 1 ? 's' : '') + ' marked', '#60ff80');
        hid.forEach(q => { const m = UI.marker(() => q.pos, q.type === 'dragonball' ? 'DRAGON BALL' : 'INTEL', '#ffa020'); const t = setInterval(() => { if (!Pickups.list.includes(q)) { m.remove(); clearInterval(t); } }, 500); }); break; }
      case 'dragonball': SFX.play('dragonBall'); Progress.collectDragonBall(p.data); break;
      case 'intel': SFX.play('pickupBig'); Progress.collectIntel(p.data); break;
    }
  }
  damage(dmg, point, dir, src, splash) {
    if (this.dead || this.invuln || G.state !== 'play') return false;
    if (this.iframes > 0) { if (!splash) UI.toast('DODGED', '#a0e0ff', 0.4); return false; }
    dmg *= G.difficultyDmgTaken || 1;
    this.shieldDelay = 3.2 - this.skill('shield') * 0.4; this.lastDamageT = G.time;
    if (this.shield > 0) { const a = Math.min(this.shield, dmg); this.shield -= a; dmg -= a; if (this.shield <= 0) SFX.play('shieldBreak'); }
    // Several hits landing together (a ring of shots, a slam and its shockwave) can hurt badly but never kill outright from good health.
    if (dmg < 5000) { if (G.time - (this.burstT ?? -9) > 0.35 || G.time < this.burstT) { this.burstT = G.time; this.burst = 0; } dmg = Math.min(dmg, Math.max(0, this.maxHp * 0.55 - this.burst)); this.burst += dmg; }
    if (dmg > 0) { this.hp -= dmg; G.damageFlash = Math.min(1, G.damageFlash + dmg / 30); SFX.play('hurt'); if (dmg >= 30) { G.freeze(0.05); shout('kenji', 'hurt'); } }
    else G.damageFlash = Math.min(0.5, G.damageFlash + 0.1);
    G.shake = Math.max(G.shake, 0.15);
    if (point) UI.damageDir(point);
    G.stats.damageTaken += dmg;
    if (this.hp <= 0) { this.hp = 0; this.die(); }
    return true;
  }
  die() {
    if (this.dead) return; this.dead = true; this.grapple = null; this.jetLoop.set(0);
    SFX.play('hurt'); G.onPlayerDeath && G.onPlayerDeath();
  }
  // back on his feet a few steps from where he fell: full health, a moment of safety, and room to breathe
  revive() {
    this.dead = false; this.hp = this.maxHp; this.shield = this.maxShield; this.ki = Math.max(this.ki, 60); this.iframes = 3; this.invuln = false; this.frozen = false; this.reloadT = 0; this.charge = 0;
    if (this.safe && this.safe.length) this.pos.copy(this.safe[0]); this.safe = []; this.vel.set(0, 0, 0); this.pitch = 0;
    Proj.clearHostileNear(this.pos, 40); const c = this.center(); FX.shockwave(this.pos.clone(), 14, 0x80c0ff, 0.5); FX.kiBurst(c, [0.5, 0.8, 1], 40, 12, 0.4); SFX.play('aura');
    for (const a of G.actors) if (!a.dead && hostile('player', a.team) && a.pos.distanceTo(this.pos) < 14) a.knock(a.center().sub(c).setY(0.4).normalize().multiplyScalar(18));
  }
  onHitConfirm(head, actor) { UI.hitMarker(head, false); SFX.play(head ? 'headshot' : 'hit'); if (head && actor) { const c = actor.center(); c.y += actor.height * 0.35; FX.star(c, 0xffffff, 1.1, 0.14); } }
  onKill(actor, kind) {
    UI.hitMarker(false, true); SFX.play('kill'); this.kills++; G.stats.kills++;
    this.multiKill = this.multiT > 0 ? this.multiKill + 1 : 1; this.multiT = 2;
    const bonus = this.multiKill >= 2 ? this.multiKill * 5 : 0;
    Progress.addXP(actor.xp + bonus, this.multiKill >= 3 ? `x${this.multiKill} MULTI-KILL` : null);
    this.ult = Math.min(100, this.ult + 4); this.ki = Math.min(this.maxKi, this.ki + 3);
    if (this.multiKill === 3) UI.toast('TRIPLE KILL', '#ffd040');
  }

  selectWeapon(id, instant) {
    if (!this.weapons.includes(id)) return;
    if (this.cur === id && !instant) return;
    this.vms[this.cur] && (this.vms[this.cur].visible = false);
    this.cur = id; this.vms[id].visible = true; this.swapT = instant ? 0 : 0.25; this.reloadT = 0; this.spinT = 0; this.charge = 0; if (!instant) SFX.play('swap');
    UI.weaponChanged && UI.weaponChanged(id);
  }
  cycleWeapon(d) { const list = this.weapons.slice().sort((a, b) => WEAPONS[a].slot - WEAPONS[b].slot); let i = list.indexOf(this.cur); i = (i + d + list.length) % list.length; this.selectWeapon(list[i]); }

  // ---------- Update ----------
  update(dt) {
    if (this.dead) { this.pos.y = Math.max(0, this.pos.y - dt); G.camera.position.copy(this.eyePos()); G.camera.position.y = Math.max(0.3, this.pos.y + 0.3); G.camera.rotation.z = damp(G.camera.rotation.z, 0.6, 3, dt); return; }
    const S = G.settings; const sens = (S.sensitivity || 1) * 0.0022;
    if (!this.frozen) { this.yaw -= Input.mdx * sens; this.pitch -= Input.mdy * sens * (S.invertY ? -1 : 1); }
    this.pitch = clamp(this.pitch, -1.55, 1.55);
    this.iframes -= dt; this.multiT -= dt; this.swapT -= dt; this.fireT -= dt;
    // regen
    this.shieldDelay -= dt; if (this.shieldDelay <= 0 && this.shield < this.maxShield) { if (this.shield <= 0.01) SFX.play('shieldUp'); this.shield = Math.min(this.maxShield, this.shield + (30 + 10 * this.skill('shield')) * dt); }
    this.ki = Math.min(this.maxKi, this.ki + (3 + 2 * this.skill('ki')) * dt);
    if (this.dashes < this.maxDash) { this.dashRecharge += dt; if (this.dashRecharge > 1.4) { this.dashes++; this.dashRecharge = 0; } }
    this.movement(dt);
    this.combat(dt);
    this.updateCamera(dt);
  }
  movement(dt) {
    const K = (c) => !this.frozen && Input.down(c);
    const fwd = V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = V3(); if (K('KeyW')) wish.add(fwd); if (K('KeyS')) wish.sub(fwd); if (K('KeyD')) wish.add(right); if (K('KeyA')) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize();
    const sprint = K('ShiftLeft') && K('KeyW') && !this.sliding;
    const crouchKey = K('ControlLeft') || K('KeyC');
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    // jump buffering / coyote
    if (!this.frozen && Input.hit('Space')) this.jumpBuf = 0.12; this.jumpBuf -= dt;
    if (this.grounded) this.coyote = 0.12; else this.coyote -= dt;
    // slide start
    if (crouchKey && this.grounded && !this.sliding && hspeed > 7.5 && (Input.hit('ControlLeft') || Input.hit('KeyC'))) {
      this.sliding = true; this.slideT = 1.0; const d = V3(this.vel.x, 0, this.vel.z).normalize(); this.vel.addScaledVector(d, 5); SFX.play('slide');
    }
    // ground pound
    if (G.wish !== 'fly' && crouchKey && !this.grounded && !this.pounding && (Input.hit('ControlLeft') || Input.hit('KeyC')) && this.pos.y > 1.5) { this.pounding = true; this.vel.set(this.vel.x * 0.2, -38, this.vel.z * 0.2); SFX.play('dash'); }
    if (this.sliding) { this.slideT -= dt; if (this.slideT <= 0 || !crouchKey || hspeed < 4) this.sliding = false; }
    const targetH = this.sliding || (crouchKey && this.grounded) ? 1.0 : this.standH;
    // stand up only if space above
    if (targetH > this.height) { const head = V3(this.pos.x, this.pos.y + this.standH - 0.05, this.pos.z); if (!G.world.solidAt(head)) this.height = Math.min(targetH, this.height + dt * 8); }
    else this.height = Math.max(targetH, this.height - dt * 8);
    // dash
    if (!this.frozen && (Input.hit('KeyQ') || Input.mousePressed[3] || Input.mousePressed[4]) && this.dashes > 0) {
      const d = wish.lengthSq() > 0 ? wish.clone() : fwd.clone(); this.dashes--; this.dashT = 0.16; this.iframes = 0.18 + 0.08 * this.skill('afterimage');
      this.vel.x = d.x * 26; this.vel.z = d.z * 26; if (!this.grounded) this.vel.y = Math.max(this.vel.y, 1.5);
      SFX.play('dash'); this.fovKick = 12; G.stats.dashes++; FX.speedLines(1);
      if (this.skill('afterimage') > 0) { const c = this.center(); FX.kiBurst(c, [0.5, 0.8, 1], 15, 3, 0.4); }
    }
    this.dashT -= dt;
    // grapple
    this.updateGrapple(dt);
    // acceleration
    const maxSpeed = this.sliding ? 0 : sprint ? 13.5 : (crouchKey && this.grounded) ? 4.5 : 9;
    if (this.grounded && !this.grapple) {
      if (this.jumpBuf > 0 && this.coyote > 0) this.jump();
      else if (this.sliding) { const fr = 1.2; this.vel.x *= Math.exp(-fr * dt); this.vel.z *= Math.exp(-fr * dt); this.vel.addScaledVector(wish, 6 * dt); }
      else if (this.dashT <= 0) { const k = Math.min(1, 14 * dt); this.vel.x += (wish.x * maxSpeed - this.vel.x) * k; this.vel.z += (wish.z * maxSpeed - this.vel.z) * k; }
    } else if (!this.grapple) {
      // air control: can add speed up to ~11, keeps existing momentum (slide-jumps, dashes)
      const ac = 22 * dt; const cur = V3(this.vel.x, 0, this.vel.z); const proj = cur.dot(wish);
      if (proj < 11) { this.vel.x += wish.x * ac; this.vel.z += wish.z * ac; }
      if (this.coyote > 0 && this.jumpBuf > 0) this.jump();
    }
    // wall jump
    if (!this.grounded && this.lastWall && this.jumpBuf > 0 && G.time - this.lastWall.t < 0.2 && this.coyote <= 0) {
      this.vel.x = this.lastWall.n.x * 9 + wish.x * 5; this.vel.z = this.lastWall.n.z * 9 + wish.z * 5; this.vel.y = 10; this.jumpBuf = 0; this.lastWall = null; SFX.play('jump'); this.tilt = 0.1;
    }
    // (jetpack removed: movement is ground, dash, grapple and wall-jump)
    this.jetting = false;
    this.jetLoop.set(this.jetting ? 0.25 : 0, 700 + this.vel.y * 20);
    if (this.grounded) this.fuel = Math.min(this.maxFuel, this.fuel + 45 * dt);
    else this.fuel = Math.min(this.maxFuel, this.fuel + (this.jetting ? 0 : 6) * dt);
    // gravity
    // the dragon's wish for flight (on foot only): once off the ground, hold JUMP to climb, SLIDE to sink, let go to hover
    if (G.wish === 'fly' && !(G.mission && G.mission.player) && !this.grounded && !this.grapple) { this.vel.y = damp(this.vel.y, ((K('Space') ? 1 : 0) - (crouchKey ? 1 : 0)) * 10, 6, dt); this.fuel = this.maxFuel; }
    else if (!this.grapple) this.vel.y -= (this.vel.y > 0 && !K('Space') ? 30 : 24) * dt * (G.gravScale ?? 1);
    this.airT = this.grounded ? 0 : (this.airT || 0) + dt;
    // integrate with substeps to avoid tunneling at high speed
    const steps = Math.ceil(this.vel.length() * dt / 0.3) || 1; const wasGround = this.grounded; const vyBefore = this.vel.y;
    let res, touched = false;
    for (let i = 0; i < steps; i++) {
      this.pos.addScaledVector(this.vel, dt / steps);
      res = G.world.collide(this.pos, this.vel, this.radius, this.height); touched = touched || res.ground;
      if (res.wallNormal && !res.ground) this.lastWall = { n: res.wallNormal, t: G.time };
    }
    // Landing in an early substep zeroes the fall, so the later substeps rest exactly on the surface and report no contact.
    // Taking only the last one made a running player count as airborne whenever a frame needed two substeps (below about
    // 30 fps, or 45 when sprinting): no ground friction, so letting go of the keys did not stop you.
    this.grounded = res.ground || (touched && this.vel.y <= 0);
    if (this.grounded && !wasGround) {
      this.landDip = clamp(-vyBefore * 0.012, 0, 0.25); if (vyBefore < -8) SFX.play('land');
      if (this.pounding) { this.pounding = false; this.groundPound(); }
    }
    if (this.grounded) this.pounding = false;
    if (this.grounded && this.pos.y > -1 && !((this.safeT -= dt) > 0)) { this.safeT = 0.5; (this.safe = this.safe || []).push(this.pos.clone()); if (this.safe.length > 8) this.safe.shift(); } // where to stand him up again
    if (this.pos.y < -20) { this.pos.copy(this.safe && this.safe[0] || V3(0, 5, 0)); this.vel.set(0, 0, 0); }
  }
  jump() {
    this.vel.y = 9.5; this.jumpBuf = 0; this.coyote = 0; this.grounded = false; SFX.play('jump');
    if (this.sliding) { this.sliding = false; const d = V3(this.vel.x, 0, this.vel.z); if (d.length() > 0) this.vel.addScaledVector(d.normalize(), 2); } // slide-hop
  }
  groundPound() {
    const c = this.pos.clone(); FX.shockwave(c, 9, 0x80c0ff, 0.45); FX.puff(c, 12, [0.6, 0.55, 0.5], 2); FX.kiBurst(c.clone().setY(0.5), [0.5, 0.8, 1], 30, 10, 0.4);
    SFX.play('thud'); G.shake = 0.5;
    Combat.radiusDamage(c, 7 + this.skill('kiai'), 55, 'player', this);
  }
  updateGrapple(dt) {
    if (!this.frozen && Input.mousePressed[2] && !this.grapple) {
      const o = this.eyePos(), d = this.forward(); const h = Combat.hitscan(o, d, 50, 'player', null);
      if (h.t < 50 && (h.col || h.actor || h.boss)) {
        this.grapple = { point: h.point.clone(), actor: h.actor || null, t: 0 }; SFX.play('grapple');
        if (!this.rope) { const geo = new THREE.CylinderGeometry(0.02, 0.02, 1, 4, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2); this.rope = new THREE.Mesh(geo, glowMat(0x60d0ff)); }
        G.scene.add(this.rope); G.stats.grapples++;
      } else SFX.play('empty');
    }
    if (this.grapple) {
      const g = this.grapple; g.t += dt;
      if (g.actor && !g.actor.dead) g.point.copy(g.actor.center());
      const to = g.point.clone().sub(this.center()); const dist = to.length();
      if (!Input.mouse[2] || dist < 2 || g.t > 2.5 || this.frozen) {
        if (g.actor && !g.actor.dead && dist < 3 && this.skill('grappleStrike') > 0) { // grapple strike kick
          g.actor.damage(60 + 30 * this.skill('grappleStrike'), g.actor.center(), to.normalize(), this, 'melee'); g.actor.knock(to.clone().normalize().multiplyScalar(14)); SFX.play('melee'); G.shake = 0.3; this.vel.multiplyScalar(-0.3); this.vel.y = 7;
        }
        this.grapple = null; G.scene.remove(this.rope); return;
      }
      to.normalize(); const pull = g.actor ? 55 : 48;
      this.vel.addScaledVector(to, pull * dt); this.vel.multiplyScalar(Math.exp(-1.2 * dt)); this.vel.y += 8 * dt;
      const sp = this.vel.length(); if (sp > 32) this.vel.multiplyScalar(32 / sp);
      const hand = this.eyePos().add(V3(Math.cos(this.yaw) * -0.3, -0.3, -Math.sin(this.yaw) * -0.3)); this.rope.position.copy(hand); this.rope.lookAt(g.point); this.rope.scale.set(1, 1, hand.distanceTo(g.point));
      this.rope.material.uniforms.uTime.value = G.time;
    }
  }
  // ---------- Combat ----------
  combat(dt) {
    if (this.frozen) return;
    for (const w of Object.keys(WEAPONS)) if (Input.hit(slotKey(WEAPONS[w]))) this.selectWeapon(w);
    if (Input.wheel) this.cycleWeapon(Input.wheel > 0 ? 1 : -1);
    if (Input.hit('KeyF')) this.melee();
    if (Input.hit('KeyG')) this.kiGrenade();
    if (Input.hit('KeyX') && this.skill('kiai') > 0) this.kiai();
    if (Input.hit('KeyV')) this.ultimate();
    const W = WEAPONS[this.cur]; if (this.swapT > 0) return;
    const fire = Input.mouse[0] && G.state === 'play';
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload(); return; }
    if (Input.hit('KeyR')) { this.startReload(); if (this.reloadT > 0) return; }
    const hasAmmo = () => !W.ammo || G.wish === 'arsenal' || (W.mag ? this.mag[this.cur] : this.ammo[W.ammo] || 0) >= (W.ammoCost || 1);
    if (fire && W.mag && !hasAmmo() && this.mag[this.cur] + (this.ammo[W.ammo] || 0) >= (W.ammoCost || 1)) { this.startReload(); return; }
    if (W.spin) { this.spinT = fire && hasAmmo() ? this.spinT + dt : Math.max(0, this.spinT - dt * 2); if (this.spinT < W.spin) return; }
    if (fire && !hasAmmo() && Input.mousePressed[0]) { SFX.play('empty'); UI.toast('OUT OF AMMO — KI GAUNTLET', '#ff6040', 0.9); if (this.weapons.includes('blaster')) this.selectWeapon('blaster'); return; } // dry: never leave him clicking an empty gun
    if (W.kind === 'rail' || W.kind === 'chargeOrb') {
      if (fire && hasAmmo() && this.fireT <= 0) { if (this.charge === 0) SFX.play('railCharge'); this.charge += dt; const c = this.muzzleWorld(); if (Math.random() < 0.6) FX.add.emit(c.x, c.y, c.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.2, 0.08 + this.charge * 0.1, 0, W.kind === 'rail' ? 0.3 : 1, W.kind === 'rail' ? 0.9 : 0.8, W.kind === 'rail' ? 1 : 0.3, 1); }
      else if (!fire && this.charge > 0) {
        if (W.kind === 'rail' && this.charge >= W.charge) this.fireRail(W); else if (W.kind === 'chargeOrb') this.fireOrb(W, Math.min(1.5, this.charge));
        this.charge = 0;
      }
      if (this.vms.rail.userData.coil) this.vms.rail.userData.coil.material.color.setHSL(0.52, 1, 0.3 + Math.min(1, this.charge / W.charge) * 0.5);
      return;
    }
    if (fire && this.fireT <= 0) {
      if (!hasAmmo()) return;
      this.fireT = 1 / (W.rate * (1 + 0.05 * this.skill('marksman')));
      if (G.wish === 'arsenal') { /* endless arsenal: nothing is spent */ } else if (W.mag) this.mag[this.cur] -= W.ammoCost || 1; else if (W.ammo) this.ammo[W.ammo] -= W.ammoCost || 1;
      this.fireWeapon(W);
    }
  }
  startReload() {
    const W = WEAPONS[this.cur]; if (!W.mag || this.reloadT > 0 || this.mag[this.cur] >= W.mag || !(this.ammo[W.ammo] > 0)) return;
    this.reloadDur = this.reloadT = W.reload / (1 + 0.1 * this.skill('marksman')); this.charge = 0; this.spinT = 0; SFX.play('reload');
  }
  finishReload() {
    const W = WEAPONS[this.cur]; const n = Math.min(W.mag - this.mag[this.cur], Math.floor(this.ammo[W.ammo] || 0));
    this.mag[this.cur] += n; this.ammo[W.ammo] -= n; this.reloadT = 0; SFX.play('reloadDone');
  }
  // which strip frame the viewmodel shows: reload sequence, firing frame, a cycling frame after single shots, idle
  vmFrame() {
    if (this.reloadT > 0) { const p = 1 - this.reloadT / this.reloadDur; return [2, 3, 4, 5, 6, 7][Math.min(5, Math.floor(p * 6))]; }
    const W = WEAPONS[this.cur], since = G.time - this.lastShot;
    if (since < (W.single ? 0.09 : Math.min(0.06, 0.5 / W.rate))) return 1;
    if (W.single && since < 0.3 && W.mag) return 2;
    return 0;
  }
  muzzleWorld() { const vm = this.vms[this.cur]; return vm.localToWorld(vm.userData.muzzle.clone()); }
  dmgMult() { return (1 + 0.1 * this.skill('marksman')) * (G.wishDamage || 1); }
  fireWeapon(W) {
    const o = this.eyePos(), f = this.forward(); const muzzle = this.muzzleWorld();
    const moving = Math.hypot(this.vel.x, this.vel.z) > 10 || !this.grounded;
    SFX.play(W.sfx); if (W.kind === 'flame') { this.vmLight.color.set(0xff8030); this.vmLight.intensity = 5 + Math.random() * 2; } else this.muzzleFlash(); G.stats.shots++; this.lastShot = G.time;
    if (W.kind === 'flame') {
      // the stream: a white-hot jet at the nozzle that slows, swells and reddens into rolling fire, with smoke off the end
      for (let i = 0; i < 11; i++) {
        const d = f.clone(); d.x += rand(-W.cone, W.cone) * 0.6; d.y += rand(-W.cone, W.cone) * 0.45; d.z += rand(-W.cone, W.cone) * 0.6; d.normalize(); const sp = rand(19, 28), hot = Math.random();
        const vx = d.x * sp + this.vel.x * 0.6, vy = d.y * sp + this.vel.y * 0.3, vz = d.z * sp + this.vel.z * 0.6, life = rand(0.5, 0.78);
        // body of the fire: opaque orange-to-red tongues (alpha blended so they keep their colour instead of adding up to white)
        if (i < 8) FX.smoke.emit(muzzle.x, muzzle.y, muzzle.z, vx, vy, vz, life, 0.4, rand(3.0, 5.2), 1, 0.3 + hot * 0.34, 0.02 + hot * 0.06, 0.9, -4, 0.9);
        // glow: a thin additive layer for heat
        else FX.add.emit(muzzle.x, muzzle.y, muzzle.z, vx, vy, vz, life * 0.8, 0.3, rand(1.8, 3.0), 0.9, 0.36 + hot * 0.2, 0.03, 0.35, -4, 0.9);
      }
      { const d = f.clone(), sp = rand(34, 40); FX.add.emit(muzzle.x, muzzle.y, muzzle.z, d.x * sp, d.y * sp, d.z * sp, 0.12, 0.22, 0.5, 1, 0.8, 0.35, 0.55, 0, 1); } // yellow jet at the nozzle
      if (Math.random() < 0.5) { const e = muzzle.clone().addScaledVector(f, rand(8, 12)); FX.smoke.emit(e.x, e.y + 0.4, e.z, f.x * 3 + rand(-1, 1), rand(1.5, 3), f.z * 3 + rand(-1, 1), rand(0.7, 1.2), 0.8, 2.6, 0.16, 0.15, 0.14, 0.45, -0.6, 1); }
      this.flameN = (this.flameN || 0) + 1; if (this.flameN % 3 === 0) FX.flash(o.clone().addScaledVector(f, 5), 0xff7a20, 9, 0.14, 16);
      // damage: a fan of short rays; each thing in the cone burns once per tick, less at the end of the stream
      const seen = new Set(); let any = false;
      for (let i = 0; i < 7; i++) {
        const d = f.clone(); if (i) { d.x += rand(-W.cone, W.cone); d.y += rand(-W.cone, W.cone) * 0.6; d.z += rand(-W.cone, W.cone); d.normalize(); }
        const h = Combat.hitscan(o, d, W.range, 'player', null); const key = h.actor || h.boss || h.structure || (h.col && h.col.dd);
        if (!key) { if (h.col && Math.random() < 0.5) { FX.add.emit(h.point.x, h.point.y, h.point.z, rand(-1.5, 1.5), rand(1, 3), rand(-1.5, 1.5), rand(0.3, 0.5), 0.6, 0.1, 1, rand(0.4, 0.7), 0.1, 1, -2, 1); if (h.point.y < 0.4 && Math.random() < 0.15) FX.scorch(h.point, rand(1.2, 2)); } continue; }
        if (seen.has(key)) continue; seen.add(key); any = true;
        const mech = h.actor && /rrRobot|rrTank|rrDrone|rrHeli/.test(h.actor.type); // steel does not catch fire
        const dmg = W.dmg * this.dmgMult() * (1 - 0.45 * h.t / W.range) * (mech ? 0.4 : 1);
        h.head = false; Combat.applyHit(h, dmg, d, 'player', this, 'fire');
        if (h.actor && !mech && h.actor.ignite) h.actor.ignite(W.burn * this.dmgMult(), W.burnT, this);
      }
      if (any) G.stats.hits++;
      this.recoil += 0.004; this.kick = 0.015;
    } else if (W.kind === 'hitscan') {
      const n = W.pellets || 1; const spr = W.spread * (moving && n === 1 ? 1.8 : 1);
      for (let i = 0; i < n; i++) {
        const d = f.clone(); d.x += rand(-spr, spr); d.y += rand(-spr, spr); d.z += rand(-spr, spr); d.normalize();
        const h = Combat.hitscan(o, d, 300, 'player', null); const r = Combat.applyHit(h, W.dmg * this.dmgMult(), d, 'player', this, 'bullet');
        if (i < 4 || Math.random() < 0.4) FX.tracer(muzzle, h.point, W.tracer, n > 1 ? 0.02 : 0.025, 0.05);
        if (r === 'head' || r === 'body') G.stats.hits++;
      }
      this.recoil += n > 1 ? 0.12 : 0.025; this.kick = n > 1 ? 0.12 : 0.04; this.pitch += n > 1 ? 0.02 : 0.004;
    } else if (W.kind === 'proj') {
      const tgt = Combat.hitscan(o, f, 200, 'player', null).point;
      for (let i = 0; i < (W.pellets || 1); i++) {
        const d = tgt.clone().sub(muzzle).normalize(); if (W.spread) { d.x += rand(-W.spread, W.spread); d.y += rand(-W.spread, W.spread); d.z += rand(-W.spread, W.spread); d.normalize(); }
        Proj.spawn({ pos: muzzle, vel: d.multiplyScalar(W.speed), team: 'player', dmg: W.dmg * this.dmgMult(), radius: W.explode ? 0.4 : 0.3, size: W.size || (W.explode ? 0.35 : 0.14), color: W.color, explode: W.explode || 0, homing: W.homing || 0, owner: this, kind: W.explode ? 'explosive' : 'ki', life: W.life || 3, isRocket: W === WEAPONS.rocket });
      }
      this.recoil += W.explode ? 0.1 : 0.015; this.kick = W.explode ? 0.12 : 0.03;
    }
  }
  // beams and the rail hit objective structures too. A structure's own collision box stops the ray at its skin, hence the slack.
  rayStructures(o, f, len, rad, dmg) {
    for (const st of G.structures || []) { if (st.dead || !hostile('player', st.team)) continue; for (const [c, r] of st.spheres()) { const t = c.clone().sub(o).dot(f); if (t > 0 && t - r < len + 0.5 && o.clone().addScaledVector(f, t).distanceTo(c) < r + rad) { st.damage(dmg, c); break; } } }
  }
  fireRail(W) {
    if (W.mag && G.wish !== 'arsenal') this.mag[this.cur] -= 1; this.fireT = 1 / W.rate; this.lastShot = G.time;
    const o = this.eyePos(), f = this.forward(); const muzzle = this.muzzleWorld(); SFX.play('rail'); this.muzzleFlash(); G.stats.shots++;
    const wh = G.world.raycast(o, f, 300); const end = wh ? wh.point : o.clone().addScaledVector(f, 300); const maxT = wh ? wh.t : 300;
    // pierce all actors & bosses along ray
    for (const a of G.actors) { if (a.dead || !hostile('player', a.team)) continue; const c = a.center(); const t = c.clone().sub(o).dot(f); if (t < 0 || t > maxT) continue; const p = o.clone().addScaledVector(f, t); if (p.distanceTo(c) < a.radius + 0.5) { const head = p.distanceTo(a.headPos()) < a.headR + 0.15; a.damage(W.dmg * this.dmgMult() * (head ? 1.5 : 1), p, f, this, 'beam', head); G.stats.hits++; } }
    for (const b of G.bosses) { if (b.dead) continue; for (const h of b.hitboxes) { if (h.part && h.part.dead) continue; const c = h.world(); const t = c.clone().sub(o).dot(f); if (t < 0 || t > maxT) continue; if (o.clone().addScaledVector(f, t).distanceTo(c) < h.r) { b.damage(W.dmg * this.dmgMult() * h.mult, c, h); break; } } }
    this.rayStructures(o, f, maxT, 0, W.dmg * this.dmgMult());
    if (wh && wh.col && wh.col.dd) G.world.damageProp(wh.col.dd, W.dmg, wh.point);
    FX.tracer(muzzle, end, 0x40e0ff, 0.09, 0.35); FX.tracer(muzzle, end, 0xffffff, 0.03, 0.2); FX.kiBurst(end, [0.4, 0.9, 1], 20, 8, 0.3); FX.flash(end, 0x40e0ff, 20, 0.2, 12);
    this.recoil += 0.15; this.kick = 0.2; this.pitch += 0.03; G.shake = Math.max(G.shake, 0.12);
  }
  fireOrb(W, c) {
    const cost = G.wish === 'arsenal' ? 0 : W.ammoCost || 1; if (this.mag[this.cur] < cost) return; this.mag[this.cur] -= cost; this.fireT = 1 / W.rate; this.lastShot = G.time;
    const k = 0.4 + c / 1.5 * 1.6; const o = this.eyePos(), f = this.forward(); const muzzle = this.muzzleWorld();
    const tgt = Combat.hitscan(o, f, 200, 'player', null).point; const d = tgt.clone().sub(muzzle).normalize();
    Proj.spawn({ pos: muzzle, vel: d.multiplyScalar(W.speed), team: 'player', dmg: W.dmg * k * this.dmgMult(), radius: 0.3 + k * 0.4, size: 0.2 + k * 0.4, color: W.color, explode: 2.5 + k * 2.5, owner: this, kind: 'explosive', life: 4, pierce: k > 1.6 ? 3 : 0 });
    SFX.play('plasma'); this.muzzleFlash(); this.recoil += 0.1 * k; this.kick = 0.1 * k; G.stats.shots++;
  }
  muzzleFlash() { const fl = this.vms[this.cur].userData.flash; fl.rotation.z = (Math.random() * 4 | 0) * Math.PI / 2; fl.scale.setScalar([0.85, 1, 1.2][Math.random() * 3 | 0]); this.flashT = 0.04; this.vmLight.color.set(this.vms[this.cur].userData.glow); this.vmLight.intensity = 6; }
  melee() {
    if (this.meleeT > G.time) return; this.meleeT = G.time + 0.45;
    const o = this.eyePos(), f = this.forward(); SFX.play('melee'); this.kick = -0.25; if (Math.random() < 0.45) shout('kenji', 'kiai');
    // finisher on staggered enemies within reach
    let best = null, bd = 3.2 + (this.dashT > 0 ? 1.5 : 0);
    for (const a of G.actors) { if (a.dead || !hostile('player', a.team)) continue; const to = a.center().sub(o); const d = to.length(); if (d < bd && to.normalize().dot(f) > 0.5) { bd = d; best = a; } }
    if (best) {
      if (best.stagger) { // brutal ki finisher
        best.damage(9999, best.center(), f, this, 'melee'); SFX.play('smash'); this.iframes = 0.6; FX.kiBurst(best.center(), [1, 0.8, 0.3], 40, 10, 0.5); G.shake = 0.4; FX.star(best.center(), 0xfff0b0, 4, 0.25); FX.impactFrame(); shout('kenji', 'ha'); UI.shout('HAAA!'); SFX.play('explosion', best.pos, 0.5); UI.toast('FINISHER', '#ffb040', 0.6); G.stats.finishers++;
      } else { best.damage(45 + 15 * this.skill('kiai'), best.center(), f, this, 'melee'); best.knock(f.clone().setY(0.4).multiplyScalar(10)); FX.kiBurst(best.center(), [0.6, 0.8, 1], 12, 5, 0.3); G.shake = 0.15; FX.star(best.center(), 0xd0e8ff, 2.2, 0.16); }
    }
    for (const b of G.bosses) { if (b.dead) continue; for (const h of b.hitboxes) if (!(h.part && h.part.dead) && h.world().distanceTo(o) < h.r + 3) { b.damage(60 * h.mult, h.world(), h); break; } }
    this.rayStructures(o, f, 2.6, 0.4, 60);
    const h = G.world.raycast(o, f, 2.5); if (h && h.col && h.col.dd) G.world.damageProp(h.col.dd, 80, h.point);
  }
  kiGrenade() {
    if (this.ki < 30) { UI.toast('NOT ENOUGH KI', '#40b0ff', 0.6); return; } this.ki -= 30;
    const o = this.eyePos(), f = this.forward(); SFX.play('kiShot'); shout('kenji', 'kiai');
    Proj.spawn({ pos: o.clone().addScaledVector(f, 0.8), vel: f.clone().multiplyScalar(28).add(V3(0, 5, 0)).add(this.vel.clone().multiplyScalar(0.5)), team: 'player', dmg: 110, radius: 0.35, size: 0.35, color: 0x60c0ff, explode: 6, gravity: 18, owner: this, kind: 'explosive', life: 2.5 });
  }
  kiai() {
    if (this.ki < 40) { UI.toast('NOT ENOUGH KI', '#40b0ff', 0.6); return; } this.ki -= 40;
    const c = this.center(); const r = 8 + 2 * this.skill('kiai'); const n = Proj.clearHostileNear(c, r);
    FX.sphereBlast(c, r, 0x90d0ff, 0.4); FX.shockwave(this.pos, r, 0x90d0ff, 0.4); SFX.play('thud'); SFX.play('clash', null, 0.8); creature(this.pos, 'ally', 0.6, 'roar');
    for (const a of G.actors) if (!a.dead && hostile('player', a.team) && a.center().distanceTo(c) < r) { a.knock(a.center().sub(c).setY(0.5).normalize().multiplyScalar(16)); a.damage(25, a.center(), null, this, 'melee'); }
    if (n > 0) UI.toast(`${n} SHOTS DEFLECTED`, '#90d0ff', 0.8);
  }
  ultimate() {
    if (!Progress.has('ultimate')) return;
    if (this.ult < 100) { UI.toast('LAST LINE NOT CHARGED', '#ffd040', 0.6); return; }
    this.ult = 0; const self = this; this.invuln = true; G.stats.ults++;
    UI.toast('— LAST LINE —', '#ffe060', 1.5);
    Tasks.run((function* () {
      FX.chargeUp(() => self.muzzleWorld(), 0.6, [0.5, 0.8, 1], 1.5); SFX.play('aura'); SFX.play('kameCharge', null, 0.8); shout('kenji', 'charge'); yield 0.6;
      const from = self.muzzleWorld(); const h = FX.beam(from, from.clone().addScaledVector(self.forward(), 120), 1.6, 0x60b0ff, 2.6); SFX.play('beam'); FX.impactFrame(true); FX.speedLines(1.2); shout('kenji', 'beam'); UI.shout('LAST LINE!!', '#9fd8ff');
      let t = 0; while (t < 2.5) {
        t += G.dt; const o = self.eyePos(), f = self.forward(); h.from.copy(self.muzzleWorld()); const wh = G.world.raycast(o, f, 150); const end = wh ? wh.point : o.clone().addScaledVector(f, 150); h.to.copy(end);
        G.shake = Math.max(G.shake, 0.25); self.pitch += 0.002 * Math.sin(t * 30);
        for (const a of G.actors) { if (a.dead || !hostile('player', a.team)) continue; const c = a.center(); const tt = c.clone().sub(o).dot(f); if (tt < 0 || tt > o.distanceTo(end)) continue; if (o.clone().addScaledVector(f, tt).distanceTo(c) < 2.4) a.damage(400 * G.dt * (1 + 0.5 * self.skill('ultimate')), c, f, self, 'beam'); }
        for (const b of G.bosses) { if (b.dead) continue; for (const hb of b.hitboxes) { if (hb.part && hb.part.dead) continue; const c = hb.world(); const tt = c.clone().sub(o).dot(f); if (tt > 0 && tt - hb.r < o.distanceTo(end) + 0.5 && o.clone().addScaledVector(f, tt).distanceTo(c) < hb.r + 1.6) { b.damage(260 * G.dt * hb.mult * (1 + 0.5 * self.skill('ultimate')), c, hb); break; } } }
        self.rayStructures(o, f, o.distanceTo(end), 1.2, 260 * G.dt * (1 + 0.5 * self.skill('ultimate')));
        if (wh && wh.col && wh.col.dd) G.world.damageProp(wh.col.dd, 300 * G.dt, end);
        if (Math.random() < 0.3) FX.explosion(end, 2.5, { silent: Math.random() < 0.7, noDebris: true });
        yield null;
      }
      self.invuln = false;
    })());
  }
  // ---------- Camera & viewmodel ----------
  updateCamera(dt) {
    const cam = G.camera; const S = G.settings;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && hs > 1 && !this.sliding) this.bobT += dt * hs * 0.9;
    const bob = this.grounded && !this.sliding ? Math.sin(this.bobT) * 0.04 * Math.min(1, hs / 9) : 0;
    this.landDip = damp(this.landDip, 0, 8, dt);
    // steps and kerbs lift the body in one frame; the eyes follow smoothly
    const rise = this.pos.y - (this.lastY ?? this.pos.y); this.lastY = this.pos.y;
    if (this.grounded && !this.jetting && Math.abs(rise) > 0.08 && Math.abs(rise) < 0.8) this.stepOff = clamp((this.stepOff || 0) - rise, -0.8, 0.8); this.stepOff = damp(this.stepOff || 0, 0, 13, dt);
    const ep = this.eyePos(); cam.position.set(ep.x, ep.y + this.stepOff + bob - this.landDip, ep.z);
    // shake
    if (G.shake > 0) { const s = G.shake * (S.shake ?? 1) * 0.2; cam.position.x += rand(-s, s); cam.position.y += rand(-s, s); cam.position.z += rand(-s, s); G.shake = Math.max(0, G.shake - dt * 2.2); }
    this.recoil = damp(this.recoil, 0, 10, dt); this.kick = damp(this.kick, 0, 12, dt);
    const strafe = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
    this.tilt = damp(this.tilt, (this.sliding ? 0.08 : 0) - strafe * 0.012 + (this.jetting ? 0 : 0), 8, dt);
    cam.rotation.set(this.pitch + this.recoil * 0.3, this.yaw, this.tilt);
    // FOV
    this.fovKick = damp(this.fovKick, 0, 5, dt);
    const sprinting = Input.down('ShiftLeft') && hs > 10;
    const fov = (S.fov || 95) + (sprinting ? 6 : 0) + (this.sliding ? 8 : 0) + this.fovKick + Math.min(10, Math.max(0, hs - 14) * 0.6);
    cam.fov = damp(cam.fov, fov, 8, dt); cam.updateProjectionMatrix();
    // viewmodel
    const vm = this.vms[this.cur]; const swayX = clamp(-Input.mdx * 0.0006, -0.05, 0.05), swayY = clamp(Input.mdy * 0.0006, -0.05, 0.05);
    this.vmSway = this.vmSway || V3(); this.vmSway.x = damp(this.vmSway.x, swayX, 10, dt); this.vmSway.y = damp(this.vmSway.y, swayY, 10, dt);
    const bobX = Math.cos(this.bobT * 0.5) * 0.018 * Math.min(1, hs / 9), bobY = Math.abs(Math.sin(this.bobT * 0.5)) * 0.018 * Math.min(1, hs / 9);
    const swap = Math.max(0, this.swapT) * 1.5;
    // sprite viewmodel: anchored bottom-right; bob, sway, recoil and sprint are 2D offsets / roll (no 3D tilt on a flat sprite)
    const half = Math.tan(G.camera.fov * Math.PI / 360) * -VM_Z, scr = half * 2 * (G.camera.aspect < 1.2 ? G.camera.aspect / 1.2 : 1);
    vm.userData.setFrame(this.vmFrame());
    const sc = vm.userData.ch * VM_PX * scr; vm.scale.setScalar(sc);
    const ax = -vm.userData.muzzle.x * sc, ay = -half + VM_FLOOR * half * 2 - 0.035 * sc; // barrel tip under the crosshair, standing on the HUD panel
    vm.position.set(ax + bobX * 2 + this.vmSway.x * 1.4 + (sprinting ? 0.07 : 0) + this.kick * 0.3, ay - bobY * 2.2 - swap * 0.8 + this.vmSway.y * 1.4 - (sprinting ? 0.1 : 0) - this.landDip * 0.4 - this.kick * 0.6, VM_Z);
    vm.rotation.set(0, 0, (sprinting ? -0.22 : 0) + (this.sliding ? 0.12 : 0) - this.vmSway.x * 1.2 - this.kick * 0.6);
    vm.userData.mat.color.setScalar(this.flashT > 0 ? 1.45 : 1);
    if (this.charge > 0) { vm.position.x += rand(-0.004, 0.004); vm.position.y += rand(-0.004, 0.004); }
    this.flashT -= dt; if (this.flashT <= 0) vm.userData.flash.visible = false;
    this.vmLight.intensity = damp(this.vmLight.intensity, 0, 25, dt);
  }
}
