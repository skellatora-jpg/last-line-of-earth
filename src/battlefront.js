// Big-battle layer for war missions: a living front line around the player.
// - mid-range tracer and ki exchanges between a friendly line and an enemy line (blocked by walls, so they follow streets)
// - shell bursts landing away from the player, allied air strikes with bomb chains, enemy dropships descending far off
// - extra real soldiers on both sides that fight each other; they never count toward mission objectives
import { THREE, G, V3, rand, pick, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX } from './audio.js';
import { spawn } from './actors.js';
import { UI } from './ui.js';

const _d = new THREE.Vector3();
function blocked(a, b) { // segment vs world boxes (slab test); ignores floors and ceilings
  const W = G.world; _d.subVectors(b, a);
  for (const c of W.colliders) {
    if (c.max.y < 1.5 || c.min.y > 30) continue;
    let t0 = 0, t1 = 1, ok = true;
    for (const ax of ['x', 'y', 'z']) {
      const d = _d[ax], o = a[ax], lo = c.min[ax], hi = c.max[ax];
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; }
      let u0 = (lo - o) / d, u1 = (hi - o) / d; if (u0 > u1) [u0, u1] = [u1, u0];
      t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

// cfg: { I: intensity, dir: -1 (enemy toward -z), tracers, air, drops, allies: [types], enemies: [types], nAllies, nEnemies, flankX }
export function battlefront(cfg = {}) {
  const I = cfg.I ?? 1, dir = cfg.dir ?? -1, W = G.world, S = W.S - 6;
  const inMap = p => Math.abs(p.x) < S && Math.abs(p.z) < S;
  const P = () => G.player.pos;
  const allyPt = () => { const p = P(); return V3(p.x + rand(-60, 60), 1.3, p.z - dir * rand(-6, 22)); };
  const enemyPt = () => { const p = P(); return V3(p.x + rand(-70, 70), 1.3, p.z + dir * rand(45, 95)); };
  const far = (p, r) => p.distanceTo(P()) > r;
  let tTr = 0, tShell = 2, tAir = rand(10, 18), tDrop = rand(16, 26), tReinf = 3;
  const extras = [];
  const t = Tasks.run((function* () {
    while (true) {
      const dt = G.dt; yield null;
      if (G.state !== 'play') continue;
      const bossOn = !!UI.boss && !UI.boss.dead;
      // tracer and ki exchanges
      if (cfg.tracers !== false && (tTr -= dt) <= 0) {
        tTr = rand(0.05, 0.16) / I;
        for (let k = 0; k < 3; k++) {
          const ally = Math.random() < 0.55, a = ally ? allyPt() : enemyPt(), b = ally ? enemyPt() : allyPt();
          if (!inMap(a) || !inMap(b) || !far(a, 20) || blocked(a, b)) continue;
          b.y = rand(0.6, 2.4);
          if (ally || Math.random() < 0.5) { const from = a.clone(), to = b.clone(), col = ally ? 0xffd070 : 0xff5040; for (let n = 0; n < (ally ? 3 : 2); n++) setTimeout(() => FX.tracer(from, to.clone().add(V3(rand(-1, 1), rand(-0.4, 0.4), rand(-1, 1))), col, 0.05, 0.07), n * 70); }
          else kiBolt(a, b);
          if (Math.random() < 0.3) FX.sparks(b, 4, [1, 0.8, 0.4], 6, 0.12);
          break;
        }
      }
      // shell bursts away from the player
      if ((tShell -= dt) <= 0) {
        tShell = rand(1.2, 3.2) / I;
        const p = Math.random() < 0.7 ? enemyPt() : allyPt(); p.y = 0.4;
        if (inMap(p) && far(p, 28)) { FX.explosion(p, rand(2.5, 4), { color: [1, 0.6, 0.25] }); FX.puff(p, 10, [0.45, 0.4, 0.35], 2.5); SFX.play('distantBoom', p, 0.5); }
      }
      // allied air strike: two fighters sweep across the enemy line and walk bombs along it
      if (cfg.air !== false && (tAir -= dt) <= 0) { tAir = rand(28, 48) / I; airStrike(); }
      // enemy dropships descending in the distance
      if (cfg.drops !== false && (tDrop -= dt) <= 0) { tDrop = rand(30, 50) / I; const p = enemyPt(); p.z += dir * 30; p.y = 0; if (inMap(p)) W.dropship(p, 'ff', null); }
      // extra soldiers: keep both sides topped up (paused during boss fights)
      if ((tReinf -= dt) <= 0) {
        tReinf = 6;
        for (let i = extras.length - 1; i >= 0; i--) if (extras[i].dead || extras[i].removed) extras.splice(i, 1);
        if (!bossOn || cfg.duringBoss) {
          const na = extras.filter(a => a.team === 'ally').length, ne = extras.length - na;
          if (cfg.allies && na < (cfg.nAllies ?? 4)) for (let i = 0; i < 2; i++) {
            const p = P(), q = W.randomOpenPoint(p.x + rand(-14, 14), p.z - dir * rand(14, 24), 0.5, 6);
            if (!inMap(q) || !far(q, 10)) continue; const a = spawn(pick(cfg.allies), q, { team: 'ally', follow: G.player, followOffset: V3(rand(-12, 12), 0, rand(-6, 10)) }); a.extra = true; extras.push(a);
          }
          if (cfg.enemies && ne < (cfg.nEnemies ?? 5)) for (let i = 0; i < 2; i++) {
            const p = P(), q = W.randomOpenPoint(p.x + rand(-40, 40), p.z + dir * rand(50, 75), 0.5, 8);
            if (!inMap(q) || !far(q, 40)) continue; const e = spawn(pick(cfg.enemies), q, { goal: V3(p.x + rand(-15, 15), 0, p.z + dir * rand(8, 20)) }); e.extra = true; extras.push(e);
          }
        }
      }
    }
  })());
  function kiBolt(a, b) {
    const from = a.clone(), dir3 = b.clone().sub(a), len = dir3.length(); dir3.normalize(); const sp = 70;
    Tasks.run((function* () { let s = 0; while (s < len) { s += sp * G.dt; const p = from.clone().addScaledVector(dir3, Math.min(s, len)); FX.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.12, 0.9, 0.3, 1, 0.35, 0.9, 1); yield null; } FX.add.emit(b.x, b.y, b.z, 0, 0, 0, 0.25, 2.2, 0.2, 1, 0.5, 1, 1); })());
  }
  function airStrike() {
    const p = P(), z = p.z + dir * rand(55, 85), x0 = -W.S - 140, x1 = W.S + 140, y = rand(26, 36), flip = Math.random() < 0.5;
    const from = V3(flip ? x1 : x0, y, z), to = V3(flip ? x0 : x1, y, z), speed = 95;
    W.flyover({ faction: 'gp', from, to, y, speed }); W.flyover({ faction: 'gp', from: from.clone().add(V3(flip ? 14 : -14, 3, dir * 8)), to: to.clone().add(V3(flip ? 14 : -14, 3, dir * 8)), y, speed });
    SFX.play('dash', null, 0.5);
    const dur = from.distanceTo(to) / speed;
    for (let k = 0; k < 9; k++) {
      const x = -S + (2 * S) * (k + rand(0, 0.6)) / 9, frac = (flip ? x1 - x : x - x0) / (x1 - x0);
      setTimeout(() => { if (G.world !== W) return; const q = V3(x, 0.4, z + rand(-6, 6)); if (!inMap(q) || !far(q, 25)) return; FX.explosion(q, rand(3.5, 5), { color: [1, 0.55, 0.2] }); FX.puff(q, 14, [0.4, 0.36, 0.32], 3); SFX.play('distantBoom', q, 0.8); G.shake = Math.max(G.shake, 0.08); }, (frac * dur + 0.6) * 1000);
    }
  }
  return { kill: () => t.kill(), extras };
}
