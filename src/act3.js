// ACT III, missions 9-12. Each mission is a different kind of level:
//  M9  Ghost Protocol  — first fully indoor facility: stealth (alarm on sight), vents you slide through, RED keycard,
//                        three wings with power junctions, Voss's Battle Jacket in the lab.
//  M10 Earth's Shield  — survival in a shrinking arena: towers collapse into the streets while civilians stream south;
//                        stop shooting Zorvath and he turns on the evacuation column.
//  M11 The Mothership  — sci-fi sequence: hangar fight, corridor with arcing floors, low-gravity hull breach you climb
//                        through, lift down to the reactor, generators on pedestals.
//  M12 Last Line       — debris-field approach into a wreckage arena: fuel fires, anchors on top of the wrecks.
import { THREE, G, V3, rand, pick, Tasks } from './core.js';
import { FX } from './fx.js';
import { shipDressing } from './world.js';
import { SFX, creature, Music } from './audio.js';
import { UI } from './ui.js';
import { spawn, alive, hostilesAlive } from './actors.js';
import { battlefront } from './battlefront.js';
import { spawnBoss } from './bosses.js';
import { Pickups } from './combat.js';
import { Progress } from './progress.js';
import { Level } from './level.js';
import { buildTank } from './vehicles.js';

const L = Level;
const pts = (...a) => a.map(([x, z, y = 0]) => V3(x, y, z));
const npc = (sprite, pos, facing = 0, type = 'resistance') => { const a = spawn(type, pos, { sprite, passive: true, invuln: true, team: 'ally' }); a.facing = facing; return a; };
function dball(n, pos) { if (G.save.dragonBalls.includes(n)) return; const p = Pickups.spawn('dragonball', pos.clone(), { life: 1e9, data: n, vel: V3() }); p.magnet = false; }
function light(x, y, z, color = 0xc8d8ff, i = 6, r = 16) { const l = new THREE.PointLight(color, i, r, 1.4); l.position.set(x, y, z); G.world.root.add(l); return l; }
// walls with gaps: gaps = [[a, b, h]] (h < wall height leaves a lintel; h ~1.3 = vent you must slide through)
function wallX(z, x0, x1, gaps, H, m) { let cur = x0; for (const [a, b, h = H] of [...gaps].sort((p, q) => p[0] - q[0])) { if (a > cur) L.box(cur, z - 0.3, a, z + 0.3, H, m); if (h < H) L.box(a, z - 0.3, b, z + 0.3, H - h, m, { y: h }); cur = b; } if (x1 > cur) L.box(cur, z - 0.3, x1, z + 0.3, H, m); }
function wallZ(x, z0, z1, gaps, H, m) { let cur = z0; for (const [a, b, h = H] of [...gaps].sort((p, q) => p[0] - q[0])) { if (a > cur) L.box(x - 0.3, cur, x + 0.3, a, H, m); if (h < H) L.box(x - 0.3, a, x + 0.3, b, H - h, m, { y: h }); cur = b; } if (z1 > cur) L.box(x - 0.3, cur, x + 0.3, z1, H, m); }
function glowOrb() { return new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`, fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; void main(){ float f=abs(dot(vN,vV)); vec3 c=mix(vec3(1.0,0.35,0.05), vec3(1.0,0.95,0.7), pow(f,2.0)); c*=1.5+0.3*sin(uTime*8.0); gl_FragColor=vec4(c,1.0);} `, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }); }

// ======================================================================= M9
function layoutM9() {
  const W = G.world, H = 5, m = L.metal([150, 145, 135]), red = L.mat(0xa02018);
  // facility shell (z -20..80) and the tall lab (z -58..-20)
  L.room(0, 30, 120, 100, H, [{ side: 'n', at: 0, w: 6, h: 4.6 }, { side: 's', at: 0, w: 4, h: 3.4 }], { wallMat: m, dark: true, roofMat: L.metal([60, 58, 60]) });
  L.room(0, -39, 60, 38, 12, [{ side: 's', at: 0, w: 6, h: 4.6 }], { wallMat: m, light: 0xff9080, lightI: 12 });
  // lobby
  wallX(64, -10, 10, [[-2, 2]], H, m); wallZ(-10, 64, 80, [], H, m); wallZ(10, 64, 80, [], H, m);
  // spine
  wallZ(-3, -20, 64, [[37, 43], [-10, -6]], H, m); wallZ(3, -20, 64, [[17, 23], [-10, -6]], H, m);
  // west corridor, security office, junction A, vent pocket
  wallX(37, -58, -3, [[-49, -45]], H, m); wallX(43, -50, -3, [[-24, -20]], H, m); wallZ(-50, 37, 43, [], H, m);
  wallZ(-30, 43, 60, [], H, m); wallZ(-14, 43, 60, [[52, 54, 1.3]], H, m); wallX(60, -30, -10, [], H, m);
  wallZ(-58, 20, 37, [], H, m); wallZ(-44, 20, 37, [], H, m); wallX(20, -58, -44, [], H, m);
  // east corridor, barracks, junction B (vent between them)
  wallX(17, 3, 50, [], H, m); wallX(23, 3, 58, [[22, 26], [44, 48]], H, m); wallZ(50, 17, 23, [], H, m);
  wallZ(14, 23, 36, [], H, m); wallX(36, 14, 40, [], H, m); wallZ(40, 23, 44, [[29, 31, 1.3]], H, m); wallX(44, 40, 58, [], H, m); wallZ(58, 23, 44, [], H, m);
  for (let i = 0; i < 5; i++) W.addBox(18 + i * 4.5, 0, 33, 2, 0.9, 3.6, L.mat(0x506040));
  // junction C (east) and cell block (west) beside the lab door
  wallX(4, 3, 22, [], H, m); wallZ(22, -20, 4, [], H, m); wallX(4, -22, -3, [], H, m); wallZ(-22, -20, 4, [], H, m);
  for (const x of [-18, -13, -8]) { wallZ(x, -20, -12, [], H, m); } L.box(-22, -12.3, -3.6, -11.7, 1.2, m); // cells + a counter
  L.breakWall(-20, 0, -16, 3.6, 3, 0.6); L.box(-21.8, -16.3, -18.2, -15.7, 2, m, { y: 3 }); // back cell is bricked up: Dragon Ball
  // lab door (RED key, locked until all junctions are down)
  const labDoor = L.door(0, -20, 6, 4.6, 'x', { key: 'red', locked: true });
  // furniture / cover
  W.addBox(-22, 0, 52, 5, 1, 2, L.mat(0x705040)); W.addBox(0, 0, 72, 8, 1.1, 2, L.mat(0x705040));
  for (const [x, z] of [[-40, 40], [30, 20], [0, 10], [0, 30], [-50, 28], [52, 34]]) W.addBox(x, 0, z, 1.4, 1.4, 1.4, L.mat(0x8a7040), { hp: 30 });
  for (const [x, z] of [[-15, -40], [15, -40], [-15, -30], [15, -30], [0, -50]]) W.addBox(x, 0, z, 3, 3.5, 3, L.metal([120, 60, 60]));
  // lighting: dim corridors, pools of light in rooms (stealth reads)
  for (const [x, z] of [[0, 72], [0, 50], [0, 25], [0, 0], [-25, 40], [-45, 40], [25, 20], [-22, 52], [-51, 28], [27, 30], [49, 33], [12, -8], [-12, -8]]) light(x, 4.3, z, 0xc8d8ff, 5, 14);
  const alarm = L.alarm([V3(0, 4.6, 40), V3(-30, 4.6, 40), V3(30, 4.6, 20), V3(0, 4.6, 0), V3(0, 4.6, 70)]);
  // secrets: vent pocket stash, bricked cell, rafters in the lab
  L.secret(V3(-8, 0, 53), 3, () => { L.pickups([['megaArmor', -8, 1, 52], ['ammo', -7, 1, 54], ['ki', -9, 1, 54], ['radar', -6, 1, 52]]); });
  L.secret(V3(-20, 0, -18), 1.6, () => { L.pickups([['senzu', -21, 1, -18.5]]); });
  W.addBox(24, 8, -54, 8, 0.4, 3, L.metal([100, 100, 110])); L.secret(V3(24, 8.4, -54), 2.4, () => { L.pickups([['bigArmor', 23, 9.4, -54], ['cells', 25, 9.4, -54]]); });
  // ---------------- OUTSIDE: the approach (east yard -> motor pool -> south yard -> loading dock) ----------------
  const dockDoor = L.door(0, 80, 4, 3.4, 'x', { key: 'blue' }); L.sign('LOADING DOCK B', V3(0, 4.2, 80.5), '#ffd040', 0.8).rotation.y = Math.PI;
  L.box(59.7, -110, 60.3, -20, 7, m); L.box(-60.3, 80, -59.7, 110, 7, m); // yard walls: the east yard and south yard are one route
  // drop point: rocks in the north-east corner
  for (const [x, z, r] of [[96, -96, 3], [86, -100, 2.4], [102, -86, 2]]) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), L.rock()); b.position.set(x, r * 0.5, z); W.root.add(b); W.addCollider(x - r * 0.7, 0, z - r * 0.7, x + r * 0.7, r * 1.2, z + r * 0.7); }
  // searchlight tower
  W.addBox(84, 0, -44, 4, 8, 4, L.metal([110, 110, 100])); W.addBox(84, 8, -44, 6, 0.4, 6, red); L.stairs(84, -35.2, 0, -1, 8, 2.4);
  for (const [dx, dz] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]]) W.addBox(84 + dx, 8.4, -44 + dz, 0.2, 1.1, 0.2, m, { collide: false });
  const spot = new THREE.SpotLight(0xfff4d0, 40, 70, 0.22, 0.4, 1); spot.position.set(84, 10, -44); W.root.add(spot); W.root.add(spot.target);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 40, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })); cone.geometry.translate(0, -20, 0); cone.position.copy(spot.position); W.root.add(cone);
  // motor pool fence across the yard (z -10) with a weak section to cut; exit open at the south end
  const fenceM = new THREE.MeshStandardMaterial({ color: 0x9a9a90, metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const fence = (x0, x1, z) => { L.box(x0, z - 0.1, x1, z + 0.1, 3.4, fenceM, { tile: 1 }); for (let x = x0; x <= x1; x += 4) W.addBox(x, 0, z, 0.15, 3.6, 0.15, m, { collide: false }); };
  fence(60.3, 92, -10); fence(96, 110, -10);
  const cut = L.gate(94, -10, 4.2, 'x', 3.4, 'sandbag'); // stand-in collider for the weak section (removed when cut)
  W.addBox(94, 0, -10, 4, 3.4, 0.12, fenceM, { collide: false });
  for (const [x, z] of [[70, 4], [82, 10], [72, 20]]) { const t = buildTank(false); t.position.set(x, 0, z); t.rotation.y = Math.PI / 2; W.root.add(t); W.addCollider(x - 3, 0, z - 1.8, x + 3, 2.4, z + 1.8); }
  L.room(98, 18, 10, 8, 3.4, [{ side: 'w', at: 0, w: 2.4 }], { color: 0x8a8070, light: 0xffe0a0, lightI: 5 }); // guard hut: the dock pass
  W.addBox(101, 0, 18, 1.4, 1, 3, L.mat(0x5a4430));
  // south yard: crates and a patrol lane between the facility wall and the fence
  for (const [x, z] of [[50, 92], [36, 98], [20, 90], [-14, 96], [-30, 90], [8, 102]]) W.addBox(x, 0, z, 2.6, 2.4, 2.6, L.mat(0x6a5a3a));
  for (const [x, z] of [[40, 86], [0, 96], [70, 60]]) light(x, 4, z, 0xffd8a0, 4, 16);
  { // dressing: container stacks and crates to hide behind (dark gaps between the lamps), oil and dirt, parking bays
    const D = L.dress;
    const cont = (x, z, alongZ, tint, two) => { const w = alongZ ? 2.6 : 6.2, d = alongZ ? 6.2 : 2.6; W.addBox(x, 0, z, w, 2.6, d, L.metal(tint)); if (two) W.addBox(x, 2.6, z, w, 2.6, d, L.metal(two)); };
    cont(70, -82, 1, [150, 60, 40], [60, 90, 130]); cont(102, -66, 0, [60, 90, 130]); cont(68, -52, 1, [90, 110, 60], [150, 120, 40]); cont(100, -28, 0, [150, 120, 40], [150, 60, 40]); cont(74, -22, 0, [70, 70, 80]);
    D.crates(90, -72, 3); D.crates(78, -62, 2); D.barrels(105, -46, 3, 0, false); D.barrels(65, -34, 2, 0, null); D.crates(106, -88, 3);
    D.area(61, -108, 108, -12, { dirt: 10, oil: 4, crack: 6, debris: 4 });
    D.lamp(60.9, 5, -70, 0xffd8a0, 5, 14); D.lamp(60.9, 5, -36, 0xffd8a0, 5, 14);
    // motor pool: parking bays, oil under the tanks, barrels and tool crates
    for (let z = -2; z <= 26; z += 7) D.line(62, z, 90, z, 0.16);
    D.area(61, -8, 108, 30, { oil: 12, crack: 6, debris: 4, grate: 3 }); D.barrels(90, 27, 3, 0, false); D.crates(64, 28.5, 3); D.crates(106, 4, 2);
    // south yard: dock stripes, dirt and litter
    D.stripes(-4, 81.2, 4, 81.2, 0.5); D.line(-2, 82, -2, 92, 0.16); D.line(2, 82, 2, 92, 0.16);
    D.area(-58, 82, 58, 108, { dirt: 6, oil: 5, crack: 6, debris: 5 }); D.barrels(-44, 104, 3, 0, false); D.crates(28, 106, 2);
  }
  return { labDoor, alarm, dockDoor, spot, cone, cut };
}
export const M9 = { id: 'm9', act: 3, title: 'Ghost Protocol', loc: 'Red Ribbon Base Scarlet', brief: 'Infiltrate Base Scarlet. Three power junctions feed the Project LAST LINE lab; the lab itself needs a security keycard. Stay quiet: every alarm floods the halls.',
  world: { theme: 'base', sky: 'night', seed: 909, size: 110, war: 0.3, bare: true, amb: 0.9 }, start: { pos: V3(92, 0, -92), yaw: Math.PI }, music: 'tense', rrHostile: true,
  *script(c) {
    Progress.unlockWeapon('cannon');
    const lay = layoutM9();
    const dot = c.hero('resistance', 'dot');
    dball(6, V3(-20, 1, -18)); c.intel('last_line_file', V3(-24, 0, 55));
    c.music('tense', 0.4); G.sightMult = 0.55;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(98, 6, -100), V3(93, 3, -94), V3(84, 6, -44), V3(84, 8, -44), 3);
      yield* c.say('dot', 'Shade\'s dropped us at the north-east fence. Searchlight tower first, then the motor pool, then round to Loading Dock B. Inside: three junctions — west wing, east wing, and one right by the lab. Wreck all three and Last Line is scrap.');
      yield* c.say('dot', 'The lab door wants a RED security card. Security office, west wing. And Kenji — they don\'t know we\'re here. Let\'s keep it that way. Vents are your friend: slide.');
      yield* c.say('ninja', 'Shade, Red Ribbon Infiltration. Not everyone in this army signed up for murder. I have the cameras on a loop for the next ten minutes. Don\'t waste them.');
      yield* c.say('dot', 'Oh, and I liberated one of their charge cannons for you. Hold fire to grow the orb. You\'re welcome.');
    });
    c.hint('NEW WEAPON: RR Charge Cannon [6] — hold fire to grow a massive plasma orb');
    // ================= THE APPROACH =================
    let outAlarm = G.time + 6; const outsideSpotted = () => { if (G.time < outAlarm) return; outAlarm = G.time + 30; SFX.play('alarm'); c.radio('dot', pick(['Spotted! Patrol coming your way!', 'They saw you, move!'])); const P = c.P.pos; L.group(['rrTrooper', 'rrTrooper', 'rrDrone'], [P.clone().add(V3(12, 0, 14)), P.clone().add(V3(-6, 0, 16)), P.clone().add(V3(4, 0, 18))]).forEach(a => a.alertNow && a.alertNow()); };
    G.onSpotted = (a) => { if (a.team === 'rr') outsideSpotted(); };
    let lightOn = true; const sweep = Tasks.run((function* () { let t = 0; while (lightOn) { t += G.dt; const tx = 84 + Math.sin(t * 0.5) * 20, tz = -20 + Math.cos(t * 0.37) * 18; lay.spot.target.position.set(tx, 0, tz); lay.cone.lookAt(tx, 0, tz); lay.cone.rotateX(-Math.PI / 2); const P = c.P.pos; if (Math.hypot(P.x - tx, P.z - tz) < 7) outsideSpotted(); yield null; } })());
    L.group(['rrTrooper', 'rrTrooper'], pts([80, -60], [90, -30]));
    c.objective('Kill the searchlight', 'Climb the tower, or shoot the lamp. Stay out of the beam');
    const lamp = c.structure('device', V3(84, 8.4, -44), { team: 'rr', hp: 150, label: 'SEARCHLIGHT', collide: false, onDestroy: () => { lightOn = false; lay.spot.intensity = 0; lay.cone.visible = false; c.radio('dot', 'Light\'s out. They\'ll think it blew a fuse.'); } });
    lamp.mk = UI.marker(() => lamp.dead ? null : lamp.center(), 'SEARCHLIGHT', '#ffd040');
    yield () => lamp.dead; sweep.kill();
    c.objective('Get through the motor pool fence', 'A weak section near the east end');
    L.group(['rrTrooper', 'rrTrooper', 'rrRobot'], pts([76, 0], [88, 14], [70, 28]));
    yield* c.interact(V3(94, 0, -12), 'CUT FENCE', 3, 2.6);
    lay.cut.openUp(false); SFX.play('clang');
    c.objective('Find a dock pass', 'The guard hut in the motor pool');
    let pass = false; L.key('blue', V3(101, 1.3, 18), () => { pass = true; c.radio('dot', 'Dock pass. Loading Dock B is round the south side.'); });
    yield () => pass;
    c.objective('Reach Loading Dock B', 'West along the south yard. Patrols on the lane');
    const lanePat = L.group('rrTrooper', pts([40, 92]))[0]; const lane = () => L.walk(lanePat, pts([40, 92], [-20, 92], [40, 92]), lane); lane();
    L.group(['rrTrooper', 'rrBazooka'], pts([20, 100], [-10, 100]));
    const ddm = UI.marker(() => lay.dockDoor.open ? null : V3(0, 2, 82), 'LOADING DOCK B', '#60c0ff');
    yield () => lay.dockDoor.open; ddm.remove();
    yield* c.reach(V3(0, 0, 76), 4, 'INSIDE');
    c.radio('dot', 'We\'re in. Remember: vents are your friend.');
    Tasks.run((function* () { yield 8; c.hint('Guards spot you in light and at close range. Low vents (slide) bypass guarded rooms.'); })());
    // garrison
    const guards = [
      ...L.group('rrTrooper', pts([0, 56], [-2, 30])), ...L.group(['rrTrooper', 'rrTrooper'], pts([-38, 40], [-24, 50])),
      ...L.group(['rrTrooper', 'rrRobot'], pts([-50, 25], [-54, 32])), ...L.group(['rrTrooper', 'rrBazooka', 'rrTrooper'], pts([20, 30], [28, 26], [34, 32])),
      ...L.group(['rrTank', 'rrBazooka', 'rrHeli'], pts([48, 30], [54, 38], [44, 40])), ...L.group(['rrTrooper', 'rrTrooper', 'rrDrone'], pts([12, -2], [-12, -2], [0, 2])),
    ];
    const pat = L.group('rrTrooper', pts([0, 10]))[0]; const loop = () => L.walk(pat, pts([0, 10], [0, 40], [-30, 40], [0, 40]), loop); loop();
    // alarm: being seen sounds it; reinforcements pour in from the far end of the facility; it resets after 30s
    let spotted = 0, alarmT = 0;
    const spawnPts = [pts([-46, 40], [-44, 41]), pts([46, 20], [44, 19]), pts([0, -16], [2, -16]), pts([0, 60], [2, 60])];
    G.onSpotted = (a) => { if (a.team !== 'rr') return; if (lay.alarm.active) { alarmT = G.time + 30; return; } spotted++; lay.alarm.on(true); alarmT = G.time + 30; c.music('war', 0.9); c.radio('dot', pick(['You\'ve been made! Alarm\'s up!', 'Alarm! Find a corner and hold it!', 'They saw you — here they come!']));
      const P = c.P.pos; spawnPts.slice().sort((p, q) => q[0].distanceTo(P) - p[0].distanceTo(P)).slice(0, 2).forEach(g => L.group(['rrTrooper', 'rrTrooper'], g).forEach(x => x.alertNow())); };
    Tasks.run((function* () { while (true) { yield 1; if (lay.alarm.active && G.time > alarmT && hostilesAlive() <= 2) { lay.alarm.on(false); c.music('tense', 0.4); c.radio('dot', 'Alarm\'s reset. Breathe.'); } } })());
    // objectives
    let down = 0; const js = [V3(-51, 0, 26), V3(52, 0, 36), V3(16, 0, -12)];
    c.objective('Sabotage the power junctions', '0 / 3 — and find the RED keycard');
    js.forEach(p => { const s = c.structure('device', p, { team: 'rr', hp: 600, label: 'JUNCTION', onDestroy: () => { down++; UI.objectiveSub(`${down} / 3` + (G.keys.has('red') ? '' : ' — and find the RED keycard')); SFX.play('alarm'); if (down === 3) { lay.labDoor.locked = false; c.radio('dot', 'All three down! The lab door\'s unlocked — if you\'ve got the RED card.'); c.objective('Enter the Project LAST LINE lab', G.keys.has('red') ? 'You have the RED keycard' : 'Get the RED keycard from the security office'); } } }); UI.marker(() => s.dead ? null : s.center(), 'JUNCTION', '#ff4040'); });
    L.key('red', V3(-22, 1, 52), () => c.radio('dot', 'Red card! That opens the lab once the junctions are down.'));
    yield () => down >= 3 && G.keys.has('red');
    c.objective('Enter the Project LAST LINE lab'); const labMk = UI.marker(() => V3(0, 2, -16), 'LAB DOOR', '#ff4040'); yield () => lay.labDoor.open; labMk.remove();
    yield* c.reach(V3(0, 0, -26), 6, 'LAB');
    G.onSpotted = null; lay.alarm.on(false);
    if (!spotted) { UI.banner('GHOST', 'Reached the lab without raising the alarm (+500 XP)', 3); Progress.addXP && Progress.addXP(500); }
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 3, -24), V3(0, 3, -28), V3(0, 3, -40), V3(0, 4, -44), 3);
      yield* c.say('voss', 'Stop right there, Akagi.');
      yield* c.say('kenji', 'Sergeant Voss. ...You knew. You heard it too, that night.');
      yield* c.say('voss', 'Hollis has my brother in a cell under this base. I do what he says, Toma lives. I\'m sorry, Kenji. Get in the Jacket or get out of my way.');
    });
    c.objective('Defeat Voss\'s Battle Jacket', 'Aim for the cockpit glass'); c.music('boss', 1);
    let dead = false; c.boss('voss', V3(0, 0, -44), { onDefeat: () => dead = true }); yield () => dead;
    yield 2.5;
    yield* c.cine(function* (c) {
      const v = npc('voss', V3(0, 0, -42), 0, 'rrLoyal');
      yield* c.cam(V3(3, 2, -36), V3(2, 1.8, -39), V3(0, 1.6, -42), V3(0, 1.6, -42), 3);
      yield* c.say('voss', '...Hah. You got good, Private. Better than me.');
      yield* c.say('kenji', 'Dot found the cell block — he\'s right here, past the lab door. We get him out together. Come with us, Mara.');
      yield* c.say('voss', '...Then Hollis has nothing on me. Let\'s go.');
      SFX.play('alarm'); G.shake = 0.6;
      yield* c.say('narrator', '[BASE SCARLET — PROJECT LAST LINE BREACH. FAILSAFE ENGAGED. SELF-DESTRUCT IN 3 MINUTES.]');
      yield* c.say('dot', 'Oh, come ON. The whole base is wired! Get Toma and get out — Shade\'s shuttle is at the loading dock where we came in!');
      v.remove();
    });
    // ---------------- ESCAPE: free Toma, then out through the burning facility before the failsafe ----------------
    const vossA = spawn('rrLoyal', V3(0, 0, -40), { sprite: 'voss', follow: c.P, hero: true, invuln: true, team: 'ally', name: 'Sgt. Voss' });
    lay.alarm.on(true); c.music('war', 1);
    const T0 = G.time, LIMIT = 180; let escaped = false;
    const clock = Tasks.run((function* () { while (!escaped) { const left = Math.max(0, LIMIT - (G.time - T0)); UI.objectiveSub(`SELF-DESTRUCT: <b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b>`); if (left <= 0) { c.fail('Base Scarlet self-destructed with you inside.'); return; } if (Math.random() < 0.02) { const p = V3(rand(-40, 40), 4.5, rand(-15, 75)); FX.explosion(p, 3); SFX.play('distantBoom', p, 0.5); G.shake = Math.max(G.shake, 0.25); } yield 0.25; } })());
    c.objective('Free Toma', 'Cell block, just outside the lab');
    yield* c.reach(V3(-10.5, 0, -6), 5, 'CELL BLOCK');
    yield* c.interact(V3(-10.5, 0, -10.8), 'OPEN CELL', 2.5, 2.4);
    const toma = spawn('rrLoyal', V3(-10.5, 0, -15), { sprite: 'civilian', follow: c.P, invuln: true, team: 'ally', name: 'Toma Voss', followOffset: V3(-2, 0, 3) }); toma.passive = true;
    c.radio('voss', 'Toma! ...I\'ve got you. Stay behind me.');
    c.objective('ESCAPE — loading dock', 'Back through the facility to where you came in');
    L.hazard(0, 30, 6, 4, 35, { type: 'fire', pulse: 2.4 }); L.hazard(-25, 40, 4, 6, 35, { type: 'fire', pulse: 3 });
    for (const [x, z] of [[0, 30], [-25, 40]]) G.world.fires.push({ p: V3(x, 1, z), s: 2, t: 0 });
    L.group(['rrTrooper', 'rrTrooper', 'rrRobot'], pts([0, 12], [2, 16], [-1, 20])).forEach(a => a.alertNow());
    Tasks.run((function* () { yield 14; L.group(['rrTrooper', 'rrBazooka', 'rrTrooper'], pts([0, 46], [2, 50], [-2, 48])).forEach(a => a.alertNow()); c.radio('dot', 'Security\'s still loyal to Hollis — they\'re between you and the dock!'); yield 16; L.group(['rrTrooper', 'rrDrone', 'rrTrooper'], pts([0, 62], [-3, 66], [3, 66])).forEach(a => a.alertNow()); })());
    yield* c.reach(V3(0, 0, 76), 5, 'LOADING DOCK');
    escaped = true; clock.kill(); UI.objectiveSub('');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(6, 3, 70), V3(4, 3, 74), V3(0, 3, 40), V3(0, 6, 20), 3);
      for (let i = 0; i < 6; i++) { FX.explosion(V3(rand(-30, 30), 5, rand(-30, 40)), 8); yield 0.25; }
      SFX.play('bigExplosion'); G.shake = 1.5;
      yield* c.say('ninja', 'Shuttle\'s lifting. Everyone aboard — that includes the Voss family. Go!');
      yield 1;
      yield* c.say('quarro', 'Kenji — Hollis was never in the base. He\'s at Scarlet Field, end of the canyon, loading LAST LINE onto his flying battleship. He\'s taking it to Zorvath.');
      yield* c.say('kenji', 'Then we stop him before it leaves the ground. Shade — there\'s a gunship on the airfield pad, outside the blast zone. Put me down next to it.');
    });
  } };

// ======================================================================= M10
function layoutM10() {
  const W = G.world; const mats = [0xe8e0d0, 0xd8e4ee, 0xeedad0, 0xe0e8d8].map(c => L.mat(c, { roughness: 0.7 }));
  // towers that will come down, one by one, into the side streets (the civilian lane on x=0 stays open)
  const T = [
    [20, -20, V3(0, 0, 1)], [-20, -20, V3(0, 0, 1)], [20, 20, V3(0, 0, -1)], [-20, 20, V3(0, 0, -1)],
    [20, -60, V3(1, 0, 0)], [-20, -60, V3(-1, 0, 0)], [20, 60, V3(0, 0, -1)], [-20, 60, V3(0, 0, -1)],
  ].map(([x, z, d], i) => ({ b: L.collapse(x, z, 16, 16, 26 + (i % 3) * 3, { mat: mats[i % 4] }), d }));
  // evac line at the south end
  for (const x of [-10, 10]) L.blockade(x, 88, 8, 'x', 2, 'sandbag');
  L.sign('EVACUATION — NORTH CITY SPACEPORT', V3(0, 5, 92), '#60ff90', 1.6);
  L.pickups([['ammo', -4, 1, 30], ['ammo', 4, 1, 30], ['health', 0, 1, 34], ['weapon', 0, 1, 27, 'minigun'], ['ammo', 0, 1, -30], ['health', -30, 1, 0], ['health', 30, 1, 0]]);
  return { towers: T };
}
export const M10 = { id: 'm10', act: 3, title: 'Earth\'s Shield', loc: 'North City', brief: 'Admiral Zorvath descends on North City. He cannot be beaten, only distracted. Keep shooting him so he hunts you instead of the evacuation column, and get clear when the towers come down.',
  world: { theme: 'city', sky: 'war', seed: 1010, size: 110, war: 1, solidLots: true, noParks: true, emptyRects: [[8, -32, 32, -8], [-32, -32, -8, -8], [8, 8, 32, 32], [-32, 8, -8, 32], [8, -72, 32, -48], [-32, -72, -8, -48], [8, 48, 32, 72], [-32, 48, -8, 72]], clear: [{ x: 0, z: 40, r: 6 }, { x: 0, z: 80, r: 7 }] },
  start: { pos: V3(0, 0, 82), yaw: 0 }, music: 'war', rrHostile: false,
  *script(c) {
    G.rrHostile = false;
    const lay = layoutM10();
    const voss = spawn('rrLoyal', V3(4, 0, 80), { sprite: 'voss', follow: c.P, hero: true, invuln: true, name: 'Sgt. Voss' }); const tarra = c.hero('saiyan', 'saiyan'); c.allies(['resistance', 'gpOfficer', 'rrLoyal'], 6);
    battlefront({ I: 1, allies: ['resistance', 'gpOfficer'], enemies: ['ffSoldier', 'saibaman'], nAllies: 3, nEnemies: 3, duringBoss: true });
    // ---------------- the vanguard: fight up to the evacuation column before the Admiral lands ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-8, 12, 96), V3(0, 4, 88), V3(0, 20, -60), V3(0, 6, 0), 3.5);
      G.world.flyover({ faction: 'ff', y: 60, speed: 60 }); G.world.flyover({ faction: 'ff', y: 75, speed: 55 });
      yield* c.say('voss', 'Spaceport\'s behind us, the column\'s two kilometres up Main. His vanguard is already hitting it.');
      yield* c.say('tarra', 'And he\'s up there watching. I can feel him. Like a storm that hasn\'t broken yet.');
      yield* c.say('voss', 'Then we move before it does. Up the street — clear a path for the buses!');
    });
    c.objective('Reach the evacuation column', 'Fight north up Main Street');
    const vcivs = []; for (let i = 0; i < 6; i++) { const cv = spawn('civilian', V3(rand(-3, 3), 0, -30 + rand(-4, 4))); vcivs.push(cv); }
    c.pods(V3(0, 0, 56), ['ffSoldier', 'saibaman'], 5);
    yield* c.reach(V3(0, 0, 50), 8, 'MAIN STREET');
    c.drop(V3(0, 0, 22), ['ffSoldier', 'ffSoldier', 'ffHeavy', 'saibaman'], 7);
    yield* c.reach(V3(0, 0, 14), 8, 'COLUMN');
    c.objective('Protect the column', 'The vanguard is on the buses');
    yield* c.waves([
      { at: V3(0, 0, -30), types: ['ffSoldier', 'saibaman', 'ffSoldier'], n: 8, pods: true, say: ['voss', 'Pods on the column!'] },
      { at: V3(-6, 0, -20), types: ['ffElite', 'ffSoldier', 'ffHeavy'], n: 7, drop: true, say: ['tarra', 'Elites! Leave them to me — shoot the rest!'] },
    ]);
    for (const cv of vcivs) if (!cv.dead) L.walk(cv, pts([0, 0], [0, 40], [0, 95]), a => a.remove());
    yield 2;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 30), V3(0, 6, 24), V3(0, 80, -15), V3(0, 7, -15), 2.6);
      const land = V3(0, 0, -15); let t = 0; while (t < 1.4) { t += G.dt; FX.add.emit(0, 90 * (1 - t / 1.4) + 7, -15, 0, 0, 0, 0.6, 5, 1, 0.8, 0.3, 1, 1); yield null; }
      FX.explosion(land.clone().setY(1), 12, { color: [0.8, 0.3, 1] }); FX.shockwave && FX.shockwave(land, 40, 0xc060ff, 1); G.shake = 1.6; SFX.play('bigExplosion', land);
      alive(a => a.team === 'ff' && a.pos.distanceTo(land) < 20).forEach(a => a.damage(9999, a.center(), null, null, 'beam'));
      yield 1;
    });
    c.music('boss', 1);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 10, 70), V3(0, 4, 52), V3(0, 30, -10), V3(0, 10, 0), 4);
      yield* c.say('zorvath', 'So this is Earth\'s "last line." A deserter, a traitor\'s sergeant, a half-trained Saiyan girl and a handful of gun-toting monkeys.');
      yield* c.say('tarra', 'I can\'t beat him. Not yet. Nobody here can.');
      yield* c.say('voss', 'Then we don\'t beat him. We STALL him. Every second is another shuttle full of people. Kenji — keep shooting him. If he gets bored of us, he\'ll go for the column.');
    });
    c.objective('Survive and protect the evacuation', 'Keep hitting Zorvath so he targets you — watch for falling towers');
    let saved = 0, lost = 0;
    const b = c.boss('zorvath1', V3(0, 7, -15), { objectiveText: () => `CIVILIANS SAVED: ${saved}` }); b.lastHitT = G.time;
    const civPath = pts([0, -40], [0, 0], [0, 40], [0, 95]);
    const spawner = Tasks.run((function* () {
      while (true) {
        for (let i = 0; i < 4; i++) { const cv = spawn('civilian', V3(rand(-3, 3), 0, -80 + rand(-4, 4))); cv.onDeath = () => lost++; L.walk(cv, civPath, a => { saved++; a.remove(); }); yield 0.6; }
        yield 7;
        if (Math.random() < 0.6) c.pods(c.P.pos.clone().add(V3(rand(-20, 20), 0, rand(-20, 0))), ['ffSoldier', 'saibaman'], 4);
      }
    })());
    // attention mechanic
    const attention = Tasks.run((function* () {
      let warned = false;
      while (true) { yield 1;
        const idle = G.time - (b.lastHitT || 0);
        if (idle > 9 && !warned) { warned = true; c.radio('voss', 'He\'s turning toward the column — get his attention, Kenji!'); }
        if (idle > 13) { warned = false; b.lastHitT = G.time - 4; const civs = alive(a => a.team === 'civ').sort((p, q) => p.pos.distanceTo(b.pos) - q.pos.distanceTo(b.pos)).slice(0, 3);
          for (const cv of civs) { FX.beam(b.center(), cv.center(), 0.4, 0xc040ff, 0.4); FX.explosion(cv.center(), 3, { color: [0.8, 0.3, 1] }); cv.damage(9999, cv.center(), null, null, 'beam'); }
          if (civs.length) UI.toast('CIVILIANS HIT — DISTRACT ZORVATH!', '#ff4060', 2); }
      }
    })());
    // collapses shrink the arena
    const coll = Tasks.run((function* () { const order = [0, 1, 4, 2, 5, 3, 6, 7]; yield 14; for (const i of order) { const t = lay.towers[i]; c.radio('tarra', pick(['Tower coming down — MOVE!', 'He\'s hitting the buildings! Look up!', 'Clear the street, it\'s falling!'])); FX.beam(b.center(), t.b.mesh.position.clone(), 0.6, 0xc040ff, 0.6); yield* t.b.fall(t.d); yield 15; } })());
    UI.marker(() => V3(0, 3, 95), 'EVAC', '#60ff90');
    yield* c.survive(140, 'EVACUATION');
    spawner.kill(); attention.kill(); coll.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(10, 4, 20), V3(6, 3, 12), V3(0, 6, -15), V3(0, 7, -15), 3);
      yield* c.say('zorvath', 'Enough. I tire of insects.');
      FX.chargeUp(() => b.muzzle(), 2, [0.8, 0.2, 1], 6); SFX.play('charge');
      yield* c.say('voss', 'Kenji — the last shuttle\'s still loading. He\'s going to hit it. Good thing Shade welded the Jacket back together. ...Tell Toma I said thanks for the stupid good-luck charm.');
      yield* c.say('kenji', 'Mara, NO—');
      const from = V3(0, 3, 30); const mech = spawnBoss('voss', from, { dormant: true });
      let t = 0; while (t < 1.4) { t += G.dt; mech.pos.lerpVectors(from, b.pos.clone().setY(2), t / 1.4); FX.add.emit(mech.pos.x, mech.pos.y + 2, mech.pos.z, 0, 0, 0, 0.4, 3, 0.5, 1, 0.6, 0.2, 1); yield null; }
      FX.explosion(b.pos.clone(), 12); FX.sphereBlast(b.pos.clone(), 25, 0xffddaa, 1.4); SFX.play('bigExplosion'); G.shake = 1.5; mech.remove(); voss.remove();
      yield 1.5;
      yield* c.say('zorvath', 'Grrh... a mere human scratched me? ...I\'ll burn this planet from orbit, then.');
      b.remove(); UI.setBoss(null);
      c.music('sad', 0.6);
      yield* c.say('tarra', 'She bought them the time. The shuttle made it. ...She made it count, Kenji.');
    });
    G.missionCtx.saved = saved;
  } };

// ======================================================================= M11
function layoutM11() {
  const W = G.world, m = W.shipWall || L.metal([90, 80, 120]), glow = W.glowStrip || new THREE.MeshBasicMaterial({ color: 0xb060ff });
  const strip = (x0, z0, x1, z1, y) => { const s = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, Math.abs(x1 - x0)), 0.25, Math.max(0.2, Math.abs(z1 - z0))), glow); s.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); W.root.add(s); };
  // hangar A (start)
  wallX(62, -40, 40, [[-4, 4]], 14, m); wallZ(-40, 62, 108, [], 14, m); wallZ(40, 62, 108, [], 14, m);
  for (const [x, z] of [[-24, 80], [24, 80], [-24, 96], [24, 96]]) { W.addBox(x, 0, z, 8, 2.4, 10, L.metal([70, 60, 90])); W.addBox(x, 2.4, z + 2, 14, 0.4, 4, L.metal([70, 60, 90])); }
  // hangar ceiling: two deck slabs either side of an open launch slot (space visible), lit by violet strips
  L.box(-40, 62, -6, 108, 0.8, m, { y: 14 }); L.box(6, 62, 40, 108, 0.8, m, { y: 14 });
  for (const x of [-24, -12, 12, 24]) strip(x, 64, x, 106, 13.85);
  for (const z of [72, 88, 102]) light(0, 11, z, 0xb070ff, 5, 22);
  const d1 = L.door(0, 62, 8, 7, 'x', { scripted: true });
  // corridor with arcing floor plates
  wallZ(-5, 22, 62, [], 10, m); wallZ(5, 22, 62, [], 10, m); L.box(-5, 22, 5, 62, 0.6, m, { y: 10 });
  strip(-4.7, 22, -4.7, 62, 3); strip(4.7, 22, 4.7, 62, 3); for (const z of [55, 45, 35, 27]) light(0, 8, z, 0xb070ff, 6, 14);
  L.hazard(0, 48, 9.4, 5, 35, { type: 'electric', pulse: 1.8 }); L.hazard(0, 34, 9.4, 5, 35, { type: 'electric', pulse: 2.3 });
  const d2 = L.door(0, 22, 8, 7, 'x', { scripted: true });
  // hull breach bay (low gravity): exit is a high tunnel at y=10 in the north wall
  wallX(22, -35, 35, [[-5, 5, 7]], 20, m); wallZ(-35, -18, 22, [], 20, m); wallZ(35, -18, 22, [], 20, m);
  L.box(-35, -18.3, 35, -17.7, 10, m); L.box(-35, -18.3, -4, -17.7, 10, m, { y: 10 }); L.box(4, -18.3, 35, -17.7, 10, m, { y: 10 }); L.box(-4, -18.3, 4, -17.7, 6, m, { y: 14 });
  L.lowGrav(-35, -18, 35, 22, 0.32);
  const plat = L.metal([110, 100, 140]);
  for (const [x, z, y, w, d] of [[-18, 12, 3, 6, 4], [-8, 4, 5.5, 5, 4], [10, 8, 4, 6, 4], [20, -2, 7, 5, 5], [6, -8, 8.5, 6, 4], [0, -14.5, 9.6, 8, 6]]) W.addBox(x, y - 0.4, z, w, 0.4, d, plat);
  for (let i = 0; i < 18; i++) { const deb = new THREE.Mesh(new THREE.BoxGeometry(rand(0.4, 1.4), rand(0.2, 0.8), rand(0.4, 1.4)), L.metal([80, 70, 100])); deb.position.set(rand(-30, 30), rand(2, 16), rand(-14, 18)); W.root.add(deb); const sp = rand(0.2, 0.6), ph = rand(0, 6); L.items.push({ done: false, update() { deb.position.y += Math.sin(G.time * sp + ph) * 0.01; deb.rotation.x += 0.004; deb.rotation.y += 0.006; } }); }
  // the breach itself: a torn hole to space in the east wall (visual)
  const hole = new THREE.Mesh(new THREE.CircleGeometry(5, 12), new THREE.MeshBasicMaterial({ color: 0x050010 })); hole.position.set(34.6, 9, 4); hole.rotation.y = -Math.PI / 2; W.root.add(hole);
  light(0, 12, 2, 0x8090ff, 10, 40); light(30, 9, 4, 0x6040ff, 8, 20);
  // tunnel at y=10 then a lift down into the reactor chamber
  L.box(-4, -26, 4, -18, 10, m); L.box(-4.3, -26, 4.3, -18, 0.4, m, { y: 14 });
  for (const s of [-1, 1]) W.addBox(s * 4.3, 10, -22, 0.2, 4, 8, m);
  const lift = L.lift(0, -28.4, 4, 4, 10, 0, { color: 0xb060ff });
  // reactor chamber
  L.box(-50, -26.3, -4, -25.7, 24, m); L.box(4, -26.3, 50, -25.7, 24, m); L.box(-4, -26.3, 4, -25.7, 10, m, { y: 14 });
  for (const [x, z] of [[-22, -66], [22, -66], [0, -44], [0, -88]]) { W.addBox(x, 0, z, 6, 4, 6, plat); light(x, 7, z, 0xa060ff, 6, 16); }
  L.stairs(-22, -56.6, 0, -1, 4, 2.4); L.stairs(22, -56.6, 0, -1, 4, 2.4); L.stairs(-9.4, -44, 1, 0, 4, 2.4); L.stairs(9.4, -88, -1, 0, 4, 2.4);
  L.hazard(-30, -86, 10, 10, 30, { type: 'electric', pulse: 2.6 }); L.hazard(30, -46, 10, 10, 30, { type: 'electric', pulse: 2.6 });
  L.pickups([['ammo', -10, 1, -32], ['health', 10, 1, -32], ['weapon', 0, 1, -32, 'rocket'], ['ammo', -40, 1, -66], ['ammo', 40, 1, -66], ['bigHealth', 0, 1, -100]]);
  // secrets: atop a hangar fighter's wing, high debris ledge in the breach bay, behind the chamber's east pillar
  L.secret(V3(24, 2.8, 98), 2.5, () => { L.pickups([['armor', 24, 3.8, 98]]); });
  W.addBox(-30, 13.6, 14, 6, 0.4, 6, plat); L.secret(V3(-30, 14, 14), 3, () => { L.pickups([['senzu', -30, 15, 14], ['ki', -29, 15, 15]]); });
  L.box(44, -40, 48, -36, 8, m); L.breakWall(46, 0, -35.7, 4, 3, 0.6); L.box(44, -36.2, 48, -35.4, 5, m, { y: 3 }); L.secret(V3(46, 0, -34), 1.8, () => { L.pickups([['armor', 46, 1, -33.6], ['ammo', 45, 1, -33.6]]); });
  shipDressing.call(W, m, [-36, 66, 36, 105], 30, (x, z) => Math.abs(x) < 7 || (Math.abs(x) > 17 && Math.abs(x) < 31 && z > 72));
  shipDressing.call(W, m, [-46, -104, 46, -30], 34, (x, z) => (Math.abs(x) < 8 && z > -40) || Math.abs(Math.abs(x) - 22) < 6 || Math.abs(x) < 13 && (Math.abs(z + 44) < 5 || Math.abs(z + 88) < 5) || Math.abs(Math.abs(x) - 30) < 7 && (Math.abs(z + 86) < 7 || Math.abs(z + 46) < 7) || (Math.abs(x) < 3 && Math.abs(z + 32) < 3) || (Math.abs(x) < 3 && z < -96));
  // ---- reactor chamber side walls (it used to open onto the empty hull) and the ENGINE DECK beyond its east wall ----
  wallZ(-50, -104, -26, [], 24, m); wallZ(50, -104, -26, [[-70, -62, 7]], 24, m);
  const engDoor = L.door(50, -66, 8, 7, 'z', { scripted: true });
  L.box(50, -104.3, 104, -103.7, 14, m); L.box(50, -30.3, 104, -29.7, 14, m); L.box(103.7, -104, 104.3, -30, 14, m); L.box(-50, -104.3, 50, -103.7, 24, m);
  W.addBox(77, 14, -67, 54, 0.4, 74, m, { collide: false }); // ceiling
  for (const x of [56, 66, 76, 86, 96]) { W.addBox(x, 13.4, -67, 0.8, 0.6, 72, m, { collide: false }); const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 70), new THREE.MeshBasicMaterial({ color: 0xd8c8ff })); strip.position.set(x, 13.05, -67); W.root.add(strip); }
  for (const [x, z] of [[56, -100], [56, -78], [56, -54], [56, -34], [100, -78], [100, -54], [76, -33], [76, -100]]) light(x, 9, z, 0xd0c8ff, 7, 22);
  // three engine cylinders lying east-west split the deck into lanes
  const engM = L.metal([170, 165, 190], { metalness: 0.45, roughness: 0.5, emissive: 0x2c2448 }), glowE = new THREE.MeshBasicMaterial({ color: 0x9a60ff });
  for (const z of [-90, -66, -42]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 40, 20), engM); cyl.rotation.z = Math.PI / 2; cyl.position.set(78, 6, z); cyl.castShadow = true; W.root.add(cyl); W.addCollider(58, 0, z - 6, 98, 12, z + 6);
    for (let k = 0; k < 4; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.25, 6, 24), glowE); ring.rotation.y = Math.PI / 2; ring.position.set(62 + k * 10.5, 6, z); W.root.add(ring); }
    light(78, 13, z, 0x9a60ff, 6, 26);
  }
  // south lane (z -60..-48): electrified deck plating with a catwalk above, stairs up from the hall
  L.hazard(78, -54, 36, 11, 30, { type: 'electric', pulse: 2.2 });
  W.addBox(78, 3.7, -54, 40, 0.3, 3, plat); L.stairs(52, -54, 1, 0, 4, 2.4);
  for (const x of [62, 72, 82, 92]) W.addBox(x, 0, -55.6, 0.3, 3.7, 0.3, m, { collide: false });
  // plasma barrier between the south lane and the lifeboat bay (north-east), two coolant valves drop it
  L.box(91.7, -104, 92.3, -72, 14, m);
  const barM = new THREE.MeshBasicMaterial({ color: 0xc060ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const barrier = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 7), barM); barrier.position.set(101, 3.5, -66); W.root.add(barrier);
  const barCol = W.addCollider(98, 0, -66.3, 103.7, 7, -65.7);
  for (const [x, y, z] of [[97, 4, -52.2], [100, 0, -33]]) W.addBox(x, y, z, 1.2, 1.4, 1.2, L.metal([60, 160, 200]));
  // lifeboat bay
  const boat = new THREE.Group(); const bm = L.metal([200, 200, 210]); const hullB = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 6, 6, 14), bm); hullB.rotation.x = Math.PI / 2; hullB.position.y = 2.4; boat.add(hullB);
  const win = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x80c0ff })); win.position.set(0, 4, -2); boat.add(win);
  boat.position.set(98, 0, -92); W.root.add(boat); W.addCollider(95.6, 0, -97, 100.4, 4.6, -87);
  W.addBox(96, 0, -80, 1.2, 1.4, 1.2, L.metal([200, 60, 40])); // launch console
  light(98, 10, -88, 0xffffff, 8, 24);
  L.sign('LIFEBOAT 7', V3(92.4, 6, -88), '#ffffff', 0.8).rotation.y = Math.PI / 2;
  { // dressing: conduits, lane paint, consoles, cover in the bay, fires and torn plating from the battle
    const D = L.dress;
    D.pipes(52, -103.4, 102, -103.4, 4.5, 3); D.pipes(52, -30.6, 102, -30.6, 4.5, 3); D.pipes(103.4, -102, 103.4, -32, 8.5, 2); D.pipes(50.6, -102, 50.6, -72, 9, 2);
    D.stripes(60, -59.5, 96, -59.5, 0.6); D.stripes(60, -48.5, 96, -48.5, 0.6);
    for (const z of [-84.2, -71.8, -59.8, -35.8]) D.stripes(58, z, 98, z, 0.3);
    D.console(52.2, -86, Math.PI / 2, 0xc080ff); D.console(52.2, -46, Math.PI / 2, 0xff4060); D.console(52.2, -38, Math.PI / 2, 0x40ff90);
    D.crates(101.5, -77, 3); D.crates(94.5, -101.5, 2); D.barrels(102.4, -101.5, 2, 0, false); D.crates(56, -32.5, 3, 0, 0);
    D.fire(56, 0, -97, 1.2); D.fire(90, 0, -33.5, 1); D.fire(66, 0, -78, 0.7);
    D.sparks(103.4, 6, -50); D.sparks(80, 12.5, -78); D.sparks(50.6, 5, -96, 0xc080ff);
    D.area(51, -103, 103, -31, { crack: 16, scorch: 8, oil: 6, grate: 12, debris: 8 }); for (const [x, z] of [[54, -60], [70, -101], [100, -40]]) D.rubble(x, z);
    D.cable(52.4, -88, 56, -100); D.cable(52.4, -44, 60, -34);
  }
  L.pickups([['ammo', 54, 1, -40], ['health', 54, 1, -92], ['ammo', 80, 1, -78], ['bigArmor', 88, 4.3, -54]]);
  return { d1, d2, lift, engDoor, boat, dropBarrier() { W.root.remove(barrier); const i = W.colliders.indexOf(barCol); if (i >= 0) W.colliders.splice(i, 1); W.gridDirty = true; } };
}
export const M11 = { id: 'm11', act: 3, title: 'The Mothership', loc: 'Frieza Force Flagship — Orbit', brief: 'Board Zorvath\'s flagship in low orbit. Fight out of the hangar, cross a breached hull section in low gravity, and destroy the reactor that powers the whole splinter fleet.',
  world: { theme: 'ship', sky: 'space', seed: 1111, size: 110, war: 0.2, fog: 0.004, bare: true }, start: { pos: V3(0, 0, 100), yaw: 0 }, music: 'war', rrHostile: false,
  *script(c) {
    G.rrHostile = false;
    const lay = layoutM11();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 4, 106), V3(0, 2.5, 103), V3(0, 2, 90), V3(0, 2, 80), 2);
      yield* c.say('linshui', 'Before you board, boy. You have fought with guns. But every living thing carries ki. The woman who died for you — feel what she left behind.');
      yield* c.say('kenji', 'I... I feel it. Warm. Like a line drawn in front of everyone I want to protect.');
      yield* c.say('linshui', 'Then that is your technique. Call it what it is. The Last Line.');
    });
    Progress.setFlag('ultimate'); UI.banner('LAST LINE UNLOCKED', 'Press V when the meter is full — kills charge it');
    const tarra = c.hero('saiyan', 'saiyan'); const quarro = c.hero('gpOfficer', 'quarro'); c.allies(['gpOfficer', 'resistance'], 4);
    c.music('war', 1);
    c.objective('Secure the hangar', 'Clear the landing bay');
    yield* c.waves([{ at: V3(0, 0, 76), types: ['ffSoldier', 'ffSoldier', 'saibaman'], n: 9, pods: true }, { at: V3(-20, 0, 70), types: ['ffHeavy', 'ffElite', 'ffSoldier'], n: 7, pods: true }]);
    c.radio('okran', 'Hangar\'s yours, little sister. Their fighters are busy with me out here — go!'); c.radio('tarra', 'Show-off. ...Thanks, brother.');
    // ---------------- door override: two consoles at the far ends of the hangar ----------------
    c.radio('quarro', 'Blast door\'s sealed from the bridge. There are override consoles at both ends of the bay — hit them both.');
    const cons = [V3(-35, 0, 70), V3(35, 0, 100)];
    for (const p of cons) { G.world.addBox(p.x, 0, p.z, 1.2, 1.4, 2.4, L.metal([60, 50, 90])); const sc = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), new THREE.MeshBasicMaterial({ color: 0xc080ff })); sc.position.set(p.x - Math.sign(p.x) * 0.62, 1.6, p.z); sc.rotation.y = -Math.sign(p.x) * Math.PI / 2; G.world.root.add(sc); }
    c.objective('Override the blast door', '0 / 2 consoles — both ends of the hangar');
    yield* c.interact(V3(-33.6, 0, 70), 'OVERRIDE', 3, 2.4);
    yield* c.cine(function* (c) {
      yield* c.cam(V3(-20, 4, 74), V3(-14, 5, 78), V3(0, 30, 90), V3(0, 2, 90), 2);
      c.radio('quarro', 'One of ours — it\'s hit! Coming down through the launch slot!');
      G.world.shipCrash(V3(4, 0, 88), 'gp', { from: V3(0, 160, 160), dur: 2.6, yaw: 0.4 }); yield 3.2;
    });
    c.radio('quarro', 'Survivors climbing out of that wreck — they\'re with us! Grab the other console!');
    c.squad('gpOfficer', 3, V3(8, 0, 84), { team: 'ally', follow: c.P });
    c.pods(V3(20, 0, 94), ['ffSoldier', 'ffElite', 'saibaman'], 5);
    c.objective('Override the blast door', '1 / 2 consoles — far end of the hangar');
    yield* c.interact(V3(33.6, 0, 100), 'OVERRIDE', 3, 2.4);
    lay.d1.openNow(); c.radio('quarro', 'Blast door\'s open. Corridor ahead — the floor plates arc on a cycle. Time it.');
    c.objective('Push through the corridor'); L.group(['ffSoldier', 'ffSoldier', 'ffHeavy'], pts([-2, 40], [2, 40], [0, 30]));
    yield* c.reach(V3(0, 0, 26), 4, 'BLAST DOOR');
    lay.d2.openNow();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 3, 26), V3(0, 4, 20), V3(0, 6, 0), V3(0, 10, -16), 3);
      yield* c.say('quarro', 'Hull breach. Gravity plating\'s failing in there. The way forward is that maintenance tunnel — ten metres up.');
      yield* c.say('tarra', 'Low gravity. Jump, soldier. You\'ll float.');
    });
    c.objective('Climb to the maintenance tunnel', 'Low gravity — leap between the platforms');
    L.group(['ffElite', 'ffElite'], pts([-20, 0, 6], [20, 10, 6])).forEach(a => { a.fly = true; });
    yield* c.reach(V3(0, 10, -22), 3, 'TUNNEL');
    tarra.pos.set(2, 10, -22); quarro.pos.set(-2, 10, -22);
    c.objective('Take the lift down to the reactor'); const liftMk = UI.marker(() => V3(0, lay.lift.y() + 1.5, -28.4), 'LIFT', '#b060ff');
    yield () => c.P.pos.z < -26.5 && c.P.pos.y < 2.5; liftMk.remove();
    tarra.pos.set(3, 0, -32); quarro.pos.set(-3, 0, -32); alive(a => a.team === 'ally').forEach(a => { if (a.pos.z > -26) a.pos.set(rand(-6, 6), 0, -34); });
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 5, -34), V3(0, 7, -40), V3(0, 9, -66), V3(0, 9, -66), 3);
      yield* c.say('quarro', 'Four shield generators on those pedestals. Drop them, then hit the core with everything you\'ve got!');
    });
    c.objective('Destroy the shield generators', 'Then destroy the reactor core');
    let dead = false; const b = c.boss('reactor', V3(0, 0, -66), { onDefeat: () => dead = true });
    let gens = 4;
    [V3(-22, 4, -66), V3(22, 4, -66), V3(0, 4, -44), V3(0, 4, -88)].forEach(p => { const s = c.structure('generator', p, { team: 'ff', hp: 900, label: 'SHIELD GEN', collide: false, onDestroy: () => { gens--; if (gens === 0) { b.hitboxes[0].unlocked = true; b.model.shield.visible = false; c.radio('quarro', 'Shield is down! Core is exposed!'); UI.objectiveSub('Destroy the core!'); } else UI.objectiveSub(`${gens} generators remaining`); } }); UI.marker(() => s.dead ? null : s.center(), 'GEN', '#a060ff'); });
    const reinf = Tasks.run((function* () { while (true) { yield 20; L.group(['ffSoldier', 'ffElite', 'ffSoldier'], pick([pts([-44, -100], [-42, -98], [-46, -98]), pts([44, -100], [42, -98], [46, -98])])).forEach(a => a.alertNow()); } })());
    yield () => dead;
    reinf.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 6, -30), V3(0, 4, -34), V3(0, 8, -66), V3(0, 8, -66), 3);
      for (let i = 0; i < 6; i++) { FX.explosion(V3(rand(-30, 30), rand(2, 15), rand(-90, -40)), 8); yield 0.3; }
      yield* c.say('tarra', 'The ship\'s going down! Zorvath\'s escape pod — it\'s heading for the wastes. This ends on Earth.');
      yield* c.say('quarro', 'The way back to the hangar is burning. Engine deck, east door. The lifeboats are there.');
    });
    // ================= ENGINE DECK: get to the lifeboats =================
    lay.engDoor.openNow(); c.music('war', 1);
    const shake = Tasks.run((function* () { while (true) { yield rand(3, 6); G.shake = Math.max(G.shake, 0.5); const p = V3(rand(56, 100), rand(4, 12), rand(-100, -34)); FX.explosion(p, 3); SFX.play('distantBoom', p, 0.6); } })());
    c.objective('Cross the engine deck', 'East door of the reactor chamber. The south lane is electrified: take the catwalk');
    yield* c.reach(V3(54, 0, -66), 5, 'ENGINE DECK');
    L.group(['ffSoldier', 'ffSoldier', 'ffHeavy'], pts([70, -78], [84, -76], [76, -82]));
    L.group(['ffElite', 'ffSoldier'], [V3(74, 4.2, -54), V3(88, 4.2, -54)]);
    c.radio('quarro', 'Lifeboat bay is the far north-east corner. There\'s a plasma barrier on it. Coolant valves should drop it.');
    c.objective('Vent the coolant', '0 / 2 valves: one at the end of the catwalk, one on the deck below');
    let vented = 0;
    yield* c.interact(V3(97, 4, -53.6), 'VENT COOLANT', 2.5, 2.4); vented++; UI.objectiveSub('1 / 2 valves'); FX.puff(V3(97, 6, -52), 20, [0.8, 0.9, 1], 3);
    c.pods(V3(80, 0, -36), ['saibaman', 'ffSoldier'], 4); c.radio('tarra', 'Pods punched straight through the hull. Persistent.');
    yield* c.interact(V3(100, 0, -34.6), 'VENT COOLANT', 2.5, 2.4); vented++; FX.puff(V3(100, 2, -33), 20, [0.8, 0.9, 1], 3);
    lay.dropBarrier(); SFX.play('clang'); c.radio('quarro', 'Barrier\'s down! Into the bay!');
    c.objective('Reach Lifeboat 7');
    yield* c.reach(V3(100, 0, -70), 5, 'LIFEBOAT BAY');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(100, 3, -68), V3(99, 3.5, -72), V3(98, 3, -90), V3(98, 3, -90), 2);
      yield* c.say('zorvath', '(over the ship) You will not leave my ship alive, insects. My honour guard will see to it.', { radio: true });
    });
    L.group(['ffElite', 'ffElite', 'ffElite', 'ffHeavy'], pts([96, -84], [100, -98], [95, -100], [101, -82])).forEach(a => a.alertNow && a.alertNow());
    c.objective('Defeat Zorvath\'s honour guard'); yield* c.waitClear(60, 0);
    yield* c.interact(V3(96, 0, -78.6), 'LAUNCH LIFEBOAT', 2.5);
    shake.kill();
    yield* c.cine(function* (c) {
      yield* c.cam(V3(90, 4, -76), V3(92, 4, -80), V3(98, 3, -92), V3(98, 8, -100), 2.4);
      let v = 0; for (let t = 0; t < 2.5; t += G.dt) { v += G.dt * 14; lay.boat.position.z -= v * G.dt; lay.boat.position.y += v * 0.3 * G.dt; yield null; }
      lay.boat.visible = false; FX.sphereBlast(V3(78, 8, -66), 30, 0xc080ff, 1.4); SFX.play('bigExplosion'); G.shake = 1.5;
      yield* c.say('tarra', 'We\'re clear! And there goes the flagship. Now... Zorvath. The wastes.');
    });
  } };

// ======================================================================= M12
function layoutM12() {
  const W = G.world, hull = L.metal([80, 70, 100], { metalness: 0.7 }), burnt = L.mat(0x2a2430, { flatShading: true });
  // debris field approach (z 50..95)
  for (const [x, z, w, d, h] of [[-14, 80, 8, 4, 3], [12, 72, 6, 6, 2.5], [-6, 62, 10, 3, 4], [16, 56, 4, 10, 3], [-20, 52, 6, 6, 2]]) W.addBox(x, 0, z, w, h, d, Math.random() < 0.5 ? hull : burnt);
  L.cliff(-60, 45, -30, 140, 18); L.cliff(30, 45, 60, 140, 18);
  // the long approach (z 100..135): a scorched furrow the flagship's hull ploughed on the way down
  const furrow = new THREE.Mesh(new THREE.PlaneGeometry(14, 90), new THREE.MeshBasicMaterial({ color: 0x1a1412, transparent: true, opacity: 0.55, depthWrite: false })); furrow.rotation.x = -Math.PI / 2; furrow.position.set(2, 0.04, 92); W.root.add(furrow);
  for (const [x, z, w, d, h, r] of [[-18, 124, 7, 4, 3, 0.3], [20, 118, 5, 8, 4, -0.2], [-22, 104, 6, 6, 2.5, 0], [14, 98, 9, 3, 3, 0.5], [-4, 112, 4, 4, 1.6, 0]]) { const m = W.addBox(x, 0, z, w, h, d, Math.random() < 0.5 ? hull : burnt); m.rotation.y = r; W.fires.push({ p: V3(x, h + 0.5, z), s: 1, t: 0, smokeOnly: Math.random() < 0.4 }); }
  // fortified FF line across the furrow (z 86): low walls with a gap in the middle and a tower on each side
  L.blockade(-16, 86, 18, 'x', 2, 'sandbag'); L.blockade(16, 86, 18, 'x', 2, 'sandbag');
  for (const x of [-24, 24]) { W.addBox(x, 0, 84, 4, 6, 4, hull); W.addBox(x, 6, 84, 5, 0.4, 5, L.mat(0x402060)); }
  // the pinned Patrol squad under a fallen hull plate
  W.addBox(-16, 0, 110, 8, 0.6, 5, hull).rotation.z = 0.25; W.addBox(-19.5, 0, 110, 1, 2.2, 5, burnt);
  // wreckage arena: four stepped hull blocks carry the anchors; burning fuel pools between them
  const wreck = (x, z, sx, sz) => { W.addBox(x, 0, z, 12, 8, 12, hull); W.addBox(x, 0, z - sz * 9, 8, 4, 4, burnt); L.stairs(x - sx * 19.6, z + sz * 3, sx, 0, 8.4, 2.4); W.fires.push({ p: V3(x + sx * 4, 8.5, z + sz * 4), s: 1.5, t: 0 }); };
  wreck(40, 40, 1, 1); wreck(-40, 40, -1, 1); wreck(40, -40, 1, -1); wreck(-40, -40, -1, -1);
  for (const [x, z] of [[0, 30], [-26, 0], [26, 0], [0, -30]]) L.hazard(x, z, 9, 9, 35, { type: 'fire' });
  // the crashed escape pod in the centre crater
  const pod = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hull); pod.position.set(0, -1, -8); pod.rotation.x = 0.5; W.root.add(pod); W.addCollider(-4, 0, -12, 4, 4, -4); W.fires.push({ p: V3(0, 4, -8), s: 3, t: 0 });
  L.pickups([['ammo', -4, 1, 48], ['health', 4, 1, 48], ['weapon', 0, 1, 50, 'flamer'], ['ammo', -40, 9, 40], ['ammo', 40, 9, -40], ['bigHealth', 0, 1, 44]]);
  // secrets: on a debris slab, behind the east cliff, under the west wreck
  L.secret(V3(-6, 4, 62), 2.5, () => { L.pickups([['armor', -6, 5, 62]]); });
  W.addBox(30, 10, 70, 4, 0.5, 6, L.rock()); L.secret(V3(30, 10.5, 70), 2.5, () => { L.pickups([['senzu', 30, 11.5, 70]]); });
  L.secret(V3(-40, 8, -40), 2.5, () => { L.pickups([['ki', -40, 9, -41], ['armor', -39, 9, -40]]); });
}
export const M12 = { id: 'm12', act: 3, title: 'Last Line of Earth', loc: 'Diablo Wastes — Crash Site', brief: 'Zorvath has crashed in the wastes, wounded and furious. Fight through the wreckage to the crater and stand on the last line.',
  world: { theme: 'wasteland', sky: 'war', seed: 1212, size: 140, war: 1, bare: true, clear: [{ x: 0, z: 110, r: 14 }, { x: 0, z: 86, r: 10 }] }, start: { pos: V3(0, 0, 132), yaw: 0 }, music: 'final', rrHostile: false,
  *script(c) {
    G.rrHostile = false;
    layoutM12();
    const tarra = c.hero('saiyan', 'saiyan'); const kesh = c.hero('namekian', 'namekian'); c.allies(['gpOfficer', 'resistance', 'rrLoyal'], 6);
    battlefront({ I: 1.1, allies: ['gpOfficer', 'resistance', 'rrLoyal'], enemies: ['ffSoldier', 'ffHeavy', 'saibaman'], nAllies: 4, nEnemies: 5 });
    c.music('war', 0.9);
    // ---------------- the approach: burning flagship debris, a pinned squad, the FF line ----------------
    c.objective('Follow the crash furrow', 'Zorvath\'s pod came down past the ridge');
    const debrisRain = Tasks.run((function* () { while (true) { yield rand(4, 7); const p = c.P.pos.clone().add(V3(rand(-24, 24), 0, rand(-30, -8))); p.x = Math.max(-26, Math.min(26, p.x)); G.world.artillery(p, 4, 1.4, 45); } })());
    c.radio('kesh', 'Debris from the flagship is still coming down — watch the sky! Burning hull is falling everywhere!');
    Tasks.run((function* () { yield 4; G.world.shipCrash(V3(22, 0, 104), 'ff', { from: V3(160, 140, 40), dur: 2.4 }); })());
    yield* c.reach(V3(-10, 0, 112), 7, 'DISTRESS');
    c.radio('quarro', 'Patrol beacon under that hull plate — Officer Brenn\'s squad! They\'re alive!');
    c.objective('Free the pinned Patrol squad', 'Lift the hull plate — saibamen are closing in');
    L.group(['saibaman', 'saibaman', 'saibaman', 'ffSoldier'], pts([-24, 98], [-8, 100], [-20, 94], [-12, 96])).forEach(a => a.alertNow());
    yield* c.interact(V3(-12, 0, 110), 'LIFT PLATE', 4, 2.6);
    c.squad('gpOfficer', 3, V3(-15, 0, 108), { team: 'ally', follow: c.P }); c.radio('brenn', 'Thought that was it for us. Point us at him, Akagi.');
    c.objective('Break the Frieza Force line', 'Their last defensive line across the furrow');
    L.group(['ffSoldier', 'ffHeavy', 'ffSoldier', 'ffElite', 'ffSoldier', 'ffHeavy'], pts([-16, 82], [-8, 82], [8, 82], [16, 82], [-24, 84, 6.4], [24, 84, 6.4]));
    yield* c.reach(V3(0, 0, 92), 8, 'THE LINE');
    yield* c.waitClear(45, 2);
    debrisRain.kill();
    c.objective('Fight through the debris field', 'The crater is past the wreckage');
    L.group(['ffSoldier', 'ffSoldier', 'ffHeavy', 'saibaman', 'ffElite'], pts([-10, 76], [8, 68], [0, 60], [-16, 56], [14, 52]));
    yield* c.reach(V3(0, 0, 50), 8, 'CRATER RIM');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 6, 60), V3(0, 4, 46), V3(0, 10, -8), V3(0, 8, -8), 4);
      yield* c.say('zorvath', 'You crashed my flagship. You killed my captains. A planet of monkeys and deserters... I will erase you from the stars.');
      yield* c.say('kenji', 'I\'m just a soldier. But behind me is everyone I love. That makes this the last line. You don\'t cross it.');
    });
    c.music('final', 1);
    c.objective('Defeat Admiral Zorvath', 'Use the wreckage for cover — avoid the burning fuel');
    let dead = false; let phase2 = false;
    const b = c.boss('zorvath2', V3(0, 7, -10), { music: 'final', onDefeat: () => dead = true, onPhase: (b, i) => { if (i === 1) phase2 = true; } });
    yield () => phase2 || dead;
    if (!dead) {
      b.invulnerable = true; const saveMove = b.def.move; b.def.move = 'static'; b.pos.set(0, 30, -20);
      yield* c.cine(function* (c) {
        yield* c.cam(V3(0, 4, 40), V3(0, 3, 30), V3(0, 20, -20), V3(0, 40, -20), 3);
        yield* c.say('zorvath', 'SUPERNOVA! Let this planet become a second sun!');
        FX.chargeUp(() => b.pos.clone().add(V3(0, 6, 0)), 3, [1, 0.5, 0.2], 12);
        yield* c.say('tarra', 'He\'s anchored it to the wreckage — four pylons on top of the hull! I\'ll hold it back — Kenji, BREAK THE ANCHORS!');
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), glowOrb()); orb.position.set(0, 42, -20); G.scene.add(orb);
      G.world.beamClash(V3(0, 4, 20), V3(0, 42, -20), 70, [1, 0.85, 0.3], [1, 0.4, 0.1], true);
      let anchors = 4; const T0 = G.time; const LIMIT = 75;
      [V3(40, 8, 40), V3(-40, 8, 40), V3(40, 8, -40), V3(-40, 8, -40)].forEach(p => { const s = c.structure('pylon', p, { team: 'ff', hp: 1300, label: 'ANCHOR', collide: false, onDestroy: () => { anchors--; } }); s.mk = UI.marker(() => s.dead ? null : s.center(), 'ANCHOR 100%', '#ff8030'); L.group(['ffSoldier', 'ffElite'], [p.clone().add(V3(3, 0.2, 0)), p.clone().add(V3(-3, 0.2, 0))]); });
      c.objective('Destroy the 4 Supernova anchors', 'Climb the wrecks — before the Supernova lands!');
      const rainTask = Tasks.run((function* () { while (true) { yield 3; G.world.artillery(c.P.pos.clone().add(V3(rand(-10, 10), 0, rand(-10, 10))), 5, 1.5, 40); } })());
      while (anchors > 0) { const left = LIMIT - (G.time - T0); orb.scale.setScalar(6 + (1 - left / LIMIT) * 14); orb.material.uniforms.uTime.value = G.time; UI.objectiveSub(`Climb the wrecks — ANCHORS: ${anchors} — <b>${Math.ceil(left)}s</b>`); if (left <= 0) { rainTask.kill(); c.fail('The Supernova reached the surface.'); return; } yield null; }
      rainTask.kill();
      yield* c.cine(function* (c) {
        yield* c.cam(V3(0, 3, 30), V3(0, 6, 22), V3(0, 30, -20), V3(0, 30, -20), 2.5);
        yield* c.say('tarra', 'The anchors are gone — it\'s unstable! HAAAAAH!');
        let t = 0; while (t < 1.2) { t += G.dt; orb.position.y += G.dt * 30; yield null; }
        FX.sphereBlast(orb.position.clone(), 60, 0xffeecc, 1.8); SFX.play('bigExplosion'); G.shake = 1.5; G.scene.remove(orb);
        yield* c.say('zorvath', 'IMPOSSIBLE! You little— I will tear you apart with my bare hands!');
      });
      b.invulnerable = false; b.def.move = saveMove; b.hp = Math.min(b.hp, b.maxHp * 0.33); b.enterPhase(2);
      c.objective('Finish Zorvath', 'Use the LAST LINE [V]'); b.pos.set(0, 7, -10);
      yield () => dead;
    }
    c.music('hope', 1);
    yield 3;
    yield* c.cine(function* (c) {
      yield* c.cam(V3(0, 2, 20), V3(0, 3, 10), V3(0, 2, 0), V3(0, 6, -20), 4);
      yield* c.say('tarra', 'It\'s over. He\'s gone. ...You did it, soldier.');
      yield* c.say('kenji', 'We did. Mara did. Everyone who stood in the line did.');
      yield* c.say('quarro', 'Galactic Patrol command just confirmed it — the splinter fleet is in full retreat. And... Kenji, Earth\'s champions just came home. They\'re asking what happened while they were gone.');
      yield* c.say('kenji', 'Tell them... it was quiet. Tell them Earth handled it.');
      yield* UI.fadeTo(1, 2);
      yield* c.say('narrator', 'No history book records the war that day. The great fighters returned to a planet that seemed, somehow, untouched.');
      yield* c.say('narrator', 'But in a small house outside East City, a mother keeps a framed letter from a private who never came home the same.');
      yield* c.say('narrator', '"Mom. I joined to protect people. I finally know what that means. — Kenji."');
      yield* c.say('narrator', 'DRAGON BALL: LAST LINE OF EARTH — a fan fiction. Thank you for holding the line.');
    });
  } };
