// DOM UI: HUD, dialogue (portrait + typewriter + voice blips + subtitles), cutscene letterbox, menus.
import { G, Input, clamp, V3, Tasks, THREE } from './core.js';
import { SFX, blip, Audio, Music } from './audio.js';
import { portrait, castName } from './sprites.js';
import { UI_URLS, PORTRAIT_URLS } from './spriteAssets.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

const BOSS_CARD = {
  carrier: { tag: 'SIEGE-CLASS', unit: 'THREAT', pl: 'SIEGE-CLASS', col: '#d050ff' },
  kragg: { p: 'kragg_g', pl: 24000, col: '#ff7030' },
  hunter: { tag: 'PURSUIT UNIT', unit: 'ARMOR', pl: 'UNBREAKABLE', col: '#ff3020' },
  nyx: { p: 'nyx_g', pl: 31000, col: '#40ffe0' },
  oozaru: { p: 'gorrath', pl: 180000, col: '#ffcc30' },
  gunship: { tag: 'ORBITAL', unit: 'THREAT', pl: 'ORBITAL BOMBARDMENT', col: '#ff60ff' },
  voss: { p: 'voss2', pl: 19500, col: '#ffb040' },
  zorvath1: { p: 'zorvath_g', pl: 530000, col: '#c040ff' },
  reactor: { tag: 'CORE', unit: 'OUTPUT', pl: 'CRITICAL', col: '#c060ff' },
  zorvath2: { p: 'zorvath2_g', pl: 'SCOUTER OVERLOAD', col: '#ff40ff' },
};
export const UI = {
  init() {
    this.root = $('ui'); this.hud = $('hud'); this.menuEl = $('menu'); this.dlg = $('dialog'); this.toasts = $('toasts');
    this.cross = $('crosshair'); this.hitm = $('hitmarker'); this.dmgDirs = $('dmgdirs'); this.obj = $('objective'); this.bossEl = $('bossbar');
    this.markers = $('markers'); this.radio = $('radio'); this.lb = $('letterbox'); this.subs = $('subtitle'); this.bannerEl = $('banner'); this.fade = $('fade');
    this.markerList = [];
  },
  show(id, on) { $(id).style.display = on ? '' : 'none'; },
  // ---------- HUD ----------
  updateHUD() {
    const P = G.player; if (!P) return;
    // only touch the DOM when a value actually changed (these ran every frame and forced style/layout work)
    const C = this._hc || (this._hc = { el: {} }), E = id => C.el[id] || (C.el[id] = $(id));
    const wd = (id, v) => { v = Math.round(v * 5) / 5 + '%'; if (C['w' + id] !== v) { C['w' + id] = v; E(id).style.width = v; } };
    const tx = (id, v) => { if (C['t' + id] !== v) { C['t' + id] = v; E(id).textContent = v; } };
    const cl = (id, name, on) => { on = !!on; if (C[id + '.' + name] !== on) { C[id + '.' + name] = on; E(id).classList.toggle(name, on); } };
    wd('hpbar', P.hp / P.maxHp * 100); tx('hptext', Math.ceil(P.hp));
    wd('shbar', Math.min(100, P.shield / P.maxShield * 100)); cl('shbar', 'over', P.shield > P.maxShield);
    wd('kibar', P.ki / P.maxKi * 100);
    wd('ultbar', P.ult); { const d = G.save.flags.ultimate ? '' : 'none'; if (C.ultD !== d) { C.ultD = d; E('ultwrap').style.display = d; } } cl('ultwrap', 'ready', P.ult >= 100);
    let pips = ''; for (let i = 0; i < P.maxDash; i++) pips += `<i class="${i < P.dashes ? 'on' : ''}"></i>`; if (C.pips !== pips) { C.pips = pips; E('dashes').innerHTML = pips; }
    const W = P.weaponDef ? P.weaponDef() : this.weaponDefs[P.cur]; tx('wname', W.name);
    tx('ammo', W.ammo ? Math.floor(P.ammo[W.ammo] || 0) : '∞');
    wd('charge', P.charge > 0 ? Math.min(100, P.charge / (W.charge || 1.5) * 100) : 0);
    const sk = P.cur + '|' + P.weapons.length; if (sk !== this._sk && !P.weaponDef) { this._sk = sk; $('slots').innerHTML = Object.keys(this.weaponDefs).sort((a, b) => this.weaponDefs[a].slot - this.weaponDefs[b].slot).map(w => `<i class="${w === P.cur ? 'on' : P.weapons.includes(w) ? 'own' : ''}">${this.weaponDefs[w].slot % 10}</i>`).join(''); }
    { const low = P.hp / P.maxHp < 0.3, full = P.ki >= P.maxKi; if (C.low !== low) { C.low = low; this.hud.classList.toggle('low', low); } if (C.full !== full) { C.full = full; this.hud.classList.toggle('kifull', full); } }
    tx('lvl', 'LV ' + G.save.level);
    wd('xpbar', G.save.xp / this.xpFor(G.save.level) * 100);
    if (this.hitT > 0) { this.hitT -= G.dt; this.hitm.style.opacity = Math.min(1, this.hitT * 8); } else this.hitm.style.opacity = 0;
    this.cross.classList.toggle('charging', P.charge > 0);
    if ((this._aimN = (this._aimN || 0) + 1) % 4 === 0 && G.state === 'play' && G.combat && G.world) { const h = G.combat.hitscan(G.camera.position, P.forward(), 120, 'player', null), hot = !!(h.actor || h.boss || h.structure); if (hot !== this._hot) { this._hot = hot; this.cross.classList.toggle('hot', hot); } }
    // damage direction indicators
    for (const d of this.dirs || []) { d.t -= G.dt; d.e.style.opacity = Math.max(0, d.t); const a = Math.atan2(d.p.x - P.pos.x, d.p.z - P.pos.z) - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)); d.e.style.transform = `translate(-50%,-50%) rotate(${-a}rad) translateY(-140px)`; if (d.t <= 0) d.e.remove(); }
    this.dirs = (this.dirs || []).filter(d => d.t > 0);
    this.updateFrame(P, W);
    this.updateMarkers(); this.updateBoss(); this.updateMap();
    if (Input.hit('Tab') || Input.hit('KeyO')) this.remind();
    if (this.remT > 0) this.updateRemind();
  },
  // ---------- hand-drawn HUD frame: live read-outs over the art ----------
  updateFrame(P, W) {
    const f = this.hf || (this.hf = this.initFrame()); if (!f) return;
    const set = (k, v) => { if (f.last[k] !== v) { f.last[k] = v; f[k].textContent = v; } };
    const m = G.mission || {}; const num = (m.id || '').match(/^([ms])(\d+)$/);
    const stage = (m.stageNo ? 'STAGE ' + String(m.stageNo).padStart(2, '0') + ': ' : num ? (num[1] === 's' ? 'SIDE OP ' : 'STAGE ') + num[2].padStart(2, '0') + ': ' : '') + (m.title || '').toUpperCase();
    if (f.last.stage !== stage) { f.stage.style.fontSize = Math.min(2.51, 2.51 * 19 / Math.max(19, stage.length)) + 'vh'; }
    set('stage', stage); set('score', 'SCORE: ' + String(Math.floor((G.stats && G.stats.xp || 0) * 10)).padStart(7, '0'));
    // target read-out: the boss, else the nearest enemy that knows you are here
    let tgt = null, td = 1e9, aware = 0;
    for (const a of G.actors || []) { if (a.dead || !this.hostile || !this.hostile(a.team, 'player')) continue; const d = a.pos.distanceTo(P.pos); if (d < 45 && (a.aware || a.target)) aware++; if (d < 60 && d < td) { td = d; tgt = a; } }
    const boss = (G.bosses || []).find(b => !b.dead);
    set('target', boss ? 'TARGET POWER: ' + (boss.def.invulnerable ? '????' : Math.ceil(boss.hp)) : tgt ? 'TARGET POWER: ' + Math.round(tgt.maxHp * 22) : 'TARGET: NONE');
    const threat = boss || aware >= 5 ? 'HIGH' : aware >= 2 ? 'MED' : 'LOW';
    if (f.last.threat !== threat) { f.last.threat = threat; f.threat.innerHTML = `THREAT: <b class="${threat.toLowerCase()}">${threat}</b>`; }
    const dbs = (G.save.dragonBalls || []).join(','); if (f.last.db !== dbs) { f.last.db = dbs; for (let i = 0; i < 7; i++) f.db[i].classList.toggle('got', G.save.dragonBalls.includes(i + 1)); }
    set('ki', Math.round(P.ki / P.maxKi * 100) + '%'); f.kimask.style.width = (100 - P.ki / P.maxKi * 100) + '%';
    const power = Math.round((800 + G.save.level * 450) * (0.55 + 0.45 * P.hp / P.maxHp) * (1 + 0.4 * P.ki / P.maxKi));
    set('power', power.toLocaleString('en-US'));
    f.rage.style.width = P.ult + '%'; f.rageW.classList.toggle('ready', P.ult >= 100);
    set('hp', Math.max(0, Math.ceil(P.hp / P.maxHp * 100)) + '%'); set('armor', Math.ceil(P.shield / P.maxShield * 100) + '%');
    set('ammo', W.ammo ? (W.mag ? P.mag[P.cur] + ' / ' + Math.floor(P.ammo[W.ammo] || 0) : Math.floor(P.ammo[W.ammo] || 0)) : '∞');
    const cat = !W.ammo ? 'ki' : W.ammo === 'rockets' ? 'rockets' : (W.ammo === 'rifle' || W.ammo === 'shells') ? 'bullets' : 'plasma';
    if (f.last.cat !== cat) { f.last.cat = cat; for (const k in f.cats) f.cats[k].classList.toggle('on', k === cat); }
    set('wname', W.name.toUpperCase()); if (f.last.wicon !== P.cur) { f.last.wicon = P.cur; f.wicon.style.backgroundImage = !P.weaponDef && UI_URLS['wside_' + P.cur] ? `url(${UI_URLS['wside_' + P.cur]})` : 'none'; } f.reload.classList.toggle('on', P.reloadT > 0);
    let pips = ''; for (let i = 0; i < P.maxDash; i++) pips += `<i class="${i < P.dashes ? 'on' : ''}"></i>`; if (f.last.dash !== pips) { f.last.dash = pips; f.dash.innerHTML = pips; }
    f.root.classList.toggle('low', P.hp / P.maxHp < 0.3);
    // face: calm with the odd glance, shouting while firing hard, flinch on hits, bloodier as health drops
    if (P.hp < (f.lastHp ?? P.hp)) f.hitT = 0.45; f.lastHp = P.hp; f.hitT = Math.max(0, (f.hitT || 0) - G.dt);
    if (G.time > (f.glanceT || 0)) { f.glance = Math.random() < 0.55 ? 0 : Math.random() < 0.5 ? 1 : 2; f.glanceT = G.time + (f.glance ? 0.7 : 1.8 + Math.random() * 2); }
    const firing = G.time - P.lastShot < 0.2; f.fireHold = firing ? (f.fireHold || 0) + G.dt : 0;
    const r = P.hp / P.maxHp;
    f.deadT = P.dead ? (f.deadT || 0) + G.dt / Math.max(0.05, G.timeScale || 1) : 0;
    let face;
    if (P.faceSet) face = P.faceOverride && !P.dead && P.faceOverride() != null ? P.faceOverride() : P.dead ? 7 : r < 0.25 ? 6 : r < 0.5 ? 5 : f.hitT > 0 ? 4 : (f.fireHold > 0.7 || P.multiKill >= 2) ? 3 : f.glance;
    else { // the soldier's sheet: a row per health band (healthy, light, heavy, critical), a firing row and a K.O. row
      const tier = r >= 0.8 ? 0 : r >= 0.5 ? 1 : r >= 0.2 ? 2 : 3, hard = f.fireHold > 0.7;
      if (P.dead) face = 'r5' + Math.min(3, Math.floor(f.deadT / 0.3));                              // hat flies off, he goes down
      else if (f.hitT > 0) face = tier === 0 ? 'r11' : 'r' + tier + '3';                             // flinch
      else if (hard && tier < 2) face = 'r4' + [0, 1, 0, 2][Math.floor(G.time * 9) % 4];              // shouting over the gun, muzzle flash on his face
      else if (hard) face = 'r' + tier + '2';                                                        // too hurt to shout: teeth set
      else if (P.multiKill >= 2) face = tier === 0 ? 'r03' : tier === 1 ? 'r43' : 'r' + tier + '2';   // a grin when it goes well
      else face = 'r' + tier + (tier === 3 ? [0, 2, 1] : [0, 1, 2])[f.glance];
    }
    if (f.last.face !== (P.faceSet || '') + face) { f.last.face = (P.faceSet || '') + face; f.face.style.backgroundImage = `url(${UI_URLS[(P.faceSet || 'face_') + face] || UI_URLS['face_' + face] || UI_URLS.face_0})`; }
    f.face.classList.toggle('hit', f.hitT > 0.3);
  },
  initFrame() {
    const root = $('hudframe'); if (!root || !UI_URLS.hud_frame) return null;
    root.style.backgroundImage = `url(${UI_URLS.hud_frame})`;
    const g = id => $('hf-' + id); const radar = g('radar'); const mw = $('minimap'); if (mw) radar.appendChild(mw);
    return { root, last: {}, stage: g('stage'), score: g('score'), target: g('target'), threat: g('threat'), db: [0, 1, 2, 3, 4, 5, 6].map(i => g('db' + i)),
      ki: g('ki'), kimask: g('kimask').firstChild, face: g('face'), dash: g('dash'), power: g('power'), rage: g('rage').firstChild, rageW: g('rage'), hp: g('hp'), armor: g('armor'), ammo: g('ammo'),
      cats: { bullets: g('c-bullets'), plasma: g('c-plasma'), rockets: g('c-rockets'), ki: g('c-ki') }, wname: g('wname'), wicon: g('wicon'), reload: g('reload') };
  },
  // ---------- minimap: player-up radar. Static geometry is pre-rendered once per level, actors/markers drawn live ----------
  buildMapBase() {
    const W = G.world, S = W.S, ppm = 2, n = Math.ceil(S * 2 * ppm); const b = this.mapBase || (this.mapBase = document.createElement('canvas')); b.width = b.height = n; const x = b.getContext('2d');
    x.fillStyle = '#1a1632'; x.fillRect(0, 0, n, n); x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 1; for (let i = 0; i < n; i += 20 * ppm) { x.beginPath(); x.moveTo(i + .5, 0); x.lineTo(i + .5, n); x.moveTo(0, i + .5); x.lineTo(n, i + .5); x.stroke(); }
    const draw = (c, col) => { x.fillStyle = col; x.fillRect((c.min.x + S) * ppm, (c.min.z + S) * ppm, Math.max(1.5, (c.max.x - c.min.x) * ppm), Math.max(1.5, (c.max.z - c.min.z) * ppm)); };
    for (const c of W.colliders) { if (c.max.y > 150 || c.min.y > 2.5 || !c.terrain) continue; draw(c, c.max.y > 2 ? '#6b4a30' : '#4c3626'); }
    for (const c of W.colliders) { if (c.max.y > 150 || c.min.y > 2.5 || c.terrain) continue; const h = c.max.y - c.min.y; if (h < 0.5) continue; draw(c, h > 3 ? '#9a94c8' : '#5e5888'); }
    x.strokeStyle = '#ff7a1a'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, n - 3, n - 3);
    this.mapW = W; this.mapN = W.colliders.length; this.mapT = G.time + 1;
  },
  updateMap() {
    const c = this.mapC || (this.mapC = $('minimap')); if (!c || !G.world || !G.player) return; if ((this.mapF = (this.mapF || 0) + 1) % 2) return;
    const W = G.world, P = G.player, S = W.S; if (this.mapW !== W || (this.mapN !== W.colliders.length && G.time > this.mapT)) this.buildMapBase();
    const x = c.getContext('2d'), N = c.width, H = N / 2, R = 46, k = H / R, yaw = P.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw);
    x.imageSmoothingEnabled = false; x.fillStyle = '#0b0a12'; x.fillRect(0, 0, N, N);
    x.save(); x.translate(H, H); x.rotate(yaw); x.scale(k, k); x.translate(-P.pos.x, -P.pos.z); x.drawImage(this.mapBase, -S, -S, S * 2, S * 2); x.restore();
    const to = (wx, wz) => { const dx = (wx - P.pos.x) * k, dz = (wz - P.pos.z) * k; return [dx * cs - dz * sn, dx * sn + dz * cs]; }; // world -> map px relative to centre, player facing up
    const dot = (wx, wz, col, r, sq) => { const [a, b] = to(wx, wz); if (Math.abs(a) > H - 2 || Math.abs(b) > H - 2) return; x.fillStyle = '#0b0a12'; x.fillRect(Math.round(H + a - r - 1), Math.round(H + b - r - 1), r * 2 + 2, r * 2 + 2); x.fillStyle = col; x.fillRect(Math.round(H + a - r), Math.round(H + b - r), r * 2, r * 2); };
    for (const a of G.actors || []) { if (a.dead || a.removed) continue; const hs = this.hostile ? this.hostile(a.team, 'player') : false; if (hs && a.pos.distanceTo(P.pos) > R * 1.5) continue; dot(a.pos.x, a.pos.z, a.team === 'civ' ? '#e8e8f0' : hs ? '#ff3a2a' : '#4ab0ff', hs ? 2 : 1.5); }
    for (const st of G.structures || []) if (!st.dead && st.pos) dot(st.pos.x, st.pos.z, '#ff9a1a', 2.5);
    for (const b of G.bosses || []) if (!b.dead && b.pos) { const blink = Math.sin(G.time * 8) > 0; dot(b.pos.x, b.pos.z, blink ? '#ff3a2a' : '#ffe060', 3.5); }
    // doors: a bar in the key colour while shut, thin green once open
    for (const d of this.levelItems ? this.levelItems() : []) { if (!d.isDoor) continue; const [a, b] = to(d.x, d.z); if (Math.abs(a) > H - 4 || Math.abs(b) > H - 4) continue;
      x.save(); x.translate(H + a, H + b); x.rotate(yaw + (d.axis === 'x' ? 0 : Math.PI / 2)); const w = Math.max(6, d.width * k); x.fillStyle = '#0b0a12'; x.fillRect(-w / 2 - 1, -3, w + 2, 6); x.fillStyle = d.open ? '#40ff70' : d.hex; x.fillRect(-w / 2, d.open ? -1 : -2, w, d.open ? 2 : 4); x.restore(); }
    // objective markers: diamond, pinned to the rim with its own colour when out of range
    for (const m of this.markerList) { const p = m.getPos(); if (!p) continue; let [a, b] = to(p.x, p.z); const L = Math.hypot(a, b), lim = H - 7, out = L > lim; if (out) { a *= lim / L; b *= lim / L; }
      x.save(); x.translate(Math.round(H + a), Math.round(H + b)); x.rotate(Math.PI / 4); const r = out ? 3 : 4; x.fillStyle = '#0b0a12'; x.fillRect(-r - 1.5, -r - 1.5, r * 2 + 3, r * 2 + 3); x.fillStyle = m.e.style.color || '#ffd040'; x.fillRect(-r, -r, r * 2, r * 2); if (!out) { x.fillStyle = '#0b0a12'; x.fillRect(-1.5, -1.5, 3, 3); } x.restore(); }
    // north tick + player arrow
    const na = -sn * (H - 6), nb = -cs * (H - 6); x.font = 'bold 9px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#0b0a12'; x.fillText('N', H + na + 1, H + nb + 1); x.fillStyle = '#ffe9a0'; x.fillText('N', H + na, H + nb);
    x.fillStyle = '#0b0a12'; x.beginPath(); x.moveTo(H, H - 7); x.lineTo(H + 6, H + 6); x.lineTo(H, H + 3); x.lineTo(H - 6, H + 6); x.closePath(); x.fill();
    x.fillStyle = '#ffc83a'; x.beginPath(); x.moveTo(H, H - 5); x.lineTo(H + 4, H + 4); x.lineTo(H, H + 2); x.lineTo(H - 4, H + 4); x.closePath(); x.fill();
  },
  // ---------- objective reminder (TAB): re-announce the objective and point at the nearest marker for a few seconds ----------
  remind() {
    const ot = this.obj.querySelector('.ot'); if (!ot) return; const os = this.obj.querySelector('.os');
    this.obj.classList.remove('pulse'); void this.obj.offsetWidth; this.obj.classList.add('pulse'); SFX.play('objective');
    const r = $('remind'); r.innerHTML = `<div class="rt">OBJECTIVE</div><div class="ro">${ot.innerHTML}</div>${os ? `<div class="rs">${os.innerHTML}</div>` : ''}<div class="rd"></div>`; r.classList.add('show');
    this.remT = 5; this.updateRemind();
  },
  updateRemind() {
    this.remT -= G.dt; const r = $('remind'), ar = $('objarrow'), P = G.player; let best = null, bd = 1e9;
    for (const m of this.markerList) { const p = m.getPos(); if (!p) continue; const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d < bd) { bd = d; best = m; } }
    if (this.remT <= 0 || G.state !== 'play') { this.remT = 0; r.classList.remove('show'); ar.style.opacity = 0; return; }
    const rd = r.querySelector('.rd');
    if (best) { const p = best.getPos(); const a = Math.atan2(p.x - P.pos.x, p.z - P.pos.z) - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)); let rel = ((-a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      ar.style.opacity = Math.min(1, this.remT); ar.style.color = best.e.style.color || '#ffd040'; ar.style.transform = `translate(-50%,-50%) rotate(${-a}rad) translateY(-74px)`;
      const side = Math.abs(rel) < 0.35 ? 'AHEAD' : Math.abs(rel) > 2.6 ? 'BEHIND YOU' : rel > 0 ? 'TO YOUR RIGHT' : 'TO YOUR LEFT'; if (rd) rd.textContent = `${best.label ? best.label + ' — ' : ''}${Math.round(bd)}m ${side}`; }
    else { ar.style.opacity = 0; if (rd) rd.textContent = ''; }
  },
  weaponChanged(id) { const e = $('wname'); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); },
  hitMarker(head, kill) { this.hitT = kill ? 0.35 : 0.15; this.hitm.className = kill ? 'kill' : head ? 'head' : ''; },
  damageDir(p) { const e = el('div', 'dmgdir'); this.dmgDirs.appendChild(e); (this.dirs = this.dirs || []).push({ e, p: p.clone(), t: 1 }); },
  // anime boss warning: the camera zooms in on the boss, and a hazard-taped strip below it gives the name, title and a scouter reading
  bossCard(b) {
    const id = b.def.id, info = BOSS_CARD[id] || {}; if ((G.settings || {}).bossCards === false || G.state !== 'play') return;
    this._cards = this._cards || {}; if (this._cards[id] && G.time - this._cards[id] < 60) return; this._cards[id] = G.time;
    const ac = b.def.auraColor || [1, 0.35, 0.2], col = info.col || `rgb(${ac.map(v => Math.round(60 + v * 195)).join(',')})`;
    const p = info.p && PORTRAIT_URLS[info.p];
    const e = document.createElement('div'); e.className = 'bosscard'; e.style.setProperty('--bc', col);
    e.innerHTML = `<div class="bc-flash"></div><div class="bc-band bc-b1"></div><div class="bc-band bc-b2"></div><div class="bc-lines"></div>`
      + (p ? `<div class="bc-por"><img src="${p}"></div>` : `<div class="bc-por bc-lock"><i></i><i></i><b>${info.tag || 'TARGET'}</b></div>`)
      + `<div class="bc-txt"><div class="bc-vs">— WARNING —</div><div class="bc-name">${b.name || b.def.name}</div><div class="bc-sub">${b.sub || b.def.sub}</div><div class="bc-pl">${info.unit || 'POWER LEVEL'} <span>0</span></div></div>`;
    document.getElementById('game').appendChild(e); document.body.classList.add('carding');
    const pl = e.querySelector('.bc-pl span'), target = typeof info.pl === 'number' ? Math.round(info.pl * (b.cardScale || 1) / 100) * 100 : info.pl || 0, t0 = performance.now();
    const tick = () => { if (!e.isConnected) return; const k = Math.min(1, (performance.now() - t0 - 500) / 900);
      if (typeof target === 'string') pl.textContent = k < 1 ? String(Math.floor(Math.random() * 999999)).padStart(6, '0') : target;
      else pl.textContent = Math.max(0, Math.round(target * (1 - Math.pow(1 - k, 3)))).toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    SFX.play('sense'); SFX.play(typeof target === 'string' ? 'scouterBreak' : 'scouter'); setTimeout(() => SFX.play('distantBoom'), 380);
    const prev = G.timeScale; if (prev === 1) G.timeScale = 0.12;
    // zoom: turn the camera onto the boss and narrow the view so it fills the upper half of the screen, then ease back
    const cam = G.camera, zt0 = performance.now(), look = new THREE.Quaternion(), mine = new THREE.Quaternion(), mat = new THREE.Matrix4();
    G.camHook = () => {
      const t = (performance.now() - zt0) / 1000; if (t > 2.75 || b.dead || G.state !== 'play') { G.camHook = null; return; }
      const k0 = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (2.75 - t) / 0.45)), k = k0 * k0 * (3 - 2 * k0);
      const h = (b.model && b.model.height) || 3, c = b.center(), dist = Math.max(4, cam.position.distanceTo(c));
      const tgt = c.clone(); tgt.y -= h * 0.28;                       // aim a little low: the boss sits above the strip
      mine.copy(cam.quaternion); mat.lookAt(cam.position, tgt, cam.up); look.setFromRotationMatrix(mat); cam.quaternion.copy(mine).slerp(look, k);
      const base = (G.settings && G.settings.fov) || 95, zoom = Math.min(base, Math.max(7, 2 * Math.atan(h * 0.85 / dist) * 180 / Math.PI));
      cam.fov = base + (zoom - base) * k; cam.updateProjectionMatrix();
      if (G.player && G.player.vmRoot) G.player.vmRoot.visible = k < 0.05; if (G.player && G.player.hands) for (const n in G.player.hands) if (k >= 0.05) G.player.hands[n].visible = false;
    };
    setTimeout(() => { if (G.timeScale === 0.12) G.timeScale = 1; e.classList.add('out'); }, 2300);
    setTimeout(() => { e.remove(); document.body.classList.remove('carding'); }, 2800);
  },
  shout(text, color = '#ffe040') { // anime shout lettering that slams in near the crosshair
    const e = el('div', 'shout', text); e.style.color = color; this.hud.appendChild(e); setTimeout(() => e.remove(), 950);
  },
  toast(text, color = '#fff', dur = 1) {
    const e = el('div', 'toast', text); e.style.color = color; this.toasts.appendChild(e); setTimeout(() => e.classList.add('out'), dur * 1000); setTimeout(() => e.remove(), dur * 1000 + 400);
    while (this.toasts.children.length > 5) this.toasts.firstChild.remove();
  },
  xpPop(n) { this.toast('+' + n + ' XP', '#c8b040', 0.6); },
  banner(title, sub = '', dur = 3) {
    const b = this.bannerEl; b.innerHTML = `<div class="bt">${title}</div><div class="bs">${sub}</div>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('show'), dur * 1000);
  },
  objective(text, sub = '') { this.obj.innerHTML = text ? `<div class="ot">${text}</div>${sub ? `<div class="os">${sub}</div>` : ''}` : ''; if (text) { this.obj.classList.remove('pulse'); void this.obj.offsetWidth; this.obj.classList.add('pulse'); SFX.play('objective'); } },
  objectiveSub(sub) { const s = this.obj.querySelector('.os'); if (s) s.innerHTML = sub; else if (sub) this.obj.insertAdjacentHTML('beforeend', `<div class="os">${sub}</div>`); },
  // world-space objective markers
  marker(getPos, label = '', color = '#ffd040') { const e = el('div', 'marker', `<b></b><span>${label}</span><em></em>`); e.style.color = color; this.markers.appendChild(e); const m = { e, getPos, label }; this.markerList.push(m); return { remove: () => { e.remove(); this.markerList = this.markerList.filter(x => x !== m); }, set label(v) { e.querySelector('span').textContent = v; } }; },
  clearMarkers() { this.markerList.forEach(m => m.e.remove()); this.markerList = []; },
  updateMarkers() {
    const cam = G.camera; const w = innerWidth, h = innerHeight;
    const placed = []; // labels that land on top of each other get stacked, nearest marker keeps its spot
    const list = this.markerList.map(m => ({ m, p: m.getPos() })).sort((a, b) => (a.p ? cam.position.distanceTo(a.p) : 1e9) - (b.p ? cam.position.distanceTo(b.p) : 1e9));
    for (const { m, p } of list) {
      if (!p) { m.e.style.display = 'none'; continue; } m.e.style.display = '';
      const v = p.clone().project(cam); const behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const lo = h * 0.16, hi = h * 0.71; // between the top frame and the status panel: a marker never sits on the read-outs
      if (behind) { x = w - x; y = hi; }
      x = clamp(x, 60, w - 60); y = clamp(y, x < w * 0.34 || x > w * 0.72 ? h * 0.28 : lo, hi); const up = y > h * 0.5 ? -46 : 46;
      for (let k = 0; k < 6 && placed.some(q => Math.abs(q[0] - x) < 96 && Math.abs(q[1] - y) < 46); k++) y += up;
      placed.push([x, y]);
      m.e.style.transform = `translate(${x}px,${y}px)`; { const em = m.em || (m.em = m.e.querySelector('em')), dtx = Math.round(G.camera.position.distanceTo(p)) + 'm'; if (m.lastD !== dtx) { m.lastD = dtx; em.textContent = dtx; } }
    }
  },
  // ---------- Boss bar ----------
  setBoss(b, objectiveText) { this.hud.classList.toggle('boss', !!b); this.boss = b; this.bossObj = objectiveText; this.bossEl.style.display = b ? '' : 'none'; if (b) { $('bossname').textContent = b.name; $('bosssub').textContent = b.sub; } },
  updateBoss() {
    const b = this.boss; if (!b) return; if (b.dead && !this.bossObj) { this.setBoss(null); return; }
    const parts = b.hitboxes.filter(h => h.part); const partsAlive = parts.filter(h => !h.part.dead);
    let k = b.invulnerable ? 1 : b.hp / b.maxHp; if (parts.length && partsAlive.length && !b.def.ignorePartsBar) k = partsAlive.reduce((s, h) => s + h.part.hp / h.part.max, 0) / parts.length;
    $('bossfill').style.width = (clamp(k, 0, 1) * 100) + '%'; $('bossfill').classList.toggle('invuln', !!b.invulnerable);
    $('bossphase').textContent = this.bossObj ? this.bossObj() : b.invulnerable ? 'INVULNERABLE — COMPLETE THE OBJECTIVE' : partsAlive.length ? `${partsAlive.length} ${partsAlive[0].part.label}${partsAlive.length > 1 ? 'S' : ''} REMAINING` : (b.def.phases[b.phase] && b.def.phases[b.phase].title) || '';
  },
  // ---------- Dialogue ----------
  // Blocking line for scripts: yield* UI.say('voss', 'text')
  *say(speaker, text, opts = {}) {
    const cine = G.state === 'cutscene' || opts.cine;
    const box = cine ? this.subs : this.radio; box.style.display = '';
    const pic = portrait(speaker);
    box.innerHTML = `${pic ? `<img src="${pic}">` : ''}<div class="dl"><div class="sp">${castName(speaker)}${opts.radio ? ' <i>[RADIO]</i>' : ''}</div><div class="tx"></div></div>`;
    box.className = (cine ? 'subs' : 'radio') + (speaker === 'narrator' ? ' narr' : '');
    box.style.fontSize = (G.settings.subSize || 1) * 100 + '%';
    if (!G.settings.subtitles && !cine) box.style.visibility = 'hidden'; else box.style.visibility = '';
    if (opts.radio || !cine) SFX.play('radio');
    const tx = box.querySelector('.tx'); let shown = 0; let acc = 0; const cps = opts.cps || 42; let skip = false;
    const skipKey = () => Input.hit('Enter') || Input.hit('Space') || Input.mousePressed[0];
    while (shown < text.length) {
      acc += G.dt * cps; if (cine && (skipKey() || G.cineSkip)) { shown = text.length; skip = true; }
      while (acc >= 1 && shown < text.length) { acc--; const ch = text[shown++]; if (/[A-Za-z0-9]/.test(ch) && shown % 2 === 0) blip(speaker, ch); }
      tx.textContent = text.slice(0, shown); yield null;
    }
    tx.textContent = text;
    const hold = opts.hold ?? Math.max(1.2, text.length / 22);
    let t = 0; while (t < hold) { t += G.dt; if (cine && (G.cineSkip || (t > 0.15 && skipKey()))) break; yield null; }
    if (!opts.keep) box.style.display = 'none';
  },
  // Non-blocking radio chatter queue during gameplay
  radioQueue: [], radioBusy: false,
  chatter(speaker, text, opts = {}) {
    this.radioQueue.push([speaker, text, opts]);
    if (!this.radioBusy) { this.radioBusy = true; const self = this; Tasks.run((function* () { while (self.radioQueue.length) { const [s, t, o] = self.radioQueue.shift(); yield* self.say(s, t, Object.assign({ radio: true }, o)); yield 0.25; } self.radioBusy = false; })()); }
  },
  clearDialog() { this.radioQueue = []; this.radio.style.display = 'none'; this.subs.style.display = 'none'; },
  letterbox(on) { this.lb.classList.toggle('on', on); this.hud.classList.toggle('hidden', on); },
  setFade(v) { this.fade.style.opacity = v; },
  // story slides: painted stills over the black fade, under the subtitles; each one cross-fades in and drifts slowly (Ken Burns)
  story(src, dur = 9) {
    if (!this.storyEl) { const d = document.createElement('div'); d.id = 'story'; d.style.cssText = 'position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden;background:#000;opacity:0;transition:opacity 1s'; this.fade.parentNode.insertBefore(d, this.fade.nextSibling); this.storyEl = d; this.storyN = 0; }
    const d = this.storyEl, img = document.createElement('img'), dir = this.storyN++ % 2 ? -1 : 1; d.style.opacity = 1; img.src = src;
    img.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transform:scale(1.04) translateX(${-1.6 * dir}%);transition:opacity 1.2s ease, transform ${dur}s linear`;
    d.appendChild(img); requestAnimationFrame(() => requestAnimationFrame(() => { img.style.opacity = 1; img.style.transform = `scale(1.14) translateX(${1.6 * dir}%)`; }));
    setTimeout(() => { while (d.firstChild && d.firstChild !== img) d.removeChild(d.firstChild); }, 1400);
  },
  storyEnd() { const d = this.storyEl; if (!d) return; d.style.opacity = 0; setTimeout(() => { if (d.style.opacity === '0') d.innerHTML = ''; }, 1100); },
  *fadeTo(v, t = 0.6) { const s = parseFloat(this.fade.style.opacity || 0); let k = 0; while (k < 1) { k = Math.min(1, k + G.dt / t); this.fade.style.opacity = s + (v - s) * k; yield null; } },
  card(title, sub, dur = 3) { const c = $('card'); c.innerHTML = `<div class="ct">${title}</div><div class="cs">${sub}</div>`; c.classList.add('show'); setTimeout(() => c.classList.remove('show'), dur * 1000); },

  // ---------- Menus ----------
  openMenu(html, onBind) { this.menuEl.innerHTML = html; this.menuEl.style.display = ''; onBind && onBind(this.menuEl); this.menuEl.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => SFX.play('uiMove'))); },
  closeMenu() { this.menuEl.style.display = 'none'; this.menuEl.innerHTML = ''; },
  bindClicks(map) { for (const [id, fn] of Object.entries(map)) { const e = document.getElementById(id); if (e) e.onclick = () => { Audio.init(); SFX.play('uiOk'); fn(); }; } },
};
