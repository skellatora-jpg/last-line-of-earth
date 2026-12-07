// DOM UI: HUD, dialogue (portrait + typewriter + voice blips + subtitles), cutscene letterbox, menus.
import { G, Input, clamp, V3, Tasks, THREE } from './core.js';
import { SFX, blip, Audio, Music } from './audio.js';
import { portrait, castName } from './sprites.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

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
    $('hpbar').style.width = (P.hp / P.maxHp * 100) + '%'; $('hptext').textContent = Math.ceil(P.hp);
    $('shbar').style.width = Math.min(100, P.shield / P.maxShield * 100) + '%'; $('shbar').classList.toggle('over', P.shield > P.maxShield);
    $('kibar').style.width = (P.ki / P.maxKi * 100) + '%'; $('fuelbar').style.width = (P.fuel / P.maxFuel * 100) + '%';
    $('ultbar').style.width = P.ult + '%'; $('ultwrap').style.display = G.save.flags.ultimate ? '' : 'none'; $('ultwrap').classList.toggle('ready', P.ult >= 100);
    let pips = ''; for (let i = 0; i < P.maxDash; i++) pips += `<i class="${i < P.dashes ? 'on' : ''}"></i>`; $('dashes').innerHTML = pips;
    const W = this.weaponDefs[P.cur]; $('wname').textContent = W.name;
    $('ammo').textContent = W.ammo ? Math.floor(P.ammo[W.ammo] || 0) : '∞';
    $('charge').style.width = P.charge > 0 ? Math.min(100, P.charge / (W.charge || 1.5) * 100) + '%' : '0%';
    const sk = P.cur + '|' + P.weapons.length; if (sk !== this._sk) { this._sk = sk; $('slots').innerHTML = Object.keys(this.weaponDefs).sort((a, b) => this.weaponDefs[a].slot - this.weaponDefs[b].slot).map(w => `<i class="${w === P.cur ? 'on' : P.weapons.includes(w) ? 'own' : ''}">${this.weaponDefs[w].slot}</i>`).join(''); }
    this.hud.classList.toggle('low', P.hp / P.maxHp < 0.3); this.hud.classList.toggle('kifull', P.ki >= P.maxKi);
    $('lvl').textContent = 'LV ' + G.save.level;
    $('xpbar').style.width = (G.save.xp / this.xpFor(G.save.level) * 100) + '%';
    if (this.hitT > 0) { this.hitT -= G.dt; this.hitm.style.opacity = Math.min(1, this.hitT * 8); } else this.hitm.style.opacity = 0;
    this.cross.classList.toggle('charging', P.charge > 0);
    // damage direction indicators
    for (const d of this.dirs || []) { d.t -= G.dt; d.e.style.opacity = Math.max(0, d.t); const a = Math.atan2(d.p.x - P.pos.x, d.p.z - P.pos.z) - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)); d.e.style.transform = `translate(-50%,-50%) rotate(${-a}rad) translateY(-140px)`; if (d.t <= 0) d.e.remove(); }
    this.dirs = (this.dirs || []).filter(d => d.t > 0);
    this.updateMarkers(); this.updateBoss();
  },
  weaponChanged(id) { const e = $('wname'); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); },
  hitMarker(head, kill) { this.hitT = kill ? 0.35 : 0.15; this.hitm.className = kill ? 'kill' : head ? 'head' : ''; },
  damageDir(p) { const e = el('div', 'dmgdir'); this.dmgDirs.appendChild(e); (this.dirs = this.dirs || []).push({ e, p: p.clone(), t: 1 }); },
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
    for (const m of this.markerList) {
      const p = m.getPos(); if (!p) { m.e.style.display = 'none'; continue; } m.e.style.display = '';
      const v = p.clone().project(cam); const behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      if (behind) { x = w - x; y = h - 40; }
      x = clamp(x, 40, w - 40); y = clamp(y, 60, h - 60);
      m.e.style.transform = `translate(${x}px,${y}px)`; m.e.querySelector('em').textContent = Math.round(G.camera.position.distanceTo(p)) + 'm';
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
      acc += G.dt * cps; if (cine && skipKey()) { shown = text.length; skip = true; }
      while (acc >= 1 && shown < text.length) { acc--; const ch = text[shown++]; if (/[A-Za-z0-9]/.test(ch) && shown % 2 === 0) blip(speaker, ch); }
      tx.textContent = text.slice(0, shown); yield null;
    }
    tx.textContent = text;
    const hold = opts.hold ?? Math.max(1.2, text.length / 22);
    let t = 0; while (t < hold) { t += G.dt; if (cine && t > 0.15 && skipKey()) break; yield null; }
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
  *fadeTo(v, t = 0.6) { const s = parseFloat(this.fade.style.opacity || 0); let k = 0; while (k < 1) { k = Math.min(1, k + G.dt / t); this.fade.style.opacity = s + (v - s) * k; yield null; } },
  card(title, sub, dur = 3) { const c = $('card'); c.innerHTML = `<div class="ct">${title}</div><div class="cs">${sub}</div>`; c.classList.add('show'); setTimeout(() => c.classList.remove('show'), dur * 1000); },

  // ---------- Menus ----------
  openMenu(html, onBind) { this.menuEl.innerHTML = html; this.menuEl.style.display = ''; onBind && onBind(this.menuEl); this.menuEl.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => SFX.play('uiMove'))); },
  closeMenu() { this.menuEl.style.display = 'none'; this.menuEl.innerHTML = ''; },
  bindClicks(map) { for (const [id, fn] of Object.entries(map)) { const e = document.getElementById(id); if (e) e.onclick = () => { Audio.init(); SFX.play('uiOk'); fn(); }; } },
};
