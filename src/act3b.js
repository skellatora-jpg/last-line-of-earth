// ACT III interludes that change how you play:
//  M9B Crimson Skies — you fly a stolen Red Ribbon gunship down Scarlet Canyon: flak batteries, an armoured column,
//                      helicopter dogfights, a fuel depot, then the flying battleship "Crimson Sovereign" (bullet hell).
//                      A real war goes on around you: firefights on the canyon floor, air battles in the distance.
//  M10B Okran       — you are Okran, a Saiyan deserter, alone in low orbit: break the Frieza Force picket, destroy the
//                      bombardment array's three lance capacitors before they fire on North City, then duel the Frost
//                      Demon governor Lord Kryost (bullet hell in full 3D).
import { THREE, G, V3, rand, pick, Tasks, clamp } from './core.js';
import { FX, glowMat } from './fx.js';
import { SFX } from './audio.js';
import { UI } from './ui.js';
import { spawn, alive } from './actors.js';
import { Proj, hostile } from './combat.js';
import { SpriteBody, FRAMES } from './sprites.js';
import { Level } from './level.js';

const L = Level;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function* reachXZ(c, pos, r, label, color) { const mk = UI.marker(() => pos.clone().setY(Math.max(pos.y, 2)), label, color); yield () => flat(c.P.pos, pos) < r; mk.remove(); SFX.play('objective'); }
// the player's body as seen from cutscene cameras (the gunship / Okran), shown only while a cine runs
function stand(sprite, scale, yOff = 0) {
  const body = new SpriteBody(sprite, 0, scale); body.shadow.visible = false; G.scene.add(body.group); body.group.visible = false;
  const t = Tasks.run((function* () { while (true) { const P = G.player; if (P) { body.group.visible = G.state === 'cutscene'; body.update(P.pos.clone().add(V3(0, yOff, 0)), P.yaw + Math.PI, FRAMES.walk[Math.floor(G.time * 12) % 4], G.dt, 1); } yield null; } })());
  return { body, kill() { t.kill(); G.scene.remove(body.group); } };
}

// ======================================================================= M9B
// proximity-fused flak: a tracer climbs from the gun and bursts a few metres off the gunship (black puff, small flash),
// so the sky fills with bursts around you without a fireball going off inside the camera; damage falls off with distance
function flakBurst(from, P) {
  const d = from.distanceTo(P.center()), t = clamp(d / 70, 0.15, 2.2);
  const off = V3(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 10));
  const at = P.center().addScaledVector(P.vel, t * rand(0.6, 1.1)).add(off);
  FX.flash(from, 0xffc060, 8, 0.08, 8); SFX.play('cannon', from, 0.35); FX.tracer(from, at, 0xffc060, 0.06, Math.min(0.25, t));
  setTimeout(() => {
    if (!G.world || !G.player) return;
    FX.puff(at, 6, [0.12, 0.11, 0.1], 2.4); FX.sparks(at, 10, [1, 0.75, 0.3], 9, 0.12); FX.flash(at, 0xffa040, 30, 0.12, 22); FX.star(at, 0xffe0a0, 2.6, 0.12); SFX.play('explosion', at, 0.5);
    const r = G.player.center().distanceTo(at); if (r < 7 && !G.player.dead) { G.player.damage(Math.round(16 * (1 - r / 8) * (G.difficultyDmg || 1)), at, G.player.center().sub(at).normalize(), null, true); G.shake = Math.max(G.shake, 0.35); }
  }, t * 1000);
}
function layoutM9B() {
  const W = G.world, rock = L.rock(), road = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 1 });
  // the canyon: broken walls either side of a winding floor, z 200 .. -40, then it opens onto the airbase plain
  const segs = [[200, 160, 50, 44], [160, 120, 44, 52], [120, 80, 54, 40], [80, 40, 46, 48], [40, 0, 40, 56], [0, -40, 50, 42]];
  for (const [z0, z1, h, w] of segs) { L.cliff(-w - 14, z1, -w, z0, h + rand(-4, 6)); L.cliff(w, z1, w + 14, z0, h + rand(-4, 6)); }
  // rock pillars and a natural arch to fly around and under
  for (const [x, z, s, h] of [[20, 140, 8, 22], [-16, 96, 7, 34], [24, 60, 9, 28], [-28, 20, 8, 40], [12, -12, 6, 30]]) L.cliff(x - s / 2, z - s / 2, x + s / 2, z + s / 2, h, { noBase: true });
  L.cliff(-24, 116, -18, 122, 30, { noBase: true }); L.cliff(18, 116, 24, 122, 30, { noBase: true }); W.addBox(0, 30, 119, 48, 6, 8, rock);
  // Red Ribbon supply road down the canyon floor, wrecks and burning trucks from the fighting
  const r = new THREE.Mesh(new THREE.PlaneGeometry(12, 250), road); r.rotation.x = -Math.PI / 2; r.position.set(0, 0.03, 80); W.root.add(r);
  for (const [x, z, a] of [[-6, 170, 0.4], [8, 132, -0.8], [-4, 86, 1.6], [10, 44, 0.2], [-8, 6, -0.4]]) { const m = W.addBox(x, 0, z, 3, 2.2, 6, L.metal([90, 40, 34])); m.rotation.y = a; W.fires.push({ p: V3(x, 2.6, z), s: 1.2, t: 0, smokeOnly: Math.random() < 0.4 }); }
  // the resistance line at the canyon mouth behind you: sandbags, a flag, two field guns
  L.blockade(-24, 176, 20, 'x', 1.8, 'sandbag'); L.blockade(24, 176, 20, 'x', 1.8, 'sandbag');
  for (const x of [-14, 14]) { W.addBox(x, 0, 180, 2, 1.2, 3, L.metal([70, 80, 60])); }
  // the airbase on the plain north of the canyon (z -40 .. -190): hangars, runway, revetments
  const hang = L.metal([120, 116, 108]); for (const [x, z] of [[-70, -90], [-70, -130], [70, -100], [70, -140]]) { W.addBox(x, 0, z, 24, 12, 30, hang); W.addBox(x, 12, z, 26, 1, 32, L.metal([150, 40, 30])); }
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(26, 150), new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.9 })); rw.rotation.x = -Math.PI / 2; rw.position.set(0, 0.04, -120); W.root.add(rw);
  for (let z = -50; z > -190; z -= 12) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 6), new THREE.MeshBasicMaterial({ color: 0xe8e0c0 })); s.rotation.x = -Math.PI / 2; s.position.set(0, 0.05, z); W.root.add(s); }
  for (const [x, z] of [[-34, -60], [34, -60], [-40, -160], [40, -160]]) L.blockade(x, z, 14, 'x', 2.4, 'sandbag');
  L.sign('SCARLET FIELD — RED RIBBON ARMY', V3(0, 14, -46), '#ff4030', 2);
}
export const M9B = { id: 'm9b', act: 3, title: 'Crimson Skies', loc: 'Scarlet Canyon', player: 'gunship', brief: 'General Hollis is fleeing Base Scarlet aboard the flying battleship Crimson Sovereign, carrying Project LAST LINE to Zorvath. Take the gunship you stole, fly the canyon, break the air defences and bring that ship down.',
  world: { theme: 'wasteland', sky: 'dusk', seed: 909, size: 200, war: 1, bare: true, terrain: false, fog: 0.0026, noPerimeter: false }, start: { pos: V3(0, 26, 186), yaw: 0 }, music: 'war', rrHostile: true,
  *script(c) {
    G.rrHostile = true;
    layoutM9B();
    const ext = stand('rrHeli', 1, -1.2);
    const extras = []; let wantGround = true;
    // ---------------- the war around you ----------------
    const war = Tasks.run((function* () {
      let tG = 0, tA = 2, tF = 1, tT = 0;
      while (true) {
        const dt = G.dt; yield null; if (G.state !== 'play' && G.state !== 'cutscene') continue;
        const P = c.P; if (!P) continue;
        // firefights on the canyon floor ahead: resistance on one bank, Red Ribbon on the other
        if (wantGround && (tG -= dt) <= 0) {
          tG = 3;
          for (let i = extras.length - 1; i >= 0; i--) { const a = extras[i]; if (a.dead || a.removed) { extras.splice(i, 1); continue; } if (flat(a.pos, P.pos) > 150) { a.remove(); extras.splice(i, 1); } }
          const na = extras.filter(a => a.team === 'ally').length, ne = extras.length - na;
          const z = clamp(P.pos.z - rand(30, 80), -180, 190), side = Math.random() < 0.5 ? 1 : -1;
          if (na < 6) for (let k = 0; k < 2; k++) { const a = spawn(pick(['resistance', 'resistance', 'gpOfficer', 'rrLoyal']), V3(side * rand(-36, -12), 0, z + rand(-6, 6)), { team: 'ally', leash: null }); a.extra = true; extras.push(a); }
          if (ne < 6) for (let k = 0; k < 2; k++) { const e = spawn(pick(['rrTrooper', 'rrTrooper', 'rrBazooka', 'rrRobot']), V3(side * rand(12, 36), 0, z + rand(-6, 6))); e.extra = true; extras.push(e); }
        }
        // tracer streams between the banks (cosmetic), and AA fire clawing at the sky
        if ((tT -= dt) <= 0) { tT = rand(0.08, 0.2); const z = P.pos.z - rand(20, 110), a = V3(rand(-36, -10), rand(0.8, 2), z), b = V3(rand(10, 36), rand(0.8, 2), z + rand(-10, 10)); if (Math.random() < 0.5) FX.tracer(a, b, 0xffd070, 0.05, 0.08); else FX.tracer(b, a, 0xff5040, 0.05, 0.08); if (Math.random() < 0.25) FX.sparks(b, 3, [1, 0.8, 0.4], 5); }
        if ((tF -= dt) <= 0) { tF = rand(0.6, 1.6); const ang = rand(0, 6.28), d = rand(90, 200), sky = V3(P.pos.x + Math.cos(ang) * d, rand(45, 110), P.pos.z + Math.sin(ang) * d); for (let k = 0; k < 4; k++) { const q = sky.clone().add(V3(rand(-10, 10), rand(-5, 5), rand(-10, 10))); setTimeout(() => { if (G.world) { FX.explosion(q, rand(1.5, 2.6), { silent: true, noDebris: true }); FX.puff(q, 3, [0.2, 0.2, 0.2], 2); } }, k * 140); } const g0 = V3(sky.x + rand(-30, 30), 0.5, sky.z + rand(-30, 30)); for (let k = 0; k < 3; k++) setTimeout(() => G.world && FX.tracer(g0, sky.clone().add(V3(rand(-8, 8), rand(-4, 4), rand(-8, 8))), 0xffc060, 0.06, 0.1), k * 90); }
        // dogfights and ki duels in the distance
        if ((tA -= dt) <= 0) {
          tA = rand(4, 8); const r = Math.random();
          if (r < 0.55) { const ang = rand(0, 6.28), y = rand(55, 120), from = V3(Math.cos(ang) * 420, y, Math.sin(ang) * 420), to = V3(-from.x + rand(-80, 80), y + rand(-20, 20), -from.z + rand(-80, 80)); const lead = Math.random() < 0.5 ? 'ff' : 'rr'; G.world.flyover({ faction: lead, from, to, speed: 85 }); const off = to.clone().sub(from).normalize().multiplyScalar(-26); G.world.flyover({ faction: 'gp', from: from.clone().add(off), to: to.clone().add(off), speed: 85 });
            Tasks.run((function* () { const dur = from.distanceTo(to) / 85; let t = 0, n = 0; while (t < dur) { t += G.dt; if (Math.random() < 0.15) { const k = t / dur, p = from.clone().lerp(to, k); FX.tracer(p.clone().add(off), p, 0x80e0ff, 0.12, 0.08); if (++n % 12 === 0 && Math.random() < 0.3) FX.explosion(p, 3, { silent: true }); } yield null; } })()); }
          else if (r < 0.8) G.world.skyDuel();
          else { const ang = rand(0, 6.28); G.world.beamClash(V3(Math.cos(ang) * 300, rand(70, 120), Math.sin(ang) * 300), V3(Math.cos(ang + 0.4) * 320, rand(70, 120), Math.sin(ang + 0.4) * 320), rand(2.5, 4), [0.4, 0.8, 1], [1, 0.3, 0.2], false); }
        }
      }
    })());
    // flak batteries: they track the gunship and throw bursts that explode near it
    const aa = []; const flak = Tasks.run((function* () {
      while (true) { yield 0.2; const P = c.P; if (!P || G.state !== 'play') continue;
        for (const s of aa) { if (s.dead) continue; const m = s.center().add(V3(0, 1, 0)); const d = m.distanceTo(P.center()); s.head.rotation.y = Math.atan2(P.pos.x - s.pos.x, P.pos.z - s.pos.z) + Math.PI;
          if (d < 150 && (s.cool = (s.cool ?? rand(0, 1.5)) - 0.2) <= 0 && G.world.lineOfSight(m, P.center())) { s.cool = rand(1.3, 2); for (let k = 0; k < 3; k++) setTimeout(() => { if (!s.dead && G.world && c.P) flakBurst(m, c.P); }, k * 140); } }
      }
    })());
    const done = () => { war.kill(); flak.kill(); ext.kill(); };
    yield* c.cine(function* (c) {
      yield* c.cam(V3(30, 18, 196), V3(14, 30, 190), V3(0, 26, 186), V3(0, 30, 120), 3.5);
      yield* c.say('voss', 'You actually got it off the pad. Kenji, you\'ve flown a gunship exactly once — in a simulator.');
      yield* c.say('kenji', 'Then this is my second time. Where\'s Hollis?');
      yield* c.say('voss', 'The Crimson Sovereign is spinning up at Scarlet Field, end of the canyon. He\'s taking LAST LINE to Zorvath. Flak lines the canyon. Our people are fighting down there the whole way — give them air cover.');
      yield* c.say('pilot', 'Galactic Patrol wing, on your flank. We\'ll keep their fighters busy up top. Good hunting, gunship.');
    });
    UI.banner('GUNSHIP', 'WASD fly · SPACE/CTRL climb/descend · LMB chain gun · RMB rockets · F flares · Q evade');
    c.music('war', 1);
    // ---------------- 1. flak batteries ----------------
    let aaLeft = 4;
    c.objective('Destroy the flak batteries', `${aaLeft} remaining — rockets (RMB) or the chain gun`);
    for (const p of [V3(-30, 0, 128), V3(30, 0, 104), V3(20, 22, 140), V3(-22, 0, 74)]) { const s = c.structure('aagun', p, { team: 'rr', hp: 650, label: 'FLAK', collide: false, onDestroy: () => { aaLeft--; UI.objectiveSub(`${aaLeft} remaining`); c.P.ult = Math.min(100, c.P.ult + 10); } }); s.mk = UI.marker(() => s.dead ? null : s.center().add(V3(0, 3, 0)), 'FLAK', '#ff6040'); aa.push(s); }
    L.group(['rrTrooper', 'rrBazooka', 'rrTrooper'], [V3(-26, 0, 132), V3(34, 0, 108), V3(-18, 0, 70)]);
    yield () => aaLeft <= 0;
    c.radio('voss', 'Canyon flak is down! Armour on the road — a whole column heading for our line!');
    // ---------------- 2. the armoured column, with helicopter escort ----------------
    let tanks = 0; const col = [];
    for (let i = 0; i < 6; i++) { const t = spawn('rrTank', V3((i % 2 ? 4 : -4), 0, 24 - i * 9), { goal: V3((i % 2 ? 4 : -4), 0, 176) }); t.onDeath = () => { tanks++; UI.objectiveSub(`${6 - tanks} tanks remaining`); }; col.push(t); tanks += 0; }
    const tmk = col.map(t => UI.marker(() => t.dead ? null : t.center().add(V3(0, 3, 0)), 'TANK', '#ff8040'));
    c.objective('Stop the armoured column', '6 tanks remaining — before they hit the resistance line');
    yield 3;
    c.radio('pilot', 'Red Ribbon gunships inbound on your altitude! Break and engage!');
    const helis = [];
    const heliWave = (n, at) => { for (let i = 0; i < n; i++) { const h = spawn(i % 3 === 2 ? 'rrDrone' : 'rrHeli', at.clone().add(V3(rand(-14, 14), rand(-4, 6), rand(-10, 10)))); h.aware = true; h.target = c.P; helis.push(h); } };
    heliWave(4, V3(0, 34, 20));
    let leaked = 0;
    yield () => { for (const t of col) if (!t.dead && !t.leaked && t.pos.z > 160) { t.leaked = true; leaked++; t.remove(); t.dead = true; UI.toast('A TANK REACHED THE LINE!', '#ff4040', 2); c.radio('voss', 'They\'re hitting our trench! Stop the rest!'); } if (leaked >= 3) { c.fail('The column broke through the resistance line.'); return true; } return tanks + leaked >= 6; };
    if (c.failed) { done(); return; }
    tmk.forEach(m => m.remove());
    heliWave(3, V3(-20, 40, -10));
    c.radio('voss', 'Column\'s burning. Our people are moving up the canyon behind you!');
    yield* c.cine(function* (c) {
      yield* c.cam(V3(40, 50, 30), V3(20, 44, 10), V3(0, 20, -20), V3(0, 10, -90), 3);
      c.radio('pilot', 'One of ours is hit — going down!'); G.world.shipCrash(V3(-34, 0, -70), 'gp', { from: V3(220, 140, -40), dur: 2.6 }); yield 3;
    });
    // ---------------- 3. the airbase: fuel and radar ----------------
    let fuel = 3, radarUp = true;
    c.objective('Hit Scarlet Field', 'Destroy the fuel tanks and the tracking radar');
    const sub = () => UI.objectiveSub(`FUEL TANKS: ${fuel} · RADAR: ${radarUp ? 'ONLINE' : 'DOWN'}`); sub();
    for (const p of [V3(-30, 0, -74), V3(-14, 0, -82), V3(26, 0, -70)]) { const s = c.structure('fueltank', p, { team: 'rr', hp: 700, label: 'FUEL', collide: true, onDestroy: s => { fuel--; sub(); FX.explosion(s.center(), 14); FX.sphereBlast(s.center(), 20, 0xffaa50, 0.8); SFX.play('bigExplosion', s.pos); G.world.fires.push({ p: s.pos.clone().setY(2), s: 3, t: 0 }); } }); s.mk = UI.marker(() => s.dead ? null : s.center().add(V3(0, 5, 0)), 'FUEL', '#ffb040'); }
    const rad = c.structure('radar', V3(44, 0, -96), { team: 'rr', hp: 900, label: 'RADAR', collide: true, onDestroy: () => { radarUp = false; sub(); } }); rad.mk = UI.marker(() => rad.dead ? null : rad.center().add(V3(0, 6, 0)), 'RADAR', '#ffb040');
    aa.push(c.structure('aagun', V3(-40, 0, -118), { team: 'rr', hp: 650, label: 'FLAK', collide: false }), c.structure('aagun', V3(40, 0, -130), { team: 'rr', hp: 650, label: 'FLAK', collide: false }));
    L.group(['rrTrooper', 'rrRobot', 'rrBazooka', 'rrTrooper', 'rrTank'], [V3(-20, 0, -64), V3(10, 0, -70), V3(30, 0, -90), V3(-40, 0, -100), V3(0, 0, -110)]);
    heliWave(3, V3(30, 36, -100));
    yield () => fuel <= 0 && !radarUp;
    // ---------------- 4. the Crimson Sovereign ----------------
    wantGround = true;
    c.music('boss', 1);
    yield* c.cine(function* (c) {
      const P = c.P.pos.clone();
      yield* c.cam(P.clone().add(V3(-20, 10, 30)), P.clone().add(V3(-10, 6, 18)), V3(0, 10, -170), V3(0, 50, -150), 4);
      yield* c.say('hollis', 'Private Akagi. You could have been an officer. Instead you\'ll be a smear on my hull.');
      yield* c.say('kenji', 'General, you sold the planet for a promotion. Land that ship.');
      yield* c.say('hollis', 'This is the Army now, boy. All guns — erase him.');
    });
    let dead = false, shield = null, drones = 0;
    const b = c.boss('rrBattleship', V3(0, 45, -150), { onDefeat: () => dead = true,
      onPhase: (b, i) => { if (i !== 1) return;
        b.invulnerable = true; c.radio('voss', 'Energy shield! Those escort drones are projecting it — take them out!');
        shield = new THREE.Mesh(new THREE.SphereGeometry(b.hitboxes[0].r * 1.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0x60d0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shield.position.y = b.model.height * 0.42; b.group.add(shield);
        for (let k = 0; k < 3; k++) { drones++; const d = spawn('rrHeli', b.pos.clone().add(V3(Math.cos(k * 2.1) * 26, -6, Math.sin(k * 2.1) * 26)), { hpMult: 2, name: 'SHIELD DRONE' }); d.body.tint.setRGB(0.7, 0.9, 1.4); d.aware = true; d.target = c.P; const mk = UI.marker(() => d.dead ? null : d.center().add(V3(0, 3, 0)), 'SHIELD DRONE', '#60d0ff');
          d.onDeath = () => { mk.remove(); drones--; if (drones <= 0) { b.invulnerable = false; if (shield) { b.group.remove(shield); shield = null; } FX.sphereBlast(b.center(), 30, 0x80e0ff, 0.6); UI.toast('SHIELD DOWN', '#80e0ff', 1.5); c.radio('pilot', 'Shield\'s down! Hit that bridge!'); } }; } } });
    const shieldFx = Tasks.run((function* () { while (!dead) { if (shield) { shield.material.opacity = 0.12 + 0.06 * Math.sin(G.time * 5); if (!b.attacking) b.anim = 'leap'; } yield null; } })());
    c.objective('Bring down the Crimson Sovereign', 'Rockets on the bridge — flares (F) against its missiles');
    yield () => dead;
    shieldFx.kill();
    yield 3.4;
    yield* c.cine(function* (c) {
      const P = c.P.pos.clone();
      yield* c.cam(P.clone().add(V3(10, 6, 20)), P.clone().add(V3(0, 4, 12)), b.pos.clone(), b.pos.clone().setY(2), 3);
      yield* c.say('quarro', 'Patrol cruiser has an escape pod in its tractor beam. General Hollis is under arrest. The LAST LINE drives are in Patrol custody.');
      yield* c.say('voss', 'Kenji... you flew a battleship into the ground. Get back here before you break something else.');
      yield* c.say('quarro', '...Bad news, everyone. Zorvath\'s flagship just entered low orbit over North City. He\'s coming down himself.');
    });
    done(); extras.forEach(a => a.removed || a.remove());
  } };

// ======================================================================= M10B
function layoutM10B() {
  const W = G.world, hull = L.metal([86, 76, 112], { metalness: 0.7 }), dark = L.metal([46, 40, 62], { metalness: 0.7 }), glow = new THREE.MeshBasicMaterial({ color: 0xc070ff });
  const Y = 100;
  // asteroid belt the array hides in: tumbling rocks with blocky colliders
  const rock = L.rock(); const rocks = [];
  for (let i = 0; i < 46; i++) {
    const s = rand(2, 9), p = V3(rand(-170, 170), Y + rand(-70, 70), rand(-170, 170)); if (Math.hypot(p.x, p.z - 170) < 30 || Math.hypot(p.x, p.z + 40) < 60) continue;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 1), rock); m.position.copy(p); m.scale.set(1, rand(0.6, 1), rand(0.7, 1.2)); m.rotation.set(rand(0, 3), rand(0, 3), 0); W.root.add(m);
    if (s > 4) W.addCollider(p.x - s * 0.6, p.y - s * 0.5, p.z - s * 0.6, p.x + s * 0.6, p.y + s * 0.5, p.z + s * 0.6);
    rocks.push({ m, sp: V3(rand(-0.3, 0.3), rand(-0.3, 0.3), 0) });
  }
  L.items.push({ done: false, update(dt) { for (const r of rocks) { r.m.rotation.x += r.sp.x * dt; r.m.rotation.y += r.sp.y * dt; } } });
  // the bombardment array: a hub with three long arms ending in the lance emitters, all pointing at Earth
  const hub = W.addBox(0, Y - 8, -40, 26, 16, 26, hull); W.addBox(0, Y + 8, -40, 14, 6, 14, dark);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(22, 1.2, 8, 48), dark); ring.rotation.x = Math.PI / 2; ring.position.set(0, Y, -40); W.root.add(ring);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 1.2), glow); l.position.set(Math.cos(a) * 22, Y + 1.2, -40 + Math.sin(a) * 22); W.root.add(l); }
  const arms = [[-60, -20], [60, -20], [0, -105]];
  for (const [x, z] of arms) {
    const len = Math.hypot(x, z + 40), mid = V3(x / 2, Y, (z - 40) / 2); const arm = new THREE.Mesh(new THREE.BoxGeometry(4, 3, len), hull); arm.position.copy(mid); arm.lookAt(V3(x, Y, z)); W.root.add(arm);
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(3, 6, 26, 10), dark); emitter.position.set(x, Y - 16, z); W.root.add(emitter);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 10), glowMat(0xc050ff)); tip.position.set(x, Y - 30, z); W.root.add(tip);
    W.addCollider(x - 4, Y - 30, z - 4, x + 4, Y - 3, z + 4);
  }
  W.addCollider(-13, Y - 16, -53, 13, Y + 11, -27);
  // a Frieza Force cruiser parked off the array, and the debris of the Patrol fleet it beat
  const cruiser = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), hull); body.scale.set(1.6, 0.45, 1.6); cruiser.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9050c0, emissive: 0x401870, roughness: 0.2 })); dome.position.y = 10; cruiser.add(dome);
  cruiser.position.set(140, Y + 60, -160); W.root.add(cruiser);
  for (let i = 0; i < 10; i++) { const d = W.addBox(rand(-150, 150), Y + rand(-50, 50), rand(-150, 150), rand(2, 6), rand(1, 3), rand(3, 9), L.metal([60, 60, 70]), { collide: false }); d.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); }
  return { arms };
}
export const M10B = { id: 'm10b', act: 3, title: 'Okran', loc: 'Low Orbit — Bombardment Array', player: 'saiyan', brief: 'Zorvath has ordered the orbital array to burn North City. One Saiyan who walked out on the Frieza Force is already up there. Play as Okran: break the picket, destroy the three lance capacitors, and face the Frost Demon who owns the guns.',
  world: { theme: 'orbit', sky: 'orbit', seed: 1050, size: 200, war: 0.35, bare: true, terrain: false, noGround: true, noPerimeter: true, fog: 0.0012, amb: 1.1 }, start: { pos: V3(0, 100, 170), yaw: 0 }, music: 'war', rrHostile: false,
  *script(c) {
    G.rrHostile = false;
    const lay = layoutM10B();
    const ext = stand('ffSoldier_8', 1.05);
    // everything up here flies, nothing casts a ground shadow
    const zeroG = Tasks.run((function* () { while (true) { for (const a of G.actors) if (!a.dead) { if (!a.fly) { a.fly = true; a.altitude = rand(-3, 3); } if (a.homeY == null) a.homeY = a.pos.y; a.body.shadow.visible = false; } yield null; } })());
    const done = () => { zeroG.kill(); ext.kill(); };
    const sq = (types, at, n, spread = 14) => { const out = []; for (let i = 0; i < n; i++) { const a = spawn(Array.isArray(types) ? pick(types) : types, at.clone().add(V3(rand(-spread, spread), rand(-6, 6), rand(-spread, spread)))); a.fly = true; a.homeY = a.pos.y; a.aware = true; a.target = c.P; out.push(a); } return out; };
    yield* c.cine(function* (c) {
      yield* c.cam(V3(30, 108, 196), V3(10, 104, 182), V3(0, 101, 170), V3(0, 95, -40), 4);
      yield* c.say('okran', 'Tarra. If you can hear this, little sister — the guns are charging. Three lances, all pointed at North City.');
      yield* c.say('tarra', 'Okran?! You were supposed to be dead! Or worse — still wearing their armour!');
      yield* c.say('okran', 'I still am. It fits. ...The picket is Kryost\'s. If I break his array, he comes himself. That\'s the plan.');
      yield* c.say('tarra', 'That\'s not a plan, that\'s a Saiyan. ...Give them hell, brother.');
    });
    UI.banner('OKRAN', 'Free flight: WASD + SPACE/CTRL · LMB ki blasts · hold RMB Kamehameha · hold G ki bomb · F dash-punch · Q flash-step · V rage');
    c.music('war', 1);
    // ---------------- 1. the picket ----------------
    c.objective('Break the Frieza Force picket', 'They fly as well as you do — keep moving');
    // (spawned at altitude by hand: the shared wave helper places troops on the ground grid, and there is no ground up here)
    const picket = [[V3(0, 100, 120), ['ffSoldier', 'ffSoldier', 'ffElite'], 8, null], [V3(-30, 112, 90), ['ffElite', 'ffHeavy', 'ffSoldier'], 8, ['okran', 'Heavies. Hit them with the bomb — hold G.']], [V3(30, 92, 70), ['ffSoldier', 'ffElite', 'ffElite', 'ffHeavy'], 9, ['tarra', 'More of them coming off the cruiser, Okran!']]];
    for (let i = 0; i < picket.length; i++) {
      const [at, types, n, say] = picket[i]; FX.kiBurst(at, [0.8, 0.4, 1], 30, 10, 0.5); sq(types, at, n, 16); if (say) c.radio(...say);
      UI.objectiveSub(`They fly as well as you do — keep moving — Wave ${i + 1} / ${picket.length}`); yield 2.5; yield* c.waitClear(90, 1);
    }
    // ---------------- 2. the lance capacitors, on a clock ----------------
    yield* c.cine(function* (c) {
      yield* c.cam(c.P.pos.clone().add(V3(-12, 4, 14)), c.P.pos.clone().add(V3(-6, 3, 8)), V3(0, 80, -40), V3(0, 70, -40), 3);
      for (const [x, z] of lay.arms) FX.chargeUp(() => V3(x, 70, z), 3, [0.8, 0.3, 1], 5);
      yield* c.say('okran', 'They\'re charging early. Each lance has a capacitor cage on the emitter. Pop all three.');
    });
    let caps = 3; const T0 = G.time, LIMIT = 170;
    for (const [x, z] of lay.arms) { const s = c.structure('lance', V3(x, 76, z), { team: 'ff', hp: 2600, label: 'CAPACITOR', collide: false, onDestroy: s => { caps--; FX.explosion(s.center(), 10); FX.sphereBlast(s.center(), 22, 0xd070ff, 0.8); SFX.play('bigExplosion', s.pos); } }); s.mk = UI.marker(() => s.dead ? null : s.center().add(V3(0, 5, 0)), 'CAPACITOR', '#c060ff'); sq(['ffSoldier', 'ffElite'], V3(x, 82, z), 3); }
    c.objective('Destroy the 3 lance capacitors', 'Before the array fires on North City');
    const reinf = Tasks.run((function* () { while (true) { yield 18; const p = c.P.pos.clone().add(V3(rand(-40, 40), rand(-10, 10), rand(-40, -20))); FX.kiBurst(p, [0.8, 0.4, 1], 20, 8, 0.4); sq(['ffSoldier', 'ffElite', 'ffHeavy'], p, 4); } })());
    G.world.flyover({ faction: 'ff', y: 160, speed: 50 });
    while (caps > 0) { const left = LIMIT - (G.time - T0); UI.objectiveSub(`CAPACITORS: ${caps} — FIRING IN <b>${Math.ceil(left)}s</b>`); if (left <= 0) { reinf.kill(); c.fail('The array fired. North City is gone.'); done(); return; } yield null; }
    reinf.kill();
    // ---------------- 3. Lord Kryost ----------------
    c.music('boss', 1);
    yield* c.cine(function* (c) {
      const P = c.P.pos.clone();
      const kp = V3(0, 104, -40);
      yield* c.cam(P.clone().add(V3(14, 5, 16)), P.clone().add(V3(8, 3, 10)), kp.clone().add(V3(0, 40, 0)), kp, 3);
      FX.sphereBlast(kp, 30, 0xd060ff, 1); SFX.play('bigExplosion'); G.shake = 1.2;
      yield* c.say('frostDemon', 'A Saiyan. In MY sky. Wearing MY uniform. Do you know what it costs to recalibrate a lance, monkey?');
      yield* c.say('okran', 'Less than it\'ll cost you to replace the governor.');
      yield* c.say('frostDemon', 'Hohoho... Zorvath promised me this planet as a garden. I think I\'ll start by pruning you.');
    });
    let dead = false;
    c.boss('frostDemon', V3(0, 104, -40), { onDefeat: () => dead = true });
    c.objective('Defeat Lord Kryost', 'Kamehameha (hold RMB) when he stops to charge — flash-step (Q) through his death balls');
    yield () => dead;
    yield 3;
    c.music('hope', 0.8);
    yield* c.cine(function* (c) {
      const P = c.P.pos.clone();
      yield* c.cam(P.clone().add(V3(0, 3, 12)), P.clone().add(V3(0, 2, 7)), P.clone().add(V3(0, 0, -20)), V3(0, -400, -300), 4);
      yield* c.say('okran', 'Array\'s dead. Kryost is dust. Tarra — the flagship\'s shields drew power from those lances. They\'re down to nothing.');
      yield* c.say('tarra', 'Then we board it. Tonight. ...Stay alive until I get there, big brother.');
      yield* c.say('okran', 'I\'ll keep the door open.');
    });
    done();
  } };
