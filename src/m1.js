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
  L.blockade(-21, 90, 40, 'z', 5); L.blockade(21, 90, 40, 'z', 5); // run to the map edge so the firebase can't be left sideways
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
    W.addCollider(-9, 0, 47, 9, 7, 49); // seal the avenue at once so nobody sprints under it
    FX.explosion(V3(-10, 2, 47), 6); SFX.play('bigExplosion', V3(-10, 2, 47)); G.shake = 0.9;
    for (let i = 0; i < 3; i++) { FX.puff(V3(-13 + rand(-3, 3), rand(1, 4), 47 + rand(-3, 3)), 14, [0.6, 0.55, 0.5], 3); yield 0.25; }
    SFX.play('debris', V3(-13, 10, 47)); let t = 0; const D = 2.4, END = -(Math.PI / 2 - 0.12);
    while (t < D) { t = Math.min(D, t + G.dt); const k = t / D; towerG.rotation.z = END * k * k; if (Math.random() < 0.5) FX.debris.spawn(V3(-13 + rand(-2, 6), rand(4, 20) * (1 - k), 47 + rand(-3, 3)), V3(rand(-3, 6), rand(0, 4), rand(-3, 3)), rand(0.3, 0.9), 0xe8dcc8); yield null; }
    const i = W.colliders.indexOf(towerCol); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true;
    G.shake = 1.6; SFX.play('bigExplosion', V3(0, 2, 42)); FX.explosion(V3(8, 2, 40), 8);
    for (let n = 0; n < 10; n++) FX.puff(V3(rand(-14, 16), rand(0.5, 3), 40 + rand(-8, 8)), 16, [0.62, 0.58, 0.52], 4);
    L.blockade(0, 48, 18, 'x', 7); L.blockade(0, 32, 18, 'x', 7); L.blockade(-11, 40, 18, 'z', 7);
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
  L.blockade(54, 40, 18, 'z', 6); L.blockade(40, 56, 18, 'x', 6);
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
  L.blockade(52, 0, 18, 'z', 7);
  // --- the plaza road is a wall of burning fuel trucks: the squad loops north up 40th Avenue ---
  L.blockade(27, 0, 10, 'z', 4, 'sandbag'); for (const z of [-3, 3]) { const tr = buildCar(z < 0 ? 0xb01a14 : 0xd8d0c0, true); tr.scale.set(1.3, 1.5, 1.6); tr.position.set(30, 0, z); tr.rotation.y = Math.PI / 2 + z * 0.08; W.root.add(tr); W.addCollider(26.5, 0, z - 2, 33.5, 2.6, z + 2); W.fires.push({ p: V3(30, 2.6, z), s: 2.2, t: 0 }); }
  L.blockade(52, -40, 18, 'z', 7); L.blockade(40, -52, 18, 'x', 7); L.blockade(-12, -40, 18, 'z', 7); L.blockade(0, -52, 18, 'x', 7);
  // stranded city bus on 40th (civilians pinned inside)
  const busM = new THREE.MeshStandardMaterial({ color: 0xe8b020, roughness: 0.6 }), glass = new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: 0.2, metalness: 0.4 });
  W.addBox(36.6, 0.4, -38, 2.8, 3, 10, busM, { tile: 2 }); W.addBox(36.6, 2, -38, 2.95, 0.9, 9, glass, { collide: false });
  W.fires.push({ p: V3(36.6, 3.6, -42), s: 1.2, t: 0 });
  // --- Central Plaza: fountain, hero statue, East City Tower landmark ---
  L.blockade(-30, 0, 18, 'z', 7);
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
  return { gate, closet, collapseTower };
}

// streaking meteor-like pod impacts for the prologue (no enemies)
function* podRain(n, center, spread) { for (let i = 0; i < n; i++) { Level.podDrop(center.clone().add(V3(rand(-spread, spread), 0, rand(-spread, spread))), null, { noTele: true, dur: rand(0.8, 1.4) }); yield rand(0.15, 0.5); } }

export const M1 = { id: 'm1', act: 1, title: 'First Contact', loc: 'East City', brief: 'Six hours ago, Earth\'s great fighters vanished from the planet. Two hours ago, the Frieza Force arrived. Red Ribbon Army Fireteam Crane holds the south gate of East City. Two million civilians are behind them.',
  world: { theme: 'city', sky: 'day', seed: 101, size: 110, war: 0.75, solidLots: true, noParks: true,
    clear: [{ x: 0, z: 96, r: 14 }, { x: -13, z: 47, r: 6 }, { x: 20, z: 60, r: 12.5 }, { x: 40, z: 40, r: 21 }, { x: 0, z: 0, r: 20 }, { x: 40, z: 6, r: 9 }, { x: 40, z: -40, r: 12 }, { x: 0, z: -40, r: 13 }, { x: 40, z: -20, r: 7 }, { x: 0, z: -20, r: 7 }, { x: 20, z: -40, r: 7 }] },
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
    yield () => lay.gate.open;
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
      yield* c.say('command', 'Fireteam Crane: General Hollis commends you. Report to Highway 9. The Frieza Force main column is coming.');
      yield* c.say('kenji', '(Commends us. Brandt locked that gate on us. Somebody up there decided who gets saved today.)');
      yield* c.say('kenji', '...I\'ll call Mom tonight.');
    });
  } };
