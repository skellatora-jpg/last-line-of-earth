// MISSION 1 — "First Contact": prologue + hand-authored East City route.
import { pxConcrete } from './pixeltex.js';
// Route (Build/Doom style): firebase -> Hoi-Poi Avenue -> blocked by a collapsed tower -> through the Kame Mart
// (ambush closet + secret storeroom) -> bus terminal arena (red key on the monorail platform, key ambush)
// -> RR security gate -> loops west into Central Plaza (boss arena under East City Tower).
// Secrets: storeroom (Dragon Ball), firebase watchtower roof (jet/grapple), terminal ticket booth (intel).
import { THREE, G, V3, rand, pick, Tasks } from './core.js';
import { FX } from './fx.js';
import { SFX, creature } from './audio.js';
import { UI } from './ui.js';
import { spawn, alive, hostilesAlive } from './actors.js';
import { Pickups } from './combat.js';
import { Level } from './level.js';
import { buildCar } from './vehicles.js';

const P = () => G.player;
const npc = (sprite, pos, facing = Math.PI, type = 'rrLoyal', name) => { const a = spawn(type, pos, { sprite, passive: true, invuln: true, team: 'ally', name }); a.facing = facing; return a; };
const ACTOR_SAY_HOLD = 1;

function layout() {
  const W = G.world, L = Level;
  const conc = new THREE.MeshStandardMaterial({ color: 0x8a8880, roughness: 0.9 }), olive = new THREE.MeshStandardMaterial({ color: 0x4a5a32, roughness: 0.7 }), red = new THREE.MeshStandardMaterial({ color: 0xb01a14, roughness: 0.6 });
  // --- RR firebase at the south end ---
  L.blockade(-8, 86, 10, 'x', 2, 'sandbag'); L.blockade(8, 86, 10, 'x', 2, 'sandbag');
  W.addBox(-8, 0, 96, 5, 9, 5, olive, { tile: 4 }); W.addBox(-8, 9, 96, 6.5, 0.5, 6.5, conc); // watchtower (secret on top)
  const tank = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 6), olive); hull.position.y = 1.1; tank.add(hull); const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 1, 12), olive); tur.position.y = 2.3; tank.add(tur); const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.5), olive); gun.rotation.x = Math.PI / 2; gun.position.set(0, 2.3, -2.6); tank.add(gun); for (const s of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 6.2), new THREE.MeshStandardMaterial({ color: 0x2a2a22 })); tr.position.set(s * 1.9, 0.5, 0); tank.add(tr); } const star = new THREE.Mesh(new THREE.CircleGeometry(0.5, 5), red); star.position.set(1.81, 1.2, 0); star.rotation.y = Math.PI / 2; tank.add(star);
  tank.position.set(7, 0, 98); tank.traverse(o => { if (o.isMesh) o.castShadow = true; }); W.root.add(tank); W.addCollider(5, 0, 95, 9, 2.8, 101);
  // route shaping: the firebase street only opens north
  L.blockade(-21, 90, 40, 'z', 5, 'twall'); L.blockade(21, 90, 40, 'z', 5, 'twall'); // run to the map edge so the firebase can't be left sideways
  // --- Capsule Corp office tower on the 40th Street corner: standing at the start, a pod takes out its base during the
  //     first fight and it topples across Hoi-Poi Avenue, burying the intersection (collapseTower below) ---
  const towerG = new THREE.Group(); towerG.position.set(-13, 0, 47); towerG.rotation.order = 'YXZ'; towerG.rotation.y = 0.26;
  { const cream = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.8 }), glass = new THREE.MeshStandardMaterial({ color: 0x4a7ab0, metalness: 0.5, roughness: 0.2, emissive: 0x0a1424 }), trim = new THREE.MeshStandardMaterial({ color: 0xc04030, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 30, 16), cream); body.position.y = 15; towerG.add(body);
    for (let k = 0; k < 7; k++) { const band = new THREE.Mesh(new THREE.CylinderGeometry(4.08 + (k < 1 ? 0.3 : 0), 4.08 + (k < 1 ? 0.3 : 0), 1.3, 16, 1, true), glass); band.position.y = 3 + k * 3.9; towerG.add(band); }
    const crown = new THREE.Mesh(new THREE.SphereGeometry(4.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass); crown.position.y = 30; towerG.add(crown);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 6, 20), trim); ring.rotation.x = Math.PI / 2; ring.position.y = 30; towerG.add(ring);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6), trim); mast.position.y = 36; towerG.add(mast);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 })); lamp.position.y = 39; towerG.add(lamp); }
  towerG.traverse(o => { if (o.isMesh) o.castShadow = true; }); W.root.add(towerG);
  const towerCol = W.addCollider(-17, 0, 43, -9, 30, 51); L.sign('CAPSULE CORP. EAST', V3(-8.8, 5, 47), '#ffffff', 0.8).rotation.y = Math.PI / 2;
  const collapseTower = () => Tasks.run((function* () {
    W.addCollider(-9, 0, 47, 9, 7, 49); W.addCollider(-20.5, 0, 48.1, -12.5, 7, 52.9); // seal the avenue and the corner by the tower at once so nobody sprints under it
    FX.explosion(V3(-10, 2, 47), 6); SFX.play('bigExplosion', V3(-10, 2, 47)); G.shake = 0.9;
    for (let i = 0; i < 3; i++) { FX.puff(V3(-13 + rand(-3, 3), rand(1, 4), 47 + rand(-3, 3)), 14, [0.6, 0.55, 0.5], 3); yield 0.25; }
    SFX.play('debris', V3(-13, 10, 47)); let t = 0; const D = 2.4, END = -(Math.PI / 2 - 0.12);
    while (t < D) { t = Math.min(D, t + G.dt); const k = t / D; towerG.rotation.z = END * k * k; if (Math.random() < 0.5) FX.debris.spawn(V3(-13 + rand(-2, 6), rand(4, 20) * (1 - k), 47 + rand(-3, 3)), V3(rand(-3, 6), rand(0, 4), rand(-3, 3)), rand(0.3, 0.9), 0xe8dcc8); yield null; }
    const i = W.colliders.indexOf(towerCol); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true;
    G.shake = 1.6; SFX.play('bigExplosion', V3(0, 2, 42)); FX.explosion(V3(8, 2, 40), 8);
    for (let n = 0; n < 10; n++) FX.puff(V3(rand(-14, 16), rand(0.5, 3), 40 + rand(-8, 8)), 16, [0.62, 0.58, 0.52], 4);
    const TC = [0xd6cab4, 0x6e665a, 0x4a7ab0]; // the tower's own cream concrete and blue glass
    L.blockade(0, 48, 18, 'x', 7, 'rubble', true, TC); L.blockade(0, 32, 18, 'x', 7, 'rubble', true, TC); L.blockade(-11, 40, 18, 'z', 7, 'rubble', true, TC);
    // close the buried junction on every side: the east face, and the corner where the tower stood (its footprint used to
    // be the wall there; once it fell you could stroll round the west end of the rubble). The fallen crown is solid too.
    L.blockade(11, 40, 18, 'z', 7, 'rubble', true, TC); L.blockade(-16.5, 50.5, 8, 'x', 7, 'rubble', true, TC); W.addCollider(11.5, 0, 35, 20.5, 8, 43.8); W.gridDirty = true;
    // anyone caught on the wrong side of the collapse is thrown clear, back onto the avenue
    { const P = G.player, q = P && P.pos; if (q && q.z > 29 && q.z < 53.5 && q.x > -40 && q.x < 21 && !(q.x > 13.6 && (q.z > 44.2 || q.z < 34.6))) { q.set(-3, 0, 57); P.vel && P.vel.set(0, 0, 0); } }
    W.fires.push({ p: V3(-6, 6, 44), s: 2.5, t: 0 }, { p: V3(6, 4, 46), s: 1.5, t: 0 });
  })());
  // --- Kame Mart (enterable interior) fills the block east of the avenue ---
  L.room(20, 60, 23, 23, 6, [{ side: 'w', at: 0, w: 4 }, { side: 'n', at: -1, w: 4 }], { color: 0xf0e4c8, light: 0xfff4e0 });
  const shelfM = new THREE.MeshStandardMaterial({ color: 0xd04030, roughness: 0.6 }), goods = [0xf0c030, 0x40a0e0, 0x50c060, 0xf07090].map(c => new THREE.MeshStandardMaterial({ color: c }));
  for (let r = 0; r < 3; r++) { const z = 54 + r * 4; W.addBox(22, 0, z, 10, 1.8, 1, shelfM, { tile: 2 }); for (let k = 0; k < 8; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), pick(goods)); b.position.set(18 + k * 1.1, 1.95, z); W.root.add(b); } }
  W.addBox(12.5, 0, 52, 1.2, 1.1, 4, conc, { tile: 2 }); // checkout counter
  // storeroom divider wall at z=66: [secret breakable panel] + [ambush closet]
  W.addBox(10.4, 0, 66, 3.2, 6, 0.6, new THREE.MeshStandardMaterial({ color: 0xf0e4c8 }), { tile: 4 });
  W.addBox(19.5, 0, 66, 7, 6, 0.6, new THREE.MeshStandardMaterial({ color: 0xf0e4c8 }), { tile: 4 });
  W.addBox(28.75, 0, 66, 5.5, 6, 0.6, new THREE.MeshStandardMaterial({ color: 0xf0e4c8 }), { tile: 4 });
  W.addBox(14, 3.5, 66, 4, 2.5, 0.6, new THREE.MeshStandardMaterial({ color: 0xf0e4c8 }), { tile: 4 }); W.addBox(24.5, 3, 66, 3, 3, 0.6, new THREE.MeshStandardMaterial({ color: 0xf0e4c8 }), { tile: 4 });
  L.breakWall(24.5, 0, 66, 3, 3, 0.6);
  const closet = L.closet(14, 66, 'x', ['saibaman'], 4, { dir: 1, w: 4, h: 3.5, color: 0xf0e4c8 });
  L.secret(V3(24, 0, 69), 2.5, () => { Pickups.spawn('senzu', V3(26, 1, 69.5), { life: 1e9, vel: V3() }); });
  // --- bus terminal arena (east), monorail platform with the RED key ---
  L.blockade(54, 40, 18, 'z', 6, 'wreck'); L.blockade(40, 56, 18, 'x', 6, 'wreck'); // the terminal's own buses, wrecked across both exits
  W.addBox(54, 0, 32, 9, 7, 9, conc, { tile: 4 }); W.addBox(54, 7, 32, 10, 0.4, 10, red);
  for (const [x, z] of [[50, 28], [58, 28], [50, 36], [58, 36]]) W.addBox(x, 7.4, z, 0.3, 1.2, 0.3, conc, { collide: false });
  L.stairs(38.6, 33, 1, 0, 7, 3);
  for (let i = 0; i < 3; i++) { const sh = new THREE.Group(); const roof = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 3), new THREE.MeshStandardMaterial({ color: 0x3a8ad8 })); roof.position.y = 3; sh.add(roof); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3), conc); post.position.set(-2.8, 1.5, 0); sh.add(post); const p2 = post.clone(); p2.position.x = 2.8; sh.add(p2); sh.position.set(28 + i * 8, 0, 50); W.root.add(sh); }
  // ticket booth with a cracked back wall -> secret intel
  W.addBox(28, 0, 30, 4, 3.2, 0.5, conc, { tile: 2 }); W.addBox(26.25, 0, 32, 0.5, 3.2, 4, conc, { tile: 2 }); W.addBox(29.75, 0, 32, 0.5, 3.2, 4, conc, { tile: 2 }); W.addBox(28, 3.2, 32, 4, 0.4, 4.5, red);
  L.breakWall(28, 0, 34, 3, 3.2, 0.5);
  L.secret(V3(28, 0, 32), 1.6, () => { Pickups.spawn('intel', V3(28, 1, 31.5), { life: 1e9, data: 'ff_orders', vel: V3() }); Pickups.spawn('armor', V3(27, 1, 32.5), { life: 1e9, vel: V3() }); });
  // --- RR security gate on 40th Ave (needs the RED key) ---
  const gate = L.door(40, 14, 19, 6, 'x', { key: 'red' });
  L.blockade(52, 0, 18, 'z', 7, 'twall');
  // --- the plaza road is a wall of burning fuel trucks: the squad loops north up 40th Avenue ---
  L.blockade(27, 0, 10, 'z', 4, 'sandbag'); for (const z of [-3, 3]) { const tr = buildCar(z < 0 ? 0xb01a14 : 0xd8d0c0, true); tr.scale.set(1.3, 1.5, 1.6); tr.position.set(30, 0, z); tr.rotation.y = Math.PI / 2 + z * 0.08; W.root.add(tr); W.addCollider(26.5, 0, z - 2, 33.5, 2.6, z + 2); W.fires.push({ p: V3(30, 2.6, z), s: 2.2, t: 0 }); }
  L.blockade(52, -40, 18, 'z', 7, 'twall'); L.blockade(40, -52, 18, 'x', 7, 'wreck'); L.blockade(-12, -40, 18, 'z', 7); L.blockade(0, -52, 18, 'x', 7, 'twall');
  // stranded city bus on 40th (civilians pinned inside)
  const busM = new THREE.MeshStandardMaterial({ color: 0xe8b020, roughness: 0.6 }), glass = new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: 0.2, metalness: 0.4 });
  W.addBox(36.6, 0.4, -38, 2.8, 3, 10, busM, { tile: 2 }); W.addBox(36.6, 2, -38, 2.95, 0.9, 9, glass, { collide: false });
  W.fires.push({ p: V3(36.6, 3.6, -42), s: 1.2, t: 0 });
  // --- Central Plaza: fountain, hero statue, East City Tower landmark ---
  const westGate = L.gate(-30, 0, 21, 'z', 7); // blown open after the carrier: the road west to the rail yard
  const whiteT = pxConcrete('#ecebe4').clone(); whiteT.repeat.set(0.25, 0.25); whiteT.needsUpdate = true;
  const white = new THREE.MeshStandardMaterial({ map: whiteT, roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.6, 8, 40), white); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.6, 6); W.root.add(ring);
  const water = new THREE.Mesh(new THREE.CircleGeometry(5.6, 40), new THREE.MeshStandardMaterial({ color: 0x3a8ad0, roughness: 0.05, metalness: 0.5 })); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.5, 6); W.root.add(water);
  W.addBox(0, 0, 6, 2.4, 3.5, 2.4, white, { tile: 2 });
  const statue = new THREE.Group(); const sm = new THREE.MeshStandardMaterial({ color: 0xb8a070, roughness: 0.4, metalness: 0.6 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, 1.4, 4, 10), sm); torso.position.y = 2.6; statue.add(torso); const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), sm); head.position.y = 3.9; statue.add(head);
  for (let i = 0; i < 7; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 5), sm); sp.position.set(Math.cos(i) * 0.35, 4.3, Math.sin(i) * 0.35); sp.rotation.set(Math.sin(i) * 0.7, 0, Math.cos(i) * 0.7); statue.add(sp); }
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.4, 4, 8), sm); armL.position.set(-0.9, 3.4, 0); armL.rotation.z = -2.3; statue.add(armL); const armR = armL.clone(); armR.position.x = 0.9; armR.rotation.z = 0.6; statue.add(armR);
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.6, 4, 8), sm); legs.position.y = 1.0; statue.add(legs);
  statue.position.set(0, 3.5, 6); statue.scale.setScalar(1.4); statue.traverse(o => { if (o.isMesh) o.castShadow = true; }); W.root.add(statue);
  const tower = new THREE.Group(); const tm = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.4 }), tg = new THREE.MeshStandardMaterial({ color: 0x5a9ad8, metalness: 0.5, roughness: 0.15, emissive: 0x0a1a30 });
  const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(4, 52, 6, 24), tm); shaft.position.y = 30; tower.add(shaft);
  for (let k = 0; k < 6; k++) { const band = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 1.6, 24, 1, true), tg); band.position.y = 8 + k * 8.5; tower.add(band); }
  const pod = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), tg); pod.scale.y = 0.55; pod.position.y = 50; tower.add(pod);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 14), tm); ant.position.y = 64; tower.add(ant); const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2010 })); beacon.position.y = 71.5; tower.add(beacon);
  tower.position.set(-14, 0, -14); tower.traverse(o => { if (o.isMesh) o.castShadow = true; }); W.root.add(tower); W.addCollider(-17.5, 0, -17.5, -10.5, 60, -10.5);
  // --- other secret: firebase watchtower roof (jet / grapple up) ---
  L.secret(V3(-8, 9.5, 96), 3, () => { Pickups.spawn('armor', V3(-8, 10.5, 95), { life: 1e9, vel: V3() }); Pickups.spawn('ammo', V3(-7, 10.5, 97), { life: 1e9, vel: V3() }); Pickups.spawn('ki', V3(-9, 10.5, 97), { life: 1e9, vel: V3() }); });
  return { gate, closet, collapseTower, westGate, west: layoutWest() };
}

// --- West side (after the plaza): Lotus Crossing -> Tsuru Street -> West Metro rail yard, where the last evac train loads.
// Uses the city's own western streets; new barricades keep it one route.
function layoutWest() {
  const W = G.world, L = Level;
  L.blockade(-40, 12, 19, 'x', 6, 'wreck'); L.blockade(-52, 0, 19, 'z', 6); L.blockade(-40, -52, 19, 'x', 6, 'twall'); L.blockade(-80, -28, 19, 'x', 6, 'wreck');
  // Lotus Crossing: the bus shelter where civilians are pinned, a burnt-out tram across the junction for cover
  const shM = new THREE.MeshStandardMaterial({ color: 0x3a8ad8, roughness: 0.5 }), conc = L.mat(0x9a968e);
  W.addBox(-34.5, 3, -20, 2.4, 0.25, 7, shM, { collide: false }); for (const z of [-23, -17]) W.addBox(-35.4, 0, z, 0.2, 3, 0.2, conc, { collide: false }); W.addBox(-35.5, 0, -20, 0.3, 2.2, 6.6, L.mat(0x6a8aa0, { plain: true, transparent: true, opacity: 0.55 }));
  const tramM = L.mat(0x2a2624, { plain: true }); W.addBox(-41, 0, -6, 11, 3.2, 3, tramM); W.fires.push({ p: V3(-38, 3.4, -6), s: 1.4, t: 0, smokeOnly: true }); W.addBox(-41, 1.8, -7.6, 10, 0.9, 0.1, L.mat(0x101418, { plain: true }), { collide: false });
  L.sign('LOTUS CROSSING', V3(-31.8, 4.5, -2), '#ffd070', 0.9).rotation.y = -Math.PI / 2;
  // Tsuru Street: the Frieza Force strongpoint, a fuel tanker parked behind it
  L.blockade(-63, -36, 7, 'z', 2, 'sandbag'); L.blockade(-63, -46, 5, 'z', 2, 'sandbag'); L.blockade(-58, -41, 4, 'x', 2, 'sandbag');
  const tankM = new THREE.MeshStandardMaterial({ color: 0xc8c0b0, metalness: 0.5, roughness: 0.4 });
  W.addBox(-68, 0, -34, 7, 3, 2.6, tankM, { hp: 60, explosive: true, debrisColor: 0xc8c0b0 }); const tanker = W.destructibles[W.destructibles.length - 1];
  L.sign('FLAMMABLE', V3(-68, 2.2, -32.65), '#ff6020', 0.7);
  // dead-end alley at the west end of Tsuru Street: a looted kiosk (secret)
  W.addBox(-104, 0, -44, 4, 3, 4, L.mat(0xc04030)); L.breakWall(-104, 0, -41.8, 3, 2.6, 0.5);
  L.secret(V3(-104, 0, -40.5), 1.8, () => L.pickups([['bigArmor', -104, 1, -40], ['ammo', -102.5, 1, -40]]));
  // ---------------- WEST METRO RAIL YARD (x -110..-48.5, z -110..-48.5) ----------------
  const gravel = new THREE.Mesh(new THREE.PlaneGeometry(62, 62), new THREE.MeshStandardMaterial({ color: 0x5a554c, roughness: 1 })); gravel.rotation.x = -Math.PI / 2; gravel.position.set(-79.5, 0.025, -79.5); gravel.receiveShadow = true; W.root.add(gravel);
  L.box(-50, -110, -48.5, -48.5, 8, L.brick()); // yard wall along the east side
  L.sign('WEST METRO — FREIGHT & PASSENGER', V3(-80, 5.5, -48.3), '#ffd040', 1.1);
  // two tracks running west into the tunnel: sleepers (instanced) + rails
  const slM = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 }), railM = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.8, roughness: 0.3 });
  for (const tz of [-84, -97]) {
    const n = 40, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.14, 3.2), slM, n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(-109 + i * 1.5, 0.07, tz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.receiveShadow = true; W.root.add(im);
    for (const dz of [-0.75, 0.75]) W.addBox(-80, 0.14, tz + dz, 60, 0.12, 0.12, railM, { collide: false });
  }
  // tunnel portal on the west wall
  const portM = L.mat(0x6a645c); W.addBox(-109, 0, -89, 2, 9, 2, portM); W.addBox(-109, 0, -79.5, 2, 9, 2, portM); W.addBox(-109, 6.5, -84.25, 2, 2.5, 11.5, portM);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 6.5), new THREE.MeshBasicMaterial({ color: 0x050506 })); dark.rotation.y = Math.PI / 2; dark.position.set(-109.9, 3.25, -84.25); W.root.add(dark);
  // low platform between the tracks with a canopy
  W.addBox(-79, 0, -90.2, 46, 0.45, 4.6, L.mat(0xb8b4a8), { tile: 4 });
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(46, 0.4), new THREE.MeshBasicMaterial({ color: 0xe0c040 })); edge.rotation.x = -Math.PI / 2; edge.position.set(-79, 0.47, -88.1); W.root.add(edge);
  for (let x = -98; x <= -60; x += 9.5) W.addBox(x, 0.45, -91, 0.4, 4, 0.4, L.metal([150, 150, 160]));
  W.addBox(-79, 4.45, -90.6, 46, 0.3, 4, L.mat(0x8aa8c8, { plain: true, emissive: 0x1a2430 }), { collide: false });
  // the evac train: a locomotive at the west end and three coaches (one group, so it can pull out)
  const train = new THREE.Group(); W.root.add(train);
  const bodyM = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.5, metalness: 0.2 }), stripe = new THREE.MeshStandardMaterial({ color: 0x2a6ad0, roughness: 0.4 }), winM = new THREE.MeshStandardMaterial({ color: 0x1a2a3a, roughness: 0.15, metalness: 0.5, emissive: 0x302810 }), red = new THREE.MeshStandardMaterial({ color: 0xc03020, roughness: 0.5 });
  const cars = [-97, -85, -73, -61];
  cars.forEach((cx, i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(11, 3.3, 3.1), bodyM); b.position.set(cx, 2.05, -84); train.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(11.04, 0.35, 3.14), i === 0 ? red : stripe); s.position.set(cx, 1.15, -84); train.add(s);
    const w = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 3.16), winM); w.position.set(cx, 2.6, -84); train.add(w);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 11, 12, 1, false, 0, Math.PI), bodyM); roof.rotation.z = Math.PI / 2; roof.rotation.x = -Math.PI / 2; roof.scale.set(1, 1, 0.35); roof.position.set(cx, 3.7, -84); train.add(roof);
    for (const bx of [-3.6, 3.6]) { const bog = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 2.4), new THREE.MeshStandardMaterial({ color: 0x2a2a2a })); bog.position.set(cx + bx, 0.4, -84); train.add(bog); }
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 10, 0, Math.PI), bodyM); nose.rotation.y = -Math.PI / 2; nose.scale.set(1, 1.05, 1.9); nose.position.set(-102.5, 2.05, -84); train.add(nose);
  const lamp = new THREE.PointLight(0xfff0c0, 0, 30); lamp.position.set(-105, 2, -84); train.add(lamp);
  train.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const trainCol = W.addCollider(-104.5, 0, -85.6, -55.5, 4, -82.4);
  // freight line: a derailed boxcar and a flatcar (cover on the far side of the yard)
  const boxM = L.mat(0x8a4a2a); W.addBox(-90, 0, -97.5, 11, 3.4, 3, boxM).rotation.y = 0.08; W.addBox(-66, 0, -97, 10, 1.2, 2.8, L.metal([120, 110, 100]));
  for (const [x, z] of [[-68, -97], [-64, -97.5]]) W.addBox(x, 1.2, z, 1.6, 1.6, 1.6, L.mat(0x7a6a4a));
  // signal box (the points lever) in the south-west corner of the yard
  L.room(-98, -60, 12, 10, 4, [{ side: 'e', at: 0, w: 3 }], { color: 0xc8b898, light: 0xffe0a0, lightI: 5 });
  W.addBox(-102.5, 0, -60, 1.2, 1.2, 4, L.metal([90, 100, 90])); L.sign('SIGNAL BOX 4', V3(-91.9, 3.2, -60), '#ffffff', 0.7).rotation.y = Math.PI / 2;
  // container stacks: cover between the yard entrance and the platform
  const cc = [0xb03020, 0x2a5ab0, 0x2a8a4a, 0xd0a020, 0x8a8a8a];
  for (const [x, z, r, st] of [[-66, -58, 0, 2], [-58, -66, 1, 1], [-70, -70, 0, 1], [-56, -56, 1, 2], [-94, -72, 0, 1]]) for (let k = 0; k < st; k++) W.addBox(x, k * 2.6, z, r ? 2.5 : 6, 2.6, r ? 6 : 2.5, L.mat(pick(cc), { metalness: 0.3, roughness: 0.6 }));
  for (const [x, z] of [[-75, -64], [-86, -77], [-60, -78]]) L.blockade(x, z, 4, 'x', 2, 'sandbag');
  L.pickups([['ammo', -78, 1, -66], ['health', -82, 1, -66], ['ammo', -79, 0.95, -91], ['health', -70, 0.95, -91]]);
  for (const [x, z] of [[-74, -50], [-100, -50], [-52, -100]]) { const l = new THREE.PointLight(0xffd8a0, 4, 22); l.position.set(x, 6, z); W.root.add(l); W.addBox(x, 0, z, 0.3, 6, 0.3, L.metal([140, 140, 140]), { collide: false }); }
  return { tanker, train, trainCol, lamp, cars, depart() { const i = W.colliders.indexOf(trainCol); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true; } };
}

// streaking meteor-like pod impacts for the prologue (no enemies)
function* podRain(n, center, spread) { for (let i = 0; i < n; i++) { Level.podDrop(center.clone().add(V3(rand(-spread, spread), 0, rand(-spread, spread))), null, { noTele: true, dur: rand(0.8, 1.4) }); yield rand(0.15, 0.5); } }

export const M1 = { id: 'm1', act: 1, title: 'First Contact', loc: 'East City', brief: 'Six hours ago, Earth\'s great fighters vanished from the planet. Two hours ago, the Frieza Force arrived. Red Ribbon Army Fireteam Crane holds the south gate of East City. Two million civilians are behind them.',
  world: { theme: 'city', sky: 'day', seed: 101, size: 110, war: 0.75, solidLots: true, noParks: true,
    clear: [{ x: 0, z: 96, r: 14 }, { x: -13, z: 47, r: 6 }, { x: 20, z: 60, r: 12.5 }, { x: 40, z: 40, r: 21 }, { x: 0, z: 0, r: 20 }, { x: 40, z: 6, r: 9 }, { x: 40, z: -40, r: 12 }, { x: 0, z: -40, r: 13 }, { x: 40, z: -20, r: 7 }, { x: 0, z: -20, r: 7 }, { x: 20, z: -40, r: 7 },
      { x: -95, z: -95, r: 16 }, { x: -65, z: -95, r: 16 }, { x: -95, z: -65, r: 16 }, { x: -65, z: -65, r: 16 }, { x: -80, z: -80, r: 14 }, { x: -40, z: -20, r: 6 }, { x: -64, z: -40, r: 8 }],
    emptyRects: [[-110, -110, -46, -46]] },
  start: { pos: V3(0, 0, 100), yaw: 0 }, music: 'war', prologue: true,
  *script(c) {
    const lay = layout();
    // squad
    const voss = spawn('rrLoyal', V3(3, 0, 95), { sprite: 'voss', follow: c.P, hero: true, invuln: true, name: 'Sgt. Voss' });
    const okafor = spawn('rrLoyal', V3(-3, 0, 95), { follow: c.P, hero: true, invuln: true, name: 'Cpl. Okafor', followOffset: V3(-3, 0, 2) });
    const sato = spawn('rrLoyal', V3(5, 0, 97), { follow: c.P, hero: true, invuln: true, name: 'Pvt. Sato', followOffset: V3(3, 0, 3) });
    const grell = spawn('rrLoyal', V3(-5, 0, 97), { follow: c.P, invuln: true, name: 'Pvt. Grell', followOffset: V3(-4, 0, 4) });
    const kenjiNpc = npc('rrTrooper', V3(0, 0, 100), Math.PI); kenjiNpc.body.group.visible = true;
    c.dragonBall(1, V3(22, 0, 69.5));

    // ================= PROLOGUE =================
    yield* c.cine(function* (c) {
      UI.setFade(1); c.music('sad', 0.3);
      UI.story('story/legends.jpg', 12);
      yield* c.say('narrator', 'Every child on Earth knows the stories. Monsters from the stars. Androids. Demons in pink and gold.', { hold: 3 });
      yield* c.say('narrator', 'And the fighters who always stopped them — somewhere far away, in a blur of light.', { hold: 3 });
      UI.story('story/vanish.jpg', 11);
      yield* c.say('narrator', 'Six hours ago, every one of them vanished. No warning. No goodbye. Just light, going up into the sky.', { hold: 3 });
      UI.story('story/lab.jpg', 12);
      yield* c.say('narrator', 'But someone had been getting ready. For years, the Red Ribbon Army built weapons in secret —', { hold: 2 });
      yield* c.say('narrator', 'ki-reactive rounds, charged cells, armour-piercing tech made to punch through even an alien’s hide.', { hold: 3 });
      UI.story('story/army.jpg', 11);
      yield* c.say('narrator', 'For the first time, ordinary soldiers — people with no power at all — could hurt the things that fall from the sky.', { hold: 3 });
      UI.story('story/invasion.jpg', 9);
      yield* c.say('narrator', 'Two hours ago, the sky over East City turned violet.', { hold: 3 });
      UI.story('story/lastline.jpg', 10);
      yield* c.say('narrator', 'Nobody tells the stories about the people standing in the streets below.', { hold: 3 });
      UI.card('DRAGON BALL', 'LAST LINE OF EARTH', 4); yield 2.5;
      UI.storyEnd(); yield 1;
      yield* UI.fadeTo(0, 2.5);
      // the sky turns violet: pods rain on East City
      G.world.flyover({ faction: 'ff', y: 70, speed: 45 }); G.world.flyover({ faction: 'ff', y: 90, speed: 40 });
      Tasks.run(podRain(14, V3(0, 0, -10), 70));
      yield* c.cam(V3(-60, 70, 60), V3(10, 45, 110), V3(0, 10, -20), V3(0, 6, 40), 6);
      yield 1.5;
      c.music('tense', 0.4);
      // the phone call
      kenjiNpc.facing = 0;
      yield* c.cam(V3(4, 2.2, 104), V3(2.5, 1.9, 103), V3(0, 1.6, 100), V3(0, 1.6, 100), 3);
      yield* c.say('kenji', 'Mom? It\'s me. ...No, no, I\'m fine. They\'ve got us at the south gate.');
      yield* c.say('mom', 'Kenji, the TV says the whole city— are you safe? Come home. Please come home.');
      yield* c.say('kenji', 'I can\'t, Mom. That\'s... kind of the job. I\'ll call you tonight. Promise.');
      SFX.play('distantBoom'); G.shake = 0.5;
      // squad briefing
      yield* c.cam(V3(0, 3, 88), V3(0, 2.4, 92), V3(0, 1.6, 97), V3(0, 1.6, 97), 2.5);
      yield* c.say('voss', 'Akagi! Off the phone. Fireteam Crane — on me!');
      yield* c.say('voss', 'Okafor, you\'ve got the heavy. Sato, keep the civilians breathing. Grell — try not to die before lunch.');
      yield* c.say('grell', 'No promises, Sarge. I hear the aliens bite.');
      yield* c.say('okafor', 'Saibamen bite. The armored ones just shoot you. Very professional.');
      yield* c.say('voss', 'Command wants us at Central Plaza. Hoi-Poi Avenue, straight up the middle. Move fast, stay low, kill anything purple.');
      // Hollis broadcast (foreshadowing)
      yield* c.say('hollis', 'Citizens of East City. This is General Hollis. The Red Ribbon Army stands between you and the invaders. Stay in your homes. We will protect you.', { radio: true });
      yield* c.say('kenji', 'See? Even the General\'s on it.');
      yield* c.say('grell', 'The General\'s on TV, kid. We\'re on the street. Funny how that works.');
    });
    kenjiNpc.remove(); UI.card('FIRST CONTACT', 'ACT I — East City', 3.5);
    c.music('war', 0.45);
    c.objective('Advance up Hoi-Poi Avenue', 'Follow Sgt. Voss north');
    c.hint('WASD move · SHIFT sprint · SPACE jump · CTRL slide · Q dash · RMB grapple');
    Tasks.run((function* () { yield 9; c.hint('Explore! Cracked walls can be shot open. Rooftops hide secrets.'); })());

    // ================= HOI-POI AVENUE =================
    yield* c.reach(V3(0, 0, 70), 9, 'AVENUE');
    c.radio('voss', 'Contact! Pods incoming — light them up!');
    c.objective('Clear Hoi-Poi Avenue');
    for (let i = 0; i < 5; i++) Tasks.run((function* () { yield i * 0.4; Level.podDrop(V3(rand(-5, 5), 0, 54 + rand(-2, 6)), 'ffSoldier'); })());
    // one pod comes in wide and slams into the base of the Capsule Corp tower: it topples across 40th
    Tasks.run((function* () { yield 1.2; Level.podDrop(V3(-9.5, 0, 46), null, { noTele: true, dur: 1.1 }); yield 1.15; lay.collapseTower(); c.radio('okafor', 'The TOWER— get back, get back! It\'s coming down!'); })());
    yield 3;
    for (let i = 0; i < 6; i++) { const cv = spawn('civilian', V3(rand(-6, 6), 0, rand(58, 64)), {}); cv.goal = V3(rand(-4, 4), 0, 104); cv.onArrive = a => a.remove(); }
    c.radio('sato', 'Civilians running our way — watch your fire!');
    yield* c.waitClear(60, 0);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(3, 3, 62), V3(1, 3.5, 56), V3(0, 4, 44), V3(0, 4, 44), 2.5);
      yield* c.say('okafor', 'That pod took the whole Capsule Corp tower down across 40th. Avenue\'s buried.');
      yield* c.say('voss', 'Then we go through. Kame Mart — east side. In through the front, out the north loading door.');
    });

    // ================= KAME MART =================
    c.objective('Cut through the Kame Mart', 'Enter from the avenue');
    yield* c.reach(V3(11, 0, 60), 4, 'KAME MART');
    c.radio('sato', 'Ugh, smells like burnt noodles in here.');
    yield* c.reach(V3(19, 0, 55), 4.5, 'LOADING DOOR');
    // ambush: Saibamen burst from the storeroom; Grell dies
    lay.closet.open(); creature(V3(14, 0, 68), 'saibaman', 1.2, 'roar');
    yield 0.6;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(18, 2.4, 54), V3(17, 2.2, 56), V3(14, 1.4, 64), V3(14, 1.2, 62), 1.8);
      grell.pos.set(15, 0, 61);
      yield* c.say('grell', 'Wha— it\'s on me! GET IT OFF—', { hold: 0.6 });
      FX.explosion(V3(15, 1, 61), 4, { color: [0.5, 1, 0.3] }); SFX.play('explosion', V3(15, 1, 61)); G.shake = 0.8; grell.invuln = false; grell.damage(9999, grell.center(), null, null, 'explode');
      yield 1;
      yield* c.say('voss', 'GRELL! ...Damn it. Damn it! Kill them — kill every one of them!');
    });
    c.objective('Survive the ambush'); c.music('war', 0.8);
    yield* c.waitClear(60, 0);
    c.radio('voss', 'Mourn later. Move.');
    yield 2;

    // ================= BUS TERMINAL & RED KEY =================
    c.objective('Push east to the bus terminal');
    yield* c.reach(V3(30, 0, 42), 7, 'TERMINAL');
    c.drop(V3(42, 0, 40), ['ffSoldier', 'ffSoldier', 'saibaman'], 6);
    c.radio('okafor', 'Dropship! Get to cover!');
    yield 3; yield* c.waitClear(70, 1);
    yield* c.reach(V3(40, 0, 22), 6, 'NORTH');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(40, 3, 26), V3(40, 3.5, 22), V3(40, 3, 14), V3(40, 4, 14), 2.2);
      yield* c.say('voss', 'Crane to RR Security, 40th Avenue gate. Open up, we need through to the plaza.');
      yield* c.say('brandt', 'Negative, Crane. That gate is sealed by order of the General. RR Security property. Stand by.', { radio: true });
      yield* c.say('voss', 'Stand by? People are DYING out here! ...Fine. Akagi — the old monorail security post on the platform. It\'ll have a gate keycard.');
    });
    c.objective('Find the RED keycard', 'Monorail platform above the terminal');
    let gotKey = false;
    Level.key('red', V3(54, 7.4, 32), () => {
      gotKey = true; c.music('war', 1);
      c.radio('voss', 'Got it? ...Incoming! They\'re dropping right on top of us!');
      for (let i = 0; i < 6; i++) Tasks.run((function* () { yield i * 0.35; Level.podDrop(V3(rand(32, 50), 0, rand(28, 48)), pick(['ffSoldier', 'saibaman', 'ffSoldier'])); })());
      Tasks.run((function* () { yield 5; c.drop(V3(36, 0, 46), ['ffSoldier', 'ffHeavy', 'saibaman'], 6); yield 2; c.radio('okafor', 'Heavy trooper! Big guy, big gun — flank him!'); })());
    });
    yield () => gotKey;
    yield 6; yield* c.waitClear(80, 1);
    c.objective('Open the RR security gate', 'Use the RED keycard');
    { const gm = UI.marker(() => V3(lay.gate.x, 2, lay.gate.z), 'RR GATE', '#ff4040'); yield () => lay.gate.open; gm.remove(); }
    c.radio('voss', 'Gate\'s open. Brandt can file a complaint.'); c.objective('Head for Central Plaza', 'Through the gate');
    yield* c.reach(V3(40, 0, 5), 7, 'GATE');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(41, 3, 9), V3(40, 3.2, 6), V3(30, 3, 0), V3(29, 3, 0), 2.2);
      yield* c.say('voss', 'Plaza road\'s a wall of burning fuel trucks. We loop north up 40th and come down on the plaza from the far side.');
      yield* c.say('okafor', 'Scenic route. My favourite.');
    });

    // ================= 40TH AVENUE: THE STRANDED BUS =================
    c.objective('Loop north up 40th Avenue', 'The plaza road is on fire');
    yield* c.reach(V3(40, 0, -22), 8, '40TH AVE');
    const busCivs = []; for (let i = 0; i < 6; i++) { const cv = spawn('civilian', V3(39.2 + rand(-0.4, 0.6), 0, -42 + i * 1.6), { passive: true }); cv.facing = Math.PI / 2; busCivs.push(cv); }
    yield* c.cine(function* (c) {
      yield* c.cam(V3(43, 3, -24), V3(42, 3, -28), V3(37, 2, -38), V3(37, 2, -38), 2.2);
      yield* c.say('sato', 'A city bus — there are people in there! They\'re pinned down!');
      yield* c.say('voss', 'Then that\'s our line. Nothing purple touches that bus.');
    });
    c.objective('Protect the stranded bus', 'Civilians are pinned inside');
    c.music('war', 0.9);
    yield* c.waves([
      { at: V3(44, 0, -46), types: ['ffSoldier', 'saibaman', 'ffSoldier'], n: 5, pods: true, say: ['voss', 'Pods! Keep them off the bus!'] },
      { at: V3(26, 0, -40), types: ['ffSoldier', 'ffSoldier', 'saibaman', 'ffHeavy'], n: 5, drop: true, say: ['okafor', 'Dropship on the cross street — and a heavy with it!'] },
      { at: V3(40, 0, -46), types: ['saibaman'], n: 7, pods: true, say: ['sato', 'Saibamen! Don\'t let them reach the windows!'] },
    ]);
    busCivs.forEach(cv => { if (!cv.dead) { cv.passive = false; cv.goal = V3(40, 0, 34); cv.onArrive = a => a.remove(); } });
    c.radio('sato', 'Go, go! South through the gate — the firebase will take you in!');
    c.supply(V3(44, 0, -30));
    yield 3;

    // ================= LOTUS STREET: THE POD BEACON =================
    c.objective('Head west on Lotus Street');
    yield* c.reach(V3(22, 0, -40), 7, 'LOTUS ST');
    let beaconDown = false; const bcn = c.structure('pylon', V3(0, 0, -45), { team: 'ff', hp: 700, label: 'POD BEACON', onDestroy: () => beaconDown = true });
    bcn.mk = UI.marker(() => bcn.dead ? null : bcn.center(), 'POD BEACON 100%', '#ff60ff');
    Level.group(['ffSoldier', 'ffSoldier', 'saibaman', 'ffSoldier'], [V3(-4, 0, -38), V3(5, 0, -40), V3(0, 0, -34), V3(3, 0, -50)]);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(18, 3, -38), V3(14, 3.5, -39), V3(0, 6, -45), V3(0, 7, -45), 2.4);
      yield* c.say('voss', 'That spire\'s a homing beacon. Every pod in the sky is steering for it. Knock it down!');
    });
    c.objective('Destroy the pod beacon', 'Pods keep landing while it stands');
    const podT = Tasks.run((function* () { while (!beaconDown) { yield 5.5; if (!beaconDown) Level.podDrop(G.world.randomOpenPoint(0, -40, 5, 14), pick(['ffSoldier', 'saibaman', 'saibaman'])); } })());
    yield () => beaconDown; podT.kill();
    c.radio('voss', 'Beacon\'s down! Now south — the plaza\'s right below us.');
    yield* c.waitClear(40, 1);
    c.objective('Head for Central Plaza', 'South down Hoi-Poi Avenue');
    yield* c.reach(V3(0, 0, -26), 7, 'PLAZA ROAD');
    // scouter moment
    const elite = spawn('ffElite', V3(0, 0, -14), {}); elite.facing = 0; elite.passive = true;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(2, 2.2, -22), V3(1.5, 2, -21), V3(0, 2, -14), V3(0, 2.2, -14), 2);
      yield* c.say('ff', '*beep beep* ...Power level: five. FIVE! Is this really all Earth has left?', { hold: 1.5 });
      yield* c.say('voss', 'Five plus a rifle, freak.');
    });
    elite.passive = false;
    yield* c.waitClear(40, 0);

    // ================= CENTRAL PLAZA: CARRIER BOSS =================
    c.objective('Reach Central Plaza');
    yield* c.reach(V3(0, 0, -12), 9, 'PLAZA');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(20, 3, 6), V3(14, 5, 10), V3(0, 10, 0), V3(0, 24, -6), 3);
      yield* c.say('voss', 'That\'s a siege carrier. Its turrets will level the district. Hit the turrets, then the core!');
      yield* c.say('sato', 'There\'s still people in those buildings...');
      yield* c.say('voss', 'Then we don\'t miss. Crane — light it up!');
    });
    c.objective('Destroy the Assault Carrier', 'Grapple to rooftops — use height and cover');
    let dead = false; const b = c.boss('carrier', V3(0, 26, -6), { arena: V3(0, 26, -6), onDefeat: () => dead = true });
    b.onPartDestroyed = () => { if (b.hitboxes.filter(h => h.part && !h.part.dead).length === 0) { b.hitboxes.find(h => h.name === 'core').unlocked = true; b.enterPhase(1); c.radio('voss', 'Turrets down! The core is exposed — pour it on!'); } };
    yield () => dead;
    c.music('hope', 0.8); c.war(0.5);
    yield 3;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(10, 5, 20), V3(4, 3, 14), V3(0, 2, 6), V3(0, 1.5, 6), 3);
      yield* c.say('voss', 'First blood to Earth. ...Grell would\'ve had a joke for this.');
      yield* c.say('okafor', 'Something about lunch, probably.');
      yield* c.say('command', 'Crane, no time to celebrate. The last evacuation train out of East City is loading at the West Metro yard. Frieza Force ground units are moving on it.');
      yield* c.say('voss', 'How many on board?');
      yield* c.say('command', 'Not enough yet. The yardmaster is holding it for everyone who can still get there. The west plaza road is blocked by rubble. Find a way through.');
      yield* c.say('voss', 'Okafor, charges. We are going through that rubble.');
    });

    // ================= WEST: THE LAST TRAIN =================
    const west = lay.west;
    c.objective('Blow the west barricade', 'Plant a charge on the rubble at the end of the plaza');
    yield* c.interact(V3(-27.4, 0, 0), 'PLANT CHARGE', 2);
    c.radio('okafor', 'Charge set. Get behind the fountain!'); yield 2.2;
    lay.westGate.openUp(); c.music('war', 0.7);
    c.objective('Head west to Lotus Crossing');
    yield* c.reach(V3(-40, 0, 0), 8, 'LOTUS CROSSING');
    // a gunship strafes the road; pods land around a bus shelter full of people
    const shelter = []; for (let i = 0; i < 6; i++) { const cv = spawn('civilian', V3(-33.6 + rand(-0.4, 0.4), 0, -22.5 + i * 1), { passive: true }); cv.facing = -Math.PI / 2; shelter.push(cv); }
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-36, 3, 4), V3(-38, 3.5, 0), V3(-38, 3, -20), V3(-36, 2, -20), 2.6);
      G.world.flyover({ faction: 'ff', y: 26, speed: 55, from: V3(-40, 26, 160), to: V3(-40, 26, -300) });
      for (let k = 0; k < 7; k++) G.world.artillery(V3(-40 + rand(-4, 4), 0, -2 - k * 4), 3.5, 0.6 + k * 0.18, 0);
      yield* c.say('sato', 'Gunship— it\'s strafing the street! There are people in that bus shelter!');
      yield* c.say('voss', 'Pods coming down on them. Akagi, get in front of those people!');
    });
    c.objective('Protect the civilians at the bus shelter');
    c.pods(V3(-40, 0, -24), ['saibaman', 'ffSoldier', 'saibaman'], 6);
    yield 3; yield* c.waitClear(60, 0);
    shelter.forEach(cv => { if (!cv.dead) { cv.passive = false; cv.follow = c.P; } });
    c.radio('sato', 'You\'re okay. Stay with us. We\'re going to the trains.');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-36, 2.2, -16), V3(-37, 2, -18), V3(-34, 1.6, -21), V3(-34, 1.6, -21), 2);
      yield* c.say('civ', 'They told us the trains stopped hours ago!');
      yield* c.say('voss', 'One more is leaving. You\'ll be on it. North, then west down Tsuru Street. Stay behind us.');
    });
    // ---- Tsuru Street strongpoint ----
    c.objective('Escort the civilians up Lotus Street', 'Then west on Tsuru Street');
    yield* c.reach(V3(-42, 0, -38), 8, 'TSURU ST');
    const sp = Level.group(['ffHeavy', 'ffSoldier', 'ffSoldier', 'ffElite', 'ffSoldier'], [V3(-66, 0, -40), V3(-65, 0, -37), V3(-65, 0, -45), V3(-70, 0, -42), V3(-61, 0, -47)]);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-44, 3, -36), V3(-46, 3.3, -39), V3(-63, 2, -40), V3(-64, 2, -40), 2.2);
      yield* c.say('okafor', 'Strongpoint across Tsuru. Heavy, an elite, sandbags. They\'ve parked a fuel tanker right behind them.');
      yield* c.say('voss', 'Then they\'re idiots. Shoot the tanker. Civilians, get down behind that wall!');
    });
    sp.forEach(a => a.alertNow && a.alertNow());
    shelter.forEach(cv => { if (!cv.dead) { cv.follow = null; cv.goal = V3(-40, 0, -34); cv.passive = true; } });
    c.objective('Break the Tsuru Street strongpoint', 'The fuel tanker is behind their line');
    const tmk = UI.marker(() => west.tanker.hp > 0 && !west.tanker.dead ? V3(-68, 3.5, -34) : null, 'TANKER', '#ffa040');
    yield* c.waitClear(70, 1); tmk.remove();
    c.drop(V3(-60, 0, -40), ['ffSoldier', 'saibaman', 'ffSoldier'], 5); c.radio('sato', 'More of them! Dropship over the street!');
    yield 3; yield* c.waitClear(60, 0);
    shelter.forEach(cv => { if (!cv.dead) { cv.passive = false; cv.goal = null; cv.follow = c.P; } });
    c.supply(V3(-62, 0, -36));
    c.radio('voss', 'Clear. Civilians, on us. The yard\'s at the end of the street.');
    // ---- WEST METRO RAIL YARD ----
    c.objective('Reach the West Metro rail yard');
    yield* c.reach(V3(-80, 0, -50), 9, 'RAIL YARD');
    const ito = npc('civilian', V3(-79, 0.45, -89.5), 0, 'civilian', 'Yardmaster Ito');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-60, 9, -50), V3(-66, 8, -56), V3(-80, 2, -84), V3(-84, 2, -86), 3.2);
      yield* c.say('yardmaster', 'Red Ribbon! Thank the gods. I\'m Ito, I run this yard. Eight hundred people in those coaches and room for more.');
      yield* c.say('voss', 'Why isn\'t it moving?');
      yield* c.say('yardmaster', 'The points are thrown the wrong way. The switch lever is in Signal Box 4, south-west corner. I couldn\'t get to it. They have been shelling the yard all morning.');
      yield* c.say('voss', 'Akagi, the signal box. We keep them off the train.');
    });
    shelter.forEach(cv => { if (!cv.dead) { cv.follow = null; cv.passive = false; cv.goal = V3(-74 + rand(-2, 2), 0, -88); cv.onArrive = a => a.remove(); } });
    let trainHp = 100; const tmark = UI.marker(() => trainHp > 0 ? V3(-80, 6, -84) : null, 'EVAC TRAIN 100%', '#60c0ff');
    const hurtTrain = d => { trainHp = Math.max(0, trainHp - d); tmark.label = `EVAC TRAIN ${Math.ceil(trainHp)}%`; if (trainHp > 0 && trainHp < 35 && !hurtTrain.w) { hurtTrain.w = 1; c.radio('yardmaster', 'The coaches are burning! Please, keep them back!'); } };
    // anything hostile that reaches the train hurts it
    const guardT = Tasks.run((function* () { while (true) { yield 0.5; for (const a of (G.actors || [])) if (!a.dead && a.team === 'ff' && Math.abs(a.pos.z + 84) < 5 && a.pos.x > -106 && a.pos.x < -54) hurtTrain(0.6); if (trainHp <= 0) { c.fail('The evacuation train was destroyed.'); return; } } })());
    c.objective('Throw the points switch', 'Signal Box 4, south-west corner of the yard');
    Level.group(['saibaman', 'ffSoldier', 'saibaman'], [V3(-94, 0, -66), V3(-100, 0, -56), V3(-90, 0, -54)]).forEach(a => a.alertNow && a.alertNow());
    yield* c.reach(V3(-95, 0, -60), 4, 'SIGNAL BOX');
    c.pods(V3(-84, 0, -58), ['saibaman', 'saibaman', 'ffSoldier'], 4); c.radio('okafor', 'Pods on the box! Pull that lever, I\'ve got the door!');
    yield* c.interact(V3(-101.4, 0, -60), 'THROW POINTS LEVER', 3);
    SFX.play('clang'); c.radio('yardmaster', 'Points are set! I see green on the board!');
    yield* c.waitClear(40, 1);
    // ---- the mortars ----
    let mortars = 2; const mortS = [V3(-60, 0, -104), V3(-96, 0, -105)].map(p => { const s = c.structure('pylon', p, { team: 'ff', hp: 650, label: 'PLASMA MORTAR', onDestroy: () => { mortars--; UI.objectiveSub(`${mortars} remaining`); SFX.play('bigExplosion', p); } }); s.mk = UI.marker(() => s.dead ? null : s.center(), 'PLASMA MORTAR', '#ff60ff'); return s; });
    Level.group(['ffSoldier', 'ffHeavy', 'ffSoldier', 'ffSoldier', 'saibaman', 'ffSoldier'], [V3(-62, 0, -101), V3(-57, 0, -103), V3(-66, 0, -104), V3(-94, 0, -101), V3(-99, 0, -102), V3(-90, 0, -104)]);
    const shellT = Tasks.run((function* () { while (mortars > 0) { yield rand(3.2, 4.6); for (const s of mortS) { if (s.dead) continue; FX.flash(s.center().add(V3(0, 6, 0)), 0xff60ff, 8, 0.2, 10); const tx = pick(west.cars) + rand(-4, 4); G.world.artillery(V3(tx, 0, -84 + rand(-2, 2)), 4, 1.6, 40); Tasks.run((function* () { yield 1.6; hurtTrain(3); })()); } } })());
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-80, 3, -78), V3(-80, 3.5, -82), V3(-78, 6, -104), V3(-78, 6, -104), 2.4);
      yield* c.say('yardmaster', 'There! Behind the freight line! Those purple towers are what\'s been shelling us!');
      yield* c.say('voss', 'Plasma mortars. Go around the train and take them out before they cook the coaches!');
    });
    c.objective('Destroy the plasma mortars', 'Behind the freight line, north of the train');
    yield () => mortars <= 0; shellT.kill();
    c.radio('voss', 'Mortars down! Ito, get the rest of them aboard!');
    // ---- boarding: hold the yard ----
    c.objective('Hold the yard while the last civilians board');
    c.music('war', 1);
    let boarded = 0; const BOARD = 24;
    const civT = Tasks.run((function* () { for (let i = 0; i < BOARD; i++) { yield rand(1.2, 2.2); const cv = spawn('civilian', V3(-80 + rand(-6, 6), 0, -46), {}); cv.goal = V3(pick(west.cars) + rand(-3, 3), 0, -88.5); cv.onArrive = a => { boarded++; a.remove(); }; } })());
    const boardSub = () => { UI.objectiveSub(`Civilians boarded: <b>${boarded}</b> / ${BOARD}`); return boarded >= BOARD - 4 && civT.done !== false && G.time > 0; };
    const t0 = G.time;
    Tasks.run((function* () {
      yield 4; c.drop(V3(-64, 0, -62), ['ffSoldier', 'ffSoldier', 'saibaman'], 6); c.radio('okafor', 'Dropship on the containers!');
      yield 14; c.pods(V3(-88, 0, -70), ['saibaman', 'ffSoldier'], 6); c.radio('sato', 'Pods in the yard — they\'re going for the civilians!');
      yield 14; c.drop(V3(-70, 0, -100), ['ffHeavy', 'ffElite', 'ffSoldier'], 5); c.radio('voss', 'Heavies on the freight line! Keep them off the train!');
    })());
    yield () => { boardSub(); return (boarded >= BOARD - 3 && G.time - t0 > 36) || G.time - t0 > 70; };
    yield* c.waitClear(30, 0);
    guardT.kill(); tmark.remove(); ito.remove();
    // ---- the train pulls out ----
    yield* c.cine(function* (c) {
      c.music('hope', 0.7);
      yield* c.cam(V3(-66, 4, -76), V3(-70, 3.5, -78), V3(-90, 2, -84), V3(-96, 2, -84), 2);
      yield* c.say('yardmaster', 'That\'s everyone who made it. Doors closed. ...Thank you, Red Ribbon.', { hold: 0.5 });
      west.lamp.intensity = 6; west.depart(); SFX.play('clang');
      let v = 0; for (let t = 0; t < 6.5; t += G.dt) { v = Math.min(14, v + G.dt * 3.2); west.train.position.x -= v * G.dt; if (west.train.position.x < -60) west.train.visible = false; yield null; }
      west.train.visible = false;
      yield* c.say('sato', 'Eight hundred and twenty-four people. ...We got them out.');
    });
    c.music('hope', 0.6);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-74, 2.4, -60), V3(-76, 2.2, -64), V3(-80, 1.6, -72), V3(-80, 1.6, -72), 3);
      yield* c.say('command', 'Fireteam Crane: General Hollis commends you. Report to Highway 9. The Frieza Force main column is coming.');
      yield* c.say('kenji', '(Commends us. Brandt locked that gate on us. Somebody up there decided who gets saved today.)');
      yield* c.say('kenji', '...I\'ll call Mom tonight.');
    });
  } };
