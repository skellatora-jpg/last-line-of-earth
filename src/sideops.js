// Resistance Ops (unlocked after Act I): four self-contained missions, each a short chain of objectives with its own
// set pieces rather than a single task on an empty map.
//  S1 The Elite Hunters — answer a scout's distress call, follow the hunters' trail through ambushes, wreck their
//                         comm mast so they can't call more pods, then take the bounty: Grukk.
//  S2 Supply Raid       — sabotage the depot alarm, blow the four caches, stop the cargo lander lifting off, get out.
//  S3 Rescue Run        — break a roadblock, reach the shelter, a building comes down across the route: detour through
//                         the burning block, then hold the shuttle pad until everyone is aboard.
//  S4 Hold the Line     — wave defence on the docks with set pieces between waves: a burning troop ship hits the
//                         pier, the AA cranes must be held, a dock boss lands, and a Patrol cruiser arrives at last.
import { THREE, G, rand, pick, V3, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX } from './audio.js';
import { UI } from './ui.js';
import { spawn, hostilesAlive } from './actors.js';
import { Level } from './level.js';

const L = Level;
const START = V3(0, 0, 92);
const W = (theme, sky, seed, extra = {}) => Object.assign({ theme, sky, seed, size: 110, war: 0.7, clear: [{ x: 0, z: 0, r: 32 }, { x: 0, z: 92, r: 12 }, { x: 0, z: -80, r: 14 }] }, extra);
const alive = list => list.filter(a => !a.dead && !a.removed);

// ---------------------------------------------------------------- S1
function huntersLayout() {
  const rock = L.rock();
  // a dry riverbed snaking north with rock shelves either side: the trail runs along it
  for (const [x0, z0, x1, z1, h] of [[-90, 40, -60, 70, 10], [-40, 70, -20, 100, 8], [20, 50, 46, 80, 12], [60, 10, 90, 40, 9], [-90, -30, -64, 0, 11], [30, -40, 60, -10, 10], [-50, -90, -20, -64, 12], [40, -100, 70, -70, 9]]) L.cliff(x0, z0, x1, z1, h);
  for (const [x, z, s] of [[-30, 40, 4], [10, 20, 3], [-12, -20, 5], [24, -54, 4], [-60, 30, 3], [50, 60, 3]]) G.world.addBox(x, 0, z, s, s * 0.8, s, rock);
  // the hunters' camp in the north: tents, crates and their comm mast
  const tent = new THREE.MeshStandardMaterial({ color: 0x4a3a66, roughness: 0.8 });
  for (const [x, z] of [[-14, -72], [14, -76], [0, -90]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(4, 4, 4), tent); t.position.set(x, 2, z); t.rotation.y = 0.78; G.world.root.add(t); G.world.addCollider(x - 2.4, 0, z - 2.4, x + 2.4, 3, z + 2.4); }
  L.blockade(-20, -60, 10, 'x', 1.6, 'sandbag'); L.blockade(20, -60, 10, 'x', 1.6, 'sandbag');
  G.world.gridDirty = true;
}
const S1 = { id: 's1', title: 'Bounty: The Elite Hunters', loc: 'Diablo Wastes', brief: 'A squad of Frieza Force elites is hunting resistance scouts across the Wastes. Find the survivors, follow the hunters back to their camp, cut their comms and collect the bounty on their leader.', world: W('wasteland', 'dusk', 2001, { war: 0.6 }), start: { pos: START, yaw: 0 }, music: 'war', rrHostile: true, xp: 500,
  *script(c) {
    huntersLayout();
    c.allies('resistance', 2);
    c.radio('kesh', 'Scout team Ember stopped answering an hour ago. Their beacon is still pinging — west, by the dry river.');
    // 1. the scouts, pinned down
    c.objective('Find scout team Ember', 'Follow the beacon west along the riverbed');
    yield* c.reach(V3(-62, 0, 40), 12, 'BEACON');
    const scouts = [spawn('resistance', V3(-64, 0, 36), { team: 'ally', follow: c.P, name: 'Scout Ember-2' }), spawn('resistance', V3(-60, 0, 34), { team: 'ally', follow: c.P, name: 'Scout Ember-4' })];
    c.radio('kesh', 'Two of them are alive! Hunters are closing — keep them breathing!');
    c.objective('Protect the scouts', 'The hunters drop in on the beacon');
    yield* c.waves([{ at: V3(-50, 0, 20), types: ['ffElite', 'ffSoldier'], n: 6, pods: true }, { at: V3(-40, 0, 50), types: ['ffSoldier', 'saibaman', 'ffElite'], n: 7, pods: true, say: ['kesh', 'Second drop — they want those scouts badly.'] }]);
    const left = alive(scouts).length; c.radio('kesh', left ? 'Ember says the hunters came out of the north. They left a trail — scouter debris, boot prints. Follow it.' : '...We lost them both. Then make it count — the hunters came from the north.');
    // 2. the trail: three scouter fragments, an ambush at each
    c.objective('Follow the hunters\' trail', 'Pick up the scouter fragments — 0 / 3');
    const trail = [V3(-30, 0, 4), V3(18, 0, -26), V3(-6, 0, -48)];
    for (let i = 0; i < trail.length; i++) {
      yield* c.interact(trail[i], 'SCOUTER FRAGMENT', 1.6);
      UI.objectiveSub(`Pick up the scouter fragments — ${i + 1} / 3`);
      if (i === 0) { c.radio('dot', 'That fragment is still logging! Saibamen seeds planted on this trail — under your feet!'); for (let k = 0; k < 5; k++) { const p = G.world.randomOpenPoint(trail[i].x, trail[i].z, 5, 12); Tasks.run((function* () { yield k * 0.3; FX.puff(p, 8, [0.4, 0.35, 0.25], 2); spawn('saibaman', p); })()); } yield 2; yield* c.waitClear(40, 1); }
      if (i === 1) { c.radio('kesh', 'Sniper on the shelf — east! Get behind the rocks!'); c.squad(['ffElite', 'ffSoldier'], 4, V3(46, 0, -24)); yield 2; yield* c.waitClear(50, 1); }
      if (i === 2) { c.radio('dot', 'Decoded it — their camp is just north, and they\'ve got a comm mast up. Every time it pings, more pods fall.'); }
    }
    // 3. the camp: the mast calls pods every so often until it is down
    c.objective('Destroy the hunters\' comm mast', 'It calls in a pod drop every 20 seconds');
    let mastDown = false; const mast = c.structure('relay', V3(0, 0, -80), { team: 'ff', hp: 1400, label: 'COMM MAST', onDestroy: () => { mastDown = true; SFX.play('bigExplosion', V3(0, 0, -80)); } });
    const mk = UI.marker(() => mast.dead ? null : mast.center().add(V3(0, 10, 0)), 'COMM MAST', '#ff60ff');
    c.squad(['ffElite', 'ffElite', 'ffHeavy'], 6, V3(0, 0, -70));
    const calls = Tasks.run((function* () { while (!mastDown) { yield 20; if (!mastDown) { c.radio('dot', 'Mast pinged — pods inbound!'); c.pods(G.world.randomOpenPoint(c.P.pos.x, c.P.pos.z, 12, 22), ['ffElite', 'ffSoldier'], 3); } } })());
    yield () => mastDown; calls.kill(); mk.remove();
    yield* c.waitClear(40, 1);
    // 4. the bounty
    c.radio('kesh', 'Mast is down. Someone big just stepped out of the command tent...');
    c.objective('Bounty target: Kragg\'s brother, Grukk');
    let d = false; c.boss('kragg', V3(0, 0, -78), { onDefeat: () => d = true, name: 'GRUKK THE LESSER', sub: "Kragg's little brother — Bounty Target", hpMult: 0.75 });
    yield () => d;
    yield 2; c.radio('kesh', 'Bounty confirmed. Ember\'s people will sleep tonight. Good hunting.');
  } };

// ---------------------------------------------------------------- S2
// Supply depot: each cache sits in a container bay (stacked shipping containers on the outer sides, sandbags facing in),
// with loose container rows between bays so the yard has cover and a high route instead of an empty slab.
function depotYard() {
  const cols = [[150, 60, 50], [60, 90, 140], [170, 140, 60], [90, 110, 80]];
  const cont = (x, z, axis, y = 0, tint = cols[(Math.abs(x * 3 + z) | 0) % 4]) => axis === 'x' ? L.box(x - 6, z - 1.3, x + 6, z + 1.3, 2.6, L.metal(tint), { y }) : L.box(x - 1.3, z - 6, x + 1.3, z + 6, 2.6, L.metal(tint), { y });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 60, z = sz * 60;
    cont(x, z + sz * 9, 'x'); cont(x + sx * 9, z, 'z'); cont(x + sx * 2, z + sz * 9, 'x', 2.6);
    L.stairs(x - sx * 7.5, z + sz * 9, sx, 0, 2.6, 2.4);
    L.blockade(x - sx * 7, z - sz * 3, 5, 'z', 1.8, 'sandbag', true); L.blockade(x - sx * 3, z - sz * 7, 5, 'x', 1.8, 'sandbag', true);
  }
  for (const [x, z, a] of [[0, 34, 'x'], [0, -34, 'x'], [34, 0, 'z'], [-34, 0, 'z'], [22, 58, 'z'], [-22, -58, 'z'], [58, -22, 'x'], [-58, 22, 'x']]) { cont(x, z, a); if ((x + z) % 4 === 0) cont(x, z, a, 2.6); }
  // the cargo lander's pad in the middle of the yard
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0x3a3646, roughness: 0.8 })); pad.position.set(0, 0.15, 0); G.world.root.add(pad);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.6), new THREE.MeshBasicMaterial({ color: 0xc060ff })); l.position.set(Math.cos(a) * 8.4, 0.35, Math.sin(a) * 8.4); G.world.root.add(l); }
  G.world.gridDirty = true;
}
const S2 = { id: 's2', title: 'Supply Raid', loc: 'Frieza Force Depot', brief: 'Slip into a Frieza Force depot, kill its alarm, destroy four supply caches and stop the cargo lander from lifting the rest out. Dragon Radar shows a signal nearby...', world: W('base', 'day', 2002, { war: 0.4, clear: [{ x: 0, z: 0, r: 20 }, { x: 0, z: 92, r: 12 }, { x: 60, z: 60, r: 7 }, { x: -60, z: 60, r: 7 }, { x: 60, z: -60, r: 7 }, { x: -60, z: -60, r: 7 }] }), start: { pos: START, yaw: 0 }, music: 'war', rrHostile: true, xp: 450,
  *script(c) {
    depotYard(); c.dragonBall(7, V3(0, 0, -95));
    // 1. the alarm: sabotage it first, or the depot calls dropships twice as often
    c.radio('dot', 'Their alarm panel is by the east fence. Cut it before you start blowing things up and they\'ll be slow to call for help.');
    c.objective('Sabotage the depot alarm (optional — 45 s)', 'Get to the panel quietly');
    const panel = V3(40, 0, 70); c.structure('device', panel, { team: 'ff', hp: 500, invuln: true, label: 'ALARM' });
    c.squad(['ffSoldier', 'ffSoldier'], 3, V3(40, 0, 60));
    let sabotaged = false; const T0 = G.time;
    const intr = Tasks.run((function* () { yield* c.interact(panel.clone().add(V3(0, 0, 1.8)), 'CUT THE ALARM', 3); sabotaged = true; })());
    yield () => sabotaged || G.time - T0 > 45; intr.kill(); UI.objectiveSub('');
    c.radio('dot', sabotaged ? 'Alarm is dead! They\'ll have to call in by hand now — slow.' : 'Too late, they\'re wired in. Expect company — a lot of it.');
    const every = sabotaged ? 45 : 22;
    // 2. the caches
    let n = 4; c.objective('Destroy the supply caches', `${n} remaining`);
    [V3(60, 0, 60), V3(-60, 0, 60), V3(60, 0, -60), V3(-60, 0, -60)].forEach(p => { const s = c.structure('device', p, { team: 'ff', hp: 500, label: 'CACHE', onDestroy: () => { n--; UI.objectiveSub(`${n} remaining`); FX.explosion(p.clone().setY(1), 5); } }); UI.marker(() => s.dead ? null : s.center(), 'CACHE', '#ff60ff'); c.squad(['ffSoldier', 'ffHeavy', 'saibaman'], 5, p); });
    const t = Tasks.run((function* () { while (true) { yield every; c.drop(G.world.randomOpenPoint(c.P.pos.x, c.P.pos.z, 15, 30), ['ffSoldier', 'ffElite'], 5); } })());
    yield () => n <= 0;
    // 3. the cargo lander comes down to save what it can: blow its two fuel cells before it lifts
    yield* c.cine(function* (c) {
      const ship = G.world.flyover({ faction: 'ff', from: V3(160, 60, -160), to: V3(0, 8, 0), speed: 60 });
      yield* c.cam(c.P.pos.clone().add(V3(6, 5, 10)), c.P.pos.clone().add(V3(3, 4, 6)), V3(80, 40, -80), V3(0, 6, 0), 3.5);
      yield* c.say('dot', 'Cargo lander on the pad! If it lifts with that load, the whole raid was for nothing — hit its fuel cells!');
    });
    let cells = 2; const lander = new THREE.Group(); const hullM = new THREE.MeshStandardMaterial({ color: 0x6a5a86, metalness: 0.7, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 10), hullM); body.scale.set(1.3, 0.5, 1); body.position.y = 4; lander.add(body); G.world.root.add(lander); G.world.addCollider(-7, 0, -5, 7, 6, 5);
    const cellS = [V3(-9, 0, 0), V3(9, 0, 0)].map(p => c.structure('generator', p, { team: 'ff', hp: 900, label: 'FUEL CELL', onDestroy: s => { cells--; FX.explosion(s.center(), 7); SFX.play('bigExplosion', s.pos); } }));
    cellS.forEach(s => UI.marker(() => s.dead ? null : s.center().add(V3(0, 3, 0)), 'FUEL CELL', '#ff9040'));
    c.squad(['ffHeavy', 'ffElite'], 4, V3(0, 0, 14));
    const LT = G.time; c.objective('Destroy the lander\'s fuel cells', 'Before it lifts off');
    while (cells > 0) { const left = 60 - (G.time - LT); UI.objectiveSub(`Fuel cells: <b>${cells}</b> — LIFT-OFF IN <b>${Math.ceil(left)}s</b>`); if (left <= 0) { t.kill(); c.fail('The lander got away with the supplies.'); return; } yield null; }
    t.kill();
    FX.explosion(V3(0, 4, 0), 14); FX.sphereBlast(V3(0, 4, 0), 24, 0xffa040, 0.8); SFX.play('bigExplosion'); G.shake = 1.2; G.world.root.remove(lander); G.world.fires.push({ p: V3(0, 2, 0), s: 3, t: 0 });
    // 4. get out: the depot empties toward you
    c.radio('dot', 'That\'s the whole depot! Get to the pickup — they\'re coming out of every hole!');
    c.objective('Get to the extraction point');
    c.drop(V3(0, 0, 50), ['ffSoldier', 'ffElite', 'ffHeavy'], 6);
    yield* c.reach(V3(0, 0, 92), 9, 'EXTRACT');
  } };

// ---------------------------------------------------------------- S3
const S3 = { id: 's3', title: 'Rescue Run', loc: 'East City — Outskirts', brief: 'A shelter on the city edge is under attack. Break through, get the civilians out across a collapsing district and hold the shuttle pad until everyone is aboard.', world: W('city', 'dusk', 2003, { war: 0.6 }), start: { pos: START, yaw: 0 }, music: 'tense', rrHostile: true, xp: 450,
  *script(c) {
    c.allies('resistance', 2);
    // 1. roadblock on the way in
    c.radio('kesh', 'The shelter is north of here, but the Red Ribbon has the road blocked. Two charges on the barricade — set them and stand clear.');
    const W = G.world, m0 = W.root.children.length, c0 = W.colliders.length;
    L.blockade(0, 30, 26, 'x', 3.2, 'rubble');
    const rbMesh = W.root.children.slice(m0), rbCol = W.colliders.slice(c0);
    c.squad(['rrTrooper', 'rrTrooper', 'rrBazooka'], 5, V3(0, 0, 18));
    c.objective('Breach the roadblock', 'Plant two charges');
    for (const x of [-6, 6]) yield* c.interact(V3(x, 0, 33.5), 'PLANT CHARGE', 2);
    c.radio('kesh', 'Charges set — back up!'); yield 2.5;
    FX.explosion(V3(0, 1, 30), 9); SFX.play('bigExplosion'); G.shake = 1;
    rbCol.forEach(o => { const i = W.colliders.indexOf(o); if (i >= 0) W.colliders.splice(i, 1); }); rbMesh.forEach(m => W.root.remove(m)); W.gridDirty = true;
    for (let k = 0; k < 8; k++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.4, 0.9), 0), L.rock()); r.position.set(rand(-12, 12), 0.3, 30 + rand(-3, 3)); W.root.add(r); } // scattered debris where it stood
    yield* c.waitClear(40, 1);
    // 2. the shelter
    c.objective('Reach the shelter');
    c.squad(['ffSoldier', 'saibaman'], 6, V3(0, 0, -50));
    yield* c.reach(V3(0, 0, -60), 10, 'SHELTER');
    yield* c.waitClear(40, 1);
    let saved = 0; const civs = []; for (let i = 0; i < 8; i++) civs.push(spawn('civilian', G.world.randomOpenPoint(0, -60, 1, 5), { follow: c.P }));
    c.radio('kesh', 'Eight of them. Stay close to Kenji, everyone!');
    // 3. the way back collapses: a tower comes down across the main road, detour through the burning block west
    c.objective('Escort the civilians to the shuttle', 'Head back south');
    yield* c.reach(V3(0, 0, -20), 10, 'SOUTH');
    yield* c.cine(function* (c) {
      yield* c.cam(c.P.pos.clone().add(V3(8, 6, 6)), c.P.pos.clone().add(V3(4, 5, 4)), V3(0, 20, 10), V3(0, 2, 10), 2.5);
      G.world.shipCrash(V3(4, 0, 8), 'ff', { from: V3(140, 90, -40), dur: 2.4 }); yield 2.6;
      for (let k = 0; k < 10; k++) { FX.explosion(V3(rand(-12, 12), rand(1, 8), rand(4, 14)), rand(3, 6), { silent: k > 2 }); }
      L.blockade(0, 10, 30, 'x', 5, 'rubble'); G.world.gridDirty = true; G.shake = 1.4;
      yield* c.say('kesh', 'The road\'s gone! West — cut through the burning block, it\'s the only way round!');
    });
    for (let i = 0; i < 6; i++) G.world.fires.push({ p: V3(-30 + rand(-8, 8), 1, rand(-10, 20)), s: rand(1, 2), t: 0 });
    c.squad(['ffSoldier', 'ffHeavy', 'saibaman'], 7, V3(-34, 0, 4));
    c.objective('Escort the civilians to the shuttle', 'Detour west through the burning block');
    yield* c.reach(V3(-34, 0, 4), 10, 'DETOUR');
    yield* c.reach(V3(-20, 0, 50), 10, 'BACK TO THE ROAD');
    // 4. the shuttle pad: hold while it boards
    yield* c.reach(V3(0, 0, 85), 10, 'SHUTTLE');
    c.radio('gpPilot', 'Shuttle on the pad! Boarding takes time — keep them off us!');
    const board = Tasks.run((function* () { while (true) { yield 0.5; for (const cv of civs) if (!cv.dead && !cv.removed && cv.pos.distanceTo(V3(0, 0, 88)) < 18) { saved++; FX.puff(cv.pos.clone(), 4, [0.8, 0.8, 0.8], 1); cv.remove(); } } })());
    c.objective('Hold the shuttle pad while it boards');
    c.drop(V3(-20, 0, 60), ['ffSoldier', 'saibaman', 'rrTrooper'], 6); Tasks.run((function* () { yield 14; c.drop(V3(22, 0, 64), ['ffSoldier', 'ffElite'], 5); })());
    yield* c.survive(35, 'BOARDING');
    board.kill(); civs.forEach(cv => { if (!cv.dead && !cv.removed && cv.pos.distanceTo(c.P.pos) < 25) { saved++; cv.remove(); } });
    UI.toast(`${saved} civilians saved`, '#60ff90', 3); G.missionCtx.saved = saved;
    c.radio('gpPilot', saved ? `${saved} aboard. Lifting!` : 'Nobody made it... Lifting anyway.');
  } };

// ---------------------------------------------------------------- S4
const S4 = { id: 's4', title: 'Hold the Line', loc: 'Port Ginger Docks', brief: 'Hold the docks through escalating attacks until a Galactic Patrol cruiser can reach the harbour. Keep the AA cranes alive — they are the only thing keeping the sky clear.', world: W('harbor', 'night', 2004, { war: 0.8, size: 95, clear: [{ x: 0, z: 0, r: 30 }, { x: 0, z: 80, r: 12 }] }), start: { pos: V3(0, 0, 10), yaw: 0 }, music: 'war', rrHostile: true, xp: 600,
  *script(c) {
    c.allies(['resistance', 'gpOfficer'], 4);
    c.radio('quarro', 'A Patrol cruiser is twenty minutes out. Hold Port Ginger until it gets here. Everything they have is coming.');
    c.objective('Hold the docks');
    yield* c.waves([{ types: ['ffSoldier', 'saibaman'], n: 8, drop: true }, { types: ['ffSoldier', 'ffHeavy'], n: 9, drop: true }]);
    // set piece: a burning troop ship comes down on the pier and spills its survivors
    c.radio('quarro', 'Troop ship hit by the harbour guns — it\'s coming down on the pier!');
    G.world.shipCrash(V3(-22, 0, -18), 'ff', { from: V3(-160, 100, -160), dur: 3, onImpact: () => { c.squad(['ffSoldier', 'ffHeavy'], 6, V3(-22, 0, -10)); } });
    yield 5; yield* c.waitClear(60, 1);
    // the AA cranes: two batteries the enemy wants silenced; each takes damage while their sappers are on it
    c.radio('quarro', 'Sappers on the AA cranes! Lose those and their gunships own the harbour!');
    c.objective('Defend the AA cranes', 'Kill the sappers on each crane');
    const cranes = [V3(-30, 0, 30), V3(30, 0, 30)].map(at => ({ at, hp: 100, foes: c.squad(['ffSoldier', 'saibaman', 'ffSoldier'], 4, at), mk: null }));
    cranes.forEach(k => { k.mk = UI.marker(() => k.hp <= 0 || !alive(k.foes).length ? null : k.at.clone().add(V3(0, 6, 0)), 'AA CRANE', '#80e0ff'); });
    let lostCranes = 0;
    yield () => {
      for (const k of cranes) { const f = alive(k.foes); if (k.hp > 0 && f.length) { k.hp -= G.dt * (1 + f.length * 0.6); if (Math.random() < G.dt * 3) FX.sparks(k.at.clone().add(V3(rand(-2, 2), rand(1, 5), rand(-2, 2))), 4, [1, 0.7, 0.3], 5); if (k.hp <= 0) { lostCranes++; FX.explosion(k.at.clone().setY(4), 8); SFX.play('bigExplosion', k.at); c.radio('quarro', 'We lost a crane!'); } } }
      UI.objectiveSub(cranes.map((k, i) => `Crane ${i + 1}: <b>${k.hp <= 0 ? 'LOST' : alive(k.foes).length ? Math.ceil(k.hp) + '%' : 'SAFE'}</b>`).join(' · '));
      return cranes.every(k => k.hp <= 0 || !alive(k.foes).length);
    };
    cranes.forEach(k => k.mk.remove());
    if (lostCranes) { c.radio('quarro', 'Gunship coming in low — no crane to stop it!'); G.world.flyover({ faction: 'ff', y: 30, speed: 40 }); for (let i = 0; i < 6 * lostCranes; i++) G.world.artillery(G.world.randomOpenPoint(c.P.pos.x, c.P.pos.z, 4, 20), 5, 1.4 + i * 0.4, 40); }
    c.objective('Hold the docks');
    yield* c.waves([{ types: ['rrTrooper', 'rrRobot'], n: 8, drop: true }]);
    // the dock boss
    c.radio('quarro', 'Big power level dropping on the quay. Careful, Kenji.');
    let d = false; c.boss('kragg', V3(0, 0, -20), { onDefeat: () => d = true, name: 'BRUTOK', sub: 'Frieza Force Dockmaster', hpMult: 0.65 });
    c.objective('Defeat the Dockmaster'); yield () => d; c.music('war', 1);
    c.supply(c.P.pos.clone().add(V3(3, 0, 0)));
    c.objective('Hold the docks — the cruiser is almost here');
    yield* c.waves([{ types: ['ffElite', 'ffHeavy', 'ffSoldier'], n: 11, pods: true }, { types: ['saibaman'], n: 18, pods: true, say: ['quarro', 'Last push — they\'re throwing everything!'] }]);
    // the cruiser arrives
    yield* c.cine(function* (c) {
      const P = c.P.pos.clone();
      G.world.flyover({ faction: 'gp', from: V3(0, 70, 400), to: V3(0, 50, -400), speed: 60 });
      yield* c.cam(P.clone().add(V3(6, 4, 10)), P.clone().add(V3(2, 6, 4)), V3(0, 40, 120), V3(0, 50, -40), 4);
      G.world.beamClash(V3(-60, 50, -100), V3(60, 70, -140), 2.5, [0.4, 0.8, 1], [1, 0.3, 0.8]);
      yield* c.say('quarro', 'Patrol cruiser over Port Ginger. You held it, Kenji. Every dock, every crane — you held it.');
    });
  } };

export const SIDE_OPS = [S1, S2, S3, S4];
