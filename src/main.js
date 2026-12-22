// Bootstrap, main loop, game states and all menus.
import { THREE, G, Tasks, Input, initRenderer, applyQuality, V3, clamp, rand } from './core.js';
import { Audio, SFX, Music } from './audio.js';
import { FX } from './fx.js';
import { World } from './world.js';
import { Proj, Pickups, hostile } from './combat.js';
import { updateActors, clearActors, spawn as spawnActor } from './actors.js';
import { updateBosses, clearBosses } from './bosses.js';
import { Player, WEAPONS } from './player.js';
import { GunshipPlayer, SaiyanPlayer } from './pilots.js';
import { PRELUDES } from './preludes.js';
import { Progress, SKILLS, WISHES, DIFFICULTIES } from './progress.js';
import { UI } from './ui.js';
import { preloadSprites } from './sprites.js';
import { Level } from './level.js';
import { LightPool } from './lights.js';
import { Perf } from './perf.js';
import { Batch } from './batch.js';
import { initApkBanner } from './apkbanner.js';
import { TouchUI } from './touch.js';
import { titleLogoHTML, startTitleLogo } from './titlelogo.js';
import { trackerHTML, trackerBind, summon } from './shenron.js';
import { spawnBoss } from './bosses.js';
import { MISSIONS, SIDE_OPS, ENDLESS, BOSS_RUSH, INTEL, CODEX, Ctx } from './missions.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const newStats = () => ({ kills: 0, damageTaken: 0, dashes: 0, grapples: 0, shots: 0, hits: 0, senzu: 0, ults: 0, xp: 0, bossDamage: 0, civLost: 0, propsDestroyed: 0, deaths: 0 });

let missionTask = null, titleWorld = null, lastFrame = performance.now(), titleT = 0;

// ================================================================== BOOT
async function boot() {
  Progress.load(); TouchUI.defaults();
  initRenderer($('game')); applyQuality(G.settings.quality); LightPool.init(G.scene); Perf.init();
  Input.init(G.renderer.domElement); UI.init(); FX.init(); Proj.init(); TouchUI.init(); initApkBanner();
  G.hostile = hostile; G.stats = newStats();
  UI.weaponDefs = WEAPONS; UI.hostile = hostile; UI.levelItems = () => Level.items; UI.xpFor = l => Progress.xpFor(l);
  G.app = { missionFailed, missionComplete };
  G.onPlayerDeath = onPlayerDeath;
  Input.onUnlock = () => { if (G.state === 'play' || G.state === 'cutscene') pause(); };
  G.renderer.domElement.addEventListener('click', () => { if ((G.state === 'play' || G.state === 'cutscene') && !Input.locked) Input.lock(); });
  $('loadtxt').textContent = 'Loading sprites…';
  await preloadSprites();
  $('loading').style.display = 'none';
  buildTitleWorld(); titleScreen();
  const q = new URLSearchParams(location.search), st = q.get('stage');
  if (st) { const m = [...MISSIONS, ...SIDE_OPS, ENDLESS, BOSS_RUSH].find(x => x.id === st);
    if (m) { const go = () => { removeEventListener('pointerdown', go); removeEventListener('keydown', go); startMission(m); }; addEventListener('pointerdown', go); addEventListener('keydown', go); } }
  requestAnimationFrame(loop);
}

// ================================================================== LOOP
function loop(now) {
  requestAnimationFrame(loop);
  Perf.update(Math.max(0, (now - lastFrame) / 1000));
  let dt = Math.max(0, Math.min(0.05, (now - lastFrame) / 1000)); lastFrame = now; // never backwards: the loader may set the clock ahead of this frame
  if (G.state === 'paused' || (G.state === 'dead' && G.downed)) dt = 0; // down and deciding: the war waits
  if (G.hitStop > 0) { G.hitStop -= dt; dt *= 0.05; }
  // cutscenes: hold Space / Enter / click to fast-forward the whole scene (everything it sets up still happens)
  if (G.state === 'cutscene') {
    const held = Input.down('Space') || Input.down('Enter') || Input.mouse[0];
    G.skipHold = held ? (G.skipHold || 0) + dt : 0; if (G.skipHold > 0.6) G.cineSkip = true;
    const sh = document.getElementById('skipfill'); if (sh) sh.style.width = (G.cineSkip ? 100 : Math.min(100, (G.skipHold || 0) / 0.6 * 100)) + '%';
  } else { G.cineSkip = false; G.skipHold = 0; }
  dt *= G.timeScale; if (G.state === 'cutscene' && G.cineSkip) dt = 0.1; G.dt = dt; G.time += dt;
  const inGame = G.state === 'play' || G.state === 'cutscene' || G.state === 'dead';
  UI.hud.style.display = inGame || G.state === 'paused' ? '' : 'none';
  if (inGame) {
    if (Input.hit('Escape') && G.state !== 'dead') pause();
    Tasks.update(dt);
    if (G.player) {
      G.player.vmRoot.visible = G.state === 'play';
      if (!G.camOverride) G.player.update(dt);
      if (G.camHook && !G.camOverride) G.camHook(); // the boss warning's zoom
      if (G.wish === 'arsenal' && G.player.rocketMax) G.player.ammo.rockets = G.player.rocketMax; // the gunship's pods too
      // hard edge of the playable area: the perimeter walls are what you see, this is what guarantees nobody jumps,
      // jet-packs or flies out past them (or above the sky in the flying missions)
      if (G.world && G.state === 'play' && !G.player.dead) {
        const P = G.player, S = G.world.S - 1.2, v = P.vel; let out = false;
        if (P.pos.x > S) { P.pos.x = S; if (v && v.x > 0) v.x = 0; out = true; } else if (P.pos.x < -S) { P.pos.x = -S; if (v && v.x < 0) v.x = 0; out = true; }
        if (P.pos.z > S) { P.pos.z = S; if (v && v.z > 0) v.z = 0; out = true; } else if (P.pos.z < -S) { P.pos.z = -S; if (v && v.z < 0) v.z = 0; out = true; }
        const top = G.mission && G.mission.player ? 230 : 120; if (P.pos.y > top) { P.pos.y = top; if (v && v.y > 0) v.y = 0; out = true; }
        if (out && G.mission && G.mission.player && G.time > (G._edgeToast || 0)) { G._edgeToast = G.time + 3; UI.toast('EDGE OF THE BATTLE AREA — TURN BACK', '#ffb040', 1.2); }
      }
    }
    Level.update(dt); updateActors(dt); updateBosses(dt); Proj.update(dt); Pickups.update(dt); FX.update(dt);
    if (G.world) { G.world.updateEnv(); if (!G.world.terrainDone && G.mission && G.missionCtx && G.missionCtx.laidOut && (G.world.age = (G.world.age || 0) + dt) > 0.35) G.world.buildTerrain(); G.world.terrainCull(G.camera.position, G.state === 'cutscene'); }
    UI.updateHUD();
    if (G.save) G.save.playTime += dt;
  } else if (G.state !== 'paused') {
    if (G.player && G.player.vmRoot) G.player.vmRoot.visible = false;
    // title / menus: orbiting camera over the war-torn backdrop
    titleT += dt; Tasks.update(dt); if (titleWorld) { updateActors(dt); Proj.update(dt); } FX.update(dt);
    const c = G.camera; c.position.set(Math.sin(titleT * 0.04) * 27, 5.5 + Math.sin(titleT * 0.13) * 1.2, Math.cos(titleT * 0.04) * 27); c.lookAt(0, 3, 0); c.fov = 60; c.updateProjectionMatrix(); // low and close: the battle on the flat fills the frame
    if (G.world) G.world.updateEnv();
  }
  G.damageFlash = Math.max(0, G.damageFlash - dt * 1.5); G.healFlash = Math.max(0, G.healFlash - dt * 1.5);
  const u = G.post.uniforms; u.uTime.value = G.time; u.uDamage.value = G.damageFlash + (G.player && !G.player.dead && G.player.hp < G.player.maxHp * 0.3 && inGame ? 0.25 + 0.1 * Math.sin(G.time * 6) : 0); u.uHeal.value = G.healFlash;
  u.uBright.value = G.settings.brightness ?? 1;
  u.uAberr.value = G.player && G.player.dashT > 0 ? 0.6 : 0;
  Batch.update(dt); LightPool.update(G.camera);
  G.composer.render();
  Input.endFrame();
}

// ================================================================== WORLD / MISSION LIFECYCLE
function teardown() {
  Tasks.clear(); clearActors(); clearBosses(); Proj.clear(); Pickups.clear(); FX.reset(); UI.clearMarkers(); UI.clearDialog(); UI.setBoss(null); UI.objective('');
  UI.letterbox(false); UI.setFade(0); G.camOverride = false; G.camHook = null; G.missionCtx = null;
  if (G.player) { G.player.dispose(); G.player = null; }
  if (G.world) { G.world.dispose(); G.world = null; }
  titleWorld = null; Level.items = []; G.downed = false;
}
function buildTitleWorld() {
  teardown();
  G.world = titleWorld = new World({ theme: 'wasteland', sky: 'war', seed: 77, size: 90, war: 1, clear: [{ x: 0, z: 0, r: 40 }] });
  Tasks.run((function* () { while (true) { yield rand(5, 9); G.world.beamClash(V3(rand(-200, -120), rand(40, 90), rand(-300, -200)), V3(rand(120, 200), rand(40, 90), rand(-300, -200)), rand(3, 5), [1, 0.85, 0.3], [0.7, 0.3, 1], false); } })());
  titleBattle();
}
// The war itself, on the ground under the title: Red Ribbon armour, a gunship and infantry hold the west of the flat while the
// Frieza Force keeps coming from the east. These are the game's own units fighting with their own AI; each side is topped
// up from its own edge, so the fight never ends while a menu is open.
const TITLE_ARMY = [
  { side: -1, units: [['rrTank', 1], ['rrHeli', 1], ['rrRobot', 1], ['rrBazooka', 1], ['rrTrooper', 5]] },
  { side: 1, units: [['ffHeavy', 2], ['ffElite', 2], ['saibaman', 2], ['ffSoldier', 7]] }];
function titleBattle() {
  Audio.sfxScale = 0.3; Audio.applyVolumes(); // gunfire under the menu music, not over it
  const put = (type, side, far) => {
    const p = G.world.randomOpenPoint(side * (far ? rand(21, 25) : rand(7, 19)), rand(-17, 17), 0.5, 3);
    const a = spawnActor(type, p, { yaw: side < 0 ? -Math.PI / 2 : Math.PI / 2 }); a.titleSide = side; a.titleType = type; a.aware = true; return a;
  };
  for (const A of TITLE_ARMY) for (const [type, n] of A.units) for (let i = 0; i < n; i++) put(type, A.side, false);
  Tasks.run((function* () {
    while (true) {
      yield 1.2;
      for (const A of TITLE_ARMY) for (const [type, n] of A.units) {
        if (G.actors.filter(a => !a.dead && a.titleType === type).length < n) { put(type, A.side, true); break; } // one reinforcement per side per beat
      }
      // nobody in sight: close on the middle of the field instead of standing about
      for (const a of G.actors) if (!a.dead && !a.target && a.titleSide && Math.abs(a.pos.x) > 6) a.goal = V3(-a.titleSide * 4, 0, a.pos.z * 0.6);
    }
  })());
}

// Building a level takes a moment: say so on screen instead of freezing on the menu, then build once that has been drawn.
function startMission(m, opts = {}) {
  Audio.init(); if (G.state === 'loading') return; G.state = 'loading'; Input.lock(); UI.closeMenu();
  const L = $('loading'); L.style.display = ''; $('loadtxt').textContent = `DEPLOYING — ${m.title.toUpperCase()}`;
  requestAnimationFrame(() => setTimeout(() => { try { buildMission(m, opts); } catch (e) { console.error(e); buildTitleWorld(); mainMenu(); } finally { L.style.display = 'none'; lastFrame = performance.now(); } }, 30));
}
function buildMission(m, opts) {
  UI.closeMenu(); teardown(); Audio.sfxScale = 1; Audio.applyVolumes();
  G.mission = m; G.stats = newStats(); G.rrHostile = !!m.rrHostile; G.rrKillsCivs = false; G.timeScale = 1; G.downed = false; G.gravScale = 1; G.onSpotted = null; G.sightMult = 1; G.pickupFloat = !!m.player;
  Progress.applyDifficulty();
  G.world = new World(m.world); Level.reset();
  const PC = m.player === 'gunship' ? GunshipPlayer : m.player === 'saiyan' ? SaiyanPlayer : Player;
  G.player = new PC(m.start.pos, m.start.yaw || 0);
  G.state = 'play'; Input.lock();
  const c = new Ctx(m); G.missionCtx = c; c.t0 = G.time;
  const pre = !m.prologue && PRELUDES[m.id];
  if (!m.prologue) UI.card(m.title.toUpperCase(), (m.act ? `ACT ${['I', 'II', 'III'][m.act - 1]} — ` : '') + m.loc, pre ? 4 : 3.5);
  Music.play(m.music || 'war', 0.5);
  missionTask = Tasks.run((function* () {
    UI.setFade(1);
    if (pre) yield* c.cine(function* (c) { // the story so far, over a painting, before the mission's own opening
      UI.story(pre.arts[0], 15); yield 4.2;
      for (const [i, line] of pre.lines.entries()) { if (i === pre.lines.length - 1 && pre.arts[1]) UI.story(pre.arts[1], 10); yield* c.say('narrator', line, { hold: 2.4 }); }
      UI.storyEnd(); yield 0.9;
    });
    if (!m.prologue) yield* UI.fadeTo(0, 1.2);
    c.laidOut = true; // from here the mission has put its buildings down: hills and wall dressing may now fill what is left
    yield* m.script(c);
    yield () => G.state !== 'dead' || c.failed; // the last objective can finish while he is down: the result waits until he is up again
    if (!c.failed) missionComplete();
  })());
}

function missionFailed(reason) {
  if (G.state === 'debrief' || G.state === 'dead') return;
  G.state = 'dead'; Input.unlock(); SFX.play('alarm');
  Tasks.run((function* () { yield 1.2; deathMenu('MISSION FAILED', reason); })());
}
const canRise = m => !!m && !m.endless && m !== BOSS_RUSH; // the endless war and the boss rush are one life
function rise() {
  UI.closeMenu(); G.downed = false; G.state = 'play'; G.player.revive(); G.damageFlash = 0; G.healFlash = 0.8; Music.setIntensity(0.8); Input.lock();
  UI.toast('ON YOUR FEET, SOLDIER', '#a0ffb0', 1.4);
}
function onPlayerDeath() {
  G.stats.deaths++;
  const m = G.mission;
  if (m && m.endless) { const w = G.missionCtx.wave || 0; if (w > G.save.endless.best) G.save.endless.best = w; Progress.save(); }
  G.state = 'dead'; Music.setIntensity(0.2);
  const who = G.player; setTimeout(() => { if (G.state !== 'dead' || G.player !== who) return; G.downed = canRise(m); Input.unlock(); deathMenu(m && m.endless ? `FELL ON WAVE ${G.missionCtx.wave}` : 'YOU FELL', m && m.endless ? `Best: wave ${G.save.endless.best}` : pickDeathLine(), canRise(m)); }, 1800);
}
function pickDeathLine() { const L = ['"Get up, soldier. Earth\'s still counting on you." — Voss', '"A Saiyan gets stronger every time she falls. Try it." — Tarra', '"Patrol regulation 12: don\'t die. Try again." — Quarro', '"Breathe. Feel the line. Stand again." — Lin Shui']; return L[Math.floor(Math.random() * L.length)]; }

function missionComplete() {
  if (G.state === 'debrief') return;
  const m = G.mission, c = G.missionCtx; G.state = 'debrief'; Input.unlock();
  const time = G.time - c.t0, S = G.stats;
  const acc = S.shots ? S.hits / S.shots : 0;
  let score = (S.secrets || 0) * 750 + S.kills * 100 + Math.round(acc * 2000) + Math.max(0, 3000 - Math.round(time * 4)) - S.deaths * 1000 - S.civLost * 150 + (c.saved || G.missionCtx.saved || 0) * 200 + Math.round(S.damageTaken < 150 ? 1500 : 0);
  score = Math.max(0, Math.round(score * (DIFFICULTIES[G.settings.difficulty].dmg)));
  const rank = score > 9000 ? 'S' : score > 6500 ? 'A' : score > 4000 ? 'B' : score > 2000 ? 'C' : 'D';
  const xp = m.xp || 300 + (m.act || 1) * 100; Progress.addXP(xp, 'MISSION COMPLETE');
  let first = false;
  if (m.id && !m.endless) first = Progress.completeMission(m.id, { score, time, rank });
  if (SIDE_OPS.includes(m)) G.save.sideDone[m.id] = true;
  if (m === BOSS_RUSH) { const b = G.save.bossRush.best; if (b === null || time < b) G.save.bossRush.best = time; }
  Progress.save();
  Music.play('hope', 0.6);
  const idx = MISSIONS.indexOf(m), next = idx >= 0 ? MISSIONS[idx + 1] : null;
  const unlockNote = idx === 4 && first ? '<p class="gold">RESISTANCE OPS UNLOCKED — side missions available from the main menu.</p>' : idx === MISSIONS.length - 1 && first ? '<p class="gold">CAMPAIGN COMPLETE — Endless War, Boss Rush and Legendary difficulty unlocked.</p>' : '';
  UI.openMenu(`<div class="panel debrief"><h1>MISSION COMPLETE</h1><h3>${esc(m.title)}</h3>
    <div class="rank r${rank}">${rank}</div>
    <table class="stats"><tr><td>Time</td><td>${fmtTime(time)}</td></tr><tr><td>Kills</td><td>${S.kills}${S.enemies ? ` <small>(${Math.min(100, Math.round(S.kills / S.enemies * 100))}%)</small>` : ''}</td></tr>${S.secretsTotal ? `<tr><td>Secrets</td><td>${S.secrets} / ${S.secretsTotal}</td></tr>` : ''}<tr><td>Accuracy</td><td>${Math.round(acc * 100)}%</td></tr>
    <tr><td>Damage taken</td><td>${Math.round(S.damageTaken)}</td></tr>${c.saved !== undefined || G.missionCtx.saved !== undefined ? `<tr><td>Civilians saved</td><td>${c.saved ?? G.missionCtx.saved}</td></tr>` : ''}
    <tr><td>Score</td><td>${score}</td></tr><tr><td>XP earned</td><td>${S.xp}</td></tr></table>${unlockNote}
    <div class="row">${next ? '<button id="b_next" class="primary">NEXT MISSION ▶</button>' : ''}<button id="b_skills">SKILLS (${G.save.points} pts)</button><button id="b_menu">MAIN MENU</button></div></div>`,
    () => UI.bindClicks({ b_next: () => briefing(next), b_skills: () => skillsMenu(() => missionComplete_reopen(m, score, time, rank)), b_menu: () => { buildTitleWorld(); mainMenu(); } }));
  G._lastDebrief = [m, score, time, rank];
}
function missionComplete_reopen() { G.state = 'debrief'; const [m] = G._lastDebrief; const idx = MISSIONS.indexOf(m), next = idx >= 0 ? MISSIONS[idx + 1] : null; UI.openMenu(`<div class="panel"><h1>READY</h1><div class="row">${next ? '<button id="b_next" class="primary">NEXT MISSION ▶</button>' : ''}<button id="b_menu">MAIN MENU</button></div></div>`, () => UI.bindClicks({ b_next: () => briefing(next), b_menu: () => { buildTitleWorld(); mainMenu(); } })); }

// ================================================================== MENUS
function titleScreen() {
  G.state = 'title'; Music.stop();
  UI.openMenu(`<div class="title">
    ${titleLogoHTML()}
    <div class="press">CLICK TO BEGIN</div>
    <div class="fanfic">An unofficial, non-commercial <b>fan fiction</b> game. Dragon Ball is created by Akira Toriyama; all related names and concepts belong to their respective owners.<br>This project is not affiliated with or endorsed by them. Original characters and story.</div></div>`,
    el => { startTitleLogo(el); el.querySelector('.title').onclick = () => { Audio.init(); Audio.applyVolumes(); SFX.play('uiOk'); Music.play('menu', 0.5); mainMenu(); }; });
}
function mainMenu() {
  G.state = 'menu'; Music.play('menu', 0.45); // one menu theme for every menu screen
  const done = Object.keys(G.save.completed).length, campaignDone = !!G.save.completed.m12, sideUnlocked = !!G.save.completed.m8;
  const next = MISSIONS.find(m => !G.save.completed[m.id]) || MISSIONS[0];
  UI.openMenu(`<div class="panel main"><div class="logo small"><div class="l1">DRAGON BALL</div><div class="l2">LAST LINE OF EARTH</div></div>
    <div class="mm"><div class="col">
      <button id="b_cont" class="primary">${done ? 'CONTINUE — ' + esc(next.title) : 'NEW CAMPAIGN'}</button>
      <button id="b_camp">CAMPAIGN — MISSION SELECT</button>
      <button id="b_side" ${sideUnlocked ? '' : 'disabled'}>RESISTANCE OPS ${sideUnlocked ? '' : '🔒'}</button>
      <button id="b_end" ${campaignDone ? '' : 'disabled'}>ENDGAME ${campaignDone ? '' : '🔒'}</button>
      <button id="b_skills">SKILLS (${G.save.points} pts) — LV ${G.save.level}</button>
      <button id="b_arch">ARCHIVE</button>
      <button id="b_set">SETTINGS</button>
      <button id="b_stage">STAGE SELECT (TEST)</button>
    </div>${trackerHTML()}</div><div class="foot">Fan fiction · Made with free tools: Three.js, Blender, ComfyUI · Music generated locally with ACE-Step 1.5</div></div>`,
    el => { trackerBind(el); UI.bindClicks({ b_cont: () => briefing(next), b_camp: campaignMenu, b_side: sideMenu, b_end: endgameMenu, b_shen: shenron, b_skills: () => skillsMenu(mainMenu), b_arch: archive, b_set: () => settingsMenu(mainMenu), b_stage: stageSelect }); });
}
function campaignMenu() {
  let html = '<div class="panel wide"><h1>CAMPAIGN</h1><div class="missions">';
  let unlocked = true;
  for (const [i, m] of MISSIONS.entries()) {
    const b = G.save.best[m.id]; const can = unlocked || G.save.completed[m.id];
    if (i === 0 || m.act !== MISSIONS[i - 1].act) html += `<h2>ACT ${['I — LOYAL SOLDIER', 'II — DEFECTOR', 'III — LAST LINE'][m.act - 1]}</h2>`;
    html += `<button class="mis ${can ? '' : 'locked'}" data-i="${i}" ${can ? '' : 'disabled'}><b>${i + 1}. ${esc(m.title)}</b><span>${esc(m.loc)}</span>${b ? `<em class="r${b.rank}">${b.rank}</em>` : ''}</button>`;
    if (!G.save.completed[m.id]) unlocked = false;
  }
  html += '</div><div class="row"><button id="b_back">BACK</button></div></div>';
  UI.openMenu(html, el => { el.querySelectorAll('.mis').forEach(b => b.onclick = () => { SFX.play('uiOk'); briefing(MISSIONS[+b.dataset.i]); }); UI.bindClicks({ b_back: mainMenu }); });
}
// Test menu: every stage unlocked, and a link per stage (index.html?stage=<id>). There is no god mode.
function stageSelect() {
  const all = [...MISSIONS.map((m, i) => [m, `${i + 1}. ${m.title}`]), ...SIDE_OPS.map(m => [m, 'OPS — ' + m.title]), [ENDLESS, 'ENDLESS WAR'], [BOSS_RUSH, 'BOSS RUSH']];
  let html = `<div class="panel wide"><h1>STAGE SELECT</h1><p>Test any stage. Progress still saves. Direct link: <code>index.html?stage=m5</code></p>
    <div class="missions">`;
  all.forEach(([m, label], i) => { html += `<button class="mis" data-i="${i}"><b>${esc(label)}</b><span>${esc(m.loc || '')} · ${m.id}</span></button>`; });
  html += '</div><div class="row"><button id="b_back">BACK</button></div></div>';
  UI.openMenu(html, el => {
    el.querySelectorAll('.mis').forEach(b => b.onclick = () => { SFX.play('uiOk'); startMission(all[+b.dataset.i][0]); });
    UI.bindClicks({ b_back: mainMenu });
  });
}
function sideMenu() {
  let html = '<div class="panel wide"><h1>RESISTANCE OPS</h1><p>Optional operations. Earn XP, hunt Dragon Balls.</p><div class="missions">';
  SIDE_OPS.forEach((m, i) => { html += `<button class="mis" data-i="${i}"><b>${esc(m.title)}</b><span>${esc(m.loc)} — ${m.xp} XP</span>${G.save.sideDone[m.id] ? '<em>✓</em>' : ''}</button>`; });
  html += '</div><div class="row"><button id="b_back">BACK</button></div></div>';
  UI.openMenu(html, el => { el.querySelectorAll('.mis').forEach(b => b.onclick = () => { SFX.play('uiOk'); briefing(SIDE_OPS[+b.dataset.i]); }); UI.bindClicks({ b_back: mainMenu }); });
}
function endgameMenu() {
  const br = G.save.bossRush.best;
  UI.openMenu(`<div class="panel"><h1>ENDGAME</h1><div class="col">
    <button id="b_endless">ENDLESS WAR — best wave ${G.save.endless.best}</button>
    <button id="b_rush">BOSS RUSH — best ${br === null ? '—' : fmtTime(br)}</button>
    <p>Legendary difficulty: ${G.save.flags.legendary || G.save.completed.m12 ? 'unlocked in Settings' : 'locked'}</p>
    <button id="b_back">BACK</button></div></div>`, () => UI.bindClicks({ b_endless: () => briefing(ENDLESS), b_rush: () => briefing(BOSS_RUSH), b_back: mainMenu }));
}
function briefing(m) {
  G.state = 'menu';
  UI.openMenu(`<div class="panel brief"><div class="tag">${m.act ? `ACT ${['I', 'II', 'III'][m.act - 1]}` : 'OPERATION'}</div><h1>${esc(m.title)}</h1><h3>${esc(m.loc)}</h3><p>${esc(m.brief)}</p>
    <div class="diff">Difficulty: <b>${DIFFICULTIES[G.settings.difficulty].name}</b></div>
    <div class="controls">WASD move · SHIFT sprint · SPACE jump (again off a wall = wall-jump) · CTRL slide · Q dash · RMB grapple · LMB fire · F melee · G grenade · X kiai · V Last Line · 1-6 weapons · TAB objective · ESC pause</div>
    <div class="row"><button id="b_go" class="primary">DEPLOY ▶</button><button id="b_back">BACK</button></div></div>`,
    () => UI.bindClicks({ b_go: () => startMission(m), b_back: mainMenu }));
}
function pause() {
  if (G.state !== 'play' && G.state !== 'cutscene') return;
  G.prevState = G.state; G.state = 'paused'; Input.unlock(); Music.setIntensity(0.25);
  UI.openMenu(`<div class="panel"><h1>PAUSED</h1><h3>${esc(G.mission.title)}</h3><div class="col">
    <button id="b_res" class="primary">RESUME</button><button id="b_skills">SKILLS (${G.save.points} pts)</button><button id="b_set">SETTINGS</button>
    <button id="b_restart">RESTART MISSION</button><button id="b_quit">QUIT TO MENU</button></div></div>`,
    () => UI.bindClicks({ b_res: resume, b_skills: () => skillsMenu(pauseReopen), b_set: () => settingsMenu(pauseReopen), b_restart: () => startMission(G.mission), b_quit: () => { buildTitleWorld(); mainMenu(); } }));
}
function pauseReopen() { G.state = G.prevState || 'play'; pause(); } // back from Settings: still paused in whatever was running, cutscene included
function resume() { UI.closeMenu(); G.state = G.prevState || 'play'; Music.setIntensity(0.8); Input.lock(); }
function deathMenu(title, sub, up = false) {
  UI.openMenu(`<div class="panel death"><h1>${esc(title)}</h1><p>${esc(sub)}</p><div class="col">${up ? '<button id="b_up" class="primary">GET BACK UP</button><p class="note">Carry on from here. Costs 1000 score.</p>' : ''}<button id="b_retry" ${up ? '' : 'class="primary"'}>RESTART MISSION</button><button id="b_skills">SKILLS (${G.save.points} pts)</button><button id="b_quit">QUIT TO MENU</button></div></div>`,
    () => UI.bindClicks({ b_up: rise, b_retry: () => startMission(G.mission), b_skills: () => skillsMenu(() => deathMenu(title, sub, up)), b_quit: () => { buildTitleWorld(); mainMenu(); } }));
}
function skillsMenu(back) {
  const render = () => {
    let html = `<div class="panel wide"><h1>SKILLS</h1><p>Level ${G.save.level} · <b class="gold">${G.save.points}</b> skill points</p><div class="skills">`;
    for (const sk of SKILLS) {
      const r = Progress.skill(sk.id); const can = Progress.canBuy(sk); const locked = (sk.req && !Progress.skill(sk.req)) || (sk.reqFlag && !G.save.flags[sk.reqFlag]);
      html += `<div class="sk ${locked ? 'locked' : ''}"><div class="skn">${esc(sk.name)}</div><div class="pips">${'<i class="on"></i>'.repeat(r)}${'<i></i>'.repeat(sk.max - r)}</div><div class="skd">${esc(sk.desc)}${sk.req ? ` <em>Requires ${SKILLS.find(s => s.id === sk.req).name}.</em>` : ''}${sk.reqFlag ? ' <em>Unlocked by story.</em>' : ''}</div><button data-id="${sk.id}" ${can ? '' : 'disabled'}>${r >= sk.max ? 'MAX' : `BUY (${sk.cost})`}</button></div>`;
    }
    html += '</div><div class="row"><button id="b_respec">RESPEC</button><button id="b_back" class="primary">DONE</button></div></div>';
    UI.openMenu(html, el => { el.querySelectorAll('.sk button').forEach(b => b.onclick = () => { if (Progress.buy(b.dataset.id)) { applySkillsLive(); render(); } }); UI.bindClicks({ b_respec: () => { Progress.respec(); applySkillsLive(); render(); }, b_back: back }); });
  };
  render();
}
function applySkillsLive() {
  const P = G.player; if (!P) return; const s = k => P.skill(k);
  if (!P.weaponDef) { P.maxHp = 100 + 20 * s('vitality'); P.maxShield = 50 + 25 * s('shield'); P.maxDash = 2 + s('dash'); P.maxKi = 100 + 25 * s('ki'); } // the gunship and the Saiyan keep their own, larger, pools
  P.hp = Math.min(P.hp, P.maxHp);
}
function settingsMenu(back) {
  const S = G.settings; const legend = G.save.flags.legendary || G.save.completed.m12;
  const sl = (id, label, min, max, step) => `<label>${label}<input type="range" id="s_${id}" min="${min}" max="${max}" step="${step}" value="${S[id]}"><span id="v_${id}">${S[id]}</span></label>`;
  const ck = (id, label) => `<label>${label}<input type="checkbox" id="s_${id}" ${S[id] ? 'checked' : ''}></label>`;
  UI.openMenu(`<div class="panel wide settings"><h1>SETTINGS</h1><div class="grid">
    <div><h2>Audio</h2>${sl('master', 'Master', 0, 1, 0.05)}${sl('sfx', 'Effects', 0, 1, 0.05)}${sl('music', 'Music', 0, 1, 0.05)}${sl('voice', 'Voice blips', 0, 1, 0.05)}${ck('blips', 'Dialogue blips')}</div>
    <div><h2>Controls & View</h2>${sl('sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05)}${ck('invertY', 'Invert Y')}${sl('fov', 'Field of view', 70, 120, 1)}${sl('shake', 'Screen shake', 0, 1.5, 0.05)}</div>
    <div><h2>Display</h2><label>Quality<select id="s_quality"><option value="0">Low</option><option value="1">Medium</option><option value="2">High</option></select></label>${ck('autoQuality', 'Lower quality if it lags')}${sl('brightness', 'Brightness', 0.6, 1.8, 0.05)}${ck('subtitles', 'Radio subtitles')}${sl('subSize', 'Subtitle size', 0.7, 1.6, 0.05)}${ck('speedLines', 'Anime speed lines')}${ck('impactFlash', 'Impact flash frames')}${ck('bossCards', 'Boss intro cards')}</div>
    <div><h2>Gameplay</h2><label>Difficulty<select id="s_difficulty">${DIFFICULTIES.map((d, i) => `<option value="${i}" ${i === 3 && !legend ? 'disabled' : ''}>${d.name}${i === 3 && !legend ? ' (locked)' : ''}</option>`).join('')}</select></label>
      <button id="b_reset" class="danger">RESET ALL PROGRESS</button></div>
    </div><div class="row"><button id="b_back" class="primary">DONE</button></div></div>`,
    el => {
      el.querySelector('#s_quality').value = S.quality; el.querySelector('#s_difficulty').value = S.difficulty;
      el.querySelectorAll('input,select').forEach(inp => inp.oninput = inp.onchange = () => {
        const k = inp.id.slice(2); S[k] = inp.type === 'checkbox' ? inp.checked : inp.tagName === 'SELECT' ? +inp.value : +inp.value;
        const v = el.querySelector('#v_' + k); if (v) v.textContent = S[k];
        Audio.applyVolumes(); if (k === 'quality' || k === 'autoQuality') { Perf.reset(); applyQuality(S.quality); } if (k === 'difficulty') Progress.applyDifficulty(); Progress.save();
      });
      UI.bindClicks({ b_back: back, b_reset: () => { if (confirm('Erase all progress? This cannot be undone.')) { Progress.reset(); mainMenu(); } } });
    });
}
function archive() {
  let html = '<div class="panel wide"><h1>ARCHIVE</h1><div class="arch"><h2>Codex</h2>';
  for (const [t, d] of CODEX) html += `<details><summary>${esc(t)}</summary><p>${esc(d)}</p></details>`;
  html += `<h2>Recovered Intel (${G.save.intel.length}/${Object.keys(INTEL).length})</h2>`;
  for (const [id, it] of Object.entries(INTEL)) html += G.save.intel.includes(id) ? `<details><summary>${esc(it.title)}</summary><p>${esc(it.text)}</p></details>` : '<div class="lockedi">??? — undiscovered intel</div>';
  html += `<h2>Dragon Balls</h2><div class="dballs">${[1, 2, 3, 4, 5, 6, 7].map(n => `<span class="db ${G.save.dragonBalls.includes(n) ? 'on' : ''}">${'★'.repeat(n)}</span>`).join('')}</div>`;
  html += `<h2>Service Record</h2><p>Level ${G.save.level} · Play time ${fmtTime(G.save.playTime)} · Missions ${Object.keys(G.save.completed).length} · Endless best wave ${G.save.endless.best}</p>`;
  html += '</div><div class="row"><button id="b_back" class="primary">BACK</button></div></div>';
  UI.openMenu(html, () => UI.bindClicks({ b_back: mainMenu }));
}
function shenron() {
  summon(() => mainMenu()); // the menu's tracker shows the wish now in force
}

// dev helpers (console): DBG.start('m4'), DBG.god() (the automated tests' helper: it does nothing in the published game)
window.DBG = { Perf, applyQuality, Progress, LightPool, Batch, boss: spawnBoss, start: id => startMission([...MISSIONS, ...SIDE_OPS, ENDLESS, BOSS_RUSH].find(m => m.id === id)), god: () => { if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) G.player.maxHp = G.player.hp = 99999; }, G, UI, Level, FX, SFX, Pickups, Music, Input, WEAPONS, Audio, spawn: spawnActor, skip: () => { G.cineSkip = true; } };

boot().catch(e => { console.error(e); $('loadtxt').textContent = 'Failed to start: ' + e.message; });
// automated route test (dev): DBG.auto('m2') teleports to markers, kills hostiles, fast-forwards cutscenes; read DBG.H.log
DBG.H = { log: [] };
// dev: can a closed door be walked around? flood-fills the walkable grid from one side of every shut door to the other
DBG.probeDoors = () => {
  const W = G.world, doors = Level.items.filter(i => i.isDoor), res = [];
  const added = doors.map(o => o.col).filter(c => !W.colliders.includes(c)); for (const c of added) W.colliders.push(c); W.gridDirty = true;
  const p = V3(), s1 = (px, pz) => { if (Math.abs(px) > W.S - 1.2 || Math.abs(pz) > W.S - 1.2) return true; p.set(px, 0.7, pz); if (W.solidAt(p)) return true; p.y = 1.6; return !!W.solidAt(p); };
  const sol = (px, pz) => s1(px, pz) || s1(px + 0.33, pz) || s1(px - 0.33, pz) || s1(px, pz + 0.33) || s1(px, pz - 0.33);
  for (const d of doors) {
    if (d.open) continue; const ax = d.axis === 'x' ? 1 : 0, az = 1 - ax, A = [Math.round(d.x + az * 3), Math.round(d.z + ax * 3)], B = [Math.round(d.x - az * 3), Math.round(d.z - ax * 3)];
    const seen = new Map([[A[0] * 4096 + A[1], -1]]), q = [A]; let f = -1;
    for (let qi = 0; qi < q.length && q.length < 90000; qi++) { const [cx, cz] = q[qi]; if (cx === B[0] && cz === B[1]) { f = qi; break; } for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (cx + dx) * 4096 + cz + dz; if (seen.has(k) || sol(cx + dx, cz + dz) || sol(cx + dx * 0.5, cz + dz * 0.5)) continue; seen.set(k, qi); q.push([cx + dx, cz + dz]); } }
    let path = ''; if (f >= 0) { const pts = []; for (let i = f; i >= 0; i = seen.get(q[i][0] * 4096 + q[i][1])) pts.push(q[i].join(',')); path = pts.filter((_, i) => i % 5 === 0).join(' '); }
    res.push(`door@${d.x},${d.z}: ${f >= 0 ? 'LEAK ' + path : 'ok'}`);
  }
  for (const c of added) W.colliders.splice(W.colliders.indexOf(c), 1); W.gridDirty = true; return res;
};
DBG.auto = (id, o = {}) => {
  const H = DBG.H; H.log = []; H.last = ''; H.t0 = performance.now(); H.done = false; H.o = o;
  startMission([...MISSIONS, ...SIDE_OPS, ENDLESS, BOSS_RUSH].find(m => m.id === id));
  clearInterval(H.iv);
  H.iv = setInterval(() => {
    try {
      const t = ((performance.now() - H.t0) / 1000).toFixed(0);
      if (G.state === 'menu' || G.state === 'debrief') { if (!H.done) { H.done = true; H.log.push(t + 's END state=' + G.state); } return; }
      if (!G.player || G.state === 'loading') return;
      const txt = $('objective').innerText.replace(/\n/g, ' | ');
      if (txt.split(' | ')[0] !== H.last) { H.last = txt.split(' | ')[0]; H.log.push(t + 's ' + txt); }
      G.timeScale = G.state === 'cutscene' ? 4 : (o.speed || 2);
      G.player.maxHp = G.player.hp = 99999;
      if (G.state !== 'play') return;
      ['red', 'blue', 'yellow'].forEach(k => G.keys.add(k));
      if (o.kill !== false) for (const a of G.actors) if (!a.dead && hostile(a.team, 'player') && a.team !== 'civ') a.damage(99999, a.center(), null, null, 'beam');
      for (const s of (G.structures || [])) if (!s.dead && s.team !== 'ally' && !s.invuln && s.team !== 'none' && s.pos.distanceTo(G.player.pos) < 16) s.damage(99999, s.center());
      if (o.boss !== false) for (const b of G.bosses) if (!b.dead && !b.def.invulnerable && !b.invulnerable) { b._t0 = b._t0 || G.time; if (G.time - b._t0 > 3) b.die(); }
      const m = o.tp !== false && (UI.markerList.find(m => m.getPos() && /KEY/.test(m.label)) || [...UI.markerList].reverse().find(m => m.getPos()));
      if (m) { let p = m.getPos();
        // a shut door between us and the marker: stand at its near face (it opens on approach) instead of warping through
        const pp = G.player.pos, door = Level.items.find(d => { if (!d.isDoor || d.open || Math.hypot(d.x - p.x, d.z - p.z) > 16) return false; const ax = d.axis === 'x'; return Math.sign(ax ? pp.z - d.z : pp.x - d.x) !== Math.sign(ax ? p.z - d.z : p.x - d.x) && Math.abs(ax ? p.x - d.x : p.z - d.z) < d.width; });
        if (door) { const ax = door.axis === 'x'; const side = Math.sign(ax ? G.player.pos.z - door.z : G.player.pos.x - door.x) || 1; p = V3(ax ? door.x : door.x + side * 2.5, 0, ax ? door.z + side * 2.5 : door.z); }
        if (G.player.pos.distanceTo(G.mission && G.mission.player ? p.clone().setY(Math.max(4, p.y - 4)) : p.clone().setY(G.player.pos.y)) > 2.5) { G.player.pos.set(p.x, G.mission && G.mission.player ? Math.max(4, p.y - 4) : G.world.groundHeightAt(p.x, p.z, p.y - 1), p.z); G.player.vel.set(0, 0, 0); }
        for (const dd of G.world.destructibles) if (dd.explosive && dd.hp > 0 && dd.pos.distanceTo(p) < 5) G.world.destroyProp(dd); }
    } catch (e) { H.log.push('ERR ' + e.message); }
  }, 250);
};
