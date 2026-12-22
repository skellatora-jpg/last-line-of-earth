// Actors: sprite-based soldiers, creatures, allies, civilians with lightweight squad AI.
import { THREE, G, rand, randi, pick, clamp, V3, angleWrap } from './core.js';
import { SpriteBody, FRAMES, pickSprite, lookOf } from './sprites.js';
import { FX } from './fx.js';
import { SFX, creature, shout } from './audio.js';
import { Proj, Combat, Pickups, hostile, isFriendly } from './combat.js';

// ---------- Archetypes ----------
// weapon: {kind:'ki'|'bullet'|'orb'|'rocket'|'melee'|'beam', dmg, rate, burst, burstGap, speed, spread, color, explode, homing}
export const TYPES = {
  ffSoldier: { sprite: 'ffSoldier', blink: [6, 12], blinkChance: 0.35, hp: 40, speed: 5.5, team: 'ff', ai: 'gunner', range: [10, 26], xp: 10, vox: 'ffSoldier', weapon: { kind: 'ki', dmg: 7, rate: 1.6, burst: 3, burstGap: 0.16, speed: 34, spread: 0.05, color: 0xff60ff } },
  ffHeavy: { sprite: 'ffHeavy', hp: 170, speed: 3.4, team: 'ff', ai: 'heavy', range: [6, 18], xp: 30, vox: 'ffHeavy', radius: 0.75, height: 2.5, weapon: { kind: 'orb', dmg: 22, rate: 2.4, burst: 1, speed: 20, spread: 0.02, color: 0xff8030, explode: 3 } },
  ffElite: { sprite: 'ffElite', blink: [2.8, 6], hp: 130, speed: 9, team: 'ff', ai: 'flyer', range: [12, 28], xp: 45, vox: 'ffElite', weapon: { kind: 'ki', dmg: 8, rate: 2.2, burst: 7, burstGap: 0.07, speed: 30, spread: 0.22, color: 0xff40a0, fan: true } },
  saibaman: { sprite: 'saibaman', hp: 26, speed: 10, team: 'ff', ai: 'rusher', xp: 8, vox: 'saibaman', radius: 0.4, height: 1.3, weapon: { kind: 'melee', dmg: 12, rate: 0.8 } },
  rrTrooper: { sprite: 'rrTrooper', hp: 45, speed: 5.5, team: 'rr', ai: 'gunner', range: [10, 30], xp: 10, vox: 'rrTrooper', weapon: { kind: 'bullet', dmg: 6, rate: 1.4, burst: 4, burstGap: 0.1, speed: 70, spread: 0.035, color: 0xffd060 } },
  rrRobot: { sprite: 'rrRobot', hp: 240, speed: 3, team: 'rr', ai: 'heavy', range: [8, 26], xp: 35, vox: 'rrRobot', radius: 0.7, height: 2.3, headMult: 1.5, weapon: { kind: 'rocket', dmg: 18, rate: 2.6, burst: 2, burstGap: 0.35, speed: 22, spread: 0.06, color: 0xff5020, explode: 3.5, homing: 1.2 } },
  gpOfficer: { sprite: 'gpOfficer', hp: 90, speed: 6, team: 'ally', ai: 'gunner', range: [8, 26], xp: 0, vox: 'ally', weapon: { kind: 'ki', dmg: 9, rate: 1.2, burst: 3, burstGap: 0.14, speed: 45, spread: 0.04, color: 0x40e0ff } },
  resistance: { sprite: 'resistance', hp: 70, speed: 6, team: 'ally', ai: 'gunner', range: [8, 26], xp: 0, vox: 'ally', weapon: { kind: 'bullet', dmg: 7, rate: 1.3, burst: 4, burstGap: 0.1, speed: 70, spread: 0.04, color: 0xffe080 } },
  rrLoyal: { sprite: 'rrTrooper', hp: 70, speed: 6, team: 'ally', ai: 'gunner', range: [8, 26], xp: 0, vox: 'ally', weapon: { kind: 'bullet', dmg: 7, rate: 1.3, burst: 4, burstGap: 0.1, speed: 70, spread: 0.04, color: 0xffe080 } },
  saiyan: { sprite: 'saiyan', blink: [5, 9], hp: 900, speed: 12, team: 'ally', ai: 'flyer', range: [6, 22], xp: 0, vox: 'ally', hero: true, weapon: { kind: 'ki', dmg: 30, rate: 0.9, burst: 6, burstGap: 0.06, speed: 55, spread: 0.12, color: 0xffe040, explode: 2.2 } },
  namekian: { sprite: 'namekian', hp: 500, speed: 7, team: 'ally', ai: 'gunner', range: [8, 24], xp: 0, vox: 'ally', hero: true, weapon: { kind: 'ki', dmg: 25, rate: 1.5, burst: 2, burstGap: 0.3, speed: 50, spread: 0.02, color: 0xffff80, explode: 2.5 } },
  rrBazooka: { sprite: 'rrBazooka', hp: 55, speed: 4.6, team: 'rr', ai: 'gunner', range: [14, 34], xp: 16, vox: 'rrTrooper', weapon: { kind: 'rocket', dmg: 20, rate: 3.4, burst: 1, speed: 24, spread: 0.03, color: 0xff7030, explode: 3.2 } },
  rrTank: { sprite: 'rrTank', hp: 520, speed: 2.4, team: 'rr', ai: 'heavy', range: [12, 40], xp: 60, vox: 'rrRobot', radius: 1.7, height: 2.6, headMult: 1, weapon: { kind: 'rocket', dmg: 26, rate: 3.0, burst: 1, speed: 30, spread: 0.02, color: 0xffa040, explode: 4 } },
  rrHeli: { sprite: 'rrHeli', hp: 320, speed: 7, team: 'rr', ai: 'flyer', alt: [9, 14], range: [16, 40], xp: 50, vox: 'rrRobot', radius: 1.6, height: 2.2, headMult: 1, weapon: { kind: 'rocket', dmg: 16, rate: 2.8, burst: 2, burstGap: 0.3, speed: 30, spread: 0.05, color: 0xff6020, explode: 3, homing: 0.8 } },
  rrDrone: { sprite: 'rrDrone', hp: 32, speed: 8, team: 'rr', ai: 'flyer', range: [10, 26], xp: 12, vox: 'rrRobot', radius: 0.5, height: 1.0, headMult: 1, weapon: { kind: 'ki', dmg: 5, rate: 1.6, burst: 3, burstGap: 0.12, speed: 60, spread: 0.03, color: 0xff2010 } },
  civilian: { sprite: 'civilian', hp: 25, speed: 4.5, team: 'civ', ai: 'civilian', xp: 0, vox: 'ally' },
};

let actorId = 0;
export class Actor {
  constructor(typeName, pos, opts = {}) {
    const T = TYPES[typeName]; this.T = T; this.type = typeName; this.id = actorId++;
    this.team = opts.team || T.team; this.hp = this.maxHp = Math.round(T.hp * (opts.hpMult || 1) * (!isFriendly(this.team) && this.team !== 'civ' ? G.difficultyHp || 1 : 1));
    this.pos = pos.clone(); this.vel = V3(); this.facing = rand(-Math.PI, Math.PI);
    this.radius = T.radius || 0.45; this.height = T.height || 1.85; if (T.ai !== 'flyer' && !opts.passive && G.world) G.world.settle(this.pos, this.radius, this.height); // never start inside a wall
    this.headR = this.height * 0.12; this.headMult = T.headMult ?? 2;
    this.sprite = opts.sprite || pickSprite(T.sprite); this.body = new SpriteBody(this.sprite, 0, opts.scale || 1); G.scene.add(this.body.group);
    const lookW = lookOf(this.sprite).weapon; if (lookW) this.T = { ...T, weapon: lookW };  // a look can carry its own gun (the resistance rocketeer)
    this.canBlink = !!T.blink && Math.random() < (T.blinkChance ?? 1); this.blinkT = rand(2, 5);
    this.dead = false; this.removed = false; this.state = 'idle'; this.target = null; this.thinkT = rand(0, 0.5);
    this.fireT = rand(0.5, 2); this.burstLeft = 0; this.burstT = 0; this.animT = 0; this.walkDist = 0; this.painT = 0; this.deathT = 0;
    this.moveGoal = null; this.strafeDir = Math.random() < 0.5 ? 1 : -1; this.strafeT = 0; this.grounded = true; this.stuckT = 0;
    this.fly = T.ai === 'flyer'; this.altitude = this.fly ? (T.alt ? rand(T.alt[0], T.alt[1]) : rand(4, 9)) : 0; if (this.fly) this.pos.y = Math.max(this.pos.y, 3);
    this.name = opts.name || null; this.leash = opts.leash || null; this.squad = opts.squad || null;
    this.follow = opts.follow || null; this.followOffset = opts.followOffset || V3(rand(-4, 4), 0, rand(-4, 4));
    this.goal = opts.goal || null; this.onDeath = opts.onDeath || null; this.onArrive = opts.onArrive || null;
    this.invuln = !!opts.invuln; this.passive = !!opts.passive; this.hero = !!(opts.hero || T.hero);
    this.stagger = false; this.alertPlayed = false; this.lastAttacker = null; this.selfDestruct = 0; this.knockV = V3();
    this.xp = T.xp; this.tags = opts.tags || [];
    if (this.hero) { this.body.tint.setRGB(1.05, 1.05, 1.05); }
    G.actors.push(this); if (G.stats && this.team !== 'civ' && hostile(this.team, 'player')) G.stats.enemies = (G.stats.enemies || 0) + 1;
  }
  center() { return V3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
  headPos() { return V3(this.pos.x, this.pos.y + this.height * 0.9, this.pos.z); }
  hitSphere(p, r) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z; if (dx * dx + dz * dz > (this.radius + r) * (this.radius + r)) return false;
    return p.y > this.pos.y - r && p.y < this.pos.y + this.height + r;
  }
  knock(v) { if (this.T.ai === 'heavy') v.multiplyScalar(0.3); this.knockV.add(v); }
  // set alight: keeps taking fire damage for a few seconds (flamethrower)
  ignite(dps, secs, src) { this.burnT = Math.max(this.burnT || 0, secs); this.burnDps = dps; this.burnSrc = src; }
  burnTick(dt) {
    this.burnT -= dt; this.burnAcc = (this.burnAcc || 0) + dt; const c = this.center(), r = this.radius;
    if (Math.random() < dt * 34) FX.add.emit(c.x + rand(-r, r), this.pos.y + rand(0.15, 0.95) * this.height, c.z + rand(-r, r), rand(-0.5, 0.5), rand(1.6, 3.2), rand(-0.5, 0.5), rand(0.3, 0.5), 0.55, 0.05, 1, rand(0.45, 0.8), 0.1, 1, -2, 1);
    if (Math.random() < dt * 5) FX.puff(c.clone().setY(this.pos.y + this.height), 1, [0.18, 0.17, 0.16], 0.9);
    if (this.burnAcc >= 0.25) { this.burnAcc = 0; this.damage(this.burnDps * 0.25, c, null, this.burnSrc, 'fire'); }
  }
  damage(dmg, point, dir, src, kind = 'bullet', head = false) {
    if (this.dead) return;
    if (this.invuln) { this.body.flash(0.03); return; }
    if (this.hero) dmg *= 0.25;
    if (G.wish === 'onehit' && src && src === G.player && this.team !== 'civ' && !isFriendly(this.team)) dmg = Math.max(dmg, this.hp + 1); // the dragon's wish
    this.hp -= dmg; this.body.flash(); this.lastAttacker = src;
    const look = lookOf(this.sprite); if (point) FX.blood(point, Math.min(12, 3 + dmg / 4), look.blood);
    if ((src && src === G.player)) { G.player.onHitConfirm(head, this); this.aware = true; if (!this.target || Math.random() < 0.5) this.target = G.player; if (!this.spotted) { this.spotted = true; G.onSpotted && G.onSpotted(this); } }
    else if (src && src.team && hostile(this.team, src.team) && !this.target) this.target = src;
    if (this.hp <= 0) { if ((src && src === G.player)) G.freeze(kind === 'melee' ? 0.09 : dmg >= 60 ? 0.05 : 0); this.die(dmg, dir, src, kind); return; }
    if ((src && src === G.player) && kind === 'melee') G.freeze(0.05);
    // stagger state: Doom-style finisher window
    if (!this.hero && !isFriendly(this.team) && this.hp < this.maxHp * 0.22 && !this.stagger && this.T.ai !== 'civilian') { this.stagger = true; this.staggerT = 4; }
    if (Math.random() < 0.45 || dmg > 20) { this.painT = 0.18; creature(this.pos, this.T.vox, 0.7, 'pain'); }
  }
  die(dmg, dir, src, kind) {
    this.dead = true; this.hp = 0; this.deathT = 0; this.stagger = false;
    const look = lookOf(this.sprite);
    const overkill = dmg > this.maxHp * 0.9 || kind === 'explosive';
    this.deathStyle = kind === 'beam' || kind === 'kiburst' ? 'dissolve' : overkill && this.T.ai !== 'heavy' && Math.random() < 0.7 ? 'gib' : 'fall';
    if (this.sprite.startsWith('rrRobot') || this.sprite === 'rrTank' || this.sprite === 'rrDrone' || this.sprite === 'rrHeli') this.deathStyle = 'explode';
    creature(this.pos, this.T.vox, 1, 'death');
    if (this.deathStyle === 'gib') { // Build-engine style gib burst
      const c = this.center(); FX.blood(c, 40, look.blood);
      for (let i = 0; i < 8; i++) FX.debris.spawn(c, V3(rand(-7, 7), rand(4, 12), rand(-7, 7)), rand(0.15, 0.35), new THREE.Color(look.blood[0], look.blood[1], look.blood[2]).getHex());
      for (let i = 0; i < 4; i++) FX.debris.spawn(c, V3(rand(-6, 6), rand(4, 10), rand(-6, 6)), rand(0.15, 0.3), parseInt((look.armor || '#888888').slice(1), 16));
      this.body.group.visible = false; SFX.play('debris', c);
    } else if (this.deathStyle === 'dissolve') { FX.kiBurst(this.center(), [1, 0.9, 0.5], 40, 6, 0.35); }
    else if (this.deathStyle === 'explode') { FX.explosion(this.center(), 3.5, { debrisColor: 0x666670 }); this.body.group.visible = false; }
    if (dir) this.knockV.copy(dir).setY(0).normalize().multiplyScalar(4);
    // rewards
    if ((src && src === G.player)) { G.player.onKill(this, kind); }
    if (!isFriendly(this.team) && this.team !== 'civ') this.dropLoot(kind === 'melee' ? 2 : 1, kind);
    if (this.team === 'civ') G.stats && G.stats.civLost++;
    if (this.onDeath) this.onDeath(this, src);
    G.missionCtx && G.missionCtx.onActorDeath && G.missionCtx.onActorDeath(this, src);
  }
  dropLoot(mult, kind) {
    const P = G.player; if (!P) return; const c = this.center(); const scav = 1 + (P.skill('scavenger') * 0.25);
    if (kind === 'melee') { for (let i = 0; i < 3; i++) Pickups.spawn('health', c); Pickups.spawn('ammo', c); return; }
    const hurt = P.hp < P.maxHp * 0.35 ? 2 : 1, dry = P.ammo && (P.ammo.rifle || 0) < 40 ? 1.8 : 1; // the war is hard, not cruel: badly hurt or nearly dry, the fallen leave more behind
    if (Math.random() < 0.28 * scav * mult * hurt) Pickups.spawn('health', c);
    if (Math.random() < 0.35 * scav * mult * dry) Pickups.spawn('ammo', c);
    if (Math.random() < 0.25 * scav * mult) Pickups.spawn('ki', c);
    if (this.T.ai === 'heavy' && Math.random() < 0.4) Pickups.spawn(Math.random() < 0.3 ? 'bigArmor' : 'armor', c);
    if (Math.random() < 0.08 * scav * mult) Pickups.spawn(this.T.weapon && this.T.weapon.kind === 'bullet' ? 'bullets' : 'cells', c);
    if (Math.random() < 0.015 * mult) Pickups.spawn('luckybag', c);
    if (Math.random() < 0.008 * scav) Pickups.spawn('senzu', c);
  }
  remove() { this.removed = true; G.scene.remove(this.body.group); this.body.dispose(); }

  // ---------- AI ----------
  findTarget() {
    let best = null, bd = 1e9; const sight = this.T.ai === 'civilian' ? 0 : 60;
    if (this.passive) return null;
    const P = G.player;
    const seeOK = (p, d) => d < (this.T.ai === 'rusher' ? 14 : 11) || this.aware || G.world.lineOfSight(this.center(), p);
    if (P && !P.dead && hostile(this.team, 'player') && !P.cloaked) { const d = P.pos.distanceTo(this.pos) * 0.85; if (d < sight * (G.sightMult || 1) && d < bd && seeOK(P.center(), d)) { bd = d; best = P; } }
    for (const a of G.actors) { if (a === this || a.dead || !hostile(this.team, a.team)) continue; const d = a.pos.distanceTo(this.pos) * (a.team === 'civ' ? 1.5 : 1); if (d < sight && d < bd && seeOK(a.center(), d)) { bd = d; best = a; } }
    if (G.structures && !isFriendly(this.team)) for (const st of G.structures) { if (st.dead || !hostile(this.team, st.team)) continue; const d = st.pos.distanceTo(this.pos) * 1.15; if (d < sight && d < bd) { bd = d; best = st; } }
    for (const b of G.bosses) { if (!b.dead && isFriendly(this.team) && b.allyTargetable !== false) { const d = b.pos.distanceTo(this.pos); if (d < 80 && d < bd) { bd = d; best = b; } } }
    if (best === P && !this.spotted) { this.spotted = true; G.onSpotted && G.onSpotted(this); }
    return best;
  }
  blink(tp) {
    const W = G.world, [rmin, rmax] = this.T.range || [6, 16];
    const base = Math.atan2(this.pos.x - tp.x, this.pos.z - tp.z);
    for (let i = 0; i < 8; i++) {
      const a = base + (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.7), r = rand(rmin, Math.min(rmax, rmin + 10));
      const x = tp.x + Math.sin(a) * r, z = tp.z + Math.cos(a) * r;
      if (Math.abs(x) > W.S - 3 || Math.abs(z) > W.S - 3 || Math.hypot(x - this.pos.x, z - this.pos.z) > 16) continue;
      const gy = W.groundHeightAt(x, z, this.pos.y + 4); if (Math.abs(gy - this.pos.y) > 4) continue;
      const dest = V3(x, gy, z); const c = dest.clone(); c.y += this.height * 0.6;
      if (W.pointInSolid(V3(x, gy + 0.9, z)) || W.pointInSolid(V3(x, gy + 1.7, z))) continue;
      if (!W.lineOfSight(this.center(), c) || !W.lineOfSight(c, tp)) continue; // never through walls, always facing the fight
      this.afterimage(); FX.kiBurst(this.center(), [0.8, 0.9, 1], 10, 6, 0.25); FX.zip(this.center(), this.height * 1.6); SFX.play('vanish', this.pos, 0.6);
      this.pos.copy(dest); this.vel.set(0, 0, 0); FX.kiBurst(this.center(), [0.8, 0.9, 1], 8, 4, 0.2); FX.zip(this.center(), this.height * 1.6);
      if (this.fly) this.pos.y = Math.max(this.pos.y, gy + 2);
      return true;
    }
    return false;
  }
  afterimage() {
    const src = this.body.mesh; const geo = src.geometry.clone(); const mat = src.material.clone(); mat.transparent = true; mat.opacity = 0.55; mat.alphaTest = 0.05; mat.depthWrite = false;
    const m = new THREE.Mesh(geo, mat); m.position.copy(this.body.group.position); m.rotation.copy(src.rotation); G.scene.add(m);
    let t = 0; const step = () => { t += G.dt || 0.016; mat.opacity = 0.55 * (1 - t / 0.35); if (t < 0.35) requestAnimationFrame(step); else { G.scene.remove(m); geo.dispose(); mat.dispose(); } }; requestAnimationFrame(step);
  }
  reFollow() { // pick a follow spot beside the leader that isn't inside a wall
    const W = G.world, f = this.follow; if (!f) return;
    for (let i = 0; i < 12; i++) { const o = V3(rand(-5, 5), 0, rand(-5, 5)); if (o.length() < 2.5) continue; if (W.isClear(f.pos.x + o.x, f.pos.z + o.z, 0.5, 3)) { this.followOffset = o; return; } }
    this.followOffset = V3(rand(-2, 2), 0, rand(1.5, 3));
  }
  alertNow() { this.aware = true; if (G.player && hostile(this.team, 'player')) this.target = G.player; }
  targetPos(t) { return t.center ? t.center() : t.pos; }
  update(dt) {
    if (this.removed) return;
    const W = G.world;
    if (this.dead) { this.updateDeath(dt); return; }
    if (this.burnT > 0) { this.burnTick(dt); if (this.dead) return; }
    this.animT += dt; this.thinkT -= dt; this.painT -= dt;
    if (this.stagger) { this.staggerT -= dt; if (this.staggerT <= 0) this.stagger = false; this.body.tint.setRGB(1.6 + Math.sin(G.time * 20) * 0.4, 0.9, 0.4); } else if (!this.hero) this.body.tint.setRGB(1, 1, 1);
    if (this.thinkT <= 0) {
      this.thinkT = rand(0.3, 0.7);
      if (!this.target || this.target.dead || Math.random() < 0.15) this.target = this.findTarget();
      if (this.target && !this.alertPlayed && !isFriendly(this.team)) { this.alertPlayed = true; creature(this.pos, this.T.vox, 0.8, this.T.ai === 'rusher' ? 'roar' : 'alert'); }
      this.los = this.target ? W.lineOfSight(this.center(), this.targetPos(this.target)) : false;
    }
    const ai = this.T.ai;
    let wish = V3(); let speed = this.T.speed * (G.difficultySpeed || 1);
    const tgt = this.target; const tp = tgt ? this.targetPos(tgt) : null;
    const dist = tp ? Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z) : 1e9;
    let firing = false;

    if (ai === 'civilian') {
      if (this.goal) { const d = V3(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z); if (d.length() < 2.5) { if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(this); } } else wish.copy(d.normalize()); }
      else if (this.follow) { const fp = this.follow.pos.clone().add(this.followOffset); const d = V3(fp.x - this.pos.x, 0, fp.z - this.pos.z); if (d.length() > 3) wish.copy(d.normalize()); }
      speed *= this.follow ? 1.4 : 1;
    } else if (tgt && (!this.leash || this.pos.distanceTo(this.leash.pos) < this.leash.r)) {
      this.facing = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
      const toT = V3(tp.x - this.pos.x, 0, tp.z - this.pos.z).normalize(); const side = V3(-toT.z, 0, toT.x);
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(1, 2.5); this.strafeDir = Math.random() < 0.5 ? 1 : -1; }
      if (ai === 'gunner' || ai === 'heavy' || ai === 'flyer') {
        const [rmin, rmax] = this.T.range;
        if (dist > rmax || !this.los) wish.add(toT); else if (dist < rmin) wish.addScaledVector(toT, -0.8);
        if (ai !== 'heavy') wish.addScaledVector(side, this.strafeDir * (this.burstLeft > 0 ? 0.3 : 0.8));
        if (this.follow && isFriendly(this.team)) { const fp = this.follow.pos; if (this.pos.distanceTo(fp) > 25) wish.add(V3(fp.x - this.pos.x, 0, fp.z - this.pos.z).normalize().multiplyScalar(1.5)); }
        firing = this.updateWeapon(dt, tgt, tp, dist);
        if (firing && ai !== 'flyer') speed *= 0.35;
      } else if (ai === 'rusher') {
        wish.add(toT); speed *= 1;
        if (this.selfDestruct > 0) { this.selfDestruct -= dt; this.body.tint.setRGB(3, 3, 1); speed = 0; if (this.selfDestruct <= 0) { FX.explosion(this.center(), 4.5, { color: [0.6, 1, 0.3] }); Combat.radiusDamage(this.center(), 5, 35, this.team, this); this.hp = 0; this.die(999, null, null, 'self'); this.body.group.visible = false; return; } }
        else if (dist < 2 && Math.random() < 0.004 * 60 * dt * 0.3 && !isFriendly(this.team)) { this.selfDestruct = 0.9; creature(this.pos, 'saibaman', 1, 'roar'); FX.teleCircle(this.pos, 4.5, 0.9, 0x80ff40); }
        if (this.grounded && dist < 9 && dist > 3 && Math.random() < dt * 1.2) { this.vel.y = 9; this.vel.addScaledVector(toT, 12); this.grounded = false; creature(this.pos, 'saibaman', 0.8, 'grunt'); }
        this.fireT -= dt; if (dist < 1.6 && this.fireT <= 0 && Math.abs(tp.y - this.center().y) < 2) { this.fireT = this.T.weapon.rate; this.melee(tgt); }
      }
    } else if (this.follow) { // squadmate follows player
      const fp = this.follow.pos.clone().add(this.followOffset); const d = V3(fp.x - this.pos.x, 0, fp.z - this.pos.z);
      if (d.length() > 4) { wish.copy(d.normalize()); if (d.length() > 14) speed *= 1.6; this.facing = Math.atan2(d.x, d.z); }
      if (d.length() > 60) { this.pos.copy(W.randomOpenPoint(this.follow.pos.x, this.follow.pos.z, 4, 10)); }
    } else if (this.goal) {
      const d = V3(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z); if (d.length() > 3) { wish.copy(d.normalize()); this.facing = Math.atan2(d.x, d.z); } else if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(this); }
    }
    // ki users flash-step: a short teleport to a new angle on their target, leaving a fading afterimage
    if (this.canBlink && tgt && tp && !this.stagger && this.painT <= 0 && !(this.selfDestruct > 0) && G.state === 'play') { this.blinkT -= dt; if (this.blinkT <= 0) { this.blinkT = rand(this.T.blink[0], this.T.blink[1]); this.blink(tp); } }
    // wall following: after bumping an obstacle, slide along it for a moment (no navmesh)
    if (this.slideT > 0 && wish.lengthSq() > 0.05) { this.slideT -= dt; wish.set(this.slideDir.x + wish.x * 0.2, 0, this.slideDir.z + wish.z * 0.2); }
    // separation from other actors
    for (const o of G.actors) { if (o === this || o.dead) continue; const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z; const d2 = dx * dx + dz * dz; if (d2 < 1.5 && d2 > 0.0001) { wish.x += dx / d2 * 0.5; wish.z += dz / d2 * 0.5; } }
    // friendlies give the player personal space so they never stand inside the camera
    const pl = G.player; let pd2 = 99;
    if (pl && !hostile(this.team, 'player')) { const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z; pd2 = dx * dx + dz * dz; if (pd2 < 10 && pd2 > 0.0001) { const k = (10 - pd2) / 10 * 2.2 / Math.sqrt(pd2); wish.x += dx * k; wish.z += dz * k; }
      // and out of the player's line of fire: inside a 7 m forward cone, sidestep away from the aim line
      const fx = -Math.sin(pl.yaw ?? G.camera.rotation.y), fz = -Math.cos(pl.yaw ?? G.camera.rotation.y); const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (along > 0 && along < 7 && Math.abs(side) < 1.6) { const sgn = side >= 0 ? 1 : -1; wish.x += fz * sgn * 1.4; wish.z += -fx * sgn * 1.4; } }
    if (G.state === 'play') this.body.group.visible = pd2 > 0.8; else if (pd2 <= 0.8) this.body.group.visible = true;
    if (wish.lengthSq() > 1) wish.normalize(); else if (wish.lengthSq() < 0.04) wish.set(0, 0, 0);
    if (this.painT > 0) speed *= 0.3;
    // movement integration
    const accel = this.grounded || this.fly ? 10 : 2;
    this.vel.x += (wish.x * speed - this.vel.x) * Math.min(1, accel * dt); this.vel.z += (wish.z * speed - this.vel.z) * Math.min(1, accel * dt);
    if (this.knockV.lengthSq() > 0.01) { this.vel.add(this.knockV); this.knockV.set(0, 0, 0); }
    if (this.fly) {
      const desired = (tp ? Math.max(2.5, tp.y - 1 + Math.sin(G.time + this.id) * 2) : this.homeY || 0) + this.altitude * 0.6; // homeY: hover height with no target (orbit fights have no ground to settle to)
      this.vel.y += ((desired - this.pos.y) * 2 - this.vel.y) * Math.min(1, 3 * dt);
      if (ai === 'flyer' && this.hero) FX.aura(this.center(), [1, 0.85, 0.3], 0.6);
    } else this.vel.y -= 24 * dt;
    const before = this.pos.clone();
    this.pos.addScaledVector(this.vel, dt);
    const res = W.collide(this.pos, this.vel, this.radius, this.height);
    this.grounded = res.ground || this.pos.y <= 0.001;
    if (res.wall && wish.lengthSq() > 0.1) { if (res.wallNormal && !(this.slideT > 0)) { const n = res.wallNormal; const t = V3(-n.z, 0, n.x); const dd = t.x * wish.x + t.z * wish.z; if (Math.abs(dd) < 0.25 ? this.strafeDir < 0 : dd < 0) t.negate(); this.slideDir = t; this.slideT = 0.7; } this.stuckT += dt; this.wallT = (this.wallT || 0) + dt; if (this.follow && !this.target && this.wallT > 0.6) { this.reFollow(); this.wallT = 0; } else if (this.grounded && this.stuckT > 0.25 && !this.fly && !(this.follow && !this.target)) { this.vel.y = 7; this.stuckT = 0; } if (!(this.slideT > 0.65)) this.strafeDir *= -1; }
    else { this.stuckT = 0; this.wallT = Math.max(0, (this.wallT || 0) - dt); }
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z); this.walkDist += moved;
    { const sp = dt > 0 ? moved / dt : 0; this.spS = (this.spS || 0) + (sp - (this.spS || 0)) * Math.min(1, dt * 8); this.walking = this.walking ? this.spS > 0.45 : this.spS > 1.0; }
    if (this.grounded && moved > 0.01 && Math.random() < dt * 0.25 && !isFriendly(this.team)) creature(this.pos, this.T.vox, 0.35, 'grunt');
    // facing: look where you're walking; turn to the target only while shooting (no moonwalking)
    { const hv = Math.hypot(this.vel.x, this.vel.z), aiming = !!tp && (firing || this.aimT > 0 || this.burstLeft > 0 || (this.los && this.fireT < 0.35 && dist < (this.T.range ? this.T.range[1] * 1.6 : 40)) || ai === 'rusher' && dist < 3);
      if (aiming) this.facing = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
      else if (hv > 1.2 && this.grounded !== false) this.facing = Math.atan2(this.vel.x, this.vel.z);
      else if (tp) this.facing = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
      this.aimingNow = aiming; }
    // animation frame
    let frame;
    if (this.painT > 0) frame = FRAMES.pain[0];
    else if (this.selfDestruct > 0) frame = 7;
    else if (this.fireFlash > 0) { frame = FRAMES.fire[0]; this.fireFlash -= dt; }
    else if (!this.grounded && !this.fly) frame = 14;
    else if (this.fly && Math.hypot(this.vel.x, this.vel.z) > 3) frame = 14;
    else if (firing || this.aimT > 0 || (this.aimingNow && this.T.ai !== 'rusher')) frame = FRAMES.aim[0];
    else if (this.walking) frame = FRAMES.walk[Math.floor(this.walkDist * 1.4) % 4];
    else frame = FRAMES.idle[0];
    if (this.aimT > 0) this.aimT -= dt;
    if (this.faceS === undefined) this.faceS = this.facing; { let df = this.facing - this.faceS; df = Math.atan2(Math.sin(df), Math.cos(df)); const mx = 9 * dt; this.faceS += Math.abs(df) < mx ? df : Math.sign(df) * mx; }
    this.body.update(this.pos, this.faceS, frame, dt, G.world.ambientLight || 1);
    if (G.player && !hostile(this.team, 'player')) { const dx = this.pos.x - G.camera.position.x, dz = this.pos.z - G.camera.position.z; this.body.mesh.visible = dx * dx + dz * dz > 2.6; } // friendlies never block the view at point-blank range
    if (this.fly) this.body.shadow.position.y = -this.pos.y + 0.05; else this.body.shadow.position.y = 0.04;
  }
  updateWeapon(dt, tgt, tp, dist) {
    const w = this.T.weapon; if (!w || w.kind === 'melee') return false;
    if (!this.los) return false;
    this.fireT -= dt;
    if (this.burstLeft > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) { this.burstT = w.burstGap || 0.1; this.burstLeft--; this.shoot(w, tp, this.burstLeft); }
      return true;
    }
    const range = this.T.range ? this.T.range[1] * 1.6 : 40;
    if (this.fireT <= 0 && dist < range) {
      this.fireT = w.rate * rand(0.8, 1.3) / (G.difficultyFire || 1); this.burstLeft = w.burst || 1; this.burstT = 0.35; this.aimT = 0.4;
      return true;
    }
    return false;
  }
  shoot(w, tp, idx) {
    const muzzle = this.center(); muzzle.y += 0.15; const dir = tp.clone().sub(muzzle);
    // lead the target slightly
    if (this.target && this.target.vel) dir.addScaledVector(this.target.vel, dir.length() / w.speed * 0.5);
    dir.normalize();
    const fwd = V3(Math.sin(this.facing), 0, Math.cos(this.facing)); muzzle.addScaledVector(fwd, 0.5);
    let spread = w.spread * (isFriendly(this.team) ? 1 : 1 / (G.difficultyAcc || 1));
    if (w.fan) { const k = (idx - (w.burst - 1) / 2) / w.burst; dir.applyAxisAngle(V3(0, 1, 0), k * 0.6); }
    dir.x += rand(-spread, spread); dir.y += rand(-spread, spread) * 0.6; dir.z += rand(-spread, spread); dir.normalize();
    Proj.spawn({ pos: muzzle, vel: dir.multiplyScalar(w.speed), team: this.team, dmg: w.dmg * (isFriendly(this.team) ? 1 : G.difficultyDmg || 1), radius: w.kind === 'orb' ? 0.6 : 0.25, size: w.kind === 'orb' ? 0.55 : w.kind === 'bullet' ? 0.09 : w.kind === 'rocket' ? 0.25 : 0.2, color: w.color, explode: w.explode || 0, homing: w.homing || 0, owner: this, kind: w.kind, life: 4, stretch: w.kind === 'bullet' ? 8 : 1.6 });
    this.fireFlash = 0.08;
    SFX.play(w.kind === 'bullet' ? 'rifle' : w.kind === 'rocket' ? 'plasma' : 'enemyShot', this.pos, isFriendly(this.team) ? 0.35 : 0.6);
    if (w.kind === 'bullet') FX.flash(muzzle, 0xffcc66, 4, 0.05, 5);
  }
  melee(t) {
    SFX.play('melee', this.pos, 0.7); if (this.canBlink && Math.random() < 0.6) shout(this.type === 'saiyan' ? 'saiyan' : 'ffElite', 'kiai', this.pos, 0.9); else creature(this.pos, this.T.vox, 0.8, 'grunt');
    if (t === G.player) G.player.damage(this.T.weapon.dmg * (G.difficultyDmg || 1), this.center(), V3(), this);
    else if (t.damage) t.damage(this.T.weapon.dmg, t.center ? t.center() : t.pos, null, this, 'melee');
    this.fireFlash = 0.15;
  }
  updateDeath(dt) {
    this.deathT += dt;
    if (this.deathStyle === 'gib' || this.deathStyle === 'explode') { if (this.deathT > 0.1) this.remove(); return; }
    this.vel.y -= 24 * dt; this.vel.x *= 0.9; this.vel.z *= 0.9; this.vel.add(this.knockV); this.knockV.set(0, 0, 0);
    this.pos.addScaledVector(this.vel, dt); const res = G.world.collide(this.pos, this.vel, this.radius * 0.5, 0.5);
    if (this.fly && this.pos.y > 0.05 && !res.ground) { } // falling flyer
    const fi = Math.min(FRAMES.death.length - 1, Math.floor(this.deathT * 11));
    this.body.update(this.pos, this.facing, FRAMES.death[fi], dt, G.world.ambientLight || 1);
    if (this.deathStyle === 'dissolve') { this.body.tint.setRGB(3, 2.5, 1.5); if (Math.random() < 0.8) FX.add.emit(this.pos.x + rand(-0.5, 0.5), this.pos.y + rand(0, 1), this.pos.z + rand(-0.5, 0.5), 0, 3, 0, 0.5, 0.25, 0, 1, 0.8, 0.4, 1); if (this.deathT > 0.8) this.remove(); return; }
    if (this.deathT > 7) { this.body.group.position.y -= dt * 0.5; if (this.deathT > 9) this.remove(); }
  }
}

// ---------- Spawning helpers ----------
export function spawn(type, pos, opts) { return new Actor(type, pos, opts); }
export function spawnSquad(type, n, center, opts = {}) {
  const out = []; for (let i = 0; i < n; i++) { const p = G.world.randomOpenPoint(center.x, center.z, 0.5, opts.spread || 5, 40, opts.y || 0); if (opts.y) p.y = opts.y; out.push(new Actor(Array.isArray(type) ? pick(type) : type, p, Object.assign({}, opts, { followOffset: V3(rand(-5, 5), 0, rand(-5, 5)) }))); }
  return out;
}
export function updateActors(dt) {
  const n = Math.min(6, Math.ceil(dt / 0.051)) || 1; // long frames are taken in short steps, or a falling body sinks too deep into the floor to be set back on it
  for (let i = 0; i < n; i++) for (const a of G.actors) a.update(dt / n);
  G.actors = G.actors.filter(a => !a.removed);
}
export function clearActors() { G.actors.forEach(a => a.remove()); G.actors = []; }
export const alive = (filter) => G.actors.filter(a => !a.dead && !a.extra && (!filter || filter(a)));
export const hostilesAlive = () => G.actors.filter(a => !a.dead && !a.extra && hostile(a.team, 'player') && a.team !== 'civ').length;
