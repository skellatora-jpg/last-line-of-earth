// ACT II, missions 6-8. Each mission is a different kind of level:
//  M6 Occupied          — Doom-style key hunt: pylon -> officer drops BLUE key -> BLUE compound holds YELLOW key -> YELLOW compound.
//                         Soft stealth: being spotted calls a reinforcement dropship (cooldown).
//  M7 The Wasteland Line — trench assault with capture zones, then vertical mesa climbing (stairs / lift / grapple-only)
//                         to kill moon relays while the Great Ape stomps the battlefield.
//  M8 Harbor Exodus     — harbor with real water, piers, a container maze and crane lifts; boarders land at the piers
//                         while the Barge's cannons can only be angled from high ground.
import { THREE, G, V3, rand, pick, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX, creature } from './audio.js';
import { UI } from './ui.js';
import { spawn, alive, hostilesAlive } from './actors.js';
import { battlefront } from './battlefront.js';
import { Pickups } from './combat.js';
import { buildTank } from './vehicles.js';
import { pxConcrete } from './pixeltex.js';
import { lampPost, fireBarrel, jersey, tent, crateStack, roadDebris, barbedWire, tankTrap, scorch, sandbagArc, deadTree } from './terrainkit.js';
import { Progress } from './progress.js';
import { Level } from './level.js';
import { crater } from './city.js';

const L = Level;
const pts = (...a) => a.map(([x, z, y = 0]) => V3(x, y, z));
const npc = (sprite, pos, facing = 0, type = 'resistance') => { const a = spawn(type, pos, { sprite, passive: true, invuln: true, team: 'ally' }); a.facing = facing; return a; };
function dball(n, pos) { if (G.save.dragonBalls.includes(n)) return; const p = Pickups.spawn('dragonball', pos.clone(), { life: 1e9, data: n, vel: V3() }); p.magnet = false; }
const ffWall = () => L._ffw || (L._ffw = L.metal([96, 70, 120], { metalness: 0.6, roughness: 0.35 }));

// ======================================================================= M6
function compound(cx, cz, gate, opts = {}) { // FF walled lot; gate = {side:'s'|'e', w}; returns door
  const m = ffWall(), h = 6, x0 = cx - 11.5, x1 = cx + 11.5, z0 = cz - 11.5, z1 = cz + 11.5;
  const gw = gate.w / 2; let door = null;
  L.box(x0, z0 - 0.4, x1, z0 + 0.4, h, m); // north
  if (opts.westHole) { L.box(x0 - 0.4, z0, x0 + 0.4, cz - 1.5, h, m); L.box(x0 - 0.4, cz + 1.5, x0 + 0.4, z1, h, m); L.box(x0 - 0.4, cz - 1.5, x0 + 0.4, cz + 1.5, h - 3.2, m, { y: 3.2 }); }
  else L.box(x0 - 0.4, z0, x0 + 0.4, z1, h, m);
  if (gate.side === 'e') { L.box(x1 - 0.4, z0, x1 + 0.4, cz - gw - 1, h, m); L.box(x1 - 0.4, cz + gw + 1, x1 + 0.4, z1, h, m); L.box(x0, z1 - 0.4, x1, z1 + 0.4, h, m); }
  else { L.box(x1 - 0.4, z0, x1 + 0.4, z1, h, m); L.box(x0, z1 - 0.4, cx - gw - 1, z1 + 0.4, h, m); L.box(cx + gw + 1, z1 - 0.4, x1, z1 + 0.4, h, m); }
  if (gate.key) door = L.door(gate.side === 'e' ? x1 : cx, gate.side === 'e' ? cz : z1, gate.w, 5, gate.side === 'e' ? 'z' : 'x', { key: gate.key });
  const glow = new THREE.MeshBasicMaterial({ color: 0xc060ff });
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { G.world.addBox(x, 0, z, 1.6, h + 1.4, 1.6, m); const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), glow); b.position.set(x, h + 1.8, z); G.world.root.add(b); }
  return door;
}
function layoutM6() {
  const W = G.world;
  // curfew gate on the south road (Dot hacks it later) and the detention camp beyond it
  const southGate = L.door(0, 4, 12, 6, 'x', { scripted: true });
  for (const x of [-7, 7]) { W.addBox(x, 0, 4, 1.6, 7.4, 1.6, ffWall()); const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xc060ff })); b.position.set(x, 7.8, 4); W.root.add(b); }
  W.addBox(6.6, 0, 6.2, 0.8, 1.4, 0.5, L.metal([80, 60, 110])); const panelL = new THREE.PointLight(0xc060ff, 2, 5); panelL.position.set(6.6, 1.8, 6.6); W.root.add(panelL);
  compound(-20, -20, { side: 'e', w: 6 });
  const cages = [];
  for (const [cx, cz] of [[-26, -26], [-26, -14], [-16, -27]]) {
    const bar = L.metal([60, 60, 70]); const g = [];
    for (let i = 0; i <= 8; i++) { const t = -2 + i * 0.5; for (const [x, z] of [[cx + t, cz - 2], [cx + t, cz + 2], [cx - 2, cz + t]]) W.addBox(x, 0, z, 0.12, 3, 0.12, bar, { collide: false }); g.push(W.addBox(cx + 2, 0, cz + t, 0.12, 3, 0.12, bar, { collide: false })); }
    W.addBox(cx, 3, cz, 4.3, 0.15, 4.3, bar); W.addCollider(cx - 2.1, 0, cz - 2.1, cx + 2.1, 3, cz + 2.1); const col = W.colliders[W.colliders.length - 1];
    cages.push({ x: cx, z: cz, door: g, col });
  }
  for (const [x, z] of [[-12, -12], [-12, -24], [-20, -10]]) W.addBox(x, 0, z, 2.4, 1.6, 2.4, L.metal([100, 90, 110]), { hp: 120 });
  const lampC = new THREE.PointLight(0xff60ff, 4, 26); lampC.position.set(-20, 8, -20); W.root.add(lampC);
  L.sign('DETENTION', V3(-8, 6.8, -20), '#c060ff', 1).rotation.y = Math.PI / 2;
  L.blockade(-37, 40, 12, 'z', 7); L.blockade(37, 40, 12, 'z', 7); L.blockade(-37, 80, 12, 'z', 7); L.blockade(37, 80, 12, 'z', 7);
  // W compound (open gate, pylon 1, secret nook behind the cracked west wall)
  compound(-20, 60, { side: 'e', w: 5 }, { westHole: true });
  L.breakWall(-31.5, 0, 60, 0.8, 3.2, 3);
  L.box(-36, 56, -35.4, 64, 4, ffWall()); L.box(-36, 55.4, -31.9, 56, 4, ffWall()); L.box(-36, 64, -31.9, 64.6, 4, ffWall());
  L.secret(V3(-34, 0, 60), 2, () => { L.pickups([['senzu', -34, 1, 58], ['ammo', -34, 1, 62], ['radar', -32, 1, 60]]); });
  // N compound (BLUE door): raised platform with the YELLOW key; watchtower secret
  const blue = compound(-20, 20, { side: 's', w: 6, key: 'blue' });
  W.addBox(-13, 0, 13, 6, 4, 6, L.metal([120, 110, 140])); L.stairs(-21.4, 13, 1, 0, 4, 2.4);
  W.addBox(-28, 0, 12, 3, 9, 3, ffWall()); W.addBox(-28, 9, 12, 5, 0.4, 5, L.mat(0x402060));
  L.secret(V3(-28, 9.4, 12), 2.2, () => { L.pickups([['armor', -28, 10.4, 12], ['ki', -27, 10.4, 13]]); });
  // E compound (YELLOW door)
  const yellow = compound(20, 20, { side: 's', w: 6, key: 'yellow' });
  for (const [x, z] of [[14, 14], [26, 24]]) W.addBox(x, 0, z, 3, 2, 3, L.metal([100, 90, 110]), { hp: 120 });
  // FF camp in the plaza lot: tents, crates, a supply pod with a cracked panel
  for (const [x, z] of [[14, 54], [26, 54], [14, 66]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(3, 3, 6), L.mat(0x6a4a8a)); t.position.set(x, 1.5, z); W.root.add(t); W.addCollider(x - 1.8, 0, z - 1.8, x + 1.8, 2.4, z + 1.8); }
  L.box(26, 64, 30, 64.5, 3, ffWall()); L.box(26, 67.5, 30, 68, 3, ffWall()); L.box(29.5, 64.5, 30, 67.5, 3, ffWall()); L.box(26, 64, 30, 68, 0.4, ffWall(), { y: 3 }); L.breakWall(26, 0, 66, 0.6, 3, 3);
  L.secret(V3(28, 0, 66), 1.5, () => { L.pickups([['armor', 28, 1, 65.5], ['health', 28.5, 1, 66.5]]); });
  // hub checkpoint at the 40th crossing
  for (const [x, z, a] of [[-6, 34, 'x'], [6, 46, 'x'], [-6, 46, 'z'], [6, 34, 'z']]) { const len = 5; if (a === 'x') L.box(x - len / 2, z - 0.4, x + len / 2, z + 0.4, 2.2, ffWall()); else L.box(x - 0.4, z - len / 2, x + 0.4, z + len / 2, 2.2, ffWall()); }
  L.sign('OCCUPATION ZONE 7 — CURFEW', V3(0, 5, 47), '#c060ff', 1.4);
  const openCage = (cg) => { for (const m of cg.door) W.root.remove(m); const i = W.colliders.indexOf(cg.col); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true; FX.sparks(V3(cg.x + 2, 1.5, cg.z), 20, [1, 0.8, 0.4], 6); SFX.play('clang', V3(cg.x + 2, 1, cg.z)); };
  return { blue, yellow, southGate, cages, openCage };
}
export const M6 = { id: 'm6', act: 2, title: 'Occupied', loc: 'East City — Occupation Zone', brief: 'East City has fallen. Three suppression pylons jam all resistance comms, each one sealed deeper inside the occupation zone. Find the keys, blow the pylons, and stay out of sight — every alarm brings a dropship.',
  world: { theme: 'city', sky: 'night', seed: 606, size: 110, war: 0.5, solidLots: true, noParks: true, emptyRects: [[-32, 8, -8, 32], [8, 8, 32, 32], [-32, 48, -8, 72], [8, 48, 32, 72], [-32, -32, -8, -8]], clear: [{ x: 0, z: 100, r: 8 }, { x: 0, z: 0, r: 8 }] },
  start: { pos: V3(0, 0, 100), yaw: 0 }, music: 'tense', rrHostile: true,
  *script(c) {
    Progress.unlockWeapon('scatter');
    const lay = layoutM6();
    const quarro = c.hero('gpOfficer', 'quarro'); const dot = c.hero('resistance', 'dot');
    dball(4, V3(-34, 1, 60.5));
    G.sightMult = 0.6; // night + occupation: patrols see less
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 30, 120), V3(0, 6, 98), V3(0, 10, 30), V3(0, 3, 60), 4);
      yield* c.say('dot', 'Three pylons, Kenji. The first one\'s in the west compound — wide open. The other two are behind security doors. Keycards.');
      yield* c.say('quarro', 'Their officers carry keys. And this zone is crawling with patrols — every time one sees you, they whistle up a dropship. Pick your moments.');
      yield* c.say('dot', 'Also — present! Brakk scatter cannon. Point, pull, pray.');
    });
    c.hint('NEW WEAPON: Brakk Scatter Cannon [3]');
    c.music('tense', 0.6);
    // soft stealth: spotted -> reinforcement dropship, with cooldown
    let alarmCD = G.time + 12;
    const roadDrops = pts([0, 64], [0, 20], [-28, 40], [28, 40], [-28, 80], [24, 80]);
    G.onSpotted = (a) => { if (G.time < alarmCD || a.team !== 'ff') return; alarmCD = G.time + 40; SFX.play('alarm'); c.radio('dot', pick(['They spotted you — dropship inbound!', 'Alarm! Reinforcements coming in hot!', 'That patrol just called it in — move!'])); const P = c.P.pos; const d = roadDrops.slice().sort((p, q) => p.distanceTo(P) - q.distanceTo(P))[1]; c.drop(d, ['ffSoldier', 'ffSoldier', 'saibaman', 'ffHeavy'], 5); };
    // occupants & patrols
    L.group(['ffSoldier', 'ffSoldier', 'ffHeavy', 'ffSoldier'], pts([-4, 38], [4, 42], [0, 36], [-3, 44]));
    L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([-24, 56], [-16, 64], [-26, 64]));
    L.group(['ffSoldier', 'ffElite', 'ffSoldier'], pts([-26, 16], [-14, 22], [-20, 24]));
    L.group(['ffHeavy', 'ffSoldier', 'ffElite', 'ffSoldier'], pts([16, 14], [24, 12], [26, 22], [14, 24]));
    L.group(['ffSoldier', 'saibaman'], pts([18, 60], [22, 62]));
    const patrolT = Tasks.run((function* () { while (true) { yield 35; L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([0, 70], [-2, 72], [2, 72])); } })());
    let down = 0; const mks = [];
    c.objective('Destroy the suppression pylons', '0 / 3 — shoot them down; the first one is in the west compound');
    const pyl = [V3(-22, 0, 60), V3(-24, 0, 18), V3(20, 0, 16)];
    pyl.forEach((p, i) => { const s = c.structure('pylon', p, { team: 'ff', hp: 900, label: 'PYLON', onDestroy: () => { down++; UI.objectiveSub(`${down} / 3`); mks[i].remove(); c.radio('dot', down < 3 ? 'Pylon down! Comms getting clearer!' : 'That\'s all three! Comms are LIVE!');
      if (i === 0) { const off = spawn('ffElite', V3(-14, 0, 60), { name: 'Officer Vrell' }); off.alertNow(); c.radio('quarro', 'Their officer — Vrell. He carries the BLUE key. Drop him!'); off.onDeath = () => { L.key('blue', off.pos.clone().setY(0)); if (down < 3) c.objective('Destroy the suppression pylons', '1 / 3 — BLUE key opens the north compound'); }; }
      if (i === 1) UI.objectiveSub('2 / 3 — the YELLOW key is on the platform');
    } }); s.mk = UI.marker(() => s.dead ? null : s.center(), 'PYLON 100%', '#ff60ff'); mks.push(s.mk); });
    const yk = L.key('yellow', V3(-13, 4, 13), () => { c.radio('dot', 'Yellow key! East compound — and heads up, you just tripped something.'); for (let i = 0; i < 5; i++) Tasks.run((function* () { yield i * 0.3; Level.podDrop(V3(rand(-28, -12), 0, rand(12, 28)), pick(['saibaman', 'ffSoldier', 'saibaman'])); })()); }, { hidden: true });
    L.trigger(V3(-20, 0, 27), 4, () => yk.reveal(), { flat: true });
    yield () => down >= 3;
    // ---------------- the detention camp (south of the curfew gate) ----------------
    yield 2;
    yield* c.cine(function* (c) {
      yield* c.radioWait('dot', 'Comms are up and — oh no. Kenji, I\'m reading their traffic. They\'re clearing the detention camp north of the curfew gate. At dawn.');
      yield* c.radioWait('quarro', '"Clearing." Forty prisoners. Resistance fighters, mostly. We are not leaving them.');
      yield* c.radioWait('dot', 'I can crack the gate panel, but I need you standing on it while I work. It\'s going to be loud.');
    });
    c.objective('Hack the curfew gate', 'The panel beside the south gate — hold position');
    yield* c.reach(V3(4, 0, 9), 6, 'CURFEW GATE');
    Tasks.run((function* () { yield 2; L.group(['ffSoldier', 'ffSoldier', 'saibaman'], pts([-28, 36], [-30, 40], [-26, 42])).forEach(a => a.alertNow()); yield 6; c.drop(V3(0, 0, 22), ['ffSoldier', 'ffHeavy', 'saibaman'], 5); c.radio('quarro', 'Dropship on the crossing — they know what we\'re doing!'); })());
    yield* c.interact(V3(6, 0, 8), 'DOT HACKING', 8, 3.2);
    lay.southGate.openNow(); SFX.play('clang', V3(0, 2, 4)); c.radio('dot', 'Gate\'s open! Camp is two blocks north, west side.');
    c.objective('Free the prisoners', 'Detention camp — north-west block');
    L.group(['ffSoldier', 'ffSoldier', 'ffElite', 'ffHeavy', 'ffSoldier'], pts([-14, -18], [-20, -22], [-12, -26], [-22, -12], [-6, -20]));
    L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([-2, -10], [3, -16], [-3, -22]));
    yield* c.reach(V3(-8, 0, -20), 7, 'CAMP');
    c.radio('quarro', 'Cages at the back! Clear the guards, then cut the locks!');
    yield* c.waitClear(40, 1);
    const freed = [];
    for (let i = 0; i < lay.cages.length; i++) {
      const cg = lay.cages[i]; c.objective('Free the prisoners', `${i} / 3 cages — cut the lock`);
      yield* c.interact(V3(cg.x + 3, 0, cg.z), 'CUT LOCK', 2.5, 2.2);
      lay.openCage(cg);
      for (let k = 0; k < 2; k++) { const a = spawn('resistance', V3(cg.x + rand(-1, 1), 0, cg.z + rand(-1, 1)), { team: 'ally', follow: c.P, sprite: pick(['resistance', 'resistance_2', 'resistance_3', 'resistance_4']) }); freed.push(a); }
      c.radio('civ', pick(['Thought we were dead. Give me a rifle!', 'You came back for us. Nobody comes back.', 'Hand me something that shoots — I owe them.']));
      if (i === 0) c.pods(V3(-20, 0, -18), ['saibaman', 'ffSoldier'], 4);
    }
    L.pickups([['ammo', -18, 1, -20], ['ammo', -20, 1, -18], ['health', -22, 1, -20]]);
    c.objective('Get the prisoners out', 'Back south through the gate');
    yield 3;
    // a reinforcing dropship comes in over the camp; one of the freed rocketeers brings it down onto the street
    c.radio('dot', 'Big ship inbound — that\'s a troop carrier!');
    yield 2.5; c.radio('civ', 'Not this time. ROCKET OUT!');
    G.world.shipCrash(V3(10, 0, -46), 'ff', { from: V3(120, 80, -120), yaw: 1.2 }); yield 3.6;
    c.radio('quarro', 'Ha! Splashed it! Now MOVE, before its friends come looking!');
    patrolT.kill(); G.onSpotted = null; c.music('tense', 1);
    yield* c.reach(V3(0, 0, 30), 9, 'CROSSING');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 60), V3(0, 3, 52), V3(0, 8, 40), V3(0, 6, 40), 3);
      yield* c.say('nyx', 'Ohh, the little rebels found their courage. I clocked your power level from orbit, Earthling. Eleven. ELEVEN!');
      yield* c.say('quarro', 'Captain Nyx. Fastest killer in the splinter fleet. Kenji — dodge everything!');
    });
    c.objective('Defeat Captain Nyx', 'Read her patterns — gaps always exist');
    let dead = false; c.boss('nyx', V3(0, 6, 40), { onDefeat: () => dead = true }); yield () => dead;
    c.music('hope', 0.8); yield 2;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(5, 3, 50), V3(3, 2.4, 46), V3(0, 1.5, 40), V3(0, 1.5, 40), 3);
      yield* c.say('dot', 'You beat an ELITE. With a gun! I\'m telling everyone.');
      yield* c.say('quarro', 'Comms are back. And the first message in... the wasteland front is collapsing. We\'re needed.');
    });
  } };

// ======================================================================= M7
function mesa(x0, z0, x1, z1, h) { L.cliff(x0, z0, x1, z0 + 0.01, h, { noBase: true }); L.box(x0, z0, x1, z1, h, L.rock(), { tile: 6 }); }
function dressBattlefield(W) {
  // wire belts in front of both trenches, broken into runs with gaps to charge through
  for (const [zw, gaps] of [[20.5, [-36, -8, 8, 36]], [72.5, [-30, 0, 30]], [46, [-44, -14, 18, 46]]]) {
    let x = -78; for (const g of gaps.concat([78])) { const e = g - 3.5; if (e - x > 3) for (let s = x; s < e - 0.5; s += 7) { const s1 = Math.min(e, s + 7); if (W.isClear((s + s1) / 2, zw, 1.2, 2)) barbedWire(s, zw + rand(-0.6, 0.6), s1, zw + rand(-0.6, 0.6)); } x = g + 3.5; }
  }
  // tank traps and fresh shell holes across no man's land
  for (let i = 0, n = 0; i < 80 && n < 22; i++) { const x = rand(-70, 70), z = rand(26, 68); if (W.isClear(x, z, 2.2, 20)) { tankTrap(x, z); n++; } }
  for (let i = 0; i < 14; i++) { const x = rand(-75, 75), z = rand(18, 76); scorch(x, z, rand(1.5, 3.5)); }
  for (let i = 0, n = 0; i < 40 && n < 7; i++) { const x = rand(-55, 55), z = rand(28, 66), r = rand(2.6, 3.4); if (!W.isClear(x, z, r + 1, 20)) continue; crater(W, x, z, r, W.root); scorch(x, z, r * 1.4); const a = Math.atan2(14 - z, 0) + rand(-0.4, 0.4); sandbagArc(x, z, r * 0.9, a - 1.1, a + 1.1); if (Math.random() < 0.6) W.fires.push({ p: V3(x, 0.4, z), s: 0.8, t: 0, smokeOnly: true }); n++; }
  for (let i = 0, n = 0; i < 30 && n < 9; i++) { const x = rand(-80, 80), z = rand(-10, 80); if (W.isClear(x, z, 1.5, 20)) { deadTree(x, z, rand(2.4, 4)); n++; } }
  for (const [x, z, l] of [[-6, 84, 1], [8, 86, 0], [-38, 80, 1], [40, 80, 0]]) fireBarrel(x, z, !!l);
}
function layoutM7() {
  const W = G.world;
  // allied trench (start) and enemy trench (capture objectives)
  for (const x of [-48, -24, 24, 48]) L.blockade(x, 78, 16, 'x', 2, 'sandbag');
  for (const x of [-50, -16, 16, 50]) L.blockade(x, 14, 22, 'x', 2, 'sandbag');
  for (const x of [-30, 30]) { L.room(x, 4, 12, 8, 3.4, [{ side: 's', at: 0, w: 5 }], { color: 0x6a6450, lightI: 5 }); }
  // no man's land: craters, wrecks, wire
  for (let i = 0; i < 14; i++) crater(W, rand(-60, 60), rand(24, 70), rand(2, 4), W.root);
  for (const [x, z] of [[-40, 50], [10, 40], [40, 60], [-12, 30], [55, 30]]) { const m = buildTank(true); m.position.set(x, 0, z); m.rotation.y = rand(0, 3); W.root.add(m); W.addCollider(x - 2.5, 0, z - 2.5, x + 2.5, 1.6, z + 2.5); W.fires.push({ p: V3(x, 2, z), s: 1.2, t: 0, smokeOnly: Math.random() < 0.5 }); }
  for (const [x, z] of [[-20, 58], [24, 50], [-50, 36], [0, 22]]) L.blockade(x, z, 10, 'x', 1.2, 'rubble');
  dressBattlefield(W);
  // three mesas: stairs (east), lift (west), grapple/jet only (north)
  mesa(62, -38, 78, -22, 14); L.stairs(39.6, -30, 1, 0, 14.5, 3);
  mesa(-78, -28, -62, -12, 14); const lift = L.lift(-60, -20, 4, 4, 0, 14, { color: 0x40c0ff });
  mesa(-8, -93, 8, -77, 16);
  for (const [x, z, y] of [[-6, -74.5, 4], [4, -74.5, 8.5], [-3, -74.5, 12.5]]) W.addBox(x, y - 0.5, z, 4, 0.5, 5, L.rock()); // jet-hop ledges
  L.sign('RELAY LIFT', V3(-57.5, 3, -20), '#40c0ff', 0.8).rotation.y = Math.PI / 2;
  // canyon walls bound the front east/west
  L.cliff(-100, -110, -88, 110, 20); L.cliff(88, -110, 100, 110, 20);
  L.pickups([['ammo', -4, 1, 82], ['health', 4, 1, 82], ['ammo', -30, 1, 3], ['ammo', 30, 1, 3], ['health', 0, 1, 10], ['weapon', 0, 1, 78, 'flamer']]);
  // secrets: atop the stair mesa's far corner, in a wreck, a ledge on the west canyon wall
  L.secret(V3(76, 14, -36), 2.5, () => { L.pickups([['armor', 76, 15, -36], ['ki', 75, 15, -35]]); });
  W.addBox(-88, 8, 0, 4, 0.5, 8, L.rock()); L.secret(V3(-87, 8.5, 0), 3, () => { L.pickups([['senzu', -87, 9.5, -1], ['ammo', -87, 9.5, 1]]); });
  L.secret(V3(0, 16, -85), 3, () => { L.pickups([['armor', 1, 17, -85]]); });
  return { lift };
}
export const M7 = { id: 'm7', act: 2, title: 'The Wasteland Line', loc: 'Diablo Wastes — Resistance Front', brief: 'Resistance, Galactic Patrol and Red Ribbon defectors go over the top against a combined Frieza Force and Red Ribbon push. Take their trench, then climb the mesas when the sky turns wrong.',
  world: { theme: 'wasteland', sky: 'war', seed: 707, size: 110, war: 1, bare: true }, start: { pos: V3(0, 0, 90), yaw: 0 }, music: 'war', rrHostile: true,
  *script(c) {
    Progress.unlockWeapon('plasma');
    const lay = layoutM7();
    const quarro = c.hero('gpOfficer', 'quarro'); c.allies(['resistance', 'gpOfficer', 'rrLoyal'], 8);
    battlefront({ I: 1.2, allies: ['resistance', 'gpOfficer', 'rrLoyal'], enemies: ['ffSoldier', 'rrTrooper', 'saibaman'], nAllies: 5, nEnemies: 6 });
    dball(5, V3(-87, 9.5, 0));
    c.music('war', 1); c.hint('NEW WEAPON: Frieza Force Plasma Launcher [4]');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 6, 96), V3(0, 4, 86), V3(0, 4, 10), V3(0, 3, 20), 3);
      yield* c.say('quarro', 'Their trench is sixty metres out. Two bunkers anchor it. Take both and their line folds.');
      yield* c.say('kenji', 'Over the top. Just like the old war films.');
      yield* c.say('quarro', 'Those films skip the part where most people don\'t make it back. Use the craters. GO!');
    });
    let art = Tasks.run((function* () { while (true) { yield rand(2.5, 5); G.world.artillery(c.P.pos.clone().add(V3(rand(-20, 20), 0, rand(-25, 10))), 5, 1.7, 45); } })());
    // defenders + steady trickle
    L.group(['rrTrooper', 'ffSoldier', 'rrTrooper', 'ffSoldier', 'ffHeavy', 'rrRobot'], pts([-50, 10], [-30, 10], [-10, 10], [10, 10], [30, 10], [50, 10]));
    const feed = Tasks.run((function* () { while (true) { yield 14; c.drop(V3(rand(-40, 40), 0, -20), ['ffSoldier', 'rrTrooper', 'saibaman'], 5); } })());
    c.objective('Take the enemy trench', 'Capture both bunkers');
    yield* L.capture(V3(-30, 0, 4), 4, 6, 'BUNKER WEST');
    c.radio('quarro', 'West bunker is ours! Now the east!');
    L.group(['rrTrooper', 'rrRobot', 'rrTrooper'], pts([26, 0], [34, -4], [30, 8]));
    yield* L.capture(V3(30, 0, 4), 4, 6, 'BUNKER EAST');
    feed.kill();
    // ---------------- the siege battery behind their line ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-26, 4, 8), V3(-22, 6, 4), V3(0, 4, -50), V3(0, 6, -55), 3);
      yield* c.say('quarro', 'Trench is ours. But that artillery is still walking shells onto us — three siege guns dug in past the ridge.');
      yield* c.say('kenji', 'Then they stop being a problem. On me!');
    });
    const guns = [];
    for (const [x, z] of [[-34, -50], [32, -46], [0, -60]]) {
      const s = c.structure('device', V3(x, 0, z), { team: 'ff', hp: 800, label: 'SIEGE GUN' }); s.vol = [[1, 2.4], [2.6, 2]];
      const bm = L.metal([90, 70, 110]); const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 1.2, 10), bm); base.position.y = 0.6; s.group.add(base);
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 7, 10), bm); br.rotation.x = 1.0; br.position.set(0, 3.2, 2.6); s.group.add(br);
      L.blockade(x, z + 5, 10, 'x', 2, 'sandbag'); s.mk = UI.marker(() => s.dead ? null : s.center(), 'SIEGE GUN 100%', '#ff60ff'); guns.push(s);
    }
    L.group(['ffSoldier', 'ffHeavy', 'ffSoldier'], pts([-30, -44], [-38, -46], [-34, -40]));
    L.group(['rrTrooper', 'rrBazooka', 'rrTrooper'], pts([28, -40], [36, -42], [32, -36]));
    L.group(['ffElite', 'ffSoldier', 'saibaman', 'ffSoldier'], pts([-4, -54], [4, -54], [0, -50], [6, -58]));
    c.objective('Destroy the siege guns', '0 / 3 — past the ridge, north of the trench');
    Tasks.run((function* () { yield 12; c.radio('quarro', 'Patrol fighters overhead — they\'re on that carrier!'); G.world.flyover({ faction: 'gp', y: 50, speed: 80 }); yield 1.5; G.world.shipCrash(V3(-14, 0, -30), 'ff', { from: V3(-200, 90, -160) }); yield 4; c.radio('kenji', 'It came down right on their line! Ha!'); })());
    yield () => { const n = guns.filter(g => g.dead).length; UI.objectiveSub(`${n} / 3 — past the ridge, north of the trench`); return n >= 3; };
    art.kill(); art = { kill() {} }; // the guns are what was shelling the line: once they're gone, the shelling stops
    c.radio('quarro', 'Guns are silent! Back to the trench — something big is coming in!');
    c.objective('Fall back to the captured trench'); yield* c.reach(V3(0, 0, 8), 12, 'TRENCH');
    c.radio('quarro', 'Contacts — EVERYTHING they have!');
    c.objective('Hold the trench');
    c.squad(['ffSoldier', 'ffHeavy', 'ffElite', 'saibaman'], 14, V3(0, 0, -20));
    yield 6;
    yield* c.cine(function* (c) {
      SFX.play('saiyanArrive');
      yield* c.cam(V3(0, 3, 30), V3(0, 5, 25), V3(0, 40, -20), V3(0, 4, -10), 2.5);
      const land = V3(0, 0, -6); let t = 0; while (t < 1.2) { t += G.dt; FX.add.emit(land.x, 80 * (1 - t / 1.2), land.z, 0, 0, 0, 0.4, 4, 1, 1, 0.85, 0.3, 1); yield null; }
      FX.explosion(land.clone().setY(0.5), 9, { color: [1, 0.85, 0.3] }); FX.shockwave(land, 30, 0xffe060, 0.8); G.shake = 1.2;
      alive(a => a.team === 'ff' && a.pos.distanceTo(land) < 14).forEach(a => a.damage(9999, a.center(), null, null, 'beam'));
      const tarra = npc('saiyan', land, 0, 'saiyan'); G.missionCtx.tarra = tarra;
      yield* c.cam(V3(6, 2, 4), V3(3, 1.8, 0), V3(0, 1.8, -6), V3(0, 1.8, -6), 2.5);
      yield* c.say('tarra', 'Hmph. A Saiyan hears a war, a Saiyan comes. The name\'s Tarra. Frieza\'s dogs took my home planet. I don\'t let them take another.');
      yield* c.say('kenji', 'A Saiyan... on OUR side?');
      yield* c.say('tarra', 'Don\'t get sentimental, soldier. Just keep shooting.');
    });
    const tarra = G.missionCtx.tarra; tarra.passive = false; tarra.invuln = true; tarra.follow = c.P; tarra.hero = true;
    c.music('hope', 1); yield* c.waitClear(60, 2); art.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 20), V3(0, 6, 14), V3(0, 30, -60), V3(0, 50, -60), 3);
      yield* c.say('tarra', 'That light... an artificial moon! Gorrath, you coward — the Frieza Force mercenary. He\'s going to—');
      creature(V3(0, 0, -50), 'giant', 1.5, 'roar'); G.shake = 1;
      yield* c.say('tarra', 'Great Ape. I\'ll keep him busy. The moon is projected from relays on top of the three mesas — get UP there and destroy them!');
      yield* c.say('quarro', 'East mesa has stairs. West has a cargo lift. The north one... you\'ll have to grapple, Kenji.');
    });
    c.objective('Destroy the moon relays on the mesas', '0 / 3 — shoot their glowing tops; the Great Ape cannot be harmed');
    const moon = c.structure('powerball', V3(0, 0, -60), { team: 'none', collide: false, invuln: true });
    let relays = 3; const ape = c.boss('oozaru', V3(0, 0, -50), { objectiveText: () => `MOON RELAYS: ${relays} REMAINING` });
    [V3(70, 14, -30), V3(-70, 14, -20), V3(0, 16, -85)].forEach(p => { const s = c.structure('pylon', p, { team: 'ff', hp: 1100, label: 'MOON RELAY', collide: false, onDestroy: () => { relays--; UI.objectiveSub(`${3 - relays} / 3`); c.radio('tarra', relays > 0 ? 'The moon flickers! Keep going!' : 'It\'s fading — NOW!'); } }); s.mk = UI.marker(() => s.dead ? null : s.center(), 'RELAY 100%', '#ff60ff'); L.group(['ffSoldier', 'ffSoldier'], [p.clone().add(V3(3, 0.2, 3)), p.clone().add(V3(-3, 0.2, -3))]); });
    yield () => relays <= 0;
    moon.remove(); ape.remove(); UI.setBoss(null);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 5, 10), V3(0, 8, 0), V3(0, 20, -50), V3(0, 5, -50), 3);
      FX.sphereBlast(V3(0, 15, -50), 30, 0xffe060, 1.5); SFX.play('bigExplosion');
      yield* c.say('tarra', 'He shrank right back down — and I was waiting. That\'s one less mercenary in this universe.');
      yield* c.say('quarro', 'Kenji. Tarra. The Barge is moving on the harbor at Port Ginger. Ten thousand refugees waiting on shuttles.');
    });
  } };

// ======================================================================= M8
function crane(x, z) { // gantry with a lift in its legs and a walkway out over the water
  const W = G.world, m = L.mat(0xd0a020, { metalness: 0.4, roughness: 0.5 }), H = 18;
  for (const dx of [-4, 4]) for (const dz of [-3, 3]) W.addBox(x + dx, 0, z + dz, 1, H, 1, m);
  W.addBox(x, H, z, 10, 0.6, 8, m); W.addBox(x, H, z - 18, 3, 0.5, 28, m); for (const s of [-1, 1]) W.addBox(x + s * 1.4, H + 0.5, z - 18, 0.15, 1, 28, m, { collide: false });
  W.addBox(x, H + 0.6, z + 3, 4, 3, 3, L.mat(0x305070)); // cab
  const lift = L.lift(x + 6.6, z, 3, 3, 0, H + 0.6, { color: 0x40ff80 }); W.addBox(x + 6.6, 0, z + 2, 3.4, H, 0.5, m, { collide: false });
  L.pickups([['ammo', x - 3, H + 1.5, z - 2], ['health', x + 3, H + 1.5, z - 2], ['weapon', x, H + 1.5, z - 3, 'smg']]);
  return lift;
}
function layoutM8() {
  const W = G.world, wood = L.mat(0x6a4a2a, { roughness: 1 });
  // shoreline quay edge + three piers out over the water
  W.addBox(0, -0.4, -40.5, 220, 0.6, 1, L.mat(0x8a8a88), { collide: false });
  const safe = [];
  for (const x of [-50, 0, 50]) { W.addBox(x, 0, -66, 8, 0.4, 52, wood, { tile: 3 }); safe.push([x - 4.2, -92.2, x + 4.2, -39]); for (let z = -45; z > -92; z -= 8) for (const s of [-1, 1]) W.addBox(x + s * 3.6, -2, z, 0.5, 3, 0.5, wood, { collide: false }); }
  L.water(-40, safe);
  // patrol boat moored at the east pier: cabin roof secret
  W.addBox(57, 0, -80, 4, 1.2, 10, L.mat(0xe8e8e8)); W.addBox(57, 1.2, -78, 3, 2, 4, L.mat(0x305070)); safe.push([54.8, -85, 59.2, -75]);
  L.secret(V3(57, 3.2, -78), 2, () => { L.pickups([['ki', 57, 4.2, -78], ['armor', 57, 4.2, -77]]); });
  // container maze between quay and shuttle pads
  const cm = W.containerMats; const C = (x, z, rot, stack = 1, hp = 0) => { const w = rot ? 6 : 2.6, d = rot ? 2.6 : 6; for (let s = 0; s < stack; s++) W.addBox(x, s * 2.6, z, w, 2.6, d, pick(cm), { tile: 3, hp: hp && s === stack - 1 ? hp : 0, debrisColor: 0x884433 }); };
  const rows = [[-30, 1], [-18, 0], [-6, 1], [6, 0]];
  for (const [z, off] of rows) for (let x = -80 + off * 6; x <= 80; x += 12) { if (Math.abs(x) < 4 && z === -6) continue; C(x, z, true, 1 + ((x / 12 + z) & 1) + (Math.random() < 0.25 ? 1 : 0), Math.random() < 0.2 ? 250 : 0); }
  for (const [x, z] of [[-40, -12], [24, -24], [44, 0], [-12, -24]]) C(x, z, false, 2);
  // one container has a cracked door: cargo secret
  W.addBox(-60, 0, 30, 6, 2.6, 0.3, cm[0]); W.addBox(-60, 0, 32.6, 6, 2.6, 0.3, cm[0]); W.addBox(-63, 0, 31.3, 0.3, 2.6, 2.9, cm[0]); W.addBox(-60, 2.6, 31.3, 6.2, 0.3, 2.9, cm[0]); L.breakWall(-57, 0, 31.3, 0.4, 2.6, 2.5);
  L.secret(V3(-60, 0, 31.3), 1.6, () => { L.pickups([['armor', -61, 1, 31.3], ['senzu', -59, 1, 31.3]]); });
  // cranes on the quay (lifts) — the high ground needed to angle the Ki-Rail at the Barge
  const lifts = [crane(-28, -36), crane(28, -36)];
  // warehouse behind the start
  L.room(0, 70, 30, 14, 7, [{ side: 'n', at: 0, w: 8, h: 5 }], { color: 0x7a8088, lightI: 7 });
  W.addBox(0, 7.6, 70, 6, 0.4, 4, L.mat(0x555555), { collide: false });
  L.secret(V3(10, 7.6, 70), 3, () => { L.pickups([['bigArmor', 10, 8.6, 70], ['cells', 12, 8.6, 71], ['luckybag', 11, 8.6, 69]]); });
  for (const [x, z] of [[-30, 20], [30, 20], [0, 40]]) { const pad = new THREE.Mesh(new THREE.CircleGeometry(6, 32), L.mat(0x444a50)); pad.rotation.x = -Math.PI / 2; pad.position.set(x, 0.05, z); W.root.add(pad); }
  dressHarbor(W);
  return { lifts };
}
// Port Ginger set dressing: concrete apron with painted lanes, hatched pads, a refugee camp queuing for the shuttles, quay furniture
function dressHarbor(W) {
  const flat = (geo, mat, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.set(-Math.PI / 2, 0, rz); m.position.set(x, y, z); m.receiveShadow = true; W.root.add(m); return m; };
  const ct = pxConcrete('#8a8880').clone(); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(36, 22); ct.needsUpdate = true;
  flat(new THREE.PlaneGeometry(216, 146), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95 }), 0, 0.012, 33);
  const paint = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const yel = paint(0xe0b830), wht = paint(0xd8d8d0), red = paint(0xc03028);
  for (const x of [-9, 9]) flat(new THREE.PlaneGeometry(0.3, 46), yel, x, 0.03, 32);                    // shuttle lane edges
  for (let z = 12; z < 56; z += 4) flat(new THREE.PlaneGeometry(0.25, 2), wht, 0, 0.03, z);           // centre dashes
  flat(new THREE.PlaneGeometry(216, 0.4), yel, 0, 0.03, -38.6);                                         // quay safety line
  for (const [x, z] of [[-30, 20], [30, 20], [0, 40]]) {                                                 // hatched rings + H marks round the pads
    flat(new THREE.RingGeometry(6.2, 6.8, 40), yel, x, 0.06, z);
    for (let a = 0; a < 16; a++) flat(new THREE.PlaneGeometry(0.35, 1.4), red, x + Math.cos(a * 0.39) * 7.6, 0.03, z + Math.sin(a * 0.39) * 7.6, a * 0.39 + 0.6);
    flat(new THREE.PlaneGeometry(0.6, 4), wht, x - 1.2, 0.07, z); flat(new THREE.PlaneGeometry(0.6, 4), wht, x + 1.2, 0.07, z); flat(new THREE.PlaneGeometry(2.4, 0.6), wht, x, 0.07, z);
  }
  roadDebris(-100, -36, 100, 54, 60);
  // quay furniture: bollards and crane rails
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.6, metalness: 0.6 });
  for (let x = -104; x <= 104; x += 6) { if ([-50, 0, 50].some(px => Math.abs(px - x) < 5)) continue; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 8), iron); b.position.set(x, 0.35, -39.6); W.root.add(b); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.12, 8), iron); cap.position.set(x, 0.74, -39.6); W.root.add(cap); }
  for (const z of [-37.2, -34.6]) { const r = new THREE.Mesh(new THREE.BoxGeometry(216, 0.08, 0.18), iron); r.position.set(0, 0.04, z); W.root.add(r); }
  // the refugee camp: tents, luggage piles and fires along the queue to the shuttles
  for (const [x, z, r] of [[-20, 46, 0.2], [-24, 36, -0.1], [-46, 44, 0.4], [20, 48, -0.3], [44, 40, 0.1], [48, 50, -0.4], [-50, 10, 0.3], [52, 12, -0.2]]) tent(x, z, r);
  const cloth = [0x8a3030, 0x30608a, 0x7a7a40, 0x5a3a6a, 0x9a7a50].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  for (const [x, z] of [[-14, 30], [-15, 44], [14, 26], [15, 42], [-38, 30], [38, 30], [-6, 52], [6, 14], [-36, 50], [36, 46]]) {
    for (let k = 0; k < 6; k++) { const s = rand(0.35, 0.7); const m = new THREE.Mesh(new THREE.BoxGeometry(s * 1.4, s, s), pick(cloth)); m.position.set(x + rand(-1, 1), s / 2 + (k > 3 ? 0.5 : 0), z + rand(-1, 1)); m.rotation.y = rand(0, 3); W.root.add(m); }
    W.addCollider(x - 1.2, 0, z - 1.2, x + 1.2, 1, z + 1.2);
  }
  jersey(-10, 28, 0, 5); jersey(10, 28, 0, 5);                                                          // queue barriers down the shuttle lane
  [[-18, 54], [18, 54], [-42, 24], [42, 24], [-26, 8], [26, 8]].forEach(([x, z], i) => fireBarrel(x, z, i % 2 === 0));
  for (const [x, z] of [[-60, 46], [62, 44], [-70, 10], [70, 12], [-34, 54], [34, 56]]) crateStack(x, z);
  for (const [x, z, f] of [[-12, 58, Math.PI], [12, 58, Math.PI], [-56, 30, Math.PI / 2], [56, 30, -Math.PI / 2]]) lampPost(x, z, f, true);

}
export const M8 = { id: 'm8', act: 2, title: 'Harbor Exodus', loc: 'Port Ginger Harbor', brief: 'Three evacuation shuttles carry ten thousand refugees. The Tyrant Barge hangs over the bay, landing boarders on the piers. Hold the docks and take the cranes for a clear shot at its cannons.',
  world: { theme: 'harbor', sky: 'dusk', seed: 808, size: 110, war: 0.8, bare: true, shoreZ: -40 }, start: { pos: V3(0, 0, 76), yaw: 0 }, music: 'war', rrHostile: true,
  *script(c) {
    Progress.unlockWeapon('rail');
    const lay = layoutM8();
    const kesh = c.hero('namekian', 'namekian'); const quarro = c.hero('gpOfficer', 'quarro'); c.allies(['resistance', 'gpOfficer'], 5);
    battlefront({ I: 0.9, allies: ['resistance', 'gpOfficer'], enemies: ['ffSoldier', 'saibaman'], nAllies: 3, nEnemies: 4, drops: false });
    yield* c.cine(function* (c) {
      yield* c.cam(V3(30, 15, 90), V3(10, 6, 70), V3(0, 5, -20), V3(0, 3, 0), 4);
      yield* c.say('kesh', 'I am Kesh, of Namek. My people know what it means to lose a world. Not this one. I will shield the shuttles; you must silence the Barge\'s guns.');
      yield* c.say('quarro', 'From the quay you\'ll never get the angle. Ride the crane lifts — eighteen metres up, clear shot over the bay. And watch the piers: they\'re landing boarders.');
      yield* c.say('quarro', 'One more thing. Capsule Corp sent a crate down with the last shuttle.');
      yield* c.say('scientist', 'Dr. Ume, Capsule Corp. That is our Ki-Rail prototype. Hold the trigger to charge it, let go to fire. It goes through anything, so aim at those cannons.');
    });
    c.hint('NEW WEAPON: CC Ki-Rail [5] — hold fire to charge');
    let lost = 0; const shuttles = [V3(-30, 0, 20), V3(30, 0, 20), V3(0, 0, 40)].map((p, i) => { const s = c.structure('shuttle', p, { team: 'ally', hp: 2600, label: `SHUTTLE ${i + 1}`, onDestroy: () => { lost++; c.radio('quarro', `Shuttle ${i + 1} is down! ...Kami.`); if (lost >= 3) c.fail('All shuttles were destroyed.'); } }); UI.marker(() => s.dead ? null : s.center().setY(6), 'SHUTTLE', '#60c0ff'); return s; });
    // ---------------- PREP: fuel the shuttles (boarders already landing) ----------------
    const valves = [V3(-30, 0, 27.5), V3(30, 0, 27.5), V3(0, 0, 47.5)];
    for (const v of valves) { const W = G.world; W.addBox(v.x, 0, v.z + 0.8, 1.2, 1.3, 0.8, L.metal([200, 170, 40])); const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 8), L.metal([200, 170, 40])); pipe.rotation.z = Math.PI / 2; pipe.position.set(v.x - 3, 0.2, v.z + 0.8); W.root.add(pipe); const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 14), new THREE.MeshStandardMaterial({ color: 0xc02020 })); wheel.position.set(v.x, 1.5, v.z + 0.8); W.root.add(wheel); }
    const early = Tasks.run((function* () { yield 8; for (let i = 0; ; i++) { const x = [0, -50, 50][i % 3]; c.radio('kesh', 'Landing craft at pier ' + (i % 3 + 1) + '!'); L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([x - 1.5, -86, 0.4], [x + 1.5, -86, 0.4], [x, -82, 0.4])); yield 20; } })());
    for (let i = 0; i < 3; i++) {
      c.objective('Fuel the shuttles', `${i} / 3 — open the fuel valve at each pad`);
      yield* c.interact(valves[i], 'OPEN FUEL VALVE', 3, 2.4);
      c.radio('scientist', ['Fuel flowing to shuttle one!', 'Shuttle two is fuelling!', 'All three fuelling — four minutes to launch!'][i]);
      if (i === 1) c.pods(V3(0, 0, 30), ['saibaman', 'ffSoldier'], 4);
    }
    early.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 6, 10), V3(0, 9, 0), V3(0, 22, -70), V3(0, 20, -70), 3);
      yield* c.say('quarro', 'The Barge is turning broadside — gun ports opening. It\'s going for the shuttles!');
      yield* c.say('kesh', 'I will hold my barrier as long as I can. Go, Kenji. Up the cranes!');
    });
    c.objective('Protect the shuttles & destroy the Barge\'s cannons', 'Ride a crane lift for the angle');
    const cranesMk = [UI.marker(() => V3(-21.4, 2, -36), 'CRANE LIFT', '#40ff80'), UI.marker(() => V3(34.6, 2, -36), 'CRANE LIFT', '#40ff80')];
    Tasks.run((function* () { yield () => c.P.pos.y > 15; cranesMk.forEach(m => m.remove()); c.radio('quarro', 'Good angle! Light up those cannons!'); })());
    let dead = false; const b = c.boss('gunship', V3(0, 22, -70), { arena: V3(0, 22, -70), onDefeat: () => dead = true });
    b.onPartDestroyed = () => { if (b.hitboxes.filter(h => h.part && !h.part.dead).length === 0) b.die(); };
    const boarders = Tasks.run((function* () {
      yield 12;
      for (let i = 0; ; i++) { const x = [-50, 0, 50][i % 3]; c.radio('kesh', pick(['Boarders on the ' + ['west', 'centre', 'east'][i % 3] + ' pier!', 'Landing craft — pier ' + (i % 3 + 1) + '!'])); L.group(['ffSoldier', 'saibaman', 'ffSoldier', i % 2 ? 'ffHeavy' : 'saibaman'], pts([x - 1.5, -86, 0.4], [x + 1.5, -86, 0.4], [x - 1.5, -82, 0.4], [x + 1.5, -82, 0.4])); yield 22; }
    })());
    yield () => dead;
    boarders.kill();
    // ---------------- the Barge goes down in the bay; its crew storms the piers ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(10, 8, -20), V3(6, 10, -28), V3(0, 18, -70), V3(0, 2, -80), 4);
      for (let i = 0; i < 8; i++) { FX.explosion(V3(rand(-20, 20), rand(6, 22), -70 + rand(-8, 8)), 6); SFX.play('bigExplosion', V3(0, 10, -70)); yield 0.35; }
      for (let i = 0; i < 6; i++) FX.puff(V3(rand(-24, 24), 1, -78 + rand(-6, 6)), 30, [0.85, 0.9, 0.95], 7);
      G.shake = 1.4; yield 1;
      yield* c.say('quarro', 'It\'s down! The Barge is in the bay!');
      yield* c.say('kesh', 'Its crew is not. They swim for the piers — escape pods, all of them. The shuttles need ninety more seconds.');
    });
    c.music('war', 1); c.objective('Hold the quay', 'The Barge crew is storming the piers — keep them off the shuttles');
    const crew = Tasks.run((function* () { for (let i = 0; ; i++) { const x = [-50, 0, 50][i % 3]; L.group(['ffElite', 'ffSoldier', 'ffHeavy', 'ffSoldier'], pts([x - 1.5, -86, 0.4], [x + 1.5, -86, 0.4], [x - 1.5, -82, 0.4], [x + 1.5, -82, 0.4])).forEach(a => a.alertNow()); if (i % 2) c.pods(V3(rand(-40, 40), 0, -20), ['saibaman', 'ffSoldier'], 4); yield 13; } })());
    yield* c.survive(80, 'SHUTTLE LAUNCH'); crew.kill(); yield* c.waitClear(20, 3);
    c.music('hope', 1);
    const savedN = 3 - lost;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 60), V3(0, 10, 50), V3(0, 5, 20), V3(0, 40, 0), 4);
      shuttles.forEach(s => { if (!s.dead) { const sp = s.pos.clone(); Tasks.run((function* () { let t = 0; while (t < 5) { t += G.dt; s.group.position.y = t * t * 3; FX.add.emit(sp.x, s.group.position.y, sp.z, 0, -5, 0, 0.4, 2, 0.3, 0.5, 0.7, 1, 1); yield null; } })()); } });
      yield* c.say('kesh', `${savedN} of 3 shuttles away. Many lives, Kenji. Remember them on the hard days.`);
      yield* c.say('quarro', 'Resistance command just decoded Hollis\'s files. Project LAST LINE — a weapon at Base Scarlet. Whatever it is, he means to use it on Earth, not the invaders.');
    });
    G.missionCtx.saved = savedN;
  } };
