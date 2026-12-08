// Campaign, side ops and endgame modes. Missions are generator scripts using the Ctx helper toolkit.
import { THREE, G, rand, randi, pick, clamp, V3, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX, Music, creature } from './audio.js';
import { UI } from './ui.js';
import { spawn, spawnSquad, alive, hostilesAlive } from './actors.js';
import { spawnBoss, Structure } from './bosses.js';
import { Pickups } from './combat.js';
import { Progress } from './progress.js';
import { Level } from './level.js';
import { M1 } from './m1.js';
import { M2, M3, M4, M5 } from './act1.js';
import { M6, M7, M8 } from './act2.js';
import { M9, M10, M11, M12 } from './act3.js';
import { M9B, M10B } from './act3b.js';

// ---------- Mission context toolkit ----------
export class Ctx {
  constructor(m) { this.m = m; this.failed = false; this.done = false; this.kills = 0; this.t0 = G.time; }
  get P() { return G.player; }
  say(sp, tx, o) { return UI.say(sp, tx, o); }
  radio(sp, tx, o) { UI.chatter(sp, tx, o); }
  *radioWait(sp, tx, o) { yield* UI.say(sp, tx, Object.assign({ radio: true }, o)); }
  objective(t, s) { UI.objective(t, s); }
  hint(t) { UI.toast(t, '#a0d8ff', 3.5); }
  music(name, i = 1) { Music.play(name, i); }
  intensity(i) { Music.setIntensity(i); }
  war(i) { G.world.ambient.intensity = i; }
  // spawning
  squad(type, n, at, o = {}) { return spawnSquad(type, n, at, o); }
  allies(type, n, o = {}) { return spawnSquad(type, n, this.P.pos, Object.assign({ follow: this.P, spread: 6 }, o)); }
  hero(type, sprite, o = {}) { return spawn(type, G.world.randomOpenPoint(this.P.pos.x, this.P.pos.z, 3, 6), Object.assign({ sprite, follow: this.P, hero: true, invuln: true }, o)); }
  drop(at, types, n, faction = 'ff') { const out = []; G.world.dropship(at, faction, p => { for (let i = 0; i < n; i++) out.push(spawn(Array.isArray(types) ? pick(types) : types, G.world.randomOpenPoint(p.x, p.z, 1, 6))); }); return out; }
  pods(at, types, n) { for (let i = 0; i < n; i++) { const p = G.world.randomOpenPoint(at.x, at.z, 2, 10); Tasks.run((function* () { yield i * 0.25; Level.podDrop(p, Array.isArray(types) ? pick(types) : types); })()); } }
  // waits
  *wait(t) { yield t; }
  *waitClear(max = 999, leftover = 0) { const t0 = G.time; yield () => hostilesAlive() <= leftover || G.time - t0 > max; }
  *reach(pos, r = 5, label = 'GO') { const mk = UI.marker(() => pos.clone().setY(pos.y + 2), label); yield () => this.P.pos.distanceTo(pos) < r; mk.remove(); SFX.play('objective'); }
  // stand in a spot for a few seconds (plant a charge, hack a terminal); leaving the circle pauses the progress
  *interact(pos, label = 'USE', secs = 2.5, r = 2.8) {
    const mk = UI.marker(() => pos.clone().setY(pos.y + 1.5), label, '#ffd040'); let t = 0;
    yield () => { const inside = this.P.pos.distanceTo(pos) < r; if (inside) t += G.dt; const n = Math.round(Math.min(1, t / secs) * 10); UI.objectiveSub(inside ? `${label}: <b>${'■'.repeat(n)}${'□'.repeat(10 - n)}</b>` : `Get to the marker — ${label}`); return t >= secs; };
    mk.remove(); SFX.play('objective'); UI.objectiveSub('');
  }
  *survive(seconds, label = 'SURVIVE') { const t0 = G.time; const tick = () => { const left = Math.max(0, seconds - (G.time - t0)); UI.objectiveSub(`${label}: <b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b>`); return left <= 0; }; yield tick; }
  *waves(list, opts = {}) { // list of {at:pos, types, n, drop:true|pods}
    const osEl = UI.obj.querySelector('.os'), base = osEl && !/^Wave \d/.test(osEl.textContent) ? osEl.innerHTML : ''; // keep the objective's own instruction
    for (let i = 0; i < list.length; i++) {
      const w = list[i]; UI.objectiveSub((base ? base + ' — ' : '') + `Wave ${i + 1} / ${list.length}`);
      const at = w.at || G.world.randomOpenPoint(this.P.pos.x, this.P.pos.z, 25, 45);
      if (w.drop) this.drop(at, w.types, w.n); else if (w.pods) this.pods(at, w.types, w.n); else this.squad(w.types, w.n, at);
      if (w.say) this.radio(...w.say);
      yield 2.5; yield* this.waitClear(w.max || 90, w.leftover ?? 1);
    }
  }
  structure(kind, pos, o) { return new Structure(kind, pos, o); }
  boss(id, pos, o = {}) { const b = spawnBoss(id, pos, o); if (o.name) b.name = o.name; if (o.sub) b.sub = o.sub; if (o.hpMult) { b.maxHp = b.hp = b.maxHp * o.hpMult; b.cardScale = o.hpMult; } UI.setBoss(b, o.objectiveText); UI.bossCard(b); Music.play(o.music || 'boss', 1); return b; }
  dragonBall(n, pos) { if (!G.save.dragonBalls.includes(n)) { const p = Pickups.spawn('dragonball', pos.clone().setY(1), { life: 1e9, data: n, vel: V3() }); p.magnet = false; } }
  intel(id, pos) { if (!G.save.intel.includes(id)) { const p = Pickups.spawn('intel', pos.clone().setY(1), { life: 1e9, data: id, vel: V3() }); } }
  supply(pos) { Pickups.spawn('bigHealth', pos.clone().setY(1), { life: 1e9, vel: V3() }); Pickups.spawn('ammo', pos.clone().add(V3(1, 1, 0)), { life: 1e9, vel: V3() }); Pickups.spawn('ammo', pos.clone().add(V3(-1, 1, 0)), { life: 1e9, vel: V3() }); const ws = ['smg', 'rocket', 'minigun', 'flamer']; Pickups.spawn('weapon', pos.clone().add(V3(0, 1, 1.6)), { life: 1e9, vel: V3(), data: ws[Math.floor(Math.random() * ws.length)] }); }
  // cutscene: freezes play, letterbox, script drives the camera
  *cine(fn) {
    const prev = G.state; G.state = 'cutscene'; G.camOverride = true; UI.letterbox(true); if (this.P) this.P.frozen = true;
    try { yield* fn(this); } finally { G.camOverride = false; G.state = 'play'; UI.letterbox(false); if (this.P) { this.P.frozen = false; this.P.iframes = 1; } UI.subs.style.display = 'none'; if (G.cineSkip) { const cd = document.getElementById('card'); if (cd) cd.classList.remove('show'); } }
  }
  *cam(from, to, lookA, lookB, dur = 3, ease = true) {
    let t = 0; const c = G.camera;
    while (t < dur) { t = Math.min(dur, t + G.dt); let k = t / dur; if (ease) k = k * k * (3 - 2 * k); c.position.lerpVectors(from, to, k); const l = lookA.clone().lerp(lookB, k); c.lookAt(l); c.fov = 70; c.updateProjectionMatrix(); yield null; }
  }
  camHold(pos, look) { G.camera.position.copy(pos); G.camera.lookAt(look); }
  fail(reason) { this.failed = true; G.app.missionFailed(reason); }
  playerAhead(d = 20) { const f = this.P.forward(); f.y = 0; f.normalize(); return this.P.pos.clone().addScaledVector(f, d); }
}

// actor that just stands for scenes
function npc(sprite, pos, facing = 0, type = 'resistance') { const a = spawn(type, pos, { sprite, passive: true, invuln: true, team: 'ally' }); a.facing = facing; return a; }

// ---------- Common level layouts ----------
const START = V3(0, 0, 92), NORTH = V3(0, 0, -80);
const W = (theme, sky, seed, extra = {}) => Object.assign({ theme, sky, seed, size: 110, war: 0.7, clear: [{ x: 0, z: 0, r: 32 }, { x: 0, z: 92, r: 12 }, { x: 0, z: -80, r: 14 }] }, extra);

// ================================================================== CAMPAIGN
export const MISSIONS = [
// ---------------------------------------------------------------- ACT I : LOYAL SOLDIER
M1,
M2, M3, M4, M5,
// ---------------------------------------------------------------- ACT II : DEFECTOR
M6, M7, M8,
// ---------------------------------------------------------------- ACT III : LAST LINE
M9, M9B, M10, M10B, M11, M12,
];
MISSIONS.forEach((m, i) => m.stageNo = i + 1);
function await_glow() { const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`, fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; void main(){ float f=abs(dot(vN,vV)); vec3 c=mix(vec3(1.0,0.35,0.05), vec3(1.0,0.95,0.7), pow(f,2.0)); c*=1.5+0.3*sin(uTime*8.0); gl_FragColor=vec4(c,1.0);} `, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }); return m; }

// ================================================================== SIDE OPS (Resistance Ops, unlocked after Act I)
// Supply depot: each cache sits in a container bay (stacked shipping containers on the outer sides, sandbags facing in),
// with loose container rows between bays so the yard has cover and a high route instead of an empty slab.
function depotYard() {
  const L = Level, cols = [[150, 60, 50], [60, 90, 140], [170, 140, 60], [90, 110, 80]];
  const cont = (x, z, axis, y = 0, tint = cols[(Math.abs(x * 3 + z) | 0) % 4]) => axis === 'x' ? L.box(x - 6, z - 1.3, x + 6, z + 1.3, 2.6, L.metal(tint), { y }) : L.box(x - 1.3, z - 6, x + 1.3, z + 6, 2.6, L.metal(tint), { y });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 60, z = sz * 60;
    cont(x, z + sz * 9, 'x'); cont(x + sx * 9, z, 'z'); cont(x + sx * 2, z + sz * 9, 'x', 2.6);
    L.stairs(x - sx * 7.5, z + sz * 9, sx, 0, 2.6, 2.4);
    L.blockade(x - sx * 7, z - sz * 3, 5, 'z', 1.8, 'sandbag', true); L.blockade(x - sx * 3, z - sz * 7, 5, 'x', 1.8, 'sandbag', true);
  }
  for (const [x, z, a] of [[0, 34, 'x'], [0, -34, 'x'], [34, 0, 'z'], [-34, 0, 'z'], [22, 58, 'z'], [-22, -58, 'z'], [58, -22, 'x'], [-58, 22, 'x']]) { cont(x, z, a); if ((x + z) % 4 === 0) cont(x, z, a, 2.6); }
  G.world.gridDirty = true;
}
export const SIDE_OPS = [
  { id: 's1', title: 'Bounty: The Elite Hunters', loc: 'Diablo Wastes', brief: 'A squad of Frieza Force elites is hunting resistance scouts. Hunt them first.', world: W('wasteland', 'dusk', 2001, { war: 0.6 }), start: { pos: START, yaw: 0 }, music: 'war', rrHostile: true, xp: 400,
    *script(c) { c.allies('resistance', 3); c.objective('Eliminate the elite squads'); yield* c.waves([{ at: V3(0, 0, 20), types: ['ffElite', 'ffSoldier'], n: 6, pods: true }, { at: V3(-30, 0, -20), types: ['ffElite', 'ffElite', 'ffHeavy'], n: 6, pods: true }, { at: V3(30, 0, -40), types: ['ffElite'], n: 6, pods: true }]); c.objective('Bounty target: Kragg\'s brother, Grukk'); let d = false; const b = c.boss('kragg', V3(0, 0, -20), { onDefeat: () => d = true, name: 'GRUKK THE LESSER', sub: "Kragg's little brother — Bounty Target", hpMult: 0.7 }); yield () => d; } },
  { id: 's2', title: 'Supply Raid', loc: 'Frieza Force Depot', brief: 'Destroy four Frieza Force supply caches before they can be airlifted out. Dragon Radar shows a signal nearby...', world: W('base', 'day', 2002, { war: 0.4, clear: [{ x: 0, z: 0, r: 20 }, { x: 0, z: 92, r: 12 }, { x: 60, z: 60, r: 7 }, { x: -60, z: 60, r: 7 }, { x: 60, z: -60, r: 7 }, { x: -60, z: -60, r: 7 }] }), start: { pos: START, yaw: 0 }, music: 'war', rrHostile: true, xp: 350,
    *script(c) { depotYard(); c.dragonBall(7, V3(0, 0, -95)); let n = 4; c.objective('Destroy the supply caches', `${n} remaining`); [V3(60, 0, 60), V3(-60, 0, 60), V3(60, 0, -60), V3(-60, 0, -60)].forEach(p => { const s = c.structure('device', p, { team: 'ff', hp: 500, label: 'CACHE', onDestroy: () => { n--; UI.objectiveSub(`${n} remaining`); } }); UI.marker(() => s.dead ? null : s.center(), 'CACHE', '#ff60ff'); c.squad(['ffSoldier', 'ffHeavy', 'saibaman'], 5, p); }); const t = Tasks.run((function* () { while (true) { yield 30; c.drop(c.P.pos.clone().add(V3(20, 0, 0)), ['ffSoldier', 'ffElite'], 5); } })()); yield () => n <= 0; t.kill(); yield* c.waitClear(40, 1); } },
  { id: 's3', title: 'Rescue Run', loc: 'East City — Outskirts', brief: 'A shelter is under attack. Get the civilians to the shuttle.', world: W('city', 'dusk', 2003, { war: 0.6 }), start: { pos: START, yaw: 0 }, music: 'tense', rrHostile: true, xp: 350,
    *script(c) { c.allies('resistance', 2); c.objective('Reach the shelter'); yield* c.reach(V3(0, 0, -60), 10, 'SHELTER'); let saved = 0; const civs = []; for (let i = 0; i < 8; i++) { const cv = spawn('civilian', G.world.randomOpenPoint(0, -60, 1, 5), { follow: c.P }); civs.push(cv); } c.squad(['ffSoldier', 'saibaman', 'rrTrooper'], 8, V3(0, 0, -30)); c.objective('Escort the civilians to the shuttle'); yield* c.reach(V3(0, 0, 85), 10, 'SHUTTLE'); civs.forEach(cv => { if (!cv.dead && cv.pos.distanceTo(c.P.pos) < 25) { saved++; cv.remove(); } }); UI.toast(`${saved} civilians saved`, '#60ff90', 3); G.missionCtx.saved = saved; } },
  { id: 's4', title: 'Hold the Line', loc: 'Port Ginger Docks', brief: 'Survive escalating waves on the docks until reinforcements arrive.', world: W('harbor', 'night', 2004, { war: 0.8, size: 95, clear: [{ x: 0, z: 0, r: 30 }, { x: 0, z: 80, r: 12 }] }), start: { pos: V3(0, 0, 10), yaw: 0 }, music: 'war', rrHostile: true, xp: 450,
    *script(c) { c.allies(['resistance', 'gpOfficer'], 4); c.objective('Hold the docks'); yield* c.waves([{ types: ['ffSoldier', 'saibaman'], n: 8, drop: true }, { types: ['ffSoldier', 'ffHeavy'], n: 9, drop: true }, { types: ['rrTrooper', 'rrRobot'], n: 8, drop: true }, { types: ['ffElite', 'ffHeavy', 'ffSoldier'], n: 11, pods: true }, { types: ['saibaman'], n: 18, pods: true }]); } },
];

// ================================================================== ENDGAME
export const ENDLESS = { id: 'endless', title: 'Endless War', loc: 'The Last Line — Survival', brief: 'Infinite escalating waves. Every 5th wave, a commander arrives. How long can Earth hold?', world: W('wasteland', 'war', 3001, { war: 1 }), start: { pos: V3(0, 0, 20), yaw: 0 }, music: 'war', rrHostile: true, endless: true,
  *script(c) {
    c.allies(['resistance', 'gpOfficer'], 3); let wave = 0; G.missionCtx.wave = 0;
    const bossIds = ['kragg', 'nyx', 'voss', 'zorvath2'];
    while (true) {
      wave++; G.missionCtx.wave = wave; UI.banner(`WAVE ${wave}`, wave % 5 === 0 ? 'A COMMANDER APPROACHES' : ''); c.objective(`Survive — Wave ${wave}`);
      if (wave % 5 === 0) { let d = false; const b = c.boss(bossIds[(wave / 5 - 1) % bossIds.length], V3(0, 0, -20), { onDefeat: () => d = true }); b.maxHp = b.hp = b.maxHp * (0.6 + wave * 0.05); yield () => d; c.music('war', 1); c.supply(c.P.pos.clone().add(V3(3, 0, 0))); continue; }
      const n = 5 + wave * 2; const pool = wave < 3 ? ['ffSoldier', 'saibaman'] : wave < 7 ? ['ffSoldier', 'saibaman', 'ffHeavy', 'rrTrooper'] : ['ffSoldier', 'ffHeavy', 'ffElite', 'rrTrooper', 'rrRobot', 'saibaman'];
      for (let k = 0; k < Math.ceil(n / 8); k++) c.drop(G.world.randomOpenPoint(c.P.pos.x, c.P.pos.z, 20, 40), pool, Math.min(8, n - k * 8));
      yield 4; yield* c.waitClear(120, 0);
      if (wave % 2 === 0) c.supply(G.world.randomOpenPoint(c.P.pos.x, c.P.pos.z, 3, 8));
    }
  } };
export const BOSS_RUSH = { id: 'bossrush', title: 'Boss Rush', loc: 'Memory of the War', brief: 'Face the commanders of the hidden war back-to-back. One life.', world: W('wasteland', 'war', 3002, { war: 0.8, clear: [{ x: 0, z: 0, r: 50 }, { x: 0, z: 92, r: 12 }] }), start: { pos: V3(0, 0, 30), yaw: 0 }, music: 'boss', rrHostile: true,
  *script(c) {
    const list = ['kragg', 'nyx', 'voss', 'zorvath2'];
    for (let i = 0; i < list.length; i++) {
      c.objective(`Boss Rush — Round ${i + 1} / ${list.length}`, 'One life. Supplies drop between rounds.'); UI.banner(`ROUND ${i + 1}`, ''); yield 1.6; let d = false; const b = c.boss(list[i], V3(0, list[i] === 'nyx' || list[i] === 'zorvath2' ? 7 : 0, -15), { onDefeat: () => d = true });
      if (list[i] === 'zorvath2') b.def.phases[1].attacks = b.def.phases[0].attacks; // no scripted supernova in rush
      yield () => d; yield 3; c.supply(c.P.pos.clone().add(V3(2, 0, 2))); c.P.hp = Math.min(c.P.maxHp, c.P.hp + 50); yield 2;
    }
  } };

export const INTEL = {
  ff_orders: { title: 'Frieza Force Orders — Recovered Scouter', text: 'Priority directive from Admiral Zorvath: Red Ribbon installations are NOT to be engaged. Repeat: avoid all Red Ribbon positions. Civilian centers are cleared for assault. Our "partners" will handle the rest.' },
  rr_memo_1: { title: 'RR Memo — "Civilian Management"', text: 'To all security captains: civilians are to be registered, sorted by utility and relocated to Army camps. Resistance to registration is to be treated as collaboration with the enemy. Shuttles are reserved for officers and essential personnel. — Office of Gen. Hollis' },
  rr_memo_2: { title: 'Encrypted Log — Base Crimson', text: 'Contact window confirmed with the splinter admiral. He wants fighter coordinates; we want the cities to burn just enough. When the World King signs Emergency Order 9, the Army becomes the government. Burn this after reading.' },
  last_line_file: { title: 'Project LAST LINE — Summary', text: 'An orbital ki-cannon network capable of targeting any point on Earth. Officially: planetary defense. Actual purpose per Gen. Hollis: "insurance against the World King, the Defense Force, and anyone who forgets who saved them." The name is the General\'s joke.' },
};
export const CODEX = [
  ['The Hidden War', 'While Earth\'s greatest fighters were away beyond the stars, a splinter faction of the Frieza Force struck. The war lasted days. No official record of it exists.'],
  ['Frieza Force Splinter Fleet', 'Led by Admiral Zorvath, a commander who broke from the main empire after Frieza\'s fall. Equipped with scouters, battle armor, Saibamen and orbital barges.'],
  ['Red Ribbon Army', 'Officially disbanded long ago, the Army re-formed under General Hollis as a "planetary security force" — and quietly sold Earth\'s defenses to the invaders.'],
  ['Galactic Patrol', 'Interstellar law enforcement. Undermanned and outgunned, but Inspector Quarro answered Earth\'s call anyway.'],
  ['Saiyans', 'A warrior race nearly wiped out by Frieza. A few survivors, like Tarra, scattered across the galaxy and remember who their real enemy is.'],
  ['Namekians', 'A peaceful race of warriors and healers. Kesh traveled to Earth after hearing of the invasion on a Patrol frequency.'],
  ['Dragon Balls', 'Seven mystical orbs. Gather them all to summon the Eternal Dragon and be granted a wish. Seven are hidden across the battlefields of this war.'],
];
