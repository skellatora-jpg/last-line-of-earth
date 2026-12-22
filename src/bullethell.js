// Reusable bullet-hell attack components. Every pattern is a generator (run as a Task) taking (boss, opts).
// Bosses are composed from these: { p:'spiral', o:{...} }. All dangerous attacks are telegraphed
// (ground markers, laser lines, beam previews, charge-up VFX, warning sounds).
import { THREE, G, rand, randi, pick, clamp, V3, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX, creature, shout } from './audio.js';
import { Proj, Combat } from './combat.js';
import { spawn } from './actors.js';

const UP = V3(0, 1, 0);
const D = () => G.difficultyBH || 1; // bullet density/speed scalar by difficulty
function shot(boss, pos, dir, o = {}) {
  return Proj.spawn({
    pos, vel: dir.clone().normalize().multiplyScalar((o.speed || 16) * (0.85 + 0.15 * D())), team: boss.team || 'ff',
    dmg: (o.dmg || 10) * (G.difficultyDmg || 1), radius: o.radius ?? (o.size || 0.35) * 0.9, size: o.size || 0.35, color: o.color ?? 0xff50e0,
    life: o.life || 7, homing: o.homing || 0, homingDelay: o.homingDelay || 0, homingTime: o.homingTime ?? 99, accel: o.accel || 0, maxSpeed: o.maxSpeed || 60,
    explode: o.explode || 0, owner: boss, curve: o.curve || 0, gravity: o.gravity || 0, kind: 'boss', stretch: o.stretch ?? 0.6, noWorld: o.noWorld, trail: o.trail ?? true,
  });
}
const toPlayer = (from) => G.player ? G.player.center().sub(from).normalize() : V3(0, 0, 1);
const flatToPlayer = (from) => { const d = toPlayer(from); d.y = 0; return d.normalize(); };
function basisTo(d) { const f = d.clone().normalize(); const r = Math.abs(f.y) > 0.95 ? V3(1, 0, 0) : V3().crossVectors(f, UP).normalize(); const u = V3().crossVectors(r, f).normalize(); return { f, r, u }; }
// A level fan of shots from a boss that floats above the player would pass harmlessly overhead. This is the slope that
// brings such a fan down (or up) to the player's height by the time it has travelled the distance to them.
function dip(m) { const P = G.player; if (!P) return 0; const c = P.center(); return clamp((c.y - m.y) / Math.max(6, Math.hypot(c.x - m.x, c.z - m.z)), -1.2, 1.2); }
function pointSegDist(p, a, b) { const ab = b.clone().sub(a); const t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); }

export const Patterns = {
  // ---- SPIRAL: rotating multi-arm stream
  *spiral(boss, o = {}) {
    const arms = o.arms || 4, dur = o.duration || 4, rate = (o.rate || 18) * D(), spin = o.spin || 2.2;
    boss.setAnim && boss.setAnim('throw'); SFX.play('charge', boss.pos, 0.4); yield o.windup ?? 0.5;
    let t = 0, acc = 0, ang = rand(0, 6.28); const dirSign = o.reverse ? -1 : Math.random() < 0.5 ? 1 : -1;
    while (t < dur) {
      t += G.dt; acc += G.dt * rate; ang += spin * dirSign * G.dt * (o.accelSpin ? 1 + t * 0.3 : 1);
      while (acc >= 1) {
        acc--; const m = boss.muzzle();
        for (let a = 0; a < arms; a++) { const th = ang + a / arms * Math.PI * 2; shot(boss, m, V3(Math.cos(th), (o.tilt ?? dip(m)) + (o.wobble ? Math.sin(t * 5) * 0.15 : 0), Math.sin(th)), o); }
        SFX.play('bossShot', m, 0.5);
      }
      yield null;
    }
  },
  // ---- RING: burst of evenly spaced orbs, optional multiple staggered waves
  *ring(boss, o = {}) {
    const n = Math.round((o.count || 24) * Math.sqrt(D())), waves = o.waves || 3;
    boss.setAnim && boss.setAnim('power'); FX.chargeUp(() => boss.muzzle(), 0.6, [1, 0.4, 0.9], 2); yield 0.6;
    for (let w = 0; w < waves; w++) {
      const m = boss.muzzle(); const off = w * (o.stagger ?? 0.5) * Math.PI * 2 / n;
      for (let i = 0; i < n; i++) { const th = off + i / n * Math.PI * 2; shot(boss, m, V3(Math.cos(th), o.aimY ? toPlayer(m).y : dip(m) + rand(-0.02, 0.02), Math.sin(th)), o); }
      SFX.play('bossShot', m, 0.8); FX.flash(m, o.color || 0xff50e0, 20, 0.15, 15);
      yield o.gap || 0.45;
    }
  },
  // ---- WALL: a moving curtain of projectiles toward the player with gaps to dodge through or jet over
  *wall(boss, o = {}) {
    const width = o.width || 30, rows = o.rows || 4, cols = o.cols || 18, gaps = o.gaps || 1, waves = o.waves || 2;
    boss.setAnim && boss.setAnim('beam');
    for (let w = 0; w < waves; w++) {
      const m = boss.muzzle(); const fwd = flatToPlayer(m); const side = V3(-fwd.z, 0, fwd.x);
      const origin = V3(m.x, 0, m.z).addScaledVector(fwd, 3);
      const gapCols = new Set(); for (let g = 0; g < gaps; g++) { const c = randi(2, cols - 3); gapCols.add(c); gapCols.add(c + 1); if (o.wideGaps) gapCols.add(c + 2); }
      const low = o.low && Math.random() < 0.5; // low walls can be jumped / jetted over
      // telegraph: lane marker showing the wall's front + gap
      FX.teleLane(origin.clone().addScaledVector(side, -width / 2), side, width, 1.2, 0.6, 0xff40c0);
      SFX.play('warn', m, 0.7); yield 0.6;
      for (let c = 0; c < cols; c++) {
        if (gapCols.has(c)) continue;
        const sx = (c / (cols - 1) - 0.5) * width;
        const r = low ? 1 : rows;
        for (let r2 = 0; r2 < r; r2++) shot(boss, origin.clone().addScaledVector(side, sx).setY(0.6 + r2 * 0.9), fwd, Object.assign({ speed: 13, size: 0.4, stretch: 0 }, o, { noWorld: true }));
      }
      SFX.play('bossShot', m, 1);
      yield o.gap || 1.1;
    }
  },
  // ---- HOMING: slow seekers that lock on after a delay then fly straight (dodgeable with a dash)
  *homing(boss, o = {}) {
    const n = Math.round((o.count || 8) * D()); boss.setAnim && boss.setAnim('throw');
    for (let i = 0; i < n; i++) {
      const m = boss.muzzle(); const th = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      shot(boss, m, V3(Math.cos(th), rand(0.3, 0.8), Math.sin(th)), Object.assign({ speed: 11, homing: 2.4, homingDelay: 0.5, homingTime: 1.6, accel: 9, maxSpeed: 32, color: 0xffaa30, size: 0.42 }, o));
      SFX.play('bossShot', m, 0.6); yield o.interval || 0.12;
    }
    yield 0.4;
  },
  // ---- SWEEP: fast stream that sweeps across an arc centred on the player
  *sweep(boss, o = {}) {
    const arc = o.arc || 1.6, dur = o.duration || 2, rate = (o.rate || 28) * D(), streams = o.streams || 1;
    boss.setAnim && boss.setAnim('throw');
    const base = Math.atan2(toPlayer(boss.muzzle()).z, toPlayer(boss.muzzle()).x);
    // telegraph sweep arc with laser line at start
    const m0 = boss.muzzle(); const start = base - arc / 2;
    const ll = FX.laserLine(m0, m0.clone().add(V3(Math.cos(start), 0, Math.sin(start)).multiplyScalar(40)), 0.5, 0xff3060); SFX.play('warn', m0, 0.6); yield 0.5;
    let t = 0, acc = 0; const dirS = Math.random() < 0.5 ? 1 : -1;
    while (t < dur) {
      t += G.dt; acc += rate * G.dt; const k = t / dur; const a = base + dirS * (k - 0.5) * arc * (o.pingpong ? Math.sin(k * Math.PI * 2) * 2 : 1);
      while (acc >= 1) { acc--; const m = boss.muzzle(); for (let s = 0; s < streams; s++) { const aa = a + (s - (streams - 1) / 2) * 0.25; shot(boss, m, V3(Math.cos(aa), toPlayer(m).y, Math.sin(aa)), Object.assign({ speed: 26, size: 0.28, color: 0xff3060 }, o)); } }
      if (Math.random() < 0.3) SFX.play('bossShot', boss.pos, 0.4);
      yield null;
    }
  },
  // ---- BEAM: telegraphed giant ki beam (laser line -> preview tube -> beam), slowly tracks the player
  *beam(boss, o = {}) {
    const charge = o.charge || 1.4, dur = o.duration || 2.2, radius = o.radius || 1.6, len = o.length || 120, track = (o.track ?? 0.6) * D(), color = o.color ?? 0xff40ff;
    boss.setAnim && boss.setAnim('charge');
    let aim = toPlayer(boss.muzzle()); if (o.flat) { aim.y = 0; aim.normalize(); }
    if (o.aimOffset) aim.applyAxisAngle(UP, o.aimOffset);
    const m0 = boss.muzzle(); const ll = FX.laserLine(m0, m0.clone().addScaledVector(aim, len), charge, 0xff2020);
    const pv = FX.beamPreview(m0, m0.clone().addScaledVector(aim, len), radius, charge, 0xff3030);
    FX.chargeUp(() => boss.muzzle(), charge, [1, 0.4, 1], 3); SFX.play('beamWarn', m0, 1); shout((boss.def && boss.def.sprite) || 'boss', 'charge', boss.pos, 1.3);
    let t = 0;
    while (t < charge) { t += G.dt; const m = boss.muzzle(); const want = toPlayer(m); if (o.flat) { want.y = 0; want.normalize(); } aim.lerp(want, clamp(track * 0.6 * G.dt, 0, 1)).normalize(); const end = m.clone().addScaledVector(aim, len); ll.a.copy(m); ll.b.copy(end); pv.from.copy(m); pv.to.copy(end); yield null; }
    boss.setAnim && boss.setAnim('beam');
    const h = FX.beam(boss.muzzle(), boss.muzzle().addScaledVector(aim, len), radius, color, dur + 0.2); SFX.play('beam', boss.pos, 1.2); shout((boss.def && boss.def.sprite) || 'boss', 'beam', boss.pos, 1.3);
    t = 0;
    while (t < dur) {
      t += G.dt; const m = boss.muzzle(); const want = toPlayer(m); if (o.flat) { want.y = 0; want.normalize(); }
      aim.lerp(want, clamp(track * 0.25 * G.dt, 0, 1)).normalize();
      const wh = G.world.raycast(m, aim, len); const end = wh && !o.pierceWorld ? wh.point : m.clone().addScaledVector(aim, len);
      h.from.copy(m); h.to.copy(end); G.shake = Math.max(G.shake, 0.18);
      if (G.player && !G.player.dead && pointSegDist(G.player.center(), m, end) < radius + 0.4) G.player.damage((o.dmg || 45) * G.dt * 2.2 * (G.difficultyDmg || 1), end, aim, boss);
      for (const a of G.actors) if (!a.dead && a.team !== boss.team && pointSegDist(a.center(), m, end) < radius + 0.4) a.damage(60 * G.dt, a.center(), aim, boss, 'beam');
      if (wh && Math.random() < 0.25) { FX.explosion(wh.point, 2.5, { silent: Math.random() < 0.8, noDebris: true }); if (wh.col && wh.col.dd) G.world.damageProp(wh.col.dd, 200 * G.dt, wh.point); }
      if (Math.random() < 0.15 && G.world) FX.scorch(end, 2.5);
      yield null;
    }
    yield 0.3;
  },
  // ---- ORBS: big slow orbs that burst into rings when they expire or land
  *orbs(boss, o = {}) {
    const n = o.count || 3; boss.setAnim && boss.setAnim('throw');
    for (let i = 0; i < n; i++) {
      const m = boss.muzzle(); const d = toPlayer(m); d.applyAxisAngle(UP, (i - (n - 1) / 2) * 0.5);
      const burst = Math.round((o.burst || 14) * Math.sqrt(D()));
      Proj.spawn({ pos: m, vel: d.multiplyScalar(o.speed || 9), team: boss.team || 'ff', dmg: 25 * (G.difficultyDmg || 1), radius: 1.0, size: 1.0, color: o.color ?? 0xffe040, life: o.fuse || 2.2, owner: boss, kind: 'boss', explode: 3,
        onHit: (pr, at) => { for (let k = 0; k < burst; k++) { const th = k / burst * Math.PI * 2; shot(boss, at.clone().setY(Math.max(1, at.y)), V3(Math.cos(th), 0, Math.sin(th)), { speed: 12, size: 0.3, color: 0xffc040 }); } } });
      // fuse expiry also bursts: emulate by tracking life in a sub-task
      SFX.play('plasma', m, 0.8); yield o.interval || 0.5;
    }
    yield 0.8;
  },
  // ---- CHARGE: lane telegraph, then the boss rams along it; shockwave at the end
  *charge(boss, o = {}) {
    const n = o.count || 1;
    for (let k = 0; k < n; k++) {
      const from = boss.pos.clone(); const dir = flatToPlayer(from); let len = Math.min(o.length || 40, (G.player ? G.player.pos.distanceTo(from) : 20) + 12);
      if (from.y < 3 && G.world) { const wh = G.world.raycast(V3(from.x, from.y + 1.5, from.z), dir, len + 2); if (wh && !(wh.col && wh.col.dd)) len = Math.max(3, wh.t - 2); } // the ram stops at a wall (props are smashed), and the lane on the ground shows where
      boss.setAnim && boss.setAnim('power'); FX.teleLane(V3(from.x, 0, from.z), dir, len, (boss.chargeWidth || 4), o.telegraph || 0.9, 0xff3020);
      creature(boss.pos, boss.vox || 'brute', 1, 'roar'); SFX.play('warn', from, 1); yield o.telegraph || 0.9;
      boss.setAnim && boss.setAnim('leap'); let t = 0; const T = len / (o.speed || 40); const start = boss.pos.clone(); let rammed = false; boss.charging = true;
      while (t < T) {
        t += G.dt; boss.pos.copy(start).addScaledVector(dir, len * Math.min(1, t / T)); boss.pos.y = start.y;
        if (!rammed && G.player && !G.player.dead && G.player.center().distanceTo(boss.center()) < (boss.chargeWidth || 4) * 0.6 + 0.5) { rammed = true; /* one ram, one hit */ if (G.player.damage((o.dmg || 30) * (G.difficultyDmg || 1), boss.center(), dir, boss)) G.player.vel.addScaledVector(dir, 20).setY(8); }
        FX.puff(V3(boss.pos.x, 0.3, boss.pos.z), 1, [0.6, 0.55, 0.5], 1.5);
        // smash props in the way
        for (const dd of G.world.destructibles) if (dd.hp > 0 && dd.pos.distanceTo(boss.pos) < (boss.chargeWidth || 4)) G.world.destroyProp(dd);
        yield null;
      }
      boss.charging = false; FX.shockwave(V3(boss.pos.x, 0.2, boss.pos.z), 10, 0xffaa40, 0.5); SFX.play('thud', boss.pos, 1); G.shake = Math.max(G.shake, 0.4);
      Combat.radiusDamage(V3(boss.pos.x, 0.5, boss.pos.z), 6, 25, boss.team, boss);
      if (o.ringOnLand) { for (let i = 0; i < 16; i++) { const th = i / 16 * Math.PI * 2; shot(boss, boss.center(), V3(Math.cos(th), dip(boss.center()), Math.sin(th)), { speed: 14, color: 0xffa030 }); } }
      yield o.recover || 0.6;
    }
  },
  // ---- AOE: ground markers that detonate (on player, random, or concentric rings)
  *aoe(boss, o = {}) {
    const n = Math.round((o.count || 6) * D()), r = o.radius || 4, delay = o.delay || 1.2, mode = o.mode || 'player';
    boss.setAnim && boss.setAnim('power');
    for (let i = 0; i < n; i++) {
      let p;
      if (mode === 'player' && G.player) { p = G.player.pos.clone(); p.x += rand(-2, 2) * (i > 0 ? 1 : 0); p.z += rand(-2, 2) * (i > 0 ? 1 : 0); if (G.player.vel) p.addScaledVector(G.player.vel.clone().setY(0), 0.4); }
      else if (mode === 'rings') { const k = i / n; p = boss.pos.clone().add(V3(Math.cos(k * 12) * (6 + k * 25), 0, Math.sin(k * 12) * (6 + k * 25))); }
      else p = G.world.randomOpenPoint(boss.arena ? boss.arena.x : boss.pos.x, boss.arena ? boss.arena.z : boss.pos.z, 2, o.spread || 30);
      p.y = 0; const pp = p.clone();
      FX.teleCircle(pp, r, delay, o.color ?? 0xff3020, () => {
        if (o.pillar) { const h = FX.beam(pp.clone().setY(0), pp.clone().setY(40), r * 0.7, o.pillarColor ?? 0xff60ff, 0.7); SFX.play('beam', pp, 0.6); }
        FX.explosion(pp.clone().setY(0.5), r * 0.9, { silent: i % 2 === 1, color: o.boomColor });
        Combat.radiusDamage(pp.clone().setY(0.8), r, o.dmg || 30, boss.team, boss);
      });
      yield o.interval ?? 0.25;
    }
    yield delay;
  },
  // ---- RAIN: meteors/ki rain from the sky with ground markers
  *rain(boss, o = {}) {
    const n = Math.round((o.count || 16) * D()); boss.setAnim && boss.setAnim('power');
    for (let i = 0; i < n; i++) {
      const c = G.player ? G.player.pos : boss.pos; const p = V3(c.x + rand(-14, 14), 0, c.z + rand(-14, 14)); if (i % 4 === 0 && G.player) p.copy(G.player.pos).setY(0);
      const pp = p.clone(); FX.teleCircle(pp, 2.5, 1.1, 0xffa020, null);
      Tasks.run((function* () { yield 0.5; const st = pp.clone().add(V3(rand(-8, 8), 40, rand(-8, 8))); const pr = Proj.spawn({ pos: st, vel: pp.clone().setY(0.3).sub(st).multiplyScalar(1 / 0.6), team: boss.team || 'ff', dmg: 22, radius: 0.7, size: 0.8, color: o.color ?? 0xff8020, explode: 2.6, life: 1, owner: boss, kind: 'boss', noWorld: false }); })());
      yield o.interval || 0.12;
    }
    yield 1;
  },
  // ---- NOVA: expanding ground shockwave ring(s) — jump or jet over them
  *nova(boss, o = {}) {
    const n = o.count || 2; boss.setAnim && boss.setAnim('power');
    FX.teleCircle(boss.pos.clone().setY(0), 6, 0.8, 0xff8030); creature(boss.pos, boss.vox || 'brute', 1, 'roar'); yield 0.8;
    for (let k = 0; k < n; k++) {
      const c = boss.pos.clone().setY(0); const maxR = o.radius || 40, speed = (o.speed || 18) * (0.9 + 0.1 * D());
      FX.shockwave(c, 4, 0xff8030, 0.3); SFX.play('thud', c, 1); G.shake = Math.max(G.shake, 0.4);
      const geo = new THREE.TorusGeometry(1, 0.35, 6, 64); geo.rotateX(Math.PI / 2); const ring = new THREE.Mesh(geo, (FX._novaMat = FX._novaMat || new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
      ring.position.copy(c).setY(0.4);
      let hitDone = false;
      FX.addTransient(ring, maxR / speed, (t, kk) => {
        const r = 1 + kk * maxR; ring.scale.set(r, 1 + 0.5 * (1 - kk), r);
        if (G.player && !hitDone) { const P = G.player; const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (Math.abs(d - r) < 0.9 && P.pos.y < 1.1) { hitDone = true; P.damage((o.dmg || 25) * (G.difficultyDmg || 1), P.center(), null, boss); P.vel.y = 6; } }
        if (Math.random() < 0.6) { const a = rand(0, 6.28); FX.add.emit(c.x + Math.cos(a) * r, 0.4, c.z + Math.sin(a) * r, 0, 3, 0, 0.3, 0.8, 0.1, 1, 0.6, 0.2, 1); }
      }, () => geo.dispose());
      yield o.gap || 0.7;
    }
    yield 0.5;
  },
  // ======== airborne / zero-g patterns: aimed in full 3D, for bosses fought in the sky or in space ========
  // ---- FAN3D: waves of a rows x cols grid of shots in a cone toward the player, with a gap to slip through
  *fan3d(boss, o = {}) {
    const rows = o.rows || 3, cols = o.cols || 9, spread = o.spread || 0.55, waves = o.waves || 3;
    boss.setAnim && boss.setAnim('throw'); FX.chargeUp(() => boss.muzzle(), 0.45, [1, 0.4, 0.8], 1.6); SFX.play('warn', boss.pos, 0.6); yield 0.45;
    for (let w = 0; w < waves; w++) {
      const m = boss.muzzle(); const B = basisTo(toPlayer(m)); const gr = randi(0, rows - 1), gc = randi(1, cols - 2);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (r === gr && Math.abs(c - gc) <= 1) continue;
        const sx = (c / (cols - 1) - 0.5) * spread * 2, sy = rows > 1 ? (r / (rows - 1) - 0.5) * spread * 1.1 : 0;
        shot(boss, m, B.f.clone().addScaledVector(B.r, sx).addScaledVector(B.u, sy), Object.assign({ speed: 20, size: 0.4 }, o));
      }
      SFX.play('bossShot', m, 0.9); FX.flash(m, o.color || 0xff50e0, 18, 0.12, 14); yield o.gap || 0.55;
    }
  },
  // ---- SPHERE3D: an even shell of shots in every direction (golden spiral), staggered waves
  *sphere3d(boss, o = {}) {
    const n = Math.round((o.count || 60) * Math.sqrt(D())), waves = o.waves || 2;
    boss.setAnim && boss.setAnim('power'); FX.chargeUp(() => boss.muzzle(), 0.7, [1, 0.5, 1], 3); SFX.play('charge', boss.pos, 0.7); yield 0.7;
    for (let w = 0; w < waves; w++) {
      const m = boss.muzzle(); const rot = w * 0.6 + rand(0, 1);
      for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), th = i * 2.39996 + rot; shot(boss, m, V3(Math.cos(th) * rr, y, Math.sin(th) * rr), Object.assign({ speed: 14, size: 0.45 }, o)); }
      SFX.play('bossShot', m, 1); FX.sphereBlast(m.clone(), 4, o.color || 0xff60ff, 0.25); yield o.gap || 0.6;
    }
  },
  // ---- HELIX: rotating arms on a cone aimed at the player — a corkscrew of shots you circle around
  *helix(boss, o = {}) {
    const arms = o.arms || 3, dur = o.duration || 3.5, rate = (o.rate || 14) * D(), cone = o.cone || 0.32, spin = o.spin || 3;
    boss.setAnim && boss.setAnim('throw'); SFX.play('charge', boss.pos, 0.4); yield 0.4;
    let t = 0, acc = 0, ang = rand(0, 6.28);
    while (t < dur) {
      t += G.dt; acc += rate * G.dt; ang += spin * G.dt;
      while (acc >= 1) { acc--; const m = boss.muzzle(); const B = basisTo(toPlayer(m));
        for (let a = 0; a < arms; a++) { const th = ang + a / arms * Math.PI * 2; shot(boss, m, B.f.clone().multiplyScalar(Math.cos(cone)).addScaledVector(B.r, Math.cos(th) * Math.sin(cone)).addScaledVector(B.u, Math.sin(th) * Math.sin(cone)), Object.assign({ speed: 18, size: 0.38 }, o)); }
        SFX.play('bossShot', m, 0.4); }
      yield null;
    }
  },
  // ---- DEATHBALL: a long charge overhead, then a huge slow orb that drifts at the player and bursts into a shell
  *deathball(boss, o = {}) {
    const charge = o.charge || 1.6, size = o.size || 2.2; boss.setAnim && boss.setAnim('charge');
    FX.chargeUp(() => boss.muzzle().add(V3(0, 2, 0)), charge, [1, 0.3, 0.5], 5); SFX.play('beamWarn', boss.pos, 1); shout((boss.def && boss.def.sprite) || 'boss', 'charge', boss.pos, 1.3); yield charge;
    boss.setAnim && boss.setAnim('beam');
    const m = boss.muzzle().add(V3(0, 2, 0)); const burst = Math.round((o.burst || 40) * Math.sqrt(D()));
    const pr = Proj.spawn({ pos: m, vel: toPlayer(m).multiplyScalar(o.speed || 9), team: boss.team || 'ff', dmg: (o.dmg || 45) * (G.difficultyDmg || 1), radius: size, size, color: o.color ?? 0xff4080, life: o.life || 5, owner: boss, kind: 'boss', explode: 7, homing: 0.5, stretch: 0 });
    const pop = at => { for (let i = 0; i < burst; i++) { const y = 1 - (i + 0.5) / burst * 2, rr = Math.sqrt(1 - y * y), th = i * 2.39996; shot(boss, at.clone(), V3(Math.cos(th) * rr, y, Math.sin(th) * rr), { speed: 13, size: 0.4, color: o.burstColor ?? 0xff70c0 }); } };
    if (pr) { let done = false; pr.onHit = (p, at) => { if (!done) { done = true; pop(at); } }; Tasks.run((function* () { const life = pr.life; let t = 0; while (t < life - 0.05 && pr.alive && !done) { t += G.dt; yield null; } if (!done && pr.owner === boss) { done = true; pr.alive = false; FX.explosion(pr.p.clone(), 6); pop(pr.p.clone()); } })()); }
    SFX.play('plasma', m, 1.2); yield 1;
  },
  // ---- BROADSIDE: a battery of turrets along the hull, each firing an aimed burst in turn
  *broadside(boss, o = {}) {
    const guns = o.guns || 6, len = o.length || 30, bursts = o.bursts || 3;
    boss.setAnim && boss.setAnim('fire');
    const pts = () => { const c = boss.muzzle(); const to = toPlayer(c); const side = V3().crossVectors(to, UP).normalize(); return Array.from({ length: guns }, (_, i) => c.clone().addScaledVector(side, (i / (guns - 1) - 0.5) * len).add(V3(0, (i % 2) * 2 - 1, 0))); };
    for (const p of pts()) FX.flash(p, 0xffd060, 10, 0.3, 10); SFX.play('warn', boss.pos, 0.7); yield 0.5;
    for (let b = 0; b < bursts; b++) {
      for (const p of pts()) { const d = toPlayer(p); for (let k = -1; k <= 1; k++) { const dd = d.clone(); dd.x += k * 0.05 + rand(-0.02, 0.02); dd.y += rand(-0.03, 0.03); dd.z += -k * 0.05; shot(boss, p, dd, Object.assign({ speed: 26, size: 0.32, color: 0xffb040 }, o)); } FX.flash(p, 0xffd060, 6, 0.08, 6); }
      SFX.play('rifle', boss.pos, 1); yield o.gap || 0.35;
    }
  },
  // ---- SUMMON: call reinforcements (drop pods / dropship / out of a hangar in the air)
  *summon(boss, o = {}) {
    boss.setAnim && boss.setAnim('power'); const n = o.count || 4; const type = o.type || 'ffSoldier';
    if (o.air) { for (let i = 0; i < n; i++) { const p = boss.pos.clone().add(V3(rand(-12, 12), rand(-4, 2), rand(-12, 12))); FX.kiBurst(p, [1, 0.7, 0.4], 12, 6, 0.3); const a = spawn(Array.isArray(type) ? pick(type) : type, p); a.fly = true; a.aware = true; a.target = G.player; if (o.noShadow) a.body.shadow.visible = false; yield 0.25; } yield 0.6; return; }
    if (o.dropship) { const p = G.world.randomOpenPoint(boss.pos.x, boss.pos.z, 10, 25); G.world.dropship(p, 'ff', at => { for (let i = 0; i < n; i++) spawn(Array.isArray(type) ? pick(type) : type, G.world.randomOpenPoint(at.x, at.z, 1, 5)); }); yield 1; return; }
    for (let i = 0; i < n; i++) {
      const p = G.world.randomOpenPoint(boss.pos.x, boss.pos.z, 8, 22); const pp = p.clone();
      FX.teleCircle(pp, 2, 1.0, 0xa040ff, () => { FX.explosion(pp.clone().setY(0.5), 2, { color: [0.7, 0.3, 1], silent: true }); spawn(Array.isArray(type) ? pick(type) : type, pp); });
      // falling pod streak
      Tasks.run((function* () { let t = 0; while (t < 1) { t += G.dt; FX.add.emit(pp.x, 60 * (1 - t), pp.z, 0, 0, 0, 0.2, 1.2, 0.3, 0.8, 0.5, 1, 1); yield null; } })());
      yield 0.15;
    }
    yield 0.8;
  },
  // ---- LANES: parallel strips of ground light up, then bolts scream down every one of them; stand between the strips
  *lanes(boss, o = {}) {
    const n = o.count || 5, gap = o.spacing || 5, len = o.length || 70, waves = o.waves || 2, w = o.width || 2;
    boss.setAnim && boss.setAnim('power');
    for (let k = 0; k < waves; k++) {
      const m = boss.muzzle(), fwd = flatToPlayer(m), side = V3(-fwd.z, 0, fwd.x), base = V3(m.x, 0, m.z), P = G.player;
      const off = (P ? side.dot(P.pos.clone().sub(base)) : 0) + (k % 2 ? gap / 2 : 0); // the first wave has a strip right under the player
      const starts = []; for (let i = 0; i < n; i++) { const st = base.clone().addScaledVector(side, off + (i - (n - 1) / 2) * gap); starts.push(st); FX.teleLane(st, fwd, len, w, o.telegraph || 0.85, o.color ?? 0xff3020); }
      SFX.play('warn', m, 0.9); yield o.telegraph || 0.85;
      for (let b = 0; b < 5; b++) { for (const st of starts) shot(boss, st.clone().setY(1), fwd, Object.assign({ speed: 48, size: 0.5, dmg: 16, life: 2.2, noWorld: true }, o)); SFX.play('bossShot', m, 0.8); yield 0.07; }
      yield o.gap || 0.5;
    }
  },
  // ---- MINES: charges land around the player, glow on the ground, then each bursts into a ring; the rings cross each other
  *mines(boss, o = {}) {
    const n = Math.round((o.count || 6) * Math.sqrt(D())), r = o.radius || 3, delay = o.delay || 1.5, burst = o.burst || 10;
    boss.setAnim && boss.setAnim('throw'); const P = G.player;
    for (let i = 0; i < n; i++) {
      const c = P ? P.pos : boss.pos, pp = V3(c.x + (i ? rand(-11, 11) : 0), 0, c.z + (i ? rand(-11, 11) : 0)), from = boss.muzzle();
      Tasks.run((function* () { let t = 0; while (t < 0.45) { t += G.dt; const q = from.clone().lerp(pp, t / 0.45); q.y += Math.sin(t / 0.45 * Math.PI) * 5; FX.add.emit(q.x, q.y, q.z, 0, 0, 0, 0.25, 0.9, 1, 0.8, 0.3, 1, 1); yield null; } })());
      FX.teleCircle(pp, r, delay, o.color ?? 0xffa020, () => {
        FX.explosion(pp.clone().setY(0.5), r * 0.8, { silent: i % 2 === 1, noDebris: true }); Combat.radiusDamage(pp.clone().setY(0.8), r, o.dmg || 25, boss.team, boss);
        for (let b = 0; b < burst; b++) { const th = b / burst * Math.PI * 2 + i; shot(boss, pp.clone().setY(1), V3(Math.cos(th), 0, Math.sin(th)), { speed: o.speed || 11, size: 0.32, color: o.shotColor ?? 0xffc040, life: 3 }); }
      });
      SFX.play('plasma', from, 0.5); yield o.interval ?? 0.22;
    }
    yield delay + 0.3;
  },
  // ---- SNIPE: a targeting line locks where the player is heading, then a very fast heavy bolt follows it; several in a row
  *snipe(boss, o = {}) {
    const n = o.count || 3, len = o.length || 90, lock = o.lock || 0.55; boss.setAnim && boss.setAnim('charge');
    for (let k = 0; k < n; k++) {
      const m = boss.muzzle(), P = G.player; if (!P) return;
      const aim = P.center().addScaledVector(P.vel || V3(), 0.3).sub(m).normalize();
      FX.laserLine(m, m.clone().addScaledVector(aim, len), lock, 0xff2020); SFX.play('warn', m, 0.8); yield lock;
      const mm = boss.muzzle(); boss.setAnim && boss.setAnim('throw');
      shot(boss, mm, aim, Object.assign({ speed: 75, size: 0.6, dmg: 26, life: 2.5, color: 0xffffff }, o));
      if (o.flank) { const B = basisTo(aim); for (const sgn of [-1, 1]) shot(boss, mm, aim.clone().addScaledVector(B.r, sgn * 0.07), Object.assign({ speed: 40, size: 0.35, life: 3 }, o)); }
      SFX.play('rail', mm, 0.9); FX.flash(mm, o.color || 0xffffff, 16, 0.1, 12); yield o.gap || 0.3;
    }
    yield 0.3;
  },
  // ---- FLOWER: bursts of petals (each a small fan, fastest in the middle) that turn a little every wave
  *flower(boss, o = {}) {
    const petals = o.petals || 6, waves = o.waves || 5, per = o.per || 5, sp = o.speed || 12;
    boss.setAnim && boss.setAnim('power'); FX.chargeUp(() => boss.muzzle(), 0.55, [1, 0.5, 0.9], 2.4); SFX.play('charge', boss.pos, 0.5); yield 0.55;
    const turn = (Math.random() < 0.5 ? 1 : -1) * Math.PI / petals; let base = rand(0, 6.28);
    for (let w = 0; w < waves; w++) {
      const m = boss.muzzle(), y = dip(m); base += turn;
      for (let pt = 0; pt < petals; pt++) for (let k = 0; k < per; k++) { const e = k - (per - 1) / 2, th = base + pt / petals * Math.PI * 2 + e * 0.075; shot(boss, m, V3(Math.cos(th), y, Math.sin(th)), Object.assign({ size: 0.36 }, o, { speed: (sp + ((per - 1) / 2 - Math.abs(e)) * 1.8) })); }
      SFX.play('bossShot', m, 0.8); FX.flash(m, o.color || 0xff50e0, 16, 0.12, 12); yield o.gap || 0.4;
    }
  },
  // ---- SLAM: the boss leaps (or dives) onto where the player stands; the landing blasts a shockwave and a ring of shots
  *slam(boss, o = {}) {
    const P = G.player; if (!P) return; const r = o.radius || 7, T = o.time || 1.0, lim = G.world ? G.world.S - 6 : 1e9;
    const target = V3(clamp(P.pos.x, -lim, lim), 0, clamp(P.pos.z, -lim, lim)), start = boss.pos.clone();
    if (P.pos.y > 2.5 && G.world && !G.world.roomAt(target.x, target.z, 1.2, 3)) target.copy(G.world.randomOpenPoint(boss.pos.x, boss.pos.z, 4, 16)).setY(0); // you are up on a roof: he lands beside the building, not inside it
    boss.setAnim && boss.setAnim('leap'); FX.teleCircle(target, r, T, 0xff3020); creature(boss.pos, boss.vox || 'brute', 1, 'roar'); SFX.play('warn', boss.pos, 1);
    boss.charging = true; let t = 0;
    while (t < T) { t += G.dt; const k = Math.min(1, t / T), e = k * k * (3 - 2 * k); boss.pos.lerpVectors(start, target, e); boss.pos.y = start.y * (1 - e) + Math.sin(k * Math.PI) * (o.height || 9); yield null; }
    boss.pos.copy(target); boss.charging = false;
    FX.shockwave(target.clone().setY(0.2), r * 1.6, 0xffaa40, 0.5); FX.explosion(target.clone().setY(0.6), r * 0.7, { noDebris: true }); SFX.play('thud', target, 1.2); G.shake = Math.max(G.shake, 0.6);
    Combat.radiusDamage(target.clone().setY(0.8), r, o.dmg || 35, boss.team, boss);
    for (let w = 0; w < (o.rings || 1); w++) { const cnt = o.count || 20; for (let i = 0; i < cnt; i++) { const th = (i + w * 0.5) / cnt * Math.PI * 2; shot(boss, target.clone().setY(1), V3(Math.cos(th), 0, Math.sin(th)), { speed: 14 + w * 3, size: 0.36, color: o.color ?? 0xffa030, life: 4 }); } if (w < (o.rings || 1) - 1) yield 0.3; }
    yield o.recover || 0.8;
  },
  // ---- CROSS: rotating cross of 4 lasers (area denial) around the boss
  *cross(boss, o = {}) {
    const dur = o.duration || 4, len = o.length || 45, spin = (o.spin || 0.6) * (Math.random() < 0.5 ? 1 : -1), arms = o.arms || 4;
    boss.setAnim && boss.setAnim('power'); let ang = rand(0, 6.28);
    const tele = []; for (let a = 0; a < arms; a++) { const th = ang + a / arms * Math.PI * 2; tele.push(FX.teleLane(boss.pos.clone().setY(0), V3(Math.cos(th), 0, Math.sin(th)), len, 2.2, 1.0, 0xff2050)); }
    SFX.play('beamWarn', boss.pos, 1); yield 1.0;
    const beams = []; for (let a = 0; a < arms; a++) beams.push(FX.beam(boss.muzzle(), boss.muzzle(), 0.9, o.color ?? 0xff3070, dur));
    SFX.play('beam', boss.pos, 1); let t = 0;
    while (t < dur) {
      t += G.dt; ang += spin * G.dt * (1 + t * 0.15);
      for (let a = 0; a < arms; a++) {
        const th = ang + a / arms * Math.PI * 2; const m = boss.pos.clone().setY(1.2), dd = V3(Math.cos(th), 0, Math.sin(th)), wh = G.world && G.world.raycast(m, dd, len); const end = m.clone().addScaledVector(dd, wh ? wh.t : len); // cover works
        beams[a].from.copy(m); beams[a].to.copy(end);
        if (G.player && G.player.pos.y < 2.6 && pointSegDist(G.player.center(), m, end) < 1.3) G.player.damage(70 * G.dt * (G.difficultyDmg || 1), G.player.center(), null, boss);
      }
      yield null;
    }
  },
};

// Weighted random attack picker with no immediate repeats
export function pickAttack(list, last) {
  const pool = list.filter(a => a !== last || list.length === 1); let tot = pool.reduce((s, a) => s + (a.w || 1), 0); let r = Math.random() * tot;
  for (const a of pool) { r -= a.w || 1; if (r <= 0) return a; } return pool[0];
}
