// ACT I, missions 2-5. Each one is a different kind of level:
//  M2 Hold the Highway  — fighting retreat through three fallback lines in a canyon (defense in depth)
//  M3 Search and Rescue — nonlinear night hub: three enterable buildings in any order, then hold the evac plaza
//  M4 Signal Fire       — compound siege with gates that get breached, then a lockdown breakout
//  M5 Burn Notice       — forward-only corridor chase; the Hunter mech smashes through shutters behind you
import { THREE, G, V3, rand, pick, Tasks } from './core.js';
import { pxRoad } from './pixeltex.js';
import { FX } from './fx.js';
import { SFX, creature } from './audio.js';
import { UI } from './ui.js';
import { spawn, alive, hostilesAlive } from './actors.js';
import { battlefront } from './battlefront.js';
import { Pickups } from './combat.js';
import { Level } from './level.js';
import { buildCar, buildTank } from './vehicles.js';
import { lampPost, fireBarrel, jersey, telephoneLine, tent, crateStack, roadDebris, brush, deadTree, sandFloor, duneField, tankTrap, barbedWire } from './terrainkit.js';

const L = Level;
const npc = (sprite, pos, facing = Math.PI, type = 'rrLoyal', name) => { const a = spawn(type, pos, { sprite, passive: true, invuln: true, team: 'ally', name }); a.facing = facing; return a; };
const pts = (...a) => a.map(([x, z]) => V3(x, 0, z));
function road(x0, z0, x1, z1, color = 0x34343a) { const w = Math.abs(x1 - x0), h = Math.abs(z1 - z0), t = pxRoad().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 8, h / 8); t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, color: color === 0x34343a ? 0xffffff : new THREE.Color(color).multiplyScalar(4), roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); m.receiveShadow = true; G.world.root.add(m); return m; }
function tankWreck(x, z, rot = 0) { const W = G.world; const g = buildTank(true); g.position.set(x, 0, z); g.rotation.y = rot; W.root.add(g); W.fires.push({ p: V3(x, 2.2, z), s: 1.4, t: 0, smokeOnly: Math.random() < 0.5 }); const r = Math.abs(Math.sin(rot)) > 0.7; W.addCollider(x - (r ? 3 : 1.8), 0, z - (r ? 1.8 : 3), x + (r ? 3 : 1.8), 1.8, z + (r ? 1.8 : 3)); }
function dball(n, pos) { if (G.save.dragonBalls.includes(n)) return; const p = Pickups.spawn('dragonball', pos.clone(), { life: 1e9, data: n, vel: V3() }); p.magnet = false; }
function tower(x, z, h = 8) { const W = G.world, m = L.mat(0x4a5a32), c = L.mat(0x8a8880); W.addBox(x, 0, z, 3, h, 3, m); W.addBox(x, h, z, 5, 0.4, 5, c); for (const [dx, dz] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) W.addBox(x + dx, h + 0.4, z + dz, 0.25, 1.1, 0.25, c, { collide: false }); }

// ======================================================================= M2
function layoutM2() {
  const W = G.world;
  road(-7, -140, 7, 140); for (let z = -136; z < 140; z += 9) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 4), new THREE.MeshBasicMaterial({ color: 0xd8c050 })); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.05, z); W.root.add(l); }
  // canyon walls. West: secret cave at z -24..-16, low shelf at z 60..90 (jet up for a secret)
  L.cliff(-44, -140, -22, -24, 22); L.cliff(-44, -16, -22, 28, 22); L.cliff(-44, 40, -22, 60, 22); // z 28..40: old haul road through the wall, buried until Kragg falls L.cliff(-44, 60, -24, 90, 10); L.cliff(-44, 90, -22, 140, 22);
  // the Narrows (z -128..-114): the canyon pinches to 26 m under a natural rock arch — the demolition target
  L.cliff(-22, -130, -13, -114, 22); L.cliff(13, -130, 22, -114, 22);
  const archM = L.rock().clone(); archM.color = new THREE.Color(0xf0c890); archM.emissive = new THREE.Color(0x3a2010);
  const arch = [W.addBox(-9.5, 0, -121, 3, 12, 4, archM, { tile: 6 }), W.addBox(9.5, 0, -121, 3, 12, 4, archM, { tile: 6 }), W.addBox(0, 12, -121, 27, 3.5, 5, archM, { tile: 6 })];
  const archL = new THREE.PointLight(0xffb070, 6, 30); archL.position.set(0, 8, -112); W.root.add(archL); arch.push(archL);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(1.5, 2.6), 0), archM); b.position.set(-12 + i * 4, 15.4 + rand(-0.3, 0.6), -121 + rand(-1, 1)); b.rotation.set(rand(0, 3), rand(0, 3), 0); W.root.add(b); arch.push(b); }
  // Demo team Kilo's truck, burnt out at the arch
  const kilo = buildCar(0x4a5a32, true); kilo.scale.set(1.3, 1.5, 1.8); kilo.position.set(4, 0, -108); kilo.rotation.y = 0.5; W.root.add(kilo); W.addCollider(2, 0, -111, 6, 2.2, -105); W.fires.push({ p: V3(4, 2.4, -108), s: 1.2, t: 0, smokeOnly: true });
  W.addBox(-5, 0, -134, 4, 1.2, 1.2, L.mat(0x6a6a60)); tankWreck(-8, -96, 0.9); tankWreck(9, -78, -1.3);
  L.blockade(-9, -70, 7, 'x', 2, 'sandbag'); L.blockade(10, -66, 6, 'x', 2, 'sandbag');
  const blowArch = () => {
    for (const m of arch) { W.root.remove(m); const i = W.colliders.findIndex(c => c.mesh === m); if (i >= 0) W.colliders.splice(i, 1); }
    W.gridDirty = true; L.blockade(0, -121, 26, 'x', 9, 'rock');
    for (let i = 0; i < 40; i++) FX.debris.spawn(V3(rand(-12, 12), rand(4, 14), -121 + rand(-2, 2)), V3(rand(-8, 8), rand(2, 12), rand(-6, 10)), rand(0.4, 1.4), 0x7a6a5a);
  };
  L.box(-44, -24, -34, -16, 22, L.rock()); L.box(-34, -24, -22, -16, 14, L.rock(), { y: 8 });
  const caveL = new THREE.PointLight(0xffa040, 8, 14); caveL.position.set(-28, 3, -20); W.root.add(caveL);
  L.breakWall(-22.4, 0, -20, 1, 8, 8);
  // East: the gully (z -4..4) cuts deep into the cliff; enemies flank through it
  L.cliff(22, -140, 64, -4, 22); L.cliff(22, 4, 64, 140, 22); L.box(58, -4, 64, 4, 22, L.rock());
  const tanks = []; let sealed = false;
  for (const z of [-2, 2]) { const tm = new THREE.MeshStandardMaterial({ color: 0xc8a030, metalness: 0.4, roughness: 0.5 }); W.addBox(27, 0, z, 2.4, 3.2, 2.4, tm, { hp: 50, explosive: true, debrisColor: 0xc8a030 }); const dd = W.destructibles[W.destructibles.length - 1]; tanks.push(dd); dd.onDestroy = () => { if (sealed) return; sealed = true; Tasks.run((function* () { yield 0.4; L.blockade(30, 0, 9, 'z', 9, 'rock'); FX.explosion(V3(30, 3, 0), 9); SFX.play('bigExplosion', V3(30, 2, 0)); G.shake = 1; UI.toast('GULLY SEALED', '#ffc040', 2.5); })()); }; }
  L.sign('FUEL — FLAMMABLE', V3(27, 4.4, 0), '#ffb020', 0.8).rotation.y = -Math.PI / 2;
  // Line A (forward), Line B (trenches), Line C (overpass): sandbag rows leave the road open
  for (const z of [-35, 5, 60]) { L.blockade(-14, z, 14, 'x', 2, 'sandbag'); L.blockade(14, z, 14, 'x', 2, 'sandbag'); }
  L.blockade(-19, -30, 8, 'z', 2, 'sandbag'); L.blockade(19, -30, 8, 'z', 2, 'sandbag');
  tower(14, -42, 8);
  tankWreck(-12, -2, 0.4); tankWreck(12, 0, -0.3); tankWreck(-8, -64, 1.2); tankWreck(10, 36, 1.6);
  for (const [x, z] of [[-4, -50], [5, -20], [-6, 25], [7, 80]]) { const car = buildCar(pick([0x993322, 0x335599, 0x777777]), true); car.position.set(x, 0, z); car.rotation.y = rand(-0.5, 0.5); W.root.add(car); W.addCollider(x - 1.4, 0, z - 2.4, x + 1.4, 1.6, z + 2.4); }
  // overpass (Line C) with stairs: height advantage for the last stand
  const conc = L.mat(0xa09a90);
  for (const x of [-12, 12]) W.addBox(x, 0, 51, 2, 7, 2, conc);
  W.addBox(0, 7, 51, 44, 0.8, 10, conc); for (const z of [46.2, 55.8]) W.addBox(0, 7.8, z, 44, 1, 0.3, conc);
  L.stairs(18, 66, 0, -1, 7, 3); L.stairs(-18, 66, 0, -1, 7, 3);
  L.sign('HIGHWAY 9 — EAST CITY 40km', V3(0, 10, 55.9), '#40d070', 1.6);
  // supply caches at each line
  for (const z of [-30, 10, 64]) { Pickups.spawn('ammo', V3(-3, 1, z), { life: 1e9, vel: V3() }); Pickups.spawn('health', V3(3, 1, z), { life: 1e9, vel: V3() }); }
  // secrets
  L.secret(V3(-28, 0, -20), 3, () => { L.pickups([['senzu', -30, 1, -22], ['ammo', -30, 1, -18], ['radar', -28, 1, -20]]); });
  L.secret(V3(-34, 10, 75), 4, () => { L.pickups([['armor', -34, 11, 74], ['ki', -32, 11, 76]]); });
  L.secret(V3(14, 8.4, -42), 2.2, () => { L.pickups([['bigArmor', 14, 9.4, -42], ['ammo', 15, 9.4, -41]]); });
  // set dressing: a lived-in defensive highway rather than a bare corridor
  for (const [z, lit] of [[100, 1], [78, 0], [40, 1], [18, 0], [-14, 1], [-48, 0], [-80, 1]]) { lampPost(-8.2, z, Math.PI / 2, !!lit); lampPost(8.2, z + 11, -Math.PI / 2, !lit && z > -60); }
  telephoneLine(18.5, -100, 100);
  [[-10, -33], [10, -37], [-10, 8], [11, 3], [-9, 63], [10, 58], [-15, 90], [16, -60]].forEach(([x, z], i) => fireBarrel(x, z, i % 2 === 0));
  jersey(-8.6, 86, 0, 3); jersey(8.6, 70, 0, 2); jersey(-8.6, -8, 0, 2); jersey(8.6, -54, 0, 3); jersey(-4, -90, Math.PI / 2 + 0.3, 2);
  tent(-16, 18, Math.PI / 2); tent(-16, 30, Math.PI / 2 + 0.2); tent(17, 74, -Math.PI / 2); tent(-16, 76, Math.PI / 2);
  for (const [x, z] of [[-16, 10], [15, 14], [-17, 66], [16, 82], [-15, -40], [16, -26]]) crateStack(x, z);
  roadDebris(-6.5, -136, 6.5, 136, 90); lampPost(-8.2, -100, Math.PI / 2, false); lampPost(8.2, -88, -Math.PI / 2, true);
  for (let i = 0; i < 52; i++) { const x = rand(9, 20) * (Math.random() < 0.5 ? -1 : 1), z = rand(-112, 135); if (W.isClear(x, z, 1.2)) brush(x, z, rand(0.7, 1.3)); }
  for (const [x, z] of [[-18, 44], [19, -8], [-19, -70], [19, 96]]) if (W.isClear(x, z, 1)) deadTree(x, z, rand(3, 4.5));
  const haulGate = L.gate(-23, 34, 13, 'z', 9, 'rock');
  return { tanks, sealed: () => sealed, blowArch, haulGate, west: layoutHayate() };
}
// ---- Hayate Station: the old mining town on the far side of the west canyon wall (after Kragg) ----
function layoutHayate() {
  const W = G.world;
  // bounds: a north and south ridge close the strip west of the canyon; the haul road pass is the only way in
  L.cliff(-140, -46, -44, -40, 22); L.cliff(-140, 86, -44, 92, 22);
  L.cliff(-72, 40, -44, 86, 20); L.cliff(-72, -40, -44, 28, 20);
  // the pass: two ledges where spotters wait, boulders for cover
  L.box(-62, 40, -54, 43.5, 5, L.rock()); L.box(-66, 24.5, -58, 28, 5, L.rock());
  for (const [x, z, s] of [[-50, 31, 1.4], [-57, 37, 1.2], [-66, 32, 1.6]]) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), L.rock()); b.position.set(x, s * 0.5, z); W.root.add(b); W.addCollider(x - s * 0.7, 0, z - s * 0.7, x + s * 0.7, s * 1.2, z + s * 0.7); }
  road(-140, 29, -44, 39, 0x5a4a3a);
  L.sign('HAYATE STATION  2 km', V3(-36, 4, 40.2), '#ffd070', 0.9);
  // town: mine office (north) and general store (south) can be entered; the rest are shut houses
  const wood = L.mat(0x8a6a4a), wood2 = L.mat(0x6a5038), tin = L.metal([150, 140, 120]);
  L.room(-88, 52, 12, 10, 4, [{ side: 's', at: 0, w: 3 }], { color: 0xb08a60, light: 0xffc080, lightI: 5 });
  W.addBox(-91, 0, 55, 3, 1, 1.6, wood2); W.addBox(-84.5, 0, 55.5, 1, 2, 3, tin);
  L.sign('HAYATE MINING CO.', V3(-88, 4.6, 46.9), '#ffe0a0', 0.9);
  L.room(-90, 16, 12, 10, 4, [{ side: 'n', at: 0, w: 3 }], { color: 0xc09a70, light: 0xffd090, lightI: 5 });
  for (let i = 0; i < 3; i++) W.addBox(-94 + i * 4, 0, 13, 2.6, 1.6, 1, wood2);
  L.sign('GENERAL STORE', V3(-90, 4.6, 21.1), '#ffe0a0', 0.8).rotation.y = Math.PI;
  for (const [x, z, w, d] of [[-106, 50, 10, 8], [-110, 16, 10, 8], [-76, 18, 6, 8]]) { W.addBox(x, 0, z, w, 5, d, wood, { tile: 3 }); W.addBox(x, 5, z, w + 1, 0.4, d + 1, tin); }
  // water tower
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) W.addBox(-122 + dx, 0, 52 + dz, 0.3, 7, 0.3, wood2);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3.4, 14), wood); tank.position.set(-122, 8.7, 52); tank.castShadow = true; W.root.add(tank); W.addCollider(-124.6, 7, 49.4, -119.4, 10.4, 54.6);
  // the mine: mountainside with a timbered adit
  L.box(-136, 70, -92, 86, 16, L.rock(), { tile: 6 });
  for (const x of [-113, -107]) W.addBox(x, 0, 69.5, 0.8, 5, 0.8, wood2); W.addBox(-110, 5, 69.5, 7.6, 0.8, 0.8, wood2);
  const adit = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5), new THREE.MeshBasicMaterial({ color: 0x060504 })); adit.position.set(-110, 2.5, 69.9 - 0.05); adit.rotation.y = Math.PI; W.root.add(adit);
  for (let i = 0; i < 2; i++) for (const dz of [-0.6, 0.6]) W.addBox(-110 + dz, 0.1, 62 - i * 0, 0.1, 0.1, 14, tin, { collide: false });
  L.secret(V3(-110, 0, 68), 2.2, () => L.pickups([['senzu', -110, 1, 68.5], ['ammo', -109, 1, 67], ['ki', -111, 1, 67]]));
  { // dressing: store shelves and stock, mine office desk/cabinets/chalkboard, dirt street with barrels and crates
    const D = L.dress, shelf = L.mat(0x5a4030), metalC = L.metal([110, 115, 105]);
    W.addBox(-95.2, 0, 17.5, 0.9, 2.6, 5, shelf); W.addBox(-84.8, 0, 17.5, 0.9, 2.6, 5, shelf);
    for (const x of [-95.2, -84.8]) for (const y of [0.9, 1.7]) for (let k = 0; k < 4; k++) W.addBox(x, y, 15.6 + k * 1.25, 0.5, 0.45, 0.6, L.mat(pick([0xc04030, 0x3a7ad0, 0xe0c040, 0x40a060]), { plain: true }), { collide: false });
    D.crates(-94.6, 20, 2); D.barrels(-86, 20, 2, 0, false); D.decal('dirt', -90, 18, 4);
    W.addBox(-93.3, 0, 49, 0.9, 1.8, 1.2, metalC); W.addBox(-93.3, 0, 50.4, 0.9, 1.8, 1.2, metalC);
    W.addBox(-91, 1, 55, 0.5, 0.35, 0.35, L.metal([60, 60, 60]), { collide: false }); W.addBox(-90.6, 0, 53.4, 0.6, 0.9, 0.6, shelf);
    D.decal('dirt', -88, 50, 4);
    D.area(-104, 22, -74, 46, { dirt: 12, debris: 4, mud: 3 }); D.area(-136, 24, -104, 44, { dirt: 8, oil: 4 });
    D.barrels(-98, 24.5, 3, 0, null); D.crates(-80, 44, 3); D.crates(-102, 45, 2); D.barrels(-117, 45, 2, 0, false);
    D.aftermath(-58, 34); D.aftermath(-80, 34); D.aftermath(-95, 30);
  }
  // the convoy: three trucks on the haul road, facing the old west tunnel
  const trucks = [];
  for (const [x, col] of [[-104, 0x4a6a8a], [-114, 0x8a5a3a], [-124, 0x6a7a4a]]) { const t = buildCar(col); t.scale.set(1.4, 1.6, 2); t.rotation.y = -Math.PI / 2; t.position.set(x, 0, 32); W.root.add(t); trucks.push({ g: t, col: W.addCollider(x - 4.4, 0, 30.4, x + 4.4, 2.6, 33.6) }); }
  const portM = L.mat(0x6a5a4a); W.addBox(-138.5, 0, 28, 3, 8, 2, portM); W.addBox(-138.5, 0, 40, 3, 8, 2, portM); W.addBox(-138.5, 6, 34, 3, 2.4, 14, portM);
  const tun = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: 0x050403 })); tun.rotation.y = Math.PI / 2; tun.position.set(-139.9, 3, 34); W.root.add(tun);
  // fuel depot
  const fuelM = new THREE.MeshStandardMaterial({ color: 0xc8a030, metalness: 0.4, roughness: 0.5 });
  for (const z of [10, 16]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 6, 14), fuelM); c.rotation.z = Math.PI / 2; c.position.set(-128, 2.4, z); c.castShadow = true; W.root.add(c); W.addCollider(-131, 0, z - 2, -125, 4.4, z + 2); }
  W.addBox(-124, 0, 22, 1.2, 1.8, 1, L.metal([170, 60, 40]));
  { // make it read as a fuel pump, not a pillar: a lit yellow cabinet face, a lamp on top and a hose running to the tanks
    const lit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.06), new THREE.MeshBasicMaterial({ color: 0xffc030 })); lit.position.set(-124, 1.15, 22.54); W.root.add(lit);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff5030 })); lamp.position.set(-124, 2.05, 22); W.root.add(lamp);
    const pl = new THREE.PointLight(0xffb040, 2.2, 14, 1.6); pl.position.set(-124, 2.6, 23.4); W.root.add(pl);
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 6), new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.9 })); hose.rotation.x = Math.PI / 2; hose.position.set(-124.4, 0.12, 19); W.root.add(hose);
  }
  L.sign('FUEL', V3(-124, 2.4, 22.6), '#ffb020', 0.6);
  // the ridge: a plateau above town where the Frieza Force set up a tracking radar
  L.box(-136, -40, -90, -12, 7, L.rock(), { tile: 6 }); L.stairs(-100, -1, 0, -1, 7, 4); L.stairs(-130, -1, 0, -1, 7, 4);
  for (const [x, z] of [[-112, -20], [-122, -20], [-117, -33]]) { const m0 = W.root.children.length, c0 = W.colliders.length; L.blockade(x, z, 5, 'x', 2, 'sandbag', true); W.root.children.slice(m0).forEach(m => m.position.y += 7); W.colliders.slice(c0).forEach(c => { c.min.y += 7; c.max.y += 7; }); }
  for (const [x, z, r] of [[-80, 0, 0.6], [-96, 6, 2.1], [-120, 2, 1.2]]) tankWreck(x, z, r);
  for (let i = 0; i < 26; i++) { const x = rand(-136, -74), z = rand(-10, 84); if (W.isClear(x, z, 1.4)) brush(x, z, rand(0.7, 1.2)); }
  for (const [x, z] of [[-100, 26], [-120, 42], [-80, 44], [-96, 40]]) lampPost(x, z, 0, true);
  for (const [x, z] of [[-98, 24], [-116, 24], [-84, 44]]) crateStack(x, z);
  L.pickups([['ammo', -88, 1, 50], ['health', -90, 1, 50], ['armor', -90, 1, 14]]);
  return { trucks, depart() { trucks.forEach(t => { const i = W.colliders.indexOf(t.col); if (i >= 0) W.colliders.splice(i, 1); }); W.gridDirty = true; } };
}

export const M2 = { id: 'm2', act: 1, title: 'Hold the Highway', loc: 'Highway 9 — Diablo Wastes', brief: 'The enemy main column is pushing toward East City through the canyon highway. Hold three fallback lines, give ground only when ordered, and make them pay for every metre. Then get a refugee convoy out of Hayate Station.',
  world: { theme: 'wasteland', sky: 'dusk', seed: 202, size: 140, war: 1, bare: true, clear: [{ x: 0, z: -112, r: 18 }, { x: 0, z: -84, r: 14 }, { x: 0, z: -125, r: 14 }, { x: -58, z: 34, r: 8 }, { x: -100, z: 34, r: 16 }, { x: -125, z: 34, r: 14 }, { x: -88, z: 52, r: 9 }, { x: -110, z: 62, r: 9 }, { x: -125, z: 16, r: 9 }, { x: -100, z: 2, r: 7 }, { x: -130, z: 2, r: 7 }] }, start: { pos: V3(0, 0, 96), yaw: 0 }, music: 'war',
  *script(c) {
    const lay = layoutM2();
    const voss = spawn('rrLoyal', V3(3, 0, 92), { sprite: 'voss', follow: c.P, hero: true, invuln: true, name: 'Sgt. Voss' });
    spawn('rrLoyal', V3(-3, 0, 92), { follow: c.P, hero: true, invuln: true, name: 'Cpl. Okafor', followOffset: V3(-3, 0, 2) });
    spawn('rrLoyal', V3(5, 0, 94), { follow: c.P, hero: true, invuln: true, name: 'Pvt. Sato', followOffset: V3(3, 0, 3) });
    c.allies('rrLoyal', 4); c.squad('rrRobot', 2, V3(0, 0, 84), { team: 'ally', follow: c.P });
    battlefront({ I: 0.8, allies: ['rrLoyal', 'rrTrooper'], enemies: ['ffSoldier', 'saibaman'], nAllies: 3, nEnemies: 4 });
    dball(2, V3(-31, 1, -19));
    c.music('war', 0.6);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-15, 24, 120), V3(0, 9, 100), V3(0, 10, 0), V3(0, 6, 40), 4);
      G.world.skyDuel(true, V3(rand(-40, 40), 80, -230), 7);
      yield* c.say('voss', 'Look — north horizon. Something\'s fighting up there. Two lights... that\'s not ours.');
      yield* c.say('kenji', 'Whatever they are, they\'re throwing beams the size of buildings.');
      yield* c.say('voss', 'Not our fight. Ours is the column coming down this canyon. Three lines — forward trench, the tank graveyard, the overpass. We hold each one until I say fall back.');
      yield* c.say('okafor', 'And if they break the overpass?');
      yield* c.say('voss', 'Then East City finds out what we were worth.');
      yield* c.say('command', 'Voss, before you dig in — demo team Kilo went dark at the Narrows. That arch has to come down or their armour rolls straight through.');
      yield* c.say('voss', 'Copy. Akagi, with me — up past the lines to the Narrows. We finish Kilo\'s job.');
    });
    // ---------------- THE NARROWS (forward demolition) ----------------
    c.objective('Push up to the Narrows', 'Find demo team Kilo at the rock arch, 200 m north');
    yield* c.reach(V3(0, 0, -40), 10, 'LINE A');
    c.radio('sato', 'Line A\'s empty. Kilo came through here an hour ago.');
    const scouts = L.group(['ffSoldier', 'saibaman', 'ffSoldier', 'saibaman', 'ffSoldier'], pts([-9, -74], [10, -70], [-4, -80], [6, -82], [11, -64]), {});
    yield* c.reach(V3(0, 0, -60), 9, 'SCOUTS');
    scouts.forEach(a => a.alertNow && a.alertNow());
    c.radio('voss', 'Contact! Scouts behind the bags — clear them!');
    yield* c.waitClear(40, 1);
    yield* c.reach(V3(0, 0, -100), 9, 'NARROWS');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-6, 3, -96), V3(-3, 4, -100), V3(4, 1, -108), V3(0, 9, -121), 3.5);
      yield* c.say('okafor', 'Kilo\'s truck... they didn\'t make it. Saibamen got them before they could wire the arch.');
      yield* c.say('voss', 'Charges are still in the back. Grab them, set one on each pillar, then we run. Clock\'s ticking — I hear engines.');
    });
    c.objective('Recover Kilo\'s charges', 'The burnt-out truck by the arch');
    yield* c.interact(V3(5, 0, -103), 'RECOVER CHARGES', 2);
    c.objective('Plant the charges', 'One on each pillar of the arch');
    c.pods(V3(0, 0, -112), 'saibaman', 5); c.radio('sato', 'Pods! Right on top of us!');
    const charges = []; const charge = (x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.5), new THREE.MeshBasicMaterial({ color: 0xff2a20 })); m.position.set(x, 1.4, -118.8); G.world.root.add(m); charges.push(m); Tasks.run((function* () { while (m.parent) { m.visible = !m.visible; yield 0.35; } })()); };
    yield* c.interact(V3(-9.5, 0, -118), 'PLANT WEST CHARGE', 3); charge(-9.5);
    c.drop(V3(4, 0, -95), ['ffSoldier', 'ffSoldier', 'saibaman'], 6); c.radio('voss', 'Dropship behind us — cover the plant!');
    yield* c.interact(V3(9.5, 0, -118), 'PLANT EAST CHARGE', 3); charge(9.5);
    c.objective('Get clear of the blast', 'Fall back at least 40 m from the arch');
    c.radio('voss', 'Both set! Back down the canyon — GO GO GO!');
    yield* c.reach(V3(0, 0, -78), 8, 'BLAST SAFE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(4, 4, -74), V3(2, 5, -78), V3(0, 8, -121), V3(0, 6, -121), 1.6);
      yield* c.say('voss', 'Fire in the hole!');
      FX.explosion(V3(-9.5, 3, -119), 9); FX.explosion(V3(9.5, 3, -119), 9); SFX.play('bigExplosion', V3(0, 4, -118)); G.shake = 1.4;
      yield 0.35; lay.blowArch(); charges.forEach(m => G.world.root.remove(m)); FX.explosion(V3(0, 12, -121), 12); FX.puff(V3(0, 6, -121), 40, [0.6, 0.55, 0.5], 9); SFX.play('bigExplosion', V3(0, 8, -121));
      yield 2.2;
      yield* c.say('command', 'Seismic confirms — the Narrows are sealed. Their armour is stuck on the far side. Good work.');
      yield* c.say('voss', 'Their infantry can fly, Command. They\'ll be over that rubble in minutes. Back to Line A, everyone!');
    });
    // keep the retreat a fight: flyers come over the rubble while the squad falls back
    c.pods(V3(0, 0, -96), ['saibaman', 'ffSoldier'], 6);
    c.objective('Man the forward line', 'Line A — the sandbags at the canyon mouth');
    yield* c.reach(V3(0, 0, -28), 10, 'LINE A');
    c.objective('Hold Line A'); c.music('war', 0.9);
    let artZone = () => V3(rand(-18, 18), 0, rand(-60, -40));
    const art = Tasks.run((function* () { yield 8; while (true) { yield rand(2.5, 5); G.world.artillery(artZone(), 5, 1.8, 50); } })());
    c.radio('command', 'Enemy artillery is ranging the highway. Watch for the red markers!');
    yield* c.waves([
      { at: V3(0, 0, -72), types: ['ffSoldier', 'saibaman'], n: 8, drop: true },
      { at: V3(-12, 0, -66), types: ['ffSoldier', 'ffSoldier', 'ffHeavy'], n: 8, drop: true, say: ['voss', 'Heavies on the left!'] },
      { at: V3(10, 0, -60), types: ['saibaman'], n: 10, pods: true, say: ['sato', 'Pods! Saibamen — don\'t let them reach the bags!'] },
    ]);
    // ---------------- FALL BACK ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(6, 4, -20), V3(4, 5, -24), V3(0, 6, -80), V3(0, 12, -90), 2.5);
      for (let i = 0; i < 6; i++) G.world.artillery(V3(rand(-16, 16), 0, rand(-44, -28)), 6, 1.2, 0);
      yield* c.say('command', 'Line A, their siege guns have your trench zeroed. FALL BACK to Line B. Now!');
      yield* c.say('voss', 'You heard him — MOVE! Don\'t stop to shoot!');
    });
    artZone = () => V3(rand(-18, 18), 0, rand(-45, -10));
    const barrage = Tasks.run((function* () { for (let i = 0; i < 26; i++) { G.world.artillery(V3(rand(-18, 18), 0, rand(-46, -24)), 6, 1.4, 70); yield 0.35; } })());
    for (let i = 0; i < 6; i++) Tasks.run((function* () { yield 2 + i * 0.3; Level.podDrop(V3(rand(-10, 10), 0, rand(-48, -38)), 'saibaman'); })());
    c.objective('FALL BACK to Line B', 'The tank graveyard');
    yield* c.reach(V3(0, 0, 10), 9, 'LINE B');
    c.radio('voss', 'Line B! Dig in behind the wrecks!');
    // ---------------- LINE B (+ flank) ----------------
    c.objective('Hold Line B');
    let flankT = null;
    yield* c.waves([
      { at: V3(0, 0, -36), types: ['ffSoldier', 'ffSoldier', 'saibaman'], n: 9, drop: true },
      { at: V3(-10, 0, -30), types: ['ffElite', 'ffSoldier'], n: 6, pods: true, say: ['voss', 'Flyers! Elites — aim high!'] },
    ]);
    c.radio('okafor', 'Movement in the east gully! They\'re coming round the side!');
    c.objective('Hold Line B', 'Shoot the fuel tanks in the east gully to seal it');
    const mk = UI.marker(() => lay.sealed() ? null : V3(27, 3, 0), 'FUEL TANKS', '#ffb020');
    flankT = Tasks.run((function* () { while (!lay.sealed()) { L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([52, -2], [54, 1], [50, 2], [53, 0]), {}).forEach(a => a.alertNow()); yield 16; } })());
    yield* c.waves([{ at: V3(4, 0, -34), types: ['ffSoldier', 'ffHeavy'], n: 7, drop: true }]);
    yield () => lay.sealed() || false; mk.remove(); flankT.kill();
    c.radio('voss', 'Gully\'s sealed — nice work, Akagi!');
    yield* c.waitClear(40, 1);
    // ---------------- LINE C + KRAGG ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 20), V3(0, 6, 16), V3(0, 6, -60), V3(0, 4, -40), 2.5);
      SFX.play('distantBoom'); G.shake = 0.6;
      yield* c.say('command', 'Line B is flanked on the west ridge. All units: fall back to the overpass. Line C is the last line.');
      yield* c.say('voss', 'Overpass. Get up top — high ground!');
    });
    artZone = () => V3(rand(-18, 18), 0, rand(-5, 30));
    c.objective('FALL BACK to the overpass', 'Line C — take the high ground');
    for (let i = 0; i < 5; i++) Tasks.run((function* () { yield 1 + i * 0.4; Level.podDrop(V3(rand(-12, 12), 0, rand(-10, 0)), pick(['saibaman', 'ffSoldier'])); })());
    yield* c.reach(V3(0, 0, 58), 10, 'LINE C');
    yield* c.waves([{ at: V3(0, 0, 22), types: ['ffSoldier', 'ffHeavy', 'ffElite'], n: 9, drop: true }]);
    art.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 9, 62), V3(0, 9, 56), V3(0, 2, 20), V3(0, 3, 26), 2.5);
      yield* c.say('kragg', 'HAHAHA! Earth soldiers hiding on a bridge! I\'ve flattened forty planets. You\'ll make a nice forty-first.');
      yield* c.say('voss', 'Demolition captain. Akagi, don\'t trade blows with that thing — dash out of his charges!');
    });
    c.objective('Defeat Kragg the Breaker', 'Watch for his charge lanes — dash sideways. Jump the shockwaves.');
    let dead = false; c.boss('kragg', V3(0, 0, 28), { onDefeat: () => dead = true }); yield () => dead;
    c.music('hope', 0.8); yield 2.5;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(6, 3, 40), V3(4, 2.5, 36), V3(0, 1, 24), V3(0, 1, 22), 3);
      yield* c.say('voss', 'The line held. Barely.');
      yield* c.cam(V3(-6, 4, 40), V3(-8, 4, 38), V3(-22, 4, 34), V3(-23, 4, 34), 2);
      FX.explosion(V3(-23, 4, 34), 8); SFX.play('bigExplosion', V3(-23, 3, 34)); G.shake = 1.2; lay.haulGate.openUp(); yield 1.2;
      yield* c.say('okafor', 'His last charge cracked the canyon wall. That\'s the old Hayate haul road behind it.');
      yield* c.say('command', 'Crane, Lima team reports a refugee convoy hiding at Hayate Station, the mining town past the west wall. Their scouts are hunting it. You are the closest unit.');
      yield* c.say('voss', 'Then Kragg just did us a favour. Through the wall, Akagi.');
    });
    // ================= HAYATE STATION =================
    const hw = lay.west; c.music('tense', 0.6);
    c.objective('Take the haul road to Hayate Station', 'Through the crack in the west wall');
    yield* c.reach(V3(-40, 0, 34), 7, 'HAUL ROAD');
    const spot = L.group(['ffElite', 'ffElite', 'ffSoldier'], [V3(-58, 5.2, 41.8), V3(-62, 5.2, 26.2), V3(-68, 0, 34)]);
    c.radio('sato', 'Movement on the ledges! Spotters, both sides of the pass!');
    spot.forEach(a => a.alertNow && a.alertNow());
    c.objective('Clear the pass', 'Spotters on the ledges');
    yield* c.waitClear(50, 0);
    yield* c.reach(V3(-76, 0, 34), 8, 'HAYATE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-74, 6, 40), V3(-78, 5, 36), V3(-110, 3, 32), V3(-110, 3, 34), 3);
      for (let i = 0; i < 5; i++) L.podDrop(V3(-96 - i * 7 + rand(-3, 3), 0, 34 + rand(-6, 6)), null, { noTele: true, dur: 0.8 + i * 0.2 });
      yield* c.say('voss', 'They found the town first. Pods all down the main street. Sweep it, house by house!');
    });
    c.objective('Clear Hayate\'s main street'); c.music('war', 0.85);
    yield* c.waves([
      { at: V3(-100, 0, 34), types: ['saibaman', 'ffSoldier', 'saibaman'], n: 7, pods: true },
      { at: V3(-118, 0, 30), types: ['ffSoldier', 'ffHeavy', 'ffSoldier'], n: 6, drop: true, say: ['okafor', 'Dropship at the far end of the street!'] },
    ]);
    c.objective('Find the convoy driver', 'The mining company office');
    yield* c.reach(V3(-88, 0, 50), 4, 'MINE OFFICE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-85, 2.4, 49), V3(-86, 2.2, 51), V3(-90, 1.6, 54), V3(-90, 1.6, 54), 2.4);
      yield* c.say('foreman', 'Red Ribbon? Took you long enough! Duro, mine foreman. Ninety people are hiding in the adit.');
      yield* c.say('foreman', 'Three trucks, all dry. The pump at the depot still works. But every time a truck moves, that radar up on the ridge calls their flyers down on it.');
      yield* c.say('voss', 'Then the radar goes first. Akagi, up the ridge. Okafor, Sato, hold the street.');
    });
    // ---- the radar on the ridge ----
    let radarDown = false; const radar = c.structure('radar', V3(-117, 7, -26), { team: 'ff', hp: 900, label: 'TRACKING RADAR', collide: false, onDestroy: () => { radarDown = true; SFX.play('bigExplosion', V3(-117, 8, -26)); } });
    radar.mk = UI.marker(() => radar.dead ? null : radar.center(), 'TRACKING RADAR', '#ff60ff');
    L.group(['ffSoldier', 'ffHeavy', 'ffSoldier', 'ffElite', 'saibaman'], [V3(-110, 7, -18), V3(-122, 7, -18), V3(-114, 7, -31), V3(-124, 7, -30), V3(-102, 7, -16)]);
    c.objective('Destroy the tracking radar', 'Stairs up the ridge south of town');
    Tasks.run((function* () { yield 10; if (!radarDown) { c.pods(V3(-110, 0, 4), ['saibaman', 'ffSoldier'], 4); c.radio('sato', 'They\'re dropping between you and the stairs!'); } })());
    yield () => radarDown;
    c.radio('foreman', 'The dish is down! I\'m bringing the people out of the mine.');
    // ---- fuel the trucks ----
    c.objective('Fuel the convoy', 'Start the pump at the depot');
    yield* c.interact(V3(-124.5, 0, 23.5), 'START FUEL PUMP', 3);
    SFX.play('clang'); c.radio('foreman', 'Pump\'s running! Now open the line on the lead truck.');
    const refugees = []; for (let i = 0; i < 10; i++) { const r = spawn('civilian', V3(-110 + rand(-2, 2), 0, 66 + rand(-1, 1)), {}); r.goal = V3(-114 + rand(-10, 10), 0, 36); refugees.push(r); }
    c.drop(V3(-96, 0, 24), ['ffSoldier', 'saibaman', 'ffSoldier'], 5); c.radio('okafor', 'Dropship! They heard the pump!');
    yield* c.interact(V3(-100, 0, 34.5), 'FUEL LEAD TRUCK', 3);
    // ---- hold while they board ----
    c.objective('Defend the convoy while the refugees board'); c.music('war', 1);
    Tasks.run((function* () {
      yield 3; c.pods(V3(-96, 0, 40), ['saibaman', 'ffSoldier', 'saibaman'], 6); c.radio('sato', 'Pods on the street!');
      yield 12; c.drop(V3(-82, 0, 30), ['ffHeavy', 'ffSoldier', 'ffElite'], 5); c.radio('voss', 'Heavy from the pass end! Keep him off the trucks!');
      yield 12; c.pods(V3(-120, 0, 44), ['saibaman'], 6);
    })());
    yield* c.survive(40, 'BOARDING');
    yield* c.waitClear(30, 0);
    refugees.forEach(r => r.remove());
    yield* c.cine(function* (c) {
      c.music('hope', 0.7);
      yield* c.cam(V3(-96, 4, 42), V3(-100, 3.5, 40), V3(-124, 2, 33), V3(-132, 2, 34), 2.2);
      yield* c.say('foreman', 'Everyone\'s aboard. Old west tunnel comes out forty kilometres south. Thank you, soldiers.', { hold: 0.4 });
      hw.depart(); let v = 0; for (let t = 0; t < 5.5; t += G.dt) { v = Math.min(12, v + G.dt * 4); hw.trucks.forEach(tr => { tr.g.position.x -= v * G.dt; if (tr.g.position.x < -139) tr.g.visible = false; }); yield null; }
      hw.trucks.forEach(tr => tr.g.visible = false);
      yield* c.cam(V3(-90, 2.4, 40), V3(-92, 2.2, 38), V3(-96, 1.6, 34), V3(-96, 1.6, 34), 2.5);
      yield* c.say('voss', 'Ninety more. ...Akagi, Command is pulling us off the highway. Search and rescue in the Old Quarter.');
      yield* c.say('kenji', 'Rescue? Good. That\'s what we\'re for.');
    });
  } };

// ======================================================================= M3
function apartments() { // W: two storeys, fire escape to the upper floor
  const W = G.world, m = L.mat(0xe8d8c0);
  L.room(-20, 60, 20, 20, 5, [{ side: 'e', at: 0, w: 3.5 }], { color: 0xe8d8c0, flicker: true, lightI: 6 });
  W.addBox(-26, 0, 54, 6, 1.2, 1.2, L.mat(0x6a4a30)); W.addBox(-14, 0, 66, 1.2, 1.6, 4, L.mat(0x8090a0));
  const up = L.room(-20, 60, 20, 20, 4.5, [{ side: 's', at: 4, w: 3, h: 3 }, { side: 'n', at: 0, w: 3, h: 3 }], { color: 0xd8c8b0, y: 5.6, flicker: true, lightI: 6 });
  L.stairs(-28, 72.5, 1, 0, 5.6, 2); W.addBox(-16.25, 0, 72, 5.1, 5.6, 3.6, m);
  W.addBox(-26, 5.6, 56, 1.2, 1, 4, L.mat(0x6a6080)); W.addBox(-12, 5.6, 54, 3, 0.9, 1.6, L.mat(0x705040));
  L.breakWall(-20, 5.6, 50, 3, 3, 0.6); W.addBox(-20, 5.6, 48.6, 5, 0.3, 2.2, m);
  L.secret(V3(-20, 5.9, 48.8), 1.6, () => { Pickups.spawn('intel', V3(-20, 6.6, 48.6), { life: 1e9, data: 'rr_memo_1', vel: V3() }); Pickups.spawn('armor', V3(-21.5, 6.6, 48.6), { life: 1e9, vel: V3() }); });
  L.sign('SUNRISE APARTMENTS', V3(-9.6, 4, 60), '#ffd070', 1.2).rotation.y = Math.PI / 2;
  L.trigger(V3(-18, 5.6, 66), 4, () => { creature(V3(-26, 6, 56), 'saibaman', 1.2, 'roar'); FX.puff(V3(-26, 6.5, 56), 14, [0.6, 0.55, 0.5], 2); L.group('saibaman', [V3(-27, 5.7, 54), V3(-27, 5.7, 58), V3(-25, 5.7, 52)]).forEach(a => a.alertNow()); });
  return { inside: V3(-24, 5.6, 60), door: V3(-16, 0, 72.8), path: pts([-16, 66.5], [-16, 72.8], [-29.5, 73], [-30, 78], [-2, 78], [-2, 60], [18, 60]), guards: pts([-22, 56], [-16, 64]) };
}
function clinic() { // NE: dark single storey, corridor maze, closets
  const W = G.world, wm = L.mat(0xd0e0e0);
  L.room(20, 20, 22, 22, 5, [{ side: 's', at: -6, w: 4 }], { color: 0xd0e0e0, flicker: true, lightI: 4 });
  L.box(9, 23.7, 27, 24.3, 5, wm); L.box(26.7, 14, 27.3, 24, 5, wm);
  for (let i = 0; i < 4; i++) { W.addBox(12 + i * 4, 0, 19, 2, 0.8, 3.6, L.mat(0xf0f0f0)); }
  L.closet(27, 19, 'z', ['saibaman', 'ffSoldier'], 3, { dir: -1, h: 3.5, color: 0xd0e0e0, triggerPos: V3(29, 0, 18), triggerR: 3.5 });
  L.closet(20, 23.9, 'x', ['saibaman'], 2, { dir: -1, h: 3.5, color: 0xd0e0e0, triggerPos: V3(28.5, 0, 12), triggerR: 3 });
  L.stairs(32.5, 30, 0, -1, 5.6, 2.4);
  L.secret(V3(22, 5.6, 22), 3, () => { L.pickups([['ki', 20, 6.6, 20], ['ammo', 24, 6.6, 24], ['luckybag', 22, 6.6, 22]]); });
  L.sign('CAPSULE CLINIC', V3(14, 4, 31.4), '#60e0ff', 1.2);
  return { inside: V3(16, 0, 14), door: V3(14, 0, 33), path: pts([18, 12], [29, 11.5], [29, 27], [14, 28], [14, 34], [2, 38], [2, 60], [18, 60]), guards: pts([14, 27], [29, 20], [12, 12]) };
}
function temple() { // NW: walled courtyard + pagoda; cracked back wall hides a shrine
  const W = G.world, wall = L.mat(0xc8b8a0), red = L.mat(0xb02a1a), roof = L.mat(0x2a4a3a);
  L.box(-31, 8.7, -29, 9.3, 4, wall); L.box(-27, 8.7, -9, 9.3, 4, wall); L.box(-31.3, 9, -30.7, 31, 4, wall); L.box(-9.3, 9, -8.7, 31, 4, wall); L.box(-31, 30.7, -22.5, 31.3, 4, wall); L.box(-17.5, 30.7, -9, 31.3, 4, wall);
  L.room(-20, 17, 8, 8, 4, [{ side: 's', at: 0, w: 3 }], { color: 0xc04030, lightI: 6, light: 0xffa060 });
  for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.ConeGeometry(7 - k * 1.8, 1.6, 4), roof); r.rotation.y = Math.PI / 4; r.position.set(-20, 5.2 + k * 1.6, 17); r.castShadow = true; W.root.add(r); }
  for (const x of [-24, -16]) W.addBox(x, 0, 30.5, 0.8, 6, 0.8, red); W.addBox(-20, 6, 30.5, 10, 0.6, 1, red);
  for (const [x, z] of [[-27, 26], [-13, 26], [-27, 12], [-13, 12]]) { const l = new THREE.PointLight(0xff8040, 4, 10); l.position.set(x, 2, z); W.root.add(l); W.addBox(x, 0, z, 0.6, 1.6, 0.6, red); }
  // shrine nook behind the north wall
  L.box(-30.5, 4.5, -25.5, 5, 4, wall); L.box(-31, 4.5, -30.5, 8.7, 4, wall); L.box(-25.5, 4.5, -25, 8.7, 4, wall); L.box(-31, 4.5, -25, 8.7, 0.4, wall, { y: 4 });
  L.breakWall(-28, 0, 9, 2, 4, 0.6);
  L.secret(V3(-28, 0, 6.5), 1.8, () => { L.pickups([['senzu', -28, 1, 6], ['armor', -27, 1, 6.5]]); });
  L.sign('KAMI-NO-TERA SHRINE', V3(-20, 7.2, 31.2), '#ff9060', 1.2);
  return { inside: V3(-20, 0, 17), door: V3(-20, 0, 33), path: pts([-20, 24], [-20, 34], [-2, 36], [-2, 60], [18, 60]), court: V3(-20, 0, 25) };
}
function metro() { // SW past the district fence: station concourse with turnstiles and a platform stair; the school group hides at the back
  const W = G.world, tile = L.mat(0xc8d0c8);
  L.room(-20, -60, 20, 20, 5, [{ side: 's', at: 0, w: 4 }], { color: 0xb8c4bc, flicker: true, lightI: 3 });
  for (let i = 0; i < 5; i++) W.addBox(-26 + i * 3, 0, -54, 0.5, 1.1, 1.6, L.metal([170, 170, 180]));
  W.addBox(-14, 0, -54, 4, 1.1, 0.5, L.metal([170, 170, 180])); // ticket counter
  W.addBox(-20, 0, -67.5, 12, 0.4, 3.4, L.mat(0x101014, { plain: true }), { collide: false }); // stairwell mouth, dark
  for (let k = 0; k < 4; k++) W.addBox(-20, 0, -66 - k * 0.5, 12, 0.3, 0.2, L.mat(0xe0c040, { plain: true }), { collide: false, y: 0.4 - k * 0.1 });
  W.addBox(-27, 0, -64, 1.2, 2.2, 4, tile); W.addBox(-13, 0, -64, 1.2, 2.2, 4, tile);
  L.closet(-10.6, -58, 'z', ['saibaman', 'saibaman', 'ffSoldier'], 3, { dir: -1, h: 3.5, color: 0xb8c4bc, triggerPos: V3(-18, 0, -60), triggerR: 3.5 });
  L.sign('METRO', V3(-20, 4.2, -49.6), '#ffd040', 1.3);
  // bus wreck plugging the north road at the fence (blown open later)
  const busM = L.mat(0xd8a020, { plain: true }); const bus = [W.addBox(0, 0, 4, 12.5, 3.4, 2.6, busM), W.addBox(0, 1.6, 2.65, 12, 1, 0.1, L.mat(0x223040, { plain: true }), { collide: false }), W.addBox(0, 1.6, 5.35, 12, 1, 0.1, L.mat(0x223040, { plain: true }), { collide: false })];
  L.sign('QUARANTINE', V3(0, 4, 5.4), '#ff6040', 1);
  const openBus = () => { for (const m of bus) { W.root.remove(m); const i = W.colliders.findIndex(c => c.mesh === m); if (i >= 0) W.colliders.splice(i, 1); } W.gridDirty = true; FX.explosion(V3(0, 2, 4), 7); SFX.play('bigExplosion', V3(0, 2, 4)); G.shake = 0.8; for (let i = 0; i < 20; i++) FX.debris.spawn(V3(rand(-5, 5), 2, 4), V3(rand(-6, 6), rand(3, 9), rand(-6, 6)), rand(0.3, 0.8), 0xd8a020); };
  L.pickups([['ammo', -24, 1, -52], ['health', -16, 1, -52]]);
  return { inside: V3(-20, 0, -63), door: V3(-20, 0, -50), path: pts([-20, -56], [-20, -46], [-18, -40], [0, -38], [0, -2], [1, 12], [2, 38], [2, 60], [18, 60]), guards: pts([-24, -58], [-16, -60], [-20, -46]), openBus };
}
// ---- the east side: the Night Market on Ume Street and Kame Quay on the river (after Brandt takes the shuttle) ----
function kameQuay() {
  const W = G.world;
  // night market stalls down both kerbs of Ume Street (z=40), paper lanterns strung across
  const awn = [0xc03028, 0xe0a020, 0x2a7ad0, 0x30a060, 0xd05090].map(c => L.mat(c, { plain: true, side: THREE.DoubleSide })), wood = L.mat(0x6a4a30);
  for (let x = 50; x <= 76; x += 6.5) for (const sd of [-1, 1]) {
    if (x === 63 && sd === 1) continue;
    const z = 40 + sd * 6.2; W.addBox(x, 0, z, 4, 1, 2, wood, { tile: 2 }); W.addBox(x, 2.6, z - sd * 0.4, 4.6, 0.15, 3, pick(awn), { collide: false });
    for (const dx of [-2, 2]) W.addBox(x + dx, 0, z + sd * 0.9, 0.15, 2.6, 0.15, wood, { collide: false });
  }
  const lanM = [0xff5030, 0xffb040].map(c => new THREE.MeshBasicMaterial({ color: c }));
  for (let x = 48; x <= 80; x += 2.4) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lanM[(x / 2.4 | 0) % 2]); l.position.set(x, 4.6 + Math.sin(x) * 0.25, 40); W.root.add(l); }
  for (const x of [52, 66, 78]) { const pl = new THREE.PointLight(0xff9050, 5, 18); pl.position.set(x, 4, 40); W.root.add(pl); }
  L.sign('UME STREET NIGHT MARKET', V3(46, 6, 40), '#ff9050', 1.2).rotation.y = -Math.PI / 2;
  // RR Security checkpoint up Ninth Avenue (x=80): the quay key is in its lockbox
  L.blockade(76, 4, 6, 'x', 2, 'sandbag'); L.blockade(84, 4, 6, 'x', 2, 'sandbag'); W.addBox(80, 0, -2, 2, 1, 1.4, L.metal([150, 40, 30]));
  L.sign('RR SECURITY — CHECKPOINT 9', V3(80, 3.2, 6.6), '#ff5040', 0.7);
  // quay fence with a padlocked gate where Ume Street meets the river
  const brick = L.brick(); L.box(87.4, -50, 88.6, 35, 6, brick); L.box(87.4, 45, 88.6, 90, 6, brick);
  const gate = L.door(88, 40, 10, 6, 'z', { key: 'blue' });
  L.sign('KAME QUAY — AUTHORISED ONLY', V3(87, 6.6, 40), '#60a0ff', 0.8).rotation.y = -Math.PI / 2;
  // the quay: concrete apron, river channel, railing, bollards, the ferry
  const ap = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 138), L.mat(0x6a6a66)); ap.rotation.x = -Math.PI / 2; ap.position.set(93.8, 0.03, 20); ap.receiveShadow = true; W.root.add(ap);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(14, 140), new THREE.MeshStandardMaterial({ color: 0x0a1a2a, roughness: 0.1, metalness: 0.6 })); water.rotation.x = -Math.PI / 2; water.position.set(106, 0.02, 20); W.root.add(water);
  W.addBox(99, 0, 20, 0.4, 1.1, 138, L.metal([120, 120, 110])); // railing (river side)
  const bollards = [V3(98, 0, 12), V3(98, 0, 28)]; for (const b of bollards) W.addBox(b.x, 0, b.z, 0.8, 0.9, 0.8, L.mat(0x2a2a2a, { plain: true }));
  { // dressing: cargo, fish barrels, rope coils, quay edge paint, lamps over the work areas, market litter
    const D = L.dress;
    D.area(89, -30, 98.5, 68, { oil: 5, crack: 8, debris: 4, stain: 4 }); D.stripes(98.6, -30, 98.6, 68, 0.4);
    D.crates(91, 0, 3); D.crates(92, 56, 3); D.crates(90.5, -22, 2); D.barrels(96.5, -6, 3, 0, false); D.barrels(91, 30, 2, 0, false); D.barrels(96.6, 50, 3, 0, false);
    const rope = new THREE.MeshStandardMaterial({ color: 0xb09a6a, roughness: 1 });
    for (const [x, z] of [[97.2, 14.5], [97.2, 30.5], [95, -14]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 5, 12), rope); r.rotation.x = Math.PI / 2; r.position.set(x, 0.14, z); W.root.add(r); }
    for (const z of [-20, 4, 26, 60]) D.lamp(89.1, 4.6, z, 0xffe0b0, 6, 16);
    D.lamp(98.6, 2.6, 20, 0xfff0c0, 6, 10); // gangway
    D.area(46, 30, 82, 50, { debris: 6, stain: 6, crack: 4 });
  }
  const ferry = new THREE.Group(); W.root.add(ferry);
  const hullM = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.6 }), hullR = new THREE.MeshStandardMaterial({ color: 0xa02a20, roughness: 0.6 }), deckM = new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 0.9 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(7, 2.4, 24), hullM); hull.position.set(104, 0.4, 20); ferry.add(hull);
  const band = new THREE.Mesh(new THREE.BoxGeometry(7.05, 0.6, 24.05), hullR); band.position.set(104, -0.5, 20); ferry.add(band);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.1, 23.4), deckM); deck.position.set(104, 1.65, 20); ferry.add(deck);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 6), hullM); cab.position.set(104, 2.9, 14); ferry.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.8, 6.05), new THREE.MeshStandardMaterial({ color: 0x223040, emissive: 0x403010 })); win.position.set(104, 3.4, 14); ferry.add(win);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 2.4, 10), hullR); stack.position.set(104, 5.4, 12.5); ferry.add(stack);
  ferry.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const fl = new THREE.PointLight(0xfff0c0, 7, 22); fl.position.set(104, 6, 20); ferry.add(fl);
  for (const z of [-30, -6, 18, 42, 66]) { W.addBox(97.6, 0, z, 0.25, 7, 0.25, L.metal([120, 120, 120]), { collide: false }); const lm = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc070 })); lm.position.set(97.2, 7, z); W.root.add(lm); const pl = new THREE.PointLight(0xffb060, 9, 26); pl.position.set(96.5, 6.5, z); W.root.add(pl); }
  const plank = W.addBox(99.8, 0, 20, 1.6, 0.2, 2.2, wood, { collide: false });
  L.sign('KAME MARU', V3(100.45, 1.3, 20), '#ffffff', 0.8).rotation.y = -Math.PI / 2;
  // harbour crane with a container hanging over the north end of the quay
  const craneM = L.metal([200, 150, 40]); W.addBox(96, 0, 66, 1.2, 12, 1.2, craneM); W.addBox(93.5, 12, 66, 7, 0.8, 1, craneM, { collide: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(9, 2.6, 2.6), L.mat(0x2a5ab0, { plain: true })); box.position.set(93.5, 9, 71); box.castShadow = true; W.root.add(box);
  W.addBox(96, 0, 63, 1.6, 2.2, 1.6, L.metal([90, 90, 100])); // crane cab
  L.pickups([['ammo', 92, 1, 30], ['health', 92, 1, 33], ['armor', 92, 1, 10]]);
  return { gate, ferry, bollards, box, dropBox() { Tasks.run((function* () { let v = 0; while (box.position.y > 1.3) { v += G.dt * 20; box.position.y = Math.max(1.3, box.position.y - v * G.dt); yield null; } FX.puff(V3(93.5, 0.5, 71), 20, [0.5, 0.5, 0.5], 3); SFX.play('clang'); G.shake = 0.7; W.addCollider(88.6, 0, 69.7, 99, 2.6, 72.3); W.gridDirty = true; })()); } };
}
function evacPlaza() {
  const W = G.world; const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 32), new THREE.MeshStandardMaterial({ color: 0x404850, roughness: 0.8 })); pad.rotation.x = -Math.PI / 2; pad.position.set(20, 0.05, 60); W.root.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.8, 32), new THREE.MeshBasicMaterial({ color: 0xffd040 })); ring.rotation.x = -Math.PI / 2; ring.position.set(20, 0.07, 60); W.root.add(ring);
  L.blockade(12, 50, 6, 'x', 2, 'sandbag'); L.blockade(28, 50, 6, 'x', 2, 'sandbag'); L.blockade(10, 66, 6, 'z', 2, 'sandbag');
  for (const [x, z] of [[28, 68], [13, 70]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.4, 4), L.mat(0x5a6a3a)); t.rotation.y = Math.PI / 4; t.position.set(x, 1.2, z); W.root.add(t); }
  L.pickups([['ammo', 18, 1, 66], ['health', 22, 1, 66], ['ammo', 24, 1, 54], ['weapon', 20, 1, 60, 'smg']]);
}
export const M3 = { id: 'm3', act: 1, title: 'Search and Rescue', loc: 'East City — Old Quarter', brief: 'Three distress beacons in the dark Old Quarter: an apartment block, a clinic and a shrine. Search them in any order, send the survivors to the evac plaza, then hold it until the shuttle lands. If the shuttle will not take them, get them to the river ferry.',
  world: { theme: 'city', sky: 'night', seed: 303, size: 110, war: 0.5, solidLots: true, noParks: true, emptyRects: [[-32, 8, -8, 32], [8, 8, 32, 32], [-32, 48, -8, 72], [8, 48, 32, 72], [-32, -72, -8, -48], [86, -34, 110, 74]], clear: [{ x: 0, z: 100, r: 8 }, { x: 0, z: -2, r: 8 }, { x: -20, z: -42, r: 6 }, { x: 63, z: 40, r: 14 }, { x: 80, z: 2, r: 7 }, { x: 96, z: -20, r: 12 }, { x: 96, z: 20, r: 14 }, { x: 96, z: 60, r: 14 }] },
  start: { pos: V3(0, 0, 100), yaw: 0 }, music: 'tense',
  *script(c) {
    // district fence
    const MT = metro(); L.blockade(-37, 40, 12, 'z', 7, 'wreck'); L.blockade(37, 40, 12, 'z', 7, 'twall'); L.blockade(-37, 80, 12, 'z', 7, 'twall'); L.blockade(37, 80, 12, 'z', 7, 'wreck');
    const B = [apartments(), clinic(), temple()]; evacPlaza(); const KQ = kameQuay();
    const names = ['APARTMENTS', 'CLINIC', 'SHRINE'];
    const voss = spawn('rrLoyal', V3(3, 0, 96), { sprite: 'voss', follow: c.P, hero: true, invuln: true, name: 'Sgt. Voss' });
    spawn('rrLoyal', V3(-3, 0, 96), { follow: c.P, hero: true, invuln: true, name: 'Pvt. Sato', followOffset: V3(-3, 0, 2) });
    c.music('tense', 0.3); dball(3, V3(18, 6.6, 18));
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 20, 110), V3(0, 6, 98), V3(0, 4, 40), V3(0, 3, 60), 3.5);
      yield* c.say('voss', 'Three distress beacons. Sunrise Apartments, the Capsule Clinic, and the old shrine. Power\'s out across the quarter.');
      yield* c.say('sato', 'Plaza on the east side is our evac point. Send anyone we find there — I\'ll keep them breathing.');
      yield* c.say('voss', 'Akagi, you pick the order. Check every room. Pods hit this district hard — expect company in the dark.');
    });
    c.objective('Find the trapped civilians', '0 / 3 — search the buildings in any order');
    c.hint('Beacons mark each building. Clear the inside, then the survivors head for the plaza.');
    let found = 0, saved = 0, lost = 0, groupsOut = 0; const civs = [];
    const mks = B.map((b, i) => UI.marker(() => b.inside.clone().setY(b.inside.y + 2), names[i], '#60ff90'));
    // occupants
    L.group(['ffSoldier', 'ffSoldier'], B[0].guards); L.group(['saibaman', 'ffSoldier', 'saibaman'], B[1].guards);
    let templeSprung = false;
    L.trigger(B[2].court, 6, () => { templeSprung = true; c.radio('voss', 'Pods! In the courtyard — clear it!'); for (let i = 0; i < 5; i++) Tasks.run((function* () { yield i * 0.3; Level.podDrop(V3(-20 + rand(-7, 7), 0, 22 + rand(-3, 5)), i === 4 ? 'ffHeavy' : pick(['saibaman', 'ffSoldier'])); })()); }, { flat: true });
    const done = [false, false, false];
    const patrol = () => { const p = pick([[0, 14], [-30, 40], [30, 40], [0, 70]]); L.group(['ffSoldier', 'saibaman', 'ffSoldier'], pts([p[0] - 2, p[1]], [p[0] + 2, p[1]], [p[0], p[1] + 2])); };
    for (let i = 0; i < 3; i++) Level.trigger(B[i].inside, i === 0 ? 4 : 3.5, () => {
      done[i] = true; found++; mks[i].remove(); UI.objectiveSub(`${found} / 3`); SFX.play('objective');
      c.radio('civ', ['Thank Kami — soldiers! We\'ve been hiding up here for hours...', 'Please — the doctor is hurt. We couldn\'t get past those things!', 'The monks said the shrine would protect us... it did, until the pods.'][i]);
      Tasks.run((function* () {
        yield 2.5;
        for (let k = 0; k < 4; k++) { const cv = spawn('civilian', B[i].inside.clone().add(V3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5)))); civs.push(cv); cv.onDeath = () => lost++; Tasks.run((function* () { yield k * 0.8; L.walk(cv, B[i].path, a => { saved++; a.remove(); }); })()); }
        groupsOut++; c.radio('sato', 'I see them — keep the street clear, they\'re coming to me!');
        yield 8; patrol();
      })());
    }, { flat: false });
    yield () => found >= 3;
    yield () => groupsOut >= 3 && civs.every(cv => cv.dead || cv.removed);
    // ---------------- the fourth beacon: metro station past the fence ----------------
    yield* c.cine(function* (c) {
      yield* c.radioWait('sato', 'Akagi — a fourth beacon just lit up. Weak. North of the quarantine fence... the old Metro station.');
      yield* c.radioWait('civ', '(static) ...school trip... six children with me... they\'re scratching at the shutters... please...');
      yield* c.radioWait('voss', 'Kids. Right. The bus wreck is blocking the north road — I\'ll blow it. Akagi, take point.');
    });
    c.objective('Breach the quarantine fence', 'Get to the bus wreck — Voss will blow it');
    yield* c.reach(V3(0, 0, 12), 6, 'FENCE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(6, 3, 18), V3(4, 3, 16), V3(0, 2, 4), V3(0, 2, 4), 1.5);
      yield* c.say('voss', 'Charge set. Back up — fire in the hole!');
      MT.openBus(); yield 1.2;
    });
    const metroMk = UI.marker(() => MT.inside.clone().setY(2), 'METRO', '#60ff90');
    c.objective('Find the school group', 'Old Quarter Metro — the north-west block'); c.music('tense', 0.6);
    L.group(['ffSoldier', 'saibaman', 'ffSoldier', 'ffHeavy'], pts([-3, -20], [3, -24], [-2, -30], [2, -36])).forEach(a => a.alertNow && a.alertNow());
    L.group(['saibaman', 'ffSoldier', 'saibaman'], MT.guards);
    let metroIn = false; Level.trigger(MT.inside, 4, () => metroIn = true, { flat: false });
    yield () => metroIn; metroMk.remove(); SFX.play('objective');
    c.radio('civ', 'You came! Stay together, everyone — hold hands, just like we practised!');
    yield* c.waitClear(20, 2);
    const kids = []; let kidsLost = 0;
    for (let k = 0; k < 6; k++) { const cv = spawn('civilian', MT.inside.clone().add(V3(rand(-2, 2), 0, rand(-1.5, 1.5)))); kids.push(cv); cv.onDeath = () => { kidsLost++; lost++; }; Tasks.run((function* () { yield 1 + k * 0.7; L.walk(cv, MT.path, a => { saved++; a.remove(); }); })()); }
    c.objective('Escort the school group to the plaza', 'Stay ahead of them — keep the road clear');
    c.hint('The children follow the road south. Clear anything in their way.');
    Tasks.run((function* () { yield 9; L.group(['ffSoldier', 'saibaman', 'saibaman'], pts([-30, -40], [-32, -36], [-28, -44])).forEach(a => a.alertNow && a.alertNow()); yield 12; c.pods(V3(0, 0, -14), 'saibaman', 4); c.radio('voss', 'Pods on the road ahead of the kids!'); yield 14; L.group(['ffSoldier', 'ffElite'], pts([8, 20], [10, 24])).forEach(a => a.alertNow && a.alertNow()); })());
    yield () => kids.every(cv => cv.dead || cv.removed);
    c.radio('sato', kidsLost ? `Got them — ${6 - kidsLost} of them. Kami...` : 'All of them! Every single kid made it. Nice work, Akagi.');
    // ---------------- the turn: RR Security at the plaza ----------------
    c.objective('Report to the evac plaza'); yield* c.reach(V3(14, 0, 60), 9, 'EVAC');
    const rr = L.group('rrTrooper', pts([24, 54], [26, 58], [24, 64], [27, 61]), { team: 'ally', passive: true });
    yield* c.cine(function* (c) {
      const brandt = rr[0]; brandt.name = 'Capt. Brandt'; brandt.facing = -Math.PI / 2;
      yield* c.cam(V3(12, 3, 52), V3(15, 2.5, 55), V3(24, 1.6, 56), V3(24, 1.6, 56), 3);
      yield* c.say('brandt', 'Well. Fireteam Crane again. Who authorized civilian evacuation through this sector, Sergeant?');
      yield* c.say('voss', 'Nobody had to. These people need a shuttle, Captain.');
      yield* c.say('brandt', 'Shuttles are reserved for essential personnel. Civilians get registered, then conscripted or relocated. General\'s orders.');
      yield* c.say('kenji', 'Relocated WHERE? There\'s nowhere left — the city\'s burning!');
      yield* c.say('brandt', 'Careful, Private. The Red Ribbon decides what Earth needs now. ...Fine. One shuttle. If you can keep the pad clear until it lands.');
      yield* c.say('voss', '(quietly) Don\'t say another word, Akagi. Just hold this plaza.');
    });
    rr.forEach(a => { a.passive = false; a.goal = V3(0, 0, 100); a.onArrive = x => x.remove(); });
    // ---------------- hold the plaza ----------------
    c.music('war', 0.9); c.objective('Hold the evac plaza until the shuttle lands'); c.radio('voss', 'Contacts — north road AND west street!');
    const assault = Tasks.run((function* () {
      const W = [[V3(0, 0, 14), ['ffSoldier', 'saibaman', 'ffSoldier']], [V3(-30, 0, 40), ['ffSoldier', 'ffHeavy']], [V3(0, 0, 18), ['saibaman', 'saibaman', 'ffElite']], [V3(-28, 0, 80), ['ffSoldier', 'ffSoldier', 'ffHeavy']]];
      for (let i = 0; ; i++) { const [p, t] = W[i % W.length]; L.group(t, [0, 1, 2, 3].map(k => p.clone().add(V3((k % 2) * 3 - 1.5, 0, Math.floor(k / 2) * 3)))).forEach(a => a.alertNow()); yield 11; }
    })());
    yield* c.survive(80, 'SHUTTLE ETA'); assault.kill();
    G.world.dropship(V3(20, 0, 60), 'rr', null); c.radio('sato', 'Shuttle\'s down! Everyone aboard — GO!');
    yield* c.waitClear(25, 2);
    c.music('sad', 0.5);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(8, 3, 66), V3(10, 2.4, 64), V3(20, 4, 60), V3(20, 9, 60), 3);
      yield* c.say('brandt', 'Hold it. That shuttle is requisitioned. Essential personnel and the General\'s materiel only.', { radio: true });
      yield* c.say('sato', 'There\'s room for fifty people in there!');
      yield* c.say('brandt', 'And fifty crates of equipment. The civilians can walk, Private. That is an order.', { radio: true });
      yield* c.say('kenji', 'He\'s loading CRATES. Over people.');
      yield* c.say('voss', 'Not now, Akagi. ...Sato, options.');
      yield* c.say('sato', 'Kame Quay. The river ferry still runs south to the camps. East through the Ume Street night market.');
      yield* c.say('voss', 'Then we walk them there. Everyone who\'s left, stay close to us.');
    });
    // ================= THE NIGHT MARKET AND KAME QUAY =================
    c.music('tense', 0.6);
    const walkers = []; for (let i = 0; i < 8; i++) { const cv = spawn('civilian', V3(16 + rand(-4, 4), 0, 60 + rand(-4, 4)), { follow: c.P }); cv.onDeath = () => lost++; walkers.push(cv); }
    c.objective('Lead the survivors to Kame Quay', 'East through the Ume Street night market');
    yield* c.reach(V3(46, 0, 40), 8, 'NIGHT MARKET');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(46, 3, 44), V3(48, 3, 42), V3(64, 2, 40), V3(66, 2, 40), 2.2);
      yield* c.say('sato', 'Quiet... too quiet for a market.');
      creature(V3(63, 1, 46), 'saibaman', 1.2, 'roar');
      yield* c.say('voss', 'Under the stalls! Civilians, DOWN!');
    });
    L.group(['saibaman', 'saibaman', 'saibaman', 'ffSoldier', 'saibaman', 'ffSoldier'], pts([56, 46], [63, 46], [70, 34], [76, 46], [58, 34], [74, 40])).forEach(a => a.alertNow && a.alertNow());
    c.objective('Clear the night market'); c.music('war', 0.8);
    Tasks.run((function* () { yield 6; c.pods(V3(66, 0, 40), ['saibaman', 'ffSoldier'], 4); c.radio('sato', 'More pods, right in the lanterns!'); })());
    yield 4; yield* c.waitClear(50, 0);
    c.objective('Lead the survivors to Kame Quay'); yield* c.reach(V3(84, 0, 40), 6, 'QUAY GATE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(80, 3, 44), V3(82, 3, 42), V3(88, 3, 40), V3(88, 3, 40), 2);
      yield* c.say('voss', 'Padlocked. RR Security sealed the quay. Of course they did.');
      yield* c.say('sato', 'Checkpoint Nine is just up Ninth Avenue. Their lockbox will have the gate key.');
      yield* c.say('voss', 'Akagi, go. We\'ll keep the civilians here behind the stalls.');
    });
    walkers.forEach(cv => { if (!cv.dead) { cv.follow = null; cv.goal = V3(80 + rand(-3, 3), 0, 44 + rand(-2, 2)); } });
    c.objective('Get the quay key', 'RR Security Checkpoint 9, north up Ninth Avenue');
    L.group(['ffSoldier', 'ffHeavy', 'ffSoldier', 'ffSoldier'], pts([78, 0], [82, -4], [76, -6], [84, 0]));
    let gotKey = false;
    Level.key('blue', V3(80, 1.3, -2), () => { gotKey = true; c.radio('voss', 'Key\'s yours? Good. Something\'s coming up the avenue behind you!'); c.drop(V3(80, 0, -18), ['ffSoldier', 'ffElite', 'ffSoldier'], 5); });
    yield () => gotKey;
    yield 2; yield* c.waitClear(40, 1);
    c.objective('Open the quay gate', 'Use the BLUE key');
    yield () => KQ.gate.open;
    walkers.forEach(cv => { if (!cv.dead) { cv.goal = null; cv.follow = c.P; } });
    c.radio('voss', 'Gate\'s open. Onto the quay, everyone!');
    yield* c.reach(V3(94, 0, 30), 7, 'KAME QUAY');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(92, 3, 40), V3(93, 3, 36), V3(104, 2, 20), V3(104, 3, 18), 2.4);
      yield* c.say('sato', 'The ferry! Engine\'s warm. Someone was ready to run.');
      yield* c.say('voss', 'Cast off the mooring lines and get the people aboard. Akagi, there\'s a crane at the north end. If they come down the quay, drop that container on them.');
    });
    c.objective('Cast off the mooring lines', 'Two bollards on the quay edge');
    c.drop(V3(93, 0, 52), ['ffSoldier', 'saibaman', 'ffSoldier'], 6); c.radio('sato', 'Dropship, north end of the quay!');
    for (const b of KQ.bollards) yield* c.interact(b.clone().setX(96.8), 'CAST OFF LINE', 1.6);
    c.objective('Drop the container on the north quay', 'Crane cab at the north end');
    L.group(['ffHeavy', 'ffSoldier', 'ffSoldier', 'ffElite'], pts([94, 82], [91, 84], [97, 84], [94, 86])).forEach(a => a.alertNow && a.alertNow());
    c.radio('voss', 'Heavy squad coming down the quay from the north road. That crane, now!');
    yield* c.interact(V3(94.6, 0, 63), 'RELEASE CONTAINER', 2);
    KQ.dropBox(); c.radio('sato', 'Direct hit on the road! That\'ll slow them down.');
    walkers.forEach(cv => { if (!cv.dead) { cv.follow = null; cv.goal = V3(99.5, 0, 20); cv.onArrive = a => { saved++; a.remove(); }; } });
    c.objective('Hold the quay while the survivors board'); c.music('war', 1);
    Tasks.run((function* () { yield 4; c.pods(V3(93, 0, 0), ['saibaman', 'ffSoldier'], 5); c.radio('voss', 'Pods south of the ferry!'); yield 12; c.drop(V3(93, 0, 46), ['ffSoldier', 'ffHeavy'], 4); })());
    yield* c.survive(30, 'CASTING OFF');
    yield* c.waitClear(25, 0);
    walkers.forEach(cv => { if (!cv.dead && !cv.removed) { saved++; cv.remove(); } });
    c.music('sad', 0.5);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(95, 3, 34), V3(96, 2.6, 30), V3(104, 2, 16), V3(104, 2, 0), 2);
      let v = 0; for (let t = 0; t < 6; t += G.dt) { v = Math.min(7, v + G.dt * 1.5); KQ.ferry.position.z -= v * G.dt; yield null; }
      yield* c.cam(V3(92, 3, 34), V3(94, 2.4, 32), V3(98, 1.6, 20), V3(98, 1.6, 20), 2.5);
      yield* c.say('kenji', `${saved} made it. Sergeant... what did he mean, "what Earth needs now"? And what's in those crates?`);
      yield* c.say('voss', 'I don\'t know. Officers talk big when they\'re scared. Get some sleep. Tomorrow we guard the relay at Base Crimson.');
    });
    G.missionCtx.saved = saved;
  } };

// ======================================================================= M4
function layoutM4() {
  const W = G.world, brick = L.brick(), red = L.mat(0xa02018), conc = L.metal();
  // compound walls with four gates
  const seg = (x0, z0, x1, z1) => L.box(x0, z0, x1, z1, 7, brick);
  seg(-30, -30.8, -6, -29.2); seg(6, -30.8, 30, -29.2); seg(-30, 29.2, -6, 30.8); seg(6, 29.2, 30, 30.8);
  seg(-30.8, -30, -29.2, -6); seg(-30.8, 6, -29.2, 30); seg(29.2, -30, 30.8, -6); seg(29.2, 6, 30.8, 30);
  for (const [x, z] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) { W.addBox(x, 0, z, 3, 8, 3, conc); W.addBox(x, 8, z, 3.4, 0.6, 3.4, red); }
  const gates = { N: L.door(0, -30, 10, 6, 'x', { scripted: true }), E: L.door(30, 0, 10, 6, 'z', { scripted: true }), W: L.door(-30, 0, 10, 6, 'z', { scripted: true }), S: L.door(0, 30, 10, 6, 'x', { scripted: true, startOpen: true }) };
  for (const [k, p] of [['N', V3(0, 8.8, -31.2)], ['E', V3(31.2, 8.8, 0)], ['W', V3(-31.2, 8.8, 0)]]) { const s = L.sign(k + ' GATE', p, '#ff5040', 0.9); s.rotation.y = k === 'E' ? Math.PI / 2 : k === 'W' ? -Math.PI / 2 : Math.PI; }
  // HQ building behind the south gate, joined by a short walled yard
  L.box(-18.6, 30.8, -17.4, 40, 7, brick); L.box(17.4, 30.8, 18.6, 40, 7, brick);
  L.room(0, 48, 36, 16, 7, [{ side: 'n', at: 0, w: 10, h: 5 }], { wallMat: brick, light: 0xffe0b0, roofMat: red });
  L.box(11.7, 40.3, 12.3, 50, 7, brick); L.box(11.7, 53, 12.3, 55.7, 7, brick); L.breakWall(12, 0, 51.5, 0.6, 3.2, 3);
  L.box(11.7, 50, 12.3, 53, 3.8, brick, { y: 3.2 });
  for (let i = 0; i < 4; i++) W.addBox(-14 + i * 7, 0, 54, 4, 1, 1.6, L.mat(0x506040));
  L.secret(V3(15, 0, 52), 2.5, () => { Pickups.spawn('intel', V3(15, 1, 53), { life: 1e9, data: 'rr_memo_2', vel: V3() }); Pickups.spawn('armor', V3(16, 1, 51), { life: 1e9, vel: V3() }); });
  L.secret(V3(-10, 7.6, 48), 3, () => { L.pickups([['megaArmor', -10, 8.6, 47], ['ki', -8, 8.6, 49], ['cells', -12, 8.6, 49]]); });
  // inside: relay, cover, two watchtowers with stairs
  for (const [x, z, a] of [[-10, -14, 'x'], [10, -14, 'x'], [-16, 0, 'z'], [16, 0, 'z'], [-10, 14, 'x'], [10, 14, 'x']]) L.blockade(x, z, 6, a, 2, 'sandbag');
  for (const [x, z] of [[-22, -22], [22, -22]]) { W.addBox(x, 0, z, 5, 6, 5, conc); W.addBox(x, 6, z, 6, 0.4, 6, red); L.stairs(x, z + 12.6, 0, -1, 6.4, 2.4); }
  L.pickups([['ammo', -3, 1, 10], ['ammo', 3, 1, 10], ['health', 0, 1, 12], ['weapon', 0, 1, 8, 'rocket']]);
  // outside the walls: storm drain to the west (escape route)
  const drain = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 5), new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8 })); drain.position.set(-80, 0.1, -70); W.root.add(drain);
  for (let i = 0; i < 5; i++) W.addBox(-82 + i, 0.15, -70, 0.2, 0.15, 5, conc, { collide: false });
  for (const [x, z, l, a] of [[-60, 20, 14, 'x'], [-50, -40, 12, 'z'], [-70, -30, 10, 'x']]) L.blockade(x, z, l, a, 2, 'sandbag');
  // the base sits alone in open desert: sand to the horizon, dunes rolling up to the walls, lanes left open for the gate assaults and the breakout
  // east: the old radar outpost, a ring of broken blast walls the Frieza Force turned into a mortar nest
  const oc = L.mat(0x9a948a);
  for (const [x, z, sx] of [[62, -24, 1], [72, -24, 1], [83, -24, 1], [62, 4, 1], [80, 4, 1], [86, -18, 0], [86, -6, 0], [86, 2, 0], [58, -20, 0], [58, 0, 0]]) { const h = rand(2.2, 4.5); W.addBox(x, 0, z, sx ? 7 : 1.2, h, sx ? 1.2 : 7, oc, { tile: 3 }); }
  W.addBox(72, 0, -10, 3, 5, 3, conc); W.addBox(72, 5, -10, 5, 0.4, 5, red); // old radar plinth
  const dishM = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, side: THREE.DoubleSide }); const dish = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), dishM); dish.position.set(66, 1.2, 2); dish.rotation.set(1.9, 0, 0.6); W.root.add(dish); W.addCollider(63, 0, -1, 69, 2.6, 5);
  for (const [x, z, a] of [[62, -18, 'z'], [80, 0, 'x'], [82, -18, 'z']]) L.blockade(x, z, 5, a, 2, 'sandbag');
  W.fires.push({ p: V3(78, 1, -2), s: 1.2, t: 0, smokeOnly: true });
  { // dressing: shell craters, ammo crates by the mortars, a burnt-out jeep, wire and tank traps on the approach
    const D = L.dress;
    D.area(56, -26, 88, 6, { scorch: 10, sand: 6, debris: 8 }); for (const [x, z] of [[68, -17], [77, -6], [64, -5], [80, -14]]) D.rubble(x, z);
    D.crates(78.5, -19.5, 3); D.crates(67.5, -1, 2); D.barrels(83.5, -12, 3, 0, null); D.barrels(61, -9, 2, 0, true);
    const jeep = buildCar(0x6a6a40, true); jeep.rotation.y = 0.7; jeep.position.set(52, 0, -18); W.root.add(jeep); W.addCollider(49.8, 0, -20.2, 54.2, 1.6, -15.8); D.fire(52, 1.2, -18, 0.9, true);
    for (const [x, z] of [[50, -6], [50, 2], [53, 8]]) tankTrap(x, z); barbedWire(54, -30, 54, -22);
    D.aftermath(66, -14); D.aftermath(76, 0);
  }
  L.sign('RR RADAR OUTPOST 3 — ABANDONED', V3(56.6, 2.6, -10), '#ffd040', 0.7).rotation.y = -Math.PI / 2;
  sandFloor(W.S * 2.4, [[-30, -30, 30, 30], [-18, 30, 18, 56]]);
  duneField(0, 0, 46, 108, 28, [[72, -10, 24], [44, -4, 10], [0, 0, 38], [0, 50, 24], [0, -46, 9], [46, 0, 9], [-46, 0, 9], [-60, 20, 10], [-50, -40, 10], [-70, -30, 9], [-68, -46, 12], [-80, -70, 10], [-42, -22, 8], [-60, -58, 8]], 404);
  return { gates };
}
function breach(c, gate, at) {
  return Tasks.run((function* () {
    c.drop(at, ['ffSoldier', 'ffSoldier', 'ffHeavy', 'saibaman'], 7);
    yield 7; if (gate.open) return;
    c.radio('voss', 'They\'re planting charges on the gate!'); FX.teleCircle(gate.mesh.position.clone().setY(0), 6, 3, 0xff4020);
    yield 3; FX.explosion(gate.mesh.position.clone(), 8); SFX.play('bigExplosion', gate.mesh.position); G.shake = 0.9; gate.openNow(); UI.toast('GATE BREACHED', '#ff5040', 2);
  })());
}
export const M4 = { id: 'm4', act: 1, title: 'Signal Fire', loc: 'Red Ribbon Base Crimson', brief: 'Hold the Base Crimson comm relay, East City\'s last link to the planetary defence network. The compound has three gates. They will not all hold.',
  world: { theme: 'base', sky: 'dusk', seed: 404, size: 110, war: 0.6, bare: true, terrain: false, fog: 0.0042 }, start: { pos: V3(0, 0, 22), yaw: 0 }, music: 'war',
  *script(c) {
    const lay = layoutM4(), g = lay.gates;
    const voss = spawn('rrLoyal', V3(3, 0, 20), { sprite: 'voss', follow: c.P, hero: true, invuln: true, name: 'Sgt. Voss' });
    c.allies('rrLoyal', 4);
    const relay = c.structure('relay', V3(0, 0, 0), { team: 'ally', hp: 4500, label: 'COMM RELAY', onDestroy: () => c.fail('The comm relay was destroyed.') });
    const relayMk = UI.marker(() => relay.center(), 'RELAY', '#60c0ff');
    yield* c.cine(function* (c) {
      // airlift: an Army dropship comes in low over the dunes, hovers above the courtyard, and Kenji and Voss drop in
      const ship = G.world.dropship(V3(0, 0, 21), 'rr', null);
      c.radio('voss', 'Base Crimson, dead ahead. Two hundred kilometres of sand in every direction, and the only working uplink on this side of the continent.');
      yield* c.cam(V3(-60, 9, 92), V3(-24, 16, 58), V3(150, 70, 140), V3(0, 12, 21), 3.5);
      yield* c.cam(V3(-1, 12.4, 23), V3(0, 1.7, 22), V3(0, 7, -20), V3(0, 1.8, -20), 0.9);
      FX.puff(V3(0, 0.3, 22), 16, [0.78, 0.62, 0.42], 2.4); SFX.play('land'); G.shake = Math.max(G.shake, 0.45); yield 0.6;
      yield* c.cam(V3(0, 30, 60), V3(0, 18, 34), V3(0, 4, 0), V3(0, 4, -10), 4);
      yield* c.say('voss', 'Three gates — north, east, west. Each one is a choke point. They will breach. When they do, you plug the hole.');
      yield* c.say('kenji', 'And the relay?');
      yield* c.say('voss', 'The relay is the only reason this base still matters. Towers in the corners give you a view of all three gates. Use them.');
    });
    // ---------------- PREP: bring the relay online (pods probe the compound) ----------------
    { const W = G.world; W.addBox(-10, 0, 51, 4, 2.4, 2.4, L.metal([90, 110, 80])); const lamp = new THREE.PointLight(0x60ff80, 3, 8); lamp.position.set(-10, 3, 49); W.root.add(lamp); W.addBox(0, 0, 3.4, 2.4, 1.2, 0.8, L.metal([80, 90, 120])); W.addBox(-22, 6.4, -24, 1.6, 1.4, 0.6, L.metal([80, 90, 120])); }
    c.objective('Bring the relay online', 'Generator in the HQ, then the relay console, then align the dish on the NW tower');
    c.radio('voss', 'Place has been running on batteries for a day. Kick the generator first — HQ, back room.');
    yield* c.interact(V3(-10, 0, 48.6), 'START GENERATOR', 2.5);
    c.pods(V3(0, 0, -12), ['saibaman', 'saibaman', 'ffSoldier'], 4); c.radio('voss', 'Pods inside the walls! Scouts — they heard the generator!');
    yield* c.interact(V3(0, 0, 5), 'RELAY CONSOLE', 3);
    c.pods(V3(-14, 0, -18), ['saibaman', 'ffSoldier'], 4);
    yield* c.interact(V3(-22, 6.4, -22.2), 'ALIGN DISH', 3, 2.6);
    yield* c.waitClear(25, 1);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-18, 10, -14), V3(-14, 8, -10), V3(0, 6, 0), V3(0, 7, -2), 2.5);
      yield* c.say('command', 'Base Crimson, we have your carrier. Uplink at twelve percent and climbing. Keep it alive.');
      yield* c.say('voss', 'And here they come. Dust clouds — north, east, west. Places, Akagi!');
    });
    c.objective('Defend the comm relay', 'Plug each breach — watch the gates'); c.music('war', 0.8);
    const sched = Tasks.run((function* () {
      yield 4; breach(c, g.N, V3(0, 0, -50)); yield 24; breach(c, g.E, V3(50, 0, 0)); yield 24; breach(c, g.W, V3(-50, 0, 0));
      while (true) { yield 18; const k = pick([['N', V3(0, 0, -48)], ['E', V3(48, 0, 4)], ['W', V3(-48, 0, -4)]]); c.drop(k[1], ['ffSoldier', 'ffElite', 'ffHeavy', 'saibaman'], 7); }
    })());
    yield* c.survive(80, 'RELAY UPLINK');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(4, 3, 6), V3(2, 2.2, 4), V3(0, 2, 0), V3(0, 2, 0), 2);
      yield* c.say('narrator', '[ENCRYPTED CHANNEL — DECODED BY RELAY]');
      yield* c.say('hollis', '...as agreed, Admiral. Your forces avoid Red Ribbon installations. When the cities fall, the World King will beg us to save them.');
      yield* c.say('zorvath', 'And in return, General, you hand me the coordinates of every fighter Earth has left. A fine bargain — for now.');
      yield* c.say('hollis', 'Once the panic peaks, the Army takes command of the planet. Then we discuss "for now."');
      yield* c.say('kenji', '...No. No, no, no. Sergeant — did you hear that?!');
      yield* c.say('voss', 'I heard static, Private. Hold your position.');
    });
    c.radio('kenji', 'They SOLD us out. The whole invasion — the General let it happen!');
    yield 4; SFX.play('bigExplosion', V3(-10, 2, 50)); G.shake = 0.7; FX.explosion(V3(-6, 8, 48), 5);
    c.radio('voss', 'Mortar hit the HQ — generator\'s down! Uplink is dropping! Akagi, get it running!');
    c.objective('Restart the generator', 'HQ back room — the uplink is dying');
    c.pods(V3(0, 0, 36), ['saibaman', 'ffSoldier', 'saibaman'], 4);
    yield* c.interact(V3(-10, 0, 48.6), 'RESTART GENERATOR', 4);
    c.radio('voss', 'Power\'s back!');
    // ---------------- SORTIE: the mortar nest at the old radar outpost ----------------
    sched.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(24, 9, -4), V3(20, 8, -2), V3(72, 4, -10), V3(72, 4, -10), 2.6);
      for (let i = 0; i < 3; i++) FX.flash(V3(72 + rand(-6, 6), 3, -10 + rand(-6, 6)), 0xff60ff, 10, 0.25, 30);
      yield* c.say('voss', 'That mortar will hit us again in minutes. Flashes, east. They\'re firing from the old radar outpost.');
      yield* c.say('voss', 'Akagi, take two men out the east gate and shut it down. I hold the relay.');
      yield* c.say('kenji', '...Yes, Sergeant.');
    });
    g.E.openNow(); c.music('war', 0.9);
    const sortie = [0, 1].map(i => spawn('rrLoyal', V3(26, 0, -2 + i * 4), { follow: c.P, followOffset: V3(i ? 3 : -3, 0, 3) }));
    c.objective('Destroy the mortar nest', 'The old radar outpost east of the base');
    yield* c.reach(V3(48, 0, -2), 7, 'OUTPOST');
    let mortars = 2; const mortS = [V3(76, 0, -16), V3(70, 0, -3)].map(p => { const s = c.structure('pylon', p, { team: 'ff', hp: 600, label: 'MORTAR', onDestroy: () => { mortars--; UI.objectiveSub(`${mortars} remaining`); SFX.play('bigExplosion', p); } }); s.mk = UI.marker(() => s.dead ? null : s.center(), 'MORTAR', '#ff60ff'); return s; });
    L.group(['ffSoldier', 'ffHeavy', 'ffSoldier', 'ffElite', 'ffSoldier', 'saibaman'], pts([62, -12], [66, -20], [80, -6], [74, -10], [82, -14], [64, 0]));
    const shell = Tasks.run((function* () { while (mortars > 0) { yield rand(4, 6); if (mortars > 0) G.world.artillery(G.player.pos.clone().add(V3(rand(-5, 5), 0, rand(-5, 5))).setY(0), 4, 1.6, 40); } })());
    c.radio('voss', 'They\'re walking shells onto you now. Keep moving!');
    yield () => mortars <= 0; shell.kill();
    yield* c.waitClear(30, 1);
    c.radio('voss', 'Nest is down. Get back inside. Last push is starting!');
    c.drop(V3(50, 0, 14), ['ffSoldier', 'saibaman', 'ffSoldier'], 5);
    c.objective('Get back inside the compound', 'East gate');
    yield* c.reach(V3(24, 0, 0), 6, 'EAST GATE');
    g.E.closeNow(); sortie.forEach(a => { a.follow = null; a.goal = V3(rand(-6, 6), 0, rand(8, 12)); });
    const sched2 = Tasks.run((function* () { yield 2; breach(c, g.N, V3(0, 0, -50)); yield 16; breach(c, g.E, V3(50, 0, 0)); while (true) { yield 16; const k = pick([['N', V3(0, 0, -48)], ['E', V3(48, 0, 4)], ['W', V3(-48, 0, -4)]]); c.drop(k[1], ['ffSoldier', 'ffElite', 'ffHeavy', 'saibaman'], 7); } })());
    c.objective('Defend the comm relay', 'Last push — hold until the upload finishes');
    yield* c.survive(50, 'RELAY UPLINK');
    sched2.kill(); yield* c.waitClear(30, 2);
    // ---------------- LOCKDOWN ----------------
    const alarm = L.alarm([V3(-30, 8.6, -30), V3(30, 8.6, -30), V3(-30, 8.6, 30), V3(30, 8.6, 30)]);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(8, 3, 14), V3(5, 2, 9), V3(0, 1.5, 4), V3(1, 1.5, 4), 2.5);
      alarm.on(true);
      yield* c.say('command', 'Base Crimson, lockdown. Private Kenji Akagi is to be detained for accessing classified communications. Use of force authorized.');
      yield* c.say('voss', 'Akagi... I\'m sorry. I\'ll get the west gate. Run. NOW.');
    });
    G.rrHostile = true; relay.invuln = true; relayMk.remove();
    for (const k of ['N', 'E', 'S']) { if (!g[k].open) g[k].openNow(); }
    yield 0.1; g.N.closeNow(); g.E.closeNow(); g.S.closeNow(); if (!g.W.open) g.W.openNow();
    c.objective('BREAK OUT — through the west gate', 'Your own army is hunting you'); c.music('tense', 1);
    alive(a => a.type === 'rrLoyal' && a !== voss).forEach(a => { a.team = 'rr'; a.follow = null; a.alertNow(); });
    voss.remove();
    L.group(['rrTrooper', 'rrTrooper', 'rrTrooper'], pts([-6, 26], [0, 26], [6, 26])).forEach(a => a.alertNow());
    L.group(['rrTrooper', 'rrRobot', 'rrTrooper', 'rrDrone'], pts([-50, 4], [-56, 0], [-50, -4], [-46, 0]));
    yield* c.reach(V3(-34, 0, 0), 5, 'WEST GATE');
    c.objective('Reach the storm drain', 'Outside the walls, north-west'); c.radio('voss', 'Storm drain past the motor pool. It runs under the lower yards. Don\'t look back, Kenji.');
    L.group(['rrTrooper', 'rrBazooka', 'rrTank', 'rrTrooper', 'rrHeli'], pts([-66, -40], [-74, -44], [-70, -52], [-62, -50], [-68, -46]));
    yield* c.reach(V3(-80, 0, -70), 4, 'STORM DRAIN');
    c.radio('kenji', 'The grate\'s welded shut! Of course it is...');
    c.objective('Cut through the grate', 'The rifle\'s charge cell can burn through it — hold position while it cuts');
    const hunters = Tasks.run((function* () { yield 3; c.drop(V3(-60, 0, -56), ['rrTrooper', 'rrTrooper', 'rrBazooka', 'rrRobot'], 6, 'rr'); c.radio('command', 'Deserter located at the storm drain. All units converge.'); yield 10; L.group(['rrTrooper', 'rrDrone', 'rrTrooper'], pts([-56, -80], [-58, -84], [-60, -78])).forEach(a => a.alertNow && a.alertNow()); yield 10; L.group(['rrTank', 'rrTrooper'], pts([-50, -66], [-52, -70])).forEach(a => a.alertNow && a.alertNow()); })());
    yield* c.interact(V3(-80, 0, -70), 'CUTTING GRATE', 14, 3.2);
    hunters.kill(); FX.sparks(V3(-80, 0.3, -70), 30, [1, 0.8, 0.4], 8); SFX.play('clang', V3(-80, 0, -70));
    c.objective('Drop into the storm drain'); yield 1.2;
    alarm.on(false);
  } };

// ======================================================================= M5
function layoutM5() {
  const W = G.world, wall = L.brick(), conc = L.metal([110, 108, 100]), H = 12;
  const w = (x0, z0, x1, z1) => L.box(x0, z0, x1, z1, H, wall);
  // C1 cell-block yard
  w(50, 87, 71, 88); w(78, 87, 101, 88); L.box(71, 87, 78, 88, 8, wall, { y: 4 }); w(40, 102, 101, 103); w(100, 88, 101, 102);
  // C2 rail yard (north-south)
  w(35, 26, 36, 103); w(50, 13, 51, 88); w(35, 13, 51, 14);
  for (const [x, z] of [[46, 74], [40, 58], [45, 40]]) { W.addBox(x, 0, z, 3, 3.4, 10, L.mat(0x7a3020, { roughness: 0.7 })); }
  // C3 hangar (interior), low gap to slide under, electric floor
  L.room(20, 20, 32, 20, 8, [{ side: 'e', at: 0, w: 8, h: 6 }, { side: 'w', at: 0, w: 8, h: 6 }], { wallMat: wall, light: 0xffe0c0, lightI: 7 });
  L.box(19.7, 10, 20.3, 30, 6.7, conc, { y: 1.3 }); W.addBox(20, 0, 20, 0.2, 0.2, 20, conc, { collide: false });
  L.sign('CLEARANCE 1.3m — SLIDE', V3(20.4, 3.6, 20), '#ffd020', 0.9).rotation.y = Math.PI / 2;
  const zap = L.hazard(12, 20, 10, 20, 30, { type: 'electric', pulse: 2.2 });
  // C4 north corridor with fuel fire
  w(-13, -60, -12, -46); w(-13, -34, -12, 26); w(4, -46, 5, 10); w(-12, 26, 5, 27); w(-12, -47, 5, -46);
  L.hazard(-4, -22, 16, 6, 40, { type: 'fire', pulse: 3 });
  for (const z of [0, -32]) L.blockade(-4, z, 6, 'x', 1.6, 'sandbag');
  // C5 parade ground + west gate + pad corridor
  w(-71, -61, -64, -60); w(-56, -61, -12, -60); w(-71, -20, -12, -19); w(-71, -60, -70, -20);
  for (const [x, z] of [[-30, -40], [-45, -30], [-52, -48]]) W.addBox(x, 0, z, 4, 2.2, 1.4, conc, { hp: 150 });
  w(-71, -101, -70, -87); w(-71, -75, -70, -60); w(-50, -101, -49, -61); w(-71, -102, -49, -101);
  // C6 flak yard west of the pad (behind a blast door): two AA guns guard the landing approach
  const flakDoor = L.door(-70.5, -81, 12, 8, 'z', { scripted: true });
  w(-106, -102, -71, -101); w(-106, -101, -105, -40); w(-106, -41, -71, -40);
  for (const [x, z] of [[-84, -90], [-96, -70], [-82, -56], [-92, -50], [-78, -72]]) W.addBox(x, 0, z, 4, 2.2, 1.4, conc, { hp: 150 });
  for (const [x, z] of [[-90, -86], [-88, -52]]) { W.addBox(x, 0, z, 7, 1.2, 7, L.mat(0x6a6a5a)); L.blockade(x, z - 5, 8, 'x', 2, 'sandbag'); }
  const yardLamp = new THREE.PointLight(0xff6040, 5, 40); yardLamp.position.set(-88, 10, -70); W.root.add(yardLamp);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 32), new THREE.MeshStandardMaterial({ color: 0x404850 })); pad.rotation.x = -Math.PI / 2; pad.position.set(-60, 0.05, -90); W.root.add(pad);
  const shut = [L.door(52, 95, 14, 8, 'z', { scripted: true, startOpen: true }), L.door(36, 20, 8, 6, 'z', { scripted: true, startOpen: true }), L.door(-4, -8, 16, 8, 'x', { scripted: true, startOpen: true })];
  const gate = L.door(-60, -60, 8, 8, 'x', { scripted: true });
  // secrets: a gap above the rail wagons, the hangar rafters, a cracked cell
  L.secret(V3(46, 3.4, 74), 2.5, () => { L.pickups([['armor', 46, 4.4, 73], ['ammo', 46, 4.4, 76], ['weapon', 47.5, 4.4, 74.5, 'minigun']]); });
  W.addBox(30, 6, 26, 8, 0.4, 3, conc); L.secret(V3(30, 6.4, 26), 2.5, () => { L.pickups([['ki', 29, 7.4, 26], ['health', 31, 7.4, 26]]); });
  L.box(70, 80, 71, 87, 4, wall); L.box(78, 80, 79, 87, 4, wall); L.box(70, 79, 79, 80, 4, wall); L.breakWall(74.5, 0, 87.5, 7, 4, 0.6);
  L.secret(V3(74.5, 0, 83), 3, () => { L.pickups([['senzu', 74, 1, 82], ['armor', 76, 1, 82]]); });
  return { shut, gate, zap, flakDoor };
}
export const M5 = { id: 'm5', act: 1, title: 'Burn Notice', loc: 'Base Crimson — Lower Yards', brief: 'Hunted by your own army. A Galactic Patrol signal promises extraction at the north pad, but the Hunter Mk.IX is between you and everything. Do not stop moving.',
  world: { theme: 'base', sky: 'storm', seed: 505, size: 110, war: 0.4, bare: true }, start: { pos: V3(92, 0, 95), yaw: Math.PI / 2 }, music: 'tense', rrHostile: true,
  *script(c) {
    const lay = layoutM5();
    G.rrHostile = true; c.music('tense', 0.6);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(96, 3, 98), V3(94, 2.2, 96), V3(80, 2, 95), V3(76, 2, 95), 2);
      yield* c.say('quarro', '— anyone on this frequency, this is Inspector Quarro, Galactic Patrol. Private Akagi, your relay uplink carried that intercept to every frequency. You want off this base? Get to the north landing pad.');
      yield* c.say('kenji', 'Galactic... Patrol? Sure. Why not. Aliens are the good guys today.');
      SFX.play('alarm'); yield 1;
      yield* c.say('hollis', 'Akagi. You\'re a good soldier. Good soldiers don\'t make me send the Hunter. ...Release the Mk.IX.');
    });
    c.objective('ESCAPE — reach the landing pad', 'The Hunter cannot be destroyed. Keep moving!');
    const b = c.boss('hunter', V3(99, 0, 95), { objectiveText: () => 'UNSTOPPABLE — RUN!' }); b.def.move = 'static';
    // the Hunter follows an authored rail behind the player and smashes through shutters
    const rail = pts([99, 95], [43, 95], [43, 20], [20, 20], [-4, 20], [-4, -40], [-40, -40], [-60, -48], [-60, -90]);
    const shutAt = [[52, 95, 0], [36, 20, 1], [-4, -8, 2]];
    let seg = 0, chaseOn = true, free = false; const pos = rail[0].clone();
    const chase = Tasks.run((function* () {
      yield 2.5;
      while (chaseOn) {
        const dt = G.dt; const tgt = free ? c.P.pos.clone().setY(0) : rail[Math.min(seg + 1, rail.length - 1)]; const d = tgt.clone().sub(pos).setY(0); const dist = d.length();
        const pd = c.P.pos.distanceTo(pos); const sp = free ? (pd > 30 ? 9 : 4.8) : pd > 40 ? 15 : pd > 22 ? 9.5 : 6.5;
        if (free && dist < 3) { b.pos.copy(pos); b.facing = Math.atan2(c.P.pos.x - pos.x, c.P.pos.z - pos.z); if (pd < 4.5) c.P.damage(80 * dt, b.center(), null, b); yield null; continue; }
        // blocked by a closed shutter? stop and pound on it
        const s = shutAt.find(([x, z, i]) => Math.hypot(pos.x - x, pos.z - z) < 4.5 && !lay.shut[i].open && lay.shut[i].locked);
        if (s) { const door = lay.shut[s[2]]; G.shake = Math.max(G.shake, 0.25); FX.sparks(door.mesh.position, 6, [1, 0.6, 0.3], 8); if (!door.poundT) { door.poundT = G.time; SFX.play('clang', door.mesh.position, 1); } if (G.time - door.poundT > (s[2] === 2 ? 9 : 3)) { FX.explosion(door.mesh.position.clone(), 6); SFX.play('bigExplosion', door.mesh.position); door.mesh.visible = false; door.locked = false; door.openNow(); UI.toast('IT\'S THROUGH!', '#ff4030', 1.5); } }
        else if (dist < 0.5) { seg = Math.min(seg + 1, rail.length - 2); }
        else pos.addScaledVector(d.normalize(), Math.min(dist, sp * dt));
        b.pos.copy(pos); b.facing = Math.atan2(c.P.pos.x - pos.x, c.P.pos.z - pos.z);
        if (c.P.pos.distanceTo(pos) < 4.5) c.P.damage(80 * dt, b.center(), null, b);
        yield null;
      }
    })());
    c.music('boss', 1);
    // checkpoints along the gauntlet; each shutter slams once you're past it
    L.group('rrTrooper', pts([70, 92], [64, 98], [58, 94]));
    yield* c.reach(V3(43, 0, 82), 6, 'RAIL YARD'); lay.shut[0].closeNow(); c.radio('quarro', 'Shutter\'s down behind you — that buys seconds, not minutes. North through the rail yard!');
    L.group(['rrTrooper', 'rrBazooka', 'rrRobot'], pts([40, 50], [46, 46], [43, 30]));
    yield* c.reach(V3(43, 0, 26), 6, 'HANGAR');
    c.radio('quarro', 'Hangar! There\'s a security bulkhead halfway — SLIDE under it. The floor plates are arcing; time your run.');
    c.hint('Sprint, then CTRL to slide under low gaps');
    yield* c.reach(V3(26, 0, 20), 5, 'HANGAR'); lay.shut[1].closeNow();
    L.group(['rrTrooper', 'rrTrooper'], pts([10, 14], [8, 26]));
    yield* c.reach(V3(-4, 0, 16), 6, 'NORTH CORRIDOR');
    c.radio('quarro', 'Fuel fire in the north corridor — wait for it to gutter, then go!');
    L.group(['rrTrooper', 'rrDrone', 'rrTrooper', 'rrHeli'], pts([-8, -30], [0, -30], [-4, -38], [4, -36]));
    yield* c.reach(V3(-4, 0, -14), 4, 'CORRIDOR'); lay.shut[2].closeNow();
    L.pickups([['health', -10, 1, -30], ['armor', -14, 1, -32]]);
    yield* c.reach(V3(-16, 0, -40), 6, 'PARADE GROUND');
    // gate lock: the corridor shutter holds the Hunter a few seconds longer, and here it only lobs its lighter attacks
    b.def = Object.assign({}, b.def, { phases: [Object.assign({}, b.def.phases[0], { pause: 2.6, attacks: b.def.phases[0].attacks.filter(a => a.p === 'homing' || a.p === 'aoe') })] });
    c.objective('Shoot out the west gate lock', 'The shutter is holding it — for now. Shoot the lock!');
    let lockDead = false; const lock = c.structure('device', V3(-60, 0, -57), { team: 'rr', hp: 260, label: 'GATE LOCK', onDestroy: () => { lockDead = true; lay.gate.openNow(); } });
    UI.marker(() => lock.dead ? null : lock.center(), 'SHOOT LOCK', '#ff4040');
    L.group(['rrTrooper', 'rrRobot', 'rrTrooper'], pts([-44, -52], [-52, -30], [-30, -28]));
    yield () => lockDead;
    c.objective('ESCAPE — reach the landing pad');
    yield* c.reach(V3(-60, 0, -88), 6, 'LANDING PAD');
    // ---------------- C6: the flak yard ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-56, 3, -80), V3(-58, 3.5, -84), V3(-60, 30, -130), V3(-80, 18, -80), 2.5);
      for (let i = 0; i < 6; i++) FX.explosion(V3(rand(-90, -40), rand(30, 50), rand(-130, -100)), 3);
      SFX.play('distantBoom'); G.shake = 0.4;
      yield* c.say('quarro', 'Flak! Two AA guns in the yard west of the pad have me bracketed — I can\'t set down!');
      yield* c.say('kenji', 'Then I\'ll shut them up. Open that blast door!');
      yield* c.say('quarro', 'Stand back — I\'m putting a round through it.');
      FX.explosion(V3(-70.5, 3, -81), 7); SFX.play('bigExplosion', V3(-70.5, 3, -81)); lay.flakDoor.openNow(); G.shake = 0.9;
      yield 0.8;
    });
    seg = rail.length - 2; free = true; // the Hunter stops following its rail and stalks the player through the yard
    const flakGun = (x, z) => { const s = c.structure('device', V3(x, 1.2, z), { team: 'rr', hp: 650, label: 'FLAK GUN' }); s.vol = [[1, 2.2], [3, 2]]; s.warned = true; const bm = L.metal([90, 95, 80]); for (const dx of [-0.5, 0.5]) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.5, 8), bm); br.rotation.x = -0.9; br.position.set(dx, 3.4, -1.4); s.group.add(br); } s.mk = UI.marker(() => s.dead ? null : s.center(), 'FLAK GUN 100%', '#ff4040'); return s; };
    const flaks = [flakGun(-90, -86), flakGun(-88, -52)];
    const flakFire = Tasks.run((function* () { while (true) { yield 1.1; for (const f of flaks) if (!f.dead) { FX.explosion(V3(f.pos.x + rand(-20, 20), rand(28, 46), f.pos.z + rand(-40, -10)), 2.5, { silent: true }); SFX.play('distantBoom', f.pos, 0.3); } } })());
    c.objective('Destroy the flak guns', '0 / 2 — the Hunter is still on you!');
    L.group(['rrTrooper', 'rrBazooka', 'rrTrooper', 'rrRobot'], pts([-84, -78], [-96, -86], [-92, -62], [-80, -64]));
    L.group(['rrTrooper', 'rrHeli', 'rrDrone'], pts([-90, -46], [-84, -48], [-96, -54]));
    Tasks.run((function* () { yield 18; c.drop(V3(-88, 0, -70), ['rrTrooper', 'rrTrooper', 'rrBazooka'], 5, 'rr'); })());
    yield () => { const n = flaks.filter(f => f.dead).length; UI.objectiveSub(`${n} / 2 — the Hunter is still on you!`); return n >= 2; };
    flakFire.kill(); c.radio('quarro', 'Skies are clear! Back to the pad — I\'m coming in hot!');
    c.objective('ESCAPE — get back to the landing pad');
    yield* c.reach(V3(-60, 0, -88), 6, 'LANDING PAD');
    chaseOn = false; chase.kill(); b.remove(); UI.setBoss(null);
    yield* c.cine(function* (c) {
      const ship = G.world.dropship(V3(-60, 0, -92), 'gp', null);
      yield* c.cam(V3(-52, 6, -70), V3(-56, 4, -80), V3(-60, 10, -92), V3(-60, 8, -92), 3);
      yield* c.say('quarro', 'Get in, get in! Welcome to the resistance, Private. It\'s small, it\'s angry, and it\'s all Earth has got.');
      yield* c.say('kenji', 'I joined the Red Ribbon to protect people. ...I guess I still am. Just not for them.');
    });
  } };
