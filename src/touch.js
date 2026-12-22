// Touch controls for phones and tablets (the Android app, or a phone browser). Nothing here changes how the game reads
// input: the stick and buttons write into the same Input state the keyboard and mouse do.
//   left side   — floating stick: move; pushed to the rim while going forward = sprint
//   right side  — drag anywhere to aim; FIRE and the secondary button also aim while held
//   buttons     — relabelled for the vehicle you are in (on foot / gunship / Saiyan flight)
// Only switched on for a touch-first device (or ?touch=1 for testing; ?touch=0 forces it off).
import { G, Input } from './core.js';
import { UI } from './ui.js';
import { GunshipPlayer, SaiyanPlayer } from './pilots.js';

const q = location.search;
export const isTouch = /[?&]touch=0/.test(q) ? false : /[?&]touch=1/.test(q) ? true
  : navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

// id: [input, on foot, gunship, Saiyan] — a null label hides the button in that mode. Positions are in vh from the bottom-right corner.
const BTN = {
  fire:   { m: 0, lab: ['FIRE', 'GUNS', 'BLAST'], r: 8, b: 27, s: 25, aim: true, big: true },
  alt:    { m: 2, lab: ['GRAPPLE', 'ROCKETS', 'KAME'], r: 35, b: 46, s: 15, aim: true },
  jump:   { k: 'Space', lab: ['JUMP', 'UP', 'UP'], r: 36, b: 25, s: 18 },
  crouch: { k: 'ControlLeft', lab: ['SLIDE', 'DOWN', 'DOWN'], r: 56, b: 25, s: 15 },
  dash:   { k: 'KeyQ', lab: ['DASH', 'EVADE', 'STEP'], r: 52, b: 43, s: 14 },
  reload: { k: 'KeyR', lab: ['RELOAD', null, null], r: 8, b: 55, s: 13 },
  melee:  { k: 'KeyF', lab: ['MELEE', 'FLARES', 'PUNCH'], r: 23, b: 62, s: 13 },
  nade:   { k: 'KeyG', lab: ['NADE', null, 'BOMB'], r: 38, b: 64, s: 13 },
  ult:    { k: 'KeyV', lab: ['LAST LINE', 'ULT', 'RAGE'], r: 8, b: 71, s: 13, gold: true },
  kiai:   { k: 'KeyX', lab: ['KIAI', null, null], r: 53, b: 60, s: 12 },
};
const press = k => { if (!Input.keys[k]) Input.pressed[k] = true; Input.keys[k] = true; };
const release = k => { Input.keys[k] = false; Input.released[k] = true; };
// keyboard wording in hints and briefings, reworded for the on-screen buttons
const WORDS = [
  [/WASD move · SHIFT sprint · SPACE jump \(again off a wall = wall-jump\).*ESC pause/, 'LEFT STICK move (push to the rim to sprint) · DRAG the right side to aim · FIRE · JUMP (again off a wall = wall-jump) · SLIDE · DASH · GRAPPLE · MELEE · NADE · ◀ ▶ change weapon'],
  [/WASD move · SHIFT sprint · SPACE jump · CTRL slide · Q dash · RMB grapple/, 'LEFT STICK move, push to the rim to sprint · DRAG right side to aim · JUMP · SLIDE · DASH · GRAPPLE'],
  [/WASD fly · SPACE\/CTRL climb\/descend · LMB chain gun · RMB rockets · F flares · Q evade/, 'STICK fly · UP / DOWN climb and descend · GUNS · ROCKETS · FLARES · EVADE'],
  [/Free flight: WASD \+ SPACE\/CTRL · LMB ki blasts · hold RMB Kamehameha · hold G ki bomb · F punch · Q flash-step · V rage/, 'Free flight: STICK + UP / DOWN · BLAST · hold KAME · hold BOMB · PUNCH · STEP · RAGE'],
  [/Sprint, then CTRL to slide/, 'Sprint, then SLIDE to slide'], [/\(hold RMB\)/, '(hold KAME)'], [/\(RMB\)/, '(ROCKETS)'], [/flash-step \(Q\)/, 'flash-step (STEP)'],
  [/the LAST LINE \[V\]/, 'the LAST LINE button'], [/CLICK TO BEGIN/, 'TAP TO BEGIN'], [/Mouse sensitivity/, 'Aim sensitivity'], [/HOLD SPACE TO SKIP/, 'HOLD THE SCREEN TO SKIP'], [/ \[[XV]\]/, ''],
];
const tx = s => { if (typeof s !== 'string') return s; for (const [a, b] of WORDS) s = s.replace(a, b); return s; };

export const TouchUI = {
  on: isTouch, mode: -1,
  // first run on a phone: start on Medium quality (the player can raise it in Settings)
  defaults() { if (!isTouch || G.settings.touchInit) return; G.settings.touchInit = true; G.settings.quality = Math.min(G.settings.quality, 1); },
  init() {
    if (!isTouch) return;
    document.body.classList.add('touch');
    // no pointer lock on a touch screen: the game is simply "locked" while it is being played
    Input.lock = () => { Input.locked = true; }; Input.unlock = () => { Input.locked = false; };
    for (const f of ['openMenu', 'banner', 'toast', 'objective', 'objectiveSub']) { const o = UI[f]; UI[f] = function (a, ...r) { return o.call(this, tx(a), ...(f === 'openMenu' ? r : r.map(tx))); }; }
    const sk = document.getElementById('skiphint'); if (sk && sk.firstChild) sk.firstChild.nodeValue = 'HOLD THE SCREEN TO SKIP';
    const st = document.createElement('style');
    st.textContent = `body.touch #hud #slots { display:none; } body.touch #hud #objective { top:21.5vh; }
      body.touch, body.touch * { touch-action:none; -webkit-tap-highlight-color:transparent; -webkit-touch-callout:none; }
      body.touch #menu, body.touch #menu * { touch-action:pan-y; }
      #touch { position:fixed; inset:0; z-index:1; display:none; user-select:none; -webkit-user-select:none; font-family:var(--fh, sans-serif); }
      #touch .tb { position:absolute; border-radius:50%; display:flex; align-items:center; justify-content:center; text-align:center; color:#fff; font-weight:800; font-size:2.9vh; letter-spacing:.03em; line-height:1.05;
        background:rgba(18,22,34,.42); border:.45vh solid rgba(255,255,255,.62); text-shadow:0 .2vh .4vh #000; box-sizing:border-box; }
      #touch .tb.big { font-size:3.6vh; border-color:rgba(255,176,32,.85); background:rgba(255,140,20,.22); } #touch .tb.gold { border-color:rgba(255,214,64,.8); }
      #touch .tb.on { background:rgba(255,176,32,.55); transform:scale(.94); } #touch .tb.dim { opacity:.32; }
      #touch #t_top { position:absolute; left:0; right:0; top:calc(10.5vh + env(safe-area-inset-top)); display:flex; justify-content:center; gap:1.6vh; pointer-events:none; }
      #touch .tp { pointer-events:auto; height:9.5vh; min-width:10vh; padding:0 1.8vh; border-radius:1.4vh; display:flex; align-items:center; justify-content:center; color:#fff; font:800 3vh system-ui,sans-serif; white-space:nowrap;
        background:rgba(18,22,34,.42); border:.35vh solid rgba(255,255,255,.4); box-sizing:border-box; }
      #touch.one .tw, #touch.fly .tw { display:none; } body.touch #objective .ot::after { content:none; }
      #touch #t_base { position:absolute; width:30vh; height:30vh; margin:-15vh 0 0 -15vh; border-radius:50%; border:.45vh solid rgba(255,255,255,.4); background:rgba(18,22,34,.25); box-sizing:border-box; left:25vh; top:56vh; opacity:.45; }
      #touch #t_knob { position:absolute; width:13vh; height:13vh; margin:-6.5vh 0 0 -6.5vh; left:50%; top:50%; border-radius:50%; background:rgba(255,255,255,.5); border:.4vh solid rgba(255,255,255,.8); box-sizing:border-box; }
      #touch #t_base.live { opacity:1; } #touch #t_base.run #t_knob { background:rgba(255,176,32,.8); }
      #touch.cine .tb, #touch.cine #t_base, #touch.cine .tp:not(:first-child) { display:none !important; }
      #t_rotate { display:none; position:fixed; inset:0; z-index:9998; background:#07060c; color:#ffd040; align-items:center; justify-content:center; text-align:center; font:800 5vw var(--fh, sans-serif); letter-spacing:.1em; padding:8vw; }
      @media (orientation:portrait) { body.touch #t_rotate { display:flex; } }
      body.touch #menu .panel { zoom:var(--mz, 1); max-height:calc(94vh / var(--mz, 1)); max-width:calc(94vw / var(--mz, 1)); } body.touch #menu .panel.wide { width:min(1000px, calc(94vw / var(--mz, 1))); }
      body.touch #menu button, body.touch #menu select { min-height:48px; } body.touch #menu .panel:not(.wide) { min-width:min(760px, calc(94vw / var(--mz, 1))); } body.touch #menu .col { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
      body.touch #radio { left:4.5%; top:31%; bottom:auto; width:min(280px, 30vw); padding:5px 9px 5px 5px; gap:7px; opacity:.9; }
      body.touch #radio img { width:34px; height:34px; } body.touch #radio .sp { font-size:11px; } body.touch #radio .tx { font-size:12px; line-height:1.25; }
      body.touch #banner .bt { font-size:40px; } body.touch #banner .bs { font-size:13px; letter-spacing:1px; white-space:normal; padding:0 9vw; text-shadow:0 1px 3px #000; }
      body.touch #hud #toasts, body.touch #hud.boss #toasts { top:31%; right:auto; left:52%; transform:translateX(-50%); align-items:center; width:30vw; } body.touch .toast { font-size:13px; white-space:normal; text-align:center; border-right:0; padding:2px 10px; background:rgba(11,10,18,.6); }
      body.touch #skiphint { right:auto; left:50%; transform:translateX(-50%); bottom:6vh; font-size:3vh; }`;
    document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'touch';
    el.innerHTML = Object.keys(BTN).map(id => { const b = BTN[id]; return `<div class="tb${b.big ? ' big' : ''}${b.gold ? ' gold' : ''}" data-b="${id}" style="right:calc(${b.r}vh + env(safe-area-inset-right));bottom:${b.b}vh;width:${b.s}vh;height:${b.s}vh"></div>`; }).join('')
      + `<div id="t_top"><div class="tp" data-p="Escape">❙❙</div><div class="tp" data-p="Tab">OBJ</div><div class="tp tw" data-w="-1">◀ WPN</div><div class="tp tw" data-w="1">WPN ▶</div></div><div id="t_base"><div id="t_knob"></div></div>`;
    const ui = document.getElementById('ui'); ui.parentNode.insertBefore(el, ui);
    const rot = document.createElement('div'); rot.id = 't_rotate'; rot.textContent = 'TURN YOUR PHONE SIDEWAYS'; document.body.appendChild(rot);
    this.base = el.querySelector('#t_base'); this.knob = el.querySelector('#t_knob'); this.btnEl = {}; el.querySelectorAll('.tb').forEach(b => this.btnEl[b.dataset.b] = b);
    this.ptr = new Map(); // pointerId -> what that finger is doing
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // no synthetic mouse clicks, no page gestures
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => this.up(e));
    // the app going to the background: stop the sound and come back paused
    document.addEventListener('visibilitychange', () => { if (document.hidden && (G.state === 'play' || G.state === 'cutscene')) Input.pressed.Escape = true; this.dropAll(); });
    // browser on a phone: go full screen and sideways on the first tap (the app is already both)
    const fs = () => { try { const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) {} };
    document.addEventListener('pointerup', fs, { once: true });
    // menus were laid out for a monitor: shrink them to fit a phone held sideways
    const fit = () => document.body.style.setProperty('--mz', Math.max(0.7, Math.min(1, innerHeight / 540)).toFixed(3)); fit(); addEventListener('resize', fit);
    // the phone's Back button (called by the Android app): pause a running mission; anywhere else the app steps into the background
    window.__androidBack = () => { if (G.state === 'play' || G.state === 'cutscene') { Input.pressed.Escape = true; return true; } return G.state === 'paused'; };
    setInterval(() => this.sync(), 200); this.sync();
  },
  // which buttons exist right now
  sync() {
    const playing = G.state === 'play' || G.state === 'cutscene', P = G.player;
    this.el.style.display = playing ? 'block' : 'none'; this.el.classList.toggle('cine', G.state === 'cutscene');
    if (!playing) { if (this.ptr.size) this.dropAll(); return; }
    const mode = P instanceof SaiyanPlayer ? 2 : P instanceof GunshipPlayer ? 1 : 0;
    if (mode !== this.mode) { this.mode = mode; for (const id in BTN) { const lab = BTN[id].lab[mode], e = this.btnEl[id]; e.style.display = lab ? '' : 'none'; e.innerHTML = lab ? lab.replace(' ', '<br>') : ''; } }
    if (mode === 0 && P) this.btnEl.kiai.style.display = P.skill && P.skill('kiai') > 0 ? '' : 'none';
    this.el.classList.toggle('fly', mode !== 0); this.el.classList.toggle('one', !(P && P.weapons && P.weapons.length > 1));
  },
  down(e) {
    if (this.ptr.has(e.pointerId)) return;
    const t = e.target.closest ? e.target.closest('[data-b],[data-p],[data-w]') : null, cine = G.state === 'cutscene';
    let o;
    if (t && t.dataset.p) { Input.pressed[t.dataset.p] = true; return; }
    if (t && t.dataset.w) { if (!cine) Input.wheel += +t.dataset.w; return; }
    if (cine) { o = { type: 'skip', x: e.clientX, y: e.clientY }; press('Enter'); } // Enter, not the fire button: a finger still down when the scene ends must not open fire
    else if (t) {
      const id = t.dataset.b, b = BTN[id]; o = { type: 'btn', id, b, x: e.clientX, y: e.clientY, t0: performance.now() }; t.classList.add('on');
      if (b.k) press(b.k); else if (b.m !== undefined) { Input.mouse[b.m] = true; Input.mousePressed[b.m] = true; }
    } else if (e.clientX < innerWidth * 0.42 && !this.stickId()) {
      o = { type: 'stick', ox: e.clientX, oy: e.clientY }; this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px'; this.base.classList.add('live'); this.stick(o, e);
    } else o = { type: 'look', x: e.clientX, y: e.clientY };
    this.ptr.set(e.pointerId, o);
  },
  stickId() { for (const o of this.ptr.values()) if (o.type === 'stick') return true; return false; },
  move(e) {
    const o = this.ptr.get(e.pointerId); if (!o) return;
    if (o.type === 'skip' && G.state === 'play') { o.type = 'look'; release('Enter'); o.x = e.clientX; o.y = e.clientY; } // the scene is over: that finger now aims
    if (o.type === 'stick') this.stick(o, e);
    else if (o.type === 'look' || (o.type === 'btn' && o.b.aim)) {
      // a full-width swipe is a bit over a full turn; the Settings sensitivity slider scales it like the mouse
      const k = 2400 / Math.max(innerWidth, 480); Input.mdx += (e.clientX - o.x) * k; Input.mdy += (e.clientY - o.y) * k; o.x = e.clientX; o.y = e.clientY;
    }
  },
  stick(o, e) {
    const R = innerHeight * 0.13; let dx = e.clientX - o.ox, dy = e.clientY - o.oy; const d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / R);
    dx /= d; dy /= d; this.knob.style.transform = `translate(${dx * m * R}px,${dy * m * R}px)`;
    const live = m > 0.22, set = (k, v) => { if (v) press(k); else if (Input.keys[k]) release(k); };
    set('KeyW', live && dy < -0.38); set('KeyS', live && dy > 0.38); set('KeyA', live && dx < -0.38); set('KeyD', live && dx > 0.38);
    const run = m > 0.9 && dy < -0.38; set('ShiftLeft', run); this.base.classList.toggle('run', run);
  },
  up(e) {
    const o = this.ptr.get(e.pointerId); if (!o) return; this.ptr.delete(e.pointerId); this.end(o);
  },
  end(o) {
    if (o.type === 'stick') { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) if (Input.keys[k]) release(k); this.knob.style.transform = ''; this.base.classList.remove('live', 'run'); this.base.style.left = this.base.style.top = ''; }
    else if (o.type === 'skip') release('Enter');
    else if (o.type === 'btn') {
      // a quick tap can start and end between two frames: keep it held long enough for the game to see it
      const b = o.b, off = () => { this.btnEl[o.id].classList.remove('on'); if (b.k) release(b.k); else if (b.m !== undefined) Input.mouse[b.m] = false; };
      const held = performance.now() - o.t0; if (held < 70) setTimeout(off, 70 - held); else off();
    }
  },
  dropAll() { for (const o of this.ptr.values()) this.end(o); this.ptr.clear(); },
};
