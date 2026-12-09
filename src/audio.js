// Fully procedural audio: synthesized SFX, creature vocals, dialogue voice-blips and adaptive music.
import { G, rand, clamp } from './core.js';
import { VOICE_URLS } from './spriteAssets.js';

let ctx = null, master, sfxBus, musicBus, voiceBus, noiseBuf, comp;
const now = () => ctx.currentTime;

export const Audio = {
  ready: false,
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
    master = ctx.createGain(); master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.connect(master);
    voiceBus = ctx.createGain(); voiceBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ready = true; this.applyVolumes(); bakeRapid();
  },
  applyVolumes() {
    if (!ctx) return; const s = G.settings || {};
    master.gain.value = /[?&]mute=1/.test(location.search) ? 0 : s.master ?? 0.8; sfxBus.gain.value = (s.sfx ?? 0.8) * (this.sfxScale ?? 1); musicBus.gain.value = (s.music ?? 0.5) * 0.55; voiceBus.gain.value = s.voice ?? 0.7;
  },
};

// ---------- primitives ----------
function env(g, t, a, peak, d, sustain = 0) {
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + a + d);
}
function panner(pos) {
  if (!pos || !G.camera) return null;
  const p = ctx.createStereoPanner();
  const cam = G.camera; const dx = pos.x - cam.position.x, dz = pos.z - cam.position.z;
  const yaw = cam.rotation.y; const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const dist = Math.hypot(dx, dz);
  p.pan.value = clamp(right / Math.max(6, dist), -0.9, 0.9);
  return p;
}
function distGain(pos, ref = 18) {
  if (!pos || !G.camera) return 1;
  const d = G.camera.position.distanceTo(pos); return clamp(ref / Math.max(ref, d), 0.03, 1);
}
function out(node, pos, vol = 1, bus = sfxBus) {
  const g = ctx.createGain(); g.gain.value = vol * distGain(pos);
  const p = panner(pos);
  if (p) { node.connect(p); p.connect(g); } else node.connect(g);
  g.connect(bus); return g;
}
function osc(type, f0, f1, dur, vol, pos, a = 0.005, bus) {
  const t = now(); const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, a, 1, dur); o.connect(g); out(g, pos, vol, bus);
  o.start(t); o.stop(t + a + dur + 0.05); return o;
}
function noise(dur, vol, pos, filt = 'lowpass', f0 = 3000, f1 = 300, q = 0.8, a = 0.003, bus) {
  const t = now(); const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = filt; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ctx.createGain(); env(g, t, a, 1, dur); s.connect(f); f.connect(g); out(g, pos, vol, bus);
  s.start(t, Math.random()); s.stop(t + a + dur + 0.05); return s;
}

function vib(o, rate, depth) { const t = now(); const l = ctx.createOscillator(); l.frequency.value = rate; const g = ctx.createGain(); g.gain.value = depth; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + 4); return o; }
// filtered noise with a square-wave flutter: the crackling, rolling rumble of anime explosions and ki auras
function rumble(dur, vol, pos, f0, f1, rate = 18, depth = 0.6, a = 0.004) {
  const t = now(); const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const tg = ctx.createGain(); tg.gain.value = 1 - depth / 2; const l = ctx.createOscillator(); l.type = 'square'; l.frequency.setValueAtTime(rate, t); l.frequency.linearRampToValueAtTime(rate * 0.4, t + dur);
  const lg = ctx.createGain(); lg.gain.value = depth / 2; l.connect(lg); lg.connect(tg.gain);
  const g = ctx.createGain(); env(g, t, a, 1, dur); s.connect(f); f.connect(tg); tg.connect(g); out(g, pos, vol);
  s.start(t, Math.random()); s.stop(t + a + dur + 0.05); l.start(t); l.stop(t + a + dur + 0.05);
}
const later = (ms, fn) => setTimeout(() => { try { if (ctx) fn(); } catch (e) {} }, ms);

// ---------- SFX library ----------
const lastPlay = {}; let baking = false;
function throttle(key, ms) { if (baking) return false; const t = performance.now(); if (lastPlay[key] && t - lastPlay[key] < ms) return true; lastPlay[key] = t; return false; }

// rapid-fire sounds are synthesised once into a few takes and replayed: about 14 audio nodes a shot become 3. [length s, min gap ms]
const RAPID = { rifle: [0.3, 45], smg: [0.12, 40], minigun: [0.12, 38], hit: [0.1, 30], headshot: [0.12, 0], kill: [0.14, 0], enemyShot: [0.16, 35], kiShot: [0.2, 25], bossShot: [0.28, 50] };
const baked = {};
function bakeRapid() {
  if (!window.OfflineAudioContext) return;
  for (const name in RAPID) { baked[name] = []; for (let k = 0; k < 3; k++) {
    const off = new OfflineAudioContext(1, Math.ceil(ctx.sampleRate * RAPID[name][0]), ctx.sampleRate), rc = ctx, rb = sfxBus;
    ctx = off; sfxBus = off.destination; baking = true;
    try { SFX[name](null, 1); } catch (e) {} finally { ctx = rc; sfxBus = rb; baking = false; }
    off.startRendering().then(b => baked[name].push(b)).catch(() => {});
  } }
}
function playBaked(name, pos, vol) {
  const takes = baked[name]; if (!takes || takes.length < 3) return false;
  if (!throttle('b' + name, RAPID[name][1])) { const s = ctx.createBufferSource(); s.buffer = takes[Math.random() * 3 | 0]; s.playbackRate.value = rand(0.96, 1.04); out(s, pos, vol); s.start(); }
  return true;
}

export const SFX = {
  play(name, pos, vol = 1) { if (!ctx || !this[name]) return; try { if (!playBaked(name, pos, vol)) this[name](pos, vol); } catch (e) {} },
  rifle(p, v = 1) { if (throttle('rf', 45)) return; noise(0.07, 0.6 * v, p, 'bandpass', 3000, 700, 1); osc('square', 180, 60, 0.06, 0.3 * v, p); noise(0.2, 0.16 * v, p, 'highpass', 5200, 2000, 0.7); },
  scatter(p, v = 1) { noise(0.42, 1.0 * v, p, 'lowpass', 5200, 150, 0.7); osc('sine', 110, 32, 0.32, 0.75 * v, p); rumble(0.6, 0.25 * v, p, 1800, 120, 26, 0.5); later(420, () => { noise(0.04, 0.3 * v, null, 'highpass', 2500, 1800, 2); later(110, () => noise(0.05, 0.35 * v, null, 'bandpass', 1400, 900, 2)); }); },
  rail(p, v = 1) { vib(osc('square', 2600, 1700, 0.5, 0.13 * v, p), 60, 220); osc('sawtooth', 1800, 90, 0.45, 0.3 * v, p); noise(0.35, 0.4 * v, p, 'highpass', 7000, 1500, 2); osc('sine', 60, 30, 0.5, 0.6 * v, p); },
  railCharge(p, v = 1) { osc('sine', 200, 1400, 0.6, 0.18 * v, p, 0.05); },
  plasma(p, v = 1) { vib(osc('sawtooth', 900, 140, 0.36, 0.2 * v, p), 22, 90); osc('sine', 500, 110, 0.3, 0.35 * v, p); noise(0.25, 0.3 * v, p, 'bandpass', 1500, 400, 2.5); },
  kiShot(p, v = 1) { if (throttle('ki', 25)) return; vib(osc('square', 1600, 300, 0.16, 0.12 * v, p), 45, 120); osc('sine', 2400, 500, 0.12, 0.12 * v, p); noise(0.16, 0.25 * v, p, 'bandpass', 4200, 800, 1.5); },
  enemyShot(p, v = 1) { if (throttle('es', 35)) return; vib(osc('square', 1100, 340, 0.11, 0.09 * v, p), 50, 80); noise(0.08, 0.12 * v, p, 'bandpass', 3000, 900, 1.5); },
  bossShot(p, v = 1) { if (throttle('bs', 50)) return; vib(osc('sawtooth', 620, 170, 0.24, 0.15 * v, p), 30, 60); noise(0.2, 0.2 * v, p, 'bandpass', 2000, 500, 1.5); },
  explosion(p, v = 1) { noise(0.15, 0.8 * v, p, 'highpass', 3200, 800, 0.7); rumble(1.9, 1.15 * v, p, 2600, 70, 22, 0.7); osc('sine', 85, 22, 1.2, 0.9 * v, p); later(90, () => rumble(1.1, 0.35 * v, p, 6000, 900, 38, 0.8)); },
  bigExplosion(p, v = 1) { noise(0.25, 1.0 * v, p, 'highpass', 2600, 600, 0.6); rumble(3.6, 1.5 * v, p, 2200, 45, 16, 0.8, 0.01); osc('sine', 55, 16, 2.8, 1.3 * v, p); later(150, () => rumble(2.6, 0.6 * v, p, 6500, 400, 34, 0.7)); later(700, () => rumble(2.2, 0.5 * v, p, 900, 40, 9, 0.6, 0.2)); },
  distantBoom(p, v = 1) { rumble(2.4, 0.38 * v, null, 520, 40, 12, 0.6, 0.05); },
  smg(p, v = 1) { if (throttle('smg', 40)) return; noise(0.05, 0.45 * v, p, 'bandpass', 3600, 1000, 1); osc('square', 240, 90, 0.04, 0.2 * v, p); },
  minigun(p, v = 1) { if (throttle('mg', 38)) return; noise(0.05, 0.5 * v, p, 'bandpass', 2600, 800, 1); osc('square', 150, 60, 0.04, 0.22 * v, p); },
  cannon(p, v = 1) { vib(osc('sawtooth', 320, 80, 0.6, 0.32 * v, p), 12, 40); rumble(0.55, 0.5 * v, p, 2600, 200, 30, 0.5); osc('sine', 1600, 300, 0.25, 0.1 * v, p); },
  rocket(p, v = 1) { noise(0.65, 0.7 * v, p, 'bandpass', 800, 2600, 1.2); osc('sawtooth', 90, 50, 0.3, 0.4 * v, p); noise(0.1, 0.5 * v, p, 'lowpass', 3000, 300, 0.8); },
  flamer(p, v = 1) { if (throttle('fl', 80)) return; rumble(0.26, 0.42 * v, p, 1500, 600, 36, 0.6, 0.02); noise(0.22, 0.2 * v, p, 'bandpass', 2800, 1100, 0.8, 0.02); osc('sine', 70, 55, 0.2, 0.18 * v, p, 0.03); },
  teleport(p, v = 1) { osc('sine', 3200, 900, 0.06, 0.16 * v, p); noise(0.1, 0.4 * v, p, 'highpass', 8000, 3000, 2); noise(0.14, 0.35 * v, p, 'lowpass', 900, 200, 1); later(80, () => osc('sine', 1100, 3400, 0.07, 0.12 * v, p)); },
  reload(p, v = 1) { noise(0.03, 0.3 * v, null, 'highpass', 3000, 2000, 2); osc('square', 420, 380, 0.03, 0.08 * v); later(200, () => { noise(0.04, 0.3 * v, null, 'bandpass', 1800, 1200, 2); osc('square', 600, 520, 0.03, 0.1 * v); }); },
  reloadDone(p, v = 1) { noise(0.04, 0.35 * v, null, 'bandpass', 2400, 1600, 2); osc('square', 900, 800, 0.03, 0.12 * v); },
  hit(p, v = 1) { if (throttle('hit', 30)) return; noise(0.05, 0.3 * v, null, 'bandpass', 2600, 1200, 1.5); osc('square', 1400, 700, 0.04, 0.08 * v); },
  headshot(p, v = 1) { osc('square', 2000, 1200, 0.06, 0.15 * v); osc('sine', 3000, 3000, 0.05, 0.08 * v); },
  kill(p, v = 1) { osc('triangle', 600, 1200, 0.1, 0.15 * v); },
  hurt(p, v = 1) { if (throttle('hurt', 120)) return; noise(0.15, 0.5 * v, null, 'lowpass', 900, 200, 1); osc('sawtooth', 160, 90, 0.15, 0.25 * v); },
  shieldBreak(p, v = 1) { osc('sawtooth', 1200, 100, 0.4, 0.3 * v); noise(0.4, 0.4 * v, null, 'highpass', 4000, 1000, 2); },
  shieldUp(p, v = 1) { vib(osc('sine', 300, 1200, 0.35, 0.18 * v, null, 0.05), 20, 40); noise(0.35, 0.12 * v, null, 'bandpass', 2000, 5000, 3, 0.05); },
  dash(p, v = 1) { noise(0.24, 0.6 * v, p, 'bandpass', 500, 4200, 2, 0.01); vib(osc('sine', 300, 1400, 0.16, 0.08 * v, p), 30, 40); },
  jump(p, v = 1) { noise(0.12, 0.25 * v, null, 'bandpass', 500, 1200, 1); },
  land(p, v = 1) { noise(0.12, 0.35 * v, null, 'lowpass', 600, 100, 1); },
  slide(p, v = 1) { noise(0.5, 0.3 * v, null, 'bandpass', 1500, 500, 0.8, 0.02); },
  grapple(p, v = 1) { osc('square', 300, 1500, 0.15, 0.2 * v); noise(0.2, 0.25 * v, null, 'highpass', 3000, 6000, 1); },
  melee(p, v = 1) { noise(0.08, 0.35 * v, p, 'bandpass', 1200, 3500, 1.2); later(55, () => { noise(0.11, 0.9 * v, p, 'lowpass', 4500, 200, 1); osc('sine', 160, 45, 0.18, 0.9 * v, p); osc('square', 240, 90, 0.06, 0.3 * v, p); }); },
  pickup(p, v = 1) { osc('sine', 880, 1760, 0.12, 0.2 * v); },
  pickupBig(p, v = 1) { osc('sine', 523, 523, 0.1, 0.2 * v); setTimeout(() => osc('sine', 784, 784, 0.1, 0.2 * v), 90); setTimeout(() => osc('sine', 1046, 1046, 0.2, 0.2 * v), 180); },
  levelUp(p, v = 1) { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => osc('triangle', f, f, 0.25, 0.25 * v), i * 110)); },
  objective(p, v = 1) { [660, 880].forEach((f, i) => setTimeout(() => osc('triangle', f, f, 0.2, 0.22 * v), i * 140)); },
  warn(p, v = 1) { if (throttle('warn', 140)) return; osc('square', 980, 980, 0.09, 0.14 * v, p); setTimeout(() => osc('square', 740, 740, 0.09, 0.14 * v, p), 110); },
  beamWarn(p, v = 1) { vib(osc('sawtooth', 120, 700, 1.1, 0.18 * v, p, 0.3), 7, 20); rumble(1.1, 0.25 * v, p, 400, 2200, 20, 0.6, 0.3); },
  charge(p, v = 1) { vib(osc('sawtooth', 90, 420, 1.3, 0.16 * v, p, 0.25), 8, 15); rumble(1.3, 0.35 * v, p, 600, 2600, 25, 0.6, 0.3); vib(osc('sine', 800, 2400, 1.2, 0.05 * v, p, 0.3), 14, 120); },
  beam(p, v = 1) { noise(0.3, 0.6 * v, p, 'highpass', 1500, 6000, 1, 0.02); rumble(1.9, 0.85 * v, p, 1300, 500, 28, 0.5, 0.03); vib(osc('sawtooth', 110, 70, 1.7, 0.38 * v, p, 0.02), 9, 8); osc('square', 220, 160, 1.6, 0.13 * v, p); },
  thud(p, v = 1) { osc('sine', 70, 30, 0.4, 0.9 * v, p); noise(0.3, 0.5 * v, p, 'lowpass', 400, 60, 1); },
  clang(p, v = 1) { osc('square', 900, 850, 0.25, 0.15 * v, p); osc('square', 1430, 1400, 0.2, 0.1 * v, p); },
  debris(p, v = 1) { if (throttle('deb', 60)) return; noise(0.4, 0.4 * v, p, 'bandpass', 900, 200, 2); },
  alarm(p, v = 1) { osc('sawtooth', 500, 900, 0.5, 0.15 * v); setTimeout(() => osc('sawtooth', 900, 500, 0.5, 0.15 * v), 500); },
  radio(p, v = 1) { noise(0.12, 0.15 * v, null, 'bandpass', 2500, 1800, 3, 0.002, voiceBus); },
  empty(p, v = 1) { osc('square', 300, 280, 0.03, 0.1 * v); },
  swap(p, v = 1) { noise(0.08, 0.2 * v, null, 'bandpass', 3000, 1500, 2); osc('square', 400, 600, 0.05, 0.08 * v); },
  uiMove(p, v = 1) { osc('triangle', 700, 700, 0.04, 0.08 * v); },
  uiOk(p, v = 1) { osc('triangle', 880, 1320, 0.09, 0.12 * v); },
  dragonBall(p, v = 1) { [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => osc('sine', f, f * 1.01, 0.5, 0.18 * v), i * 120)); },
  // ---- Dragon Ball signatures (synthesised sound-alikes, no sampled audio) ----
  // aura ignition: the FWOOSH of a power-up — air blast, a rising shriek, a rolling flame rumble
  aura(p, v = 1) { noise(0.5, 0.7 * v, p, 'bandpass', 400, 5200, 0.9, 0.02); vib(osc('sawtooth', 180, 1500, 0.55, 0.14 * v, p, 0.04), 34, 60); osc('sine', 60, 30, 0.9, 0.6 * v, p); rumble(1.6, 0.5 * v, p, 2400, 700, 26, 0.7, 0.05); later(120, () => vib(osc('sine', 900, 2600, 0.5, 0.07 * v, p, 0.05), 50, 120)); },
  // one pulse of a burning aura (called every frame it burns; throttled here)
  auraPulse(p, v = 1) { if (throttle('aurap', 330)) return; rumble(0.42, 0.22 * v, p, 1600, 900, 30, 0.8, 0.06); vib(osc('sine', 1300, 1700, 0.3, 0.035 * v, p, 0.08), 40, 90); },
  // flash-step: the sharp double "fwip" of a fighter vanishing
  vanish(p, v = 1) { if (throttle('van', 60)) return; osc('sine', 4200, 1200, 0.05, 0.16 * v, p); noise(0.06, 0.45 * v, p, 'highpass', 9000, 4000, 2); later(55, () => { osc('sine', 3000, 700, 0.07, 0.14 * v, p); noise(0.1, 0.35 * v, p, 'bandpass', 5000, 1200, 2); }); },
  // scouter lock-on: fast rising blips ending in a held tone
  scouter(p, v = 1) { for (let i = 0; i < 9; i++) later(500 + i * 95, () => osc('square', 1500 + i * 130, 1500 + i * 130, 0.045, 0.07 * v)); later(500 + 9 * 95, () => { osc('square', 2900, 2900, 0.32, 0.07 * v); osc('sine', 1450, 1450, 0.32, 0.06 * v); }); },
  // scouter overload: the reading runs off the scale and the lens pops
  scouterBreak(p, v = 1) { for (let i = 0; i < 12; i++) later(500 + i * 70, () => osc('square', 1500 + i * 220, 1600 + i * 220, 0.04, 0.07 * v)); later(1380, () => { noise(0.12, 0.6 * v, null, 'highpass', 5000, 1500, 1.5); osc('sawtooth', 2400, 200, 0.2, 0.14 * v); noise(0.5, 0.2 * v, null, 'bandpass', 3000, 6000, 5, 0.05); }); },
  // ki sense: the glassy sting when a fighter feels a huge power arrive
  sense(p, v = 1) { osc('sine', 2637, 2637, 0.9, 0.12 * v, null, 0.002); osc('sine', 3951, 3940, 0.7, 0.07 * v, null, 0.002); osc('triangle', 1318, 1318, 0.5, 0.06 * v); noise(0.05, 0.2 * v, null, 'highpass', 9000, 7000, 3); },
  // punch flurry: a burst of fast thwacks
  flurry(p, v = 1) { if (throttle('flur', 300)) return; for (let i = 0; i < 7; i++) later(i * 62 + Math.random() * 14, () => { noise(0.05, (0.5 + Math.random() * 0.3) * v, p, 'lowpass', 3800, 300, 1); osc('sine', 150 + Math.random() * 60, 60, 0.06, 0.4 * v, p); }); },
  // heavy anime hit: whip crack and a deep thump (the blow that sends someone through a cliff)
  smash(p, v = 1) { noise(0.04, 0.8 * v, p, 'highpass', 6000, 2000, 1); osc('sine', 140, 38, 0.3, 0.9 * v, p); noise(0.22, 0.7 * v, p, 'lowpass', 2600, 150, 0.8); later(60, () => rumble(0.5, 0.3 * v, p, 900, 200, 24, 0.6)); },
  // mid-air clash shockwave: hollow boom with an airy ring
  clash(p, v = 1) { osc('sine', 110, 34, 0.7, 0.8 * v, p); noise(0.5, 0.5 * v, p, 'bandpass', 700, 180, 0.7, 0.005); later(40, () => noise(0.8, 0.22 * v, p, 'bandpass', 2600, 5200, 4, 0.05)); },
  // beam struggle: wavering, crackling energy while two beams grind against each other
  struggle(p, v = 1) { vib(osc('sawtooth', 160, 230, 2.6, 0.14 * v, p, 0.2), 9, 40); rumble(2.6, 0.5 * v, p, 2200, 1400, 34, 0.9, 0.2); for (let i = 0; i < 10; i++) later(200 + i * 230 + Math.random() * 120, () => noise(0.06, 0.3 * v, p, 'highpass', 5000, 9000, 3)); },
  // wave-attack gather: five swelling pulses, each a step higher, tremolo speeding up
  kameCharge(p, v = 1) { [0, 1, 2, 3, 4].forEach(i => later(i * 230, () => { const f = 220 * Math.pow(1.19, i); vib(osc('sawtooth', f, f * 1.12, 0.3, 0.1 * v, p, 0.06), 10 + i * 6, 14); osc('sine', f * 2, f * 2.3, 0.28, 0.07 * v, p, 0.05); })); rumble(1.3, 0.3 * v, p, 500, 2600, 22, 0.6, 0.3); vib(osc('sine', 600, 2400, 1.25, 0.05 * v, p, 0.4), 30, 80); },
  // senzu bean: crunch, crunch, then a healing shimmer
  senzu(p, v = 1) { noise(0.05, 0.5 * v, null, 'bandpass', 2200, 900, 3); later(110, () => noise(0.06, 0.45 * v, null, 'bandpass', 1800, 700, 3)); [784, 988, 1175, 1568, 1976].forEach((f, i) => later(260 + i * 70, () => osc('sine', f, f * 1.005, 0.4, 0.14 * v))); later(260, () => vib(osc('sine', 300, 900, 0.6, 0.08 * v, null, 0.1), 16, 30)); },
  // dragon radar: the two-tone sonar ping
  radarPing(p, v = 1) { osc('sine', 1760, 1760, 0.09, 0.14 * v); later(120, () => osc('sine', 2349, 2349, 0.35, 0.12 * v, null, 0.003)); },
  // capsule: click, a "poof" of smoke, and the thing is there
  capsule(p, v = 1) { osc('square', 1800, 1200, 0.03, 0.12 * v, p); later(90, () => { noise(0.35, 0.7 * v, p, 'lowpass', 1800, 200, 0.7, 0.01); osc('sine', 200, 70, 0.2, 0.4 * v, p); }); later(330, () => osc('triangle', 1320, 1760, 0.14, 0.1 * v, p)); },
  // attack pod falling from orbit: a descending whistle
  podFall(p, v = 1) { if (throttle('podf', 180)) return; vib(osc('sine', 2400, 500, 1.0, 0.1 * v, p, 0.15), 14, 40); noise(1.0, 0.3 * v, p, 'bandpass', 3000, 600, 2, 0.3); },
  // flight burst: the whoosh of a fighter kicking off into the air
  takeoff(p, v = 1) { noise(0.5, 0.6 * v, p, 'bandpass', 300, 3600, 1.4, 0.02); osc('sine', 90, 45, 0.3, 0.5 * v, p); vib(osc('sine', 500, 1500, 0.4, 0.06 * v, p, 0.05), 30, 60); },
  // the summoning scene (all synthesized here)
  ballsSwirl(p, v = 1) { vib(osc('sine', 260, 1500, 2.2, 0.09 * v, null, 0.6), 9, 30); osc('triangle', 130, 750, 2.2, 0.06 * v, null, 0.8); noise(2.2, 0.25 * v, null, 'bandpass', 500, 5000, 2, 1.2); [0, 1, 2, 3, 4, 5, 6].forEach(i => later(300 + i * 250, () => osc('sine', 880 * Math.pow(1.122, i), 890 * Math.pow(1.122, i), 0.35, 0.08 * v))); },
  thunder(p, v = 1) { noise(0.12, 0.9 * v, null, 'highpass', 1800, 900, 0.7, 0.002); noise(1.9, 0.85 * v, null, 'lowpass', 1400, 70, 0.8, 0.01); rumble(1.8, 0.5 * v, null, 90, 40, 11, 0.8, 0.02); },
  dragonRise(p, v = 1) { rumble(3.4, 0.55 * v, null, 45, 110, 14, 0.7, 0.5); vib(osc('sawtooth', 48, 96, 3.3, 0.16 * v, null, 0.9), 6, 5); noise(3.3, 0.5 * v, null, 'lowpass', 200, 2600, 1, 1.6); osc('sine', 196, 392, 3.2, 0.07 * v, null, 1.2); },
  dragonVoice(p, v = 1) { [0, 420, 900].forEach((ms, i) => later(ms, () => { vib(osc('sawtooth', 82 - i * 9, 58 - i * 6, 0.55, 0.2 * v, null, 0.05), 23, 9); noise(0.5, 0.22 * v, null, 'lowpass', 420, 160, 2, 0.04); })); },
  wishGranted(p, v = 1) { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => later(i * 110, () => { osc('sine', f, f * 1.005, 1.4, 0.12 * v, null, 0.02); osc('triangle', f * 2, f * 2.01, 0.9, 0.04 * v, null, 0.02); })); noise(1.6, 0.2 * v, null, 'highpass', 3000, 9000, 0.7, 0.3); },
  ballsRise(p, v = 1) { vib(osc('sine', 180, 3200, 2.6, 0.11 * v, null, 0.5), 12, 40); osc('sawtooth', 90, 900, 2.6, 0.05 * v, null, 0.9); noise(2.6, 0.45 * v, null, 'bandpass', 300, 7000, 1.5, 0.8); },
  ballsScatter(p, v = 1) { noise(0.9, 0.7 * v, null, 'highpass', 600, 6000, 0.7, 0.004); osc('sine', 2400, 300, 0.9, 0.1 * v); [0, 1, 2, 3, 4, 5, 6].forEach(i => later(i * 28, () => osc('sine', 1568 * Math.pow(1.06, i), 3200 + i * 200, 0.7, 0.07 * v))); },
  saiyanArrive(p, v = 1) { noise(2.5, 0.9 * v, null, 'lowpass', 300, 3000, 1, 1.5); setTimeout(() => SFX.bigExplosion(null, 0.9), 2400); },
  roarGiant(p, v = 1) { creature(p, 'giant', v); },
};

// ---------- Creature vocals: formant-filtered sawtooth grunts, roars, screeches ----------
const VOX = {
  // base pitch, pitch range, formants, duration, growl (AM) rate, noise mix
  ffSoldier: { f: 140, r: 0.4, form: [600, 1100], d: 0.28, am: 30, n: 0.2 },
  ffHeavy:   { f: 75, r: 0.35, form: [350, 800], d: 0.5, am: 22, n: 0.35 },
  ffElite:   { f: 160, r: 0.3, form: [700, 1300], d: 0.3, am: 0, n: 0.1 },
  saibaman:  { f: 420, r: 0.8, form: [1400, 2600], d: 0.25, am: 55, n: 0.4 },
  rrTrooper: { f: 120, r: 0.3, form: [550, 1000], d: 0.25, am: 0, n: 0.15 },
  rrRobot:   { f: 90, r: 0.1, form: [800, 1600], d: 0.3, am: 70, n: 0.05, robot: true },
  brute:     { f: 60, r: 0.5, form: [300, 650], d: 0.7, am: 18, n: 0.45 },
  giant:     { f: 45, r: 0.6, form: [250, 520], d: 2.2, am: 14, n: 0.6 },
  ally:      { f: 135, r: 0.3, form: [580, 1050], d: 0.22, am: 0, n: 0.1 },
};
export function creature(pos, type = 'ffSoldier', vol = 1, kind = 'grunt') {
  if (!ctx) return;
  const key = 'v' + type + kind; if (throttle(key, kind === 'death' ? 70 : 220)) return;
  const v = VOX[type] || VOX.ffSoldier; const t = now();
  let dur = v.d * (kind === 'death' ? 1.6 : kind === 'roar' ? 2.2 : kind === 'pain' ? 0.7 : 1) * rand(0.85, 1.15);
  let f0 = v.f * rand(1 - v.r * 0.3, 1 + v.r * 0.3);
  if (kind === 'pain') f0 *= 1.35;
  const o = ctx.createOscillator(); o.type = v.robot ? 'square' : 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  if (kind === 'death') { o.frequency.linearRampToValueAtTime(f0 * 1.3, t + dur * 0.2); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + dur); }
  else if (kind === 'roar') { o.frequency.linearRampToValueAtTime(f0 * 1.25, t + dur * 0.35); o.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + dur); }
  else if (kind === 'alert') { o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + dur); }
  else o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + dur);
  const g = ctx.createGain(); env(g, t, 0.02, 1, dur);
  let src = o;
  if (v.am) { // growl amplitude modulation
    const am = ctx.createGain(); am.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.frequency.value = v.am * rand(0.8, 1.2);
    const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); o.connect(am); src = am; lfo.start(t); lfo.stop(t + dur + 0.1);
  }
  const mix = ctx.createGain();
  v.form.forEach((ff, i) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff * rand(0.9, 1.1); bp.Q.value = 5; src.connect(bp); bp.connect(mix); });
  mix.connect(g); out(g, pos, vol * (kind === 'roar' ? 1.4 : 1) * 1.6);
  o.start(t); o.stop(t + dur + 0.1);
  if (v.n > 0) noise(dur * 0.9, v.n * vol, pos, 'bandpass', v.form[0] * 1.5, v.form[0], 1.5, 0.02);
}

// ---------- voice shouts: anime kiai synthesised from vowel formants. A recording at assets/voice/<who>_<line>[_n].ogg|mp3|wav replaces the synth. ----------
const VPROF = { kenji: { f: 150 }, okran: { f: 132, g: 6 }, frostDemon: { f: 210, bright: 1.1, g: 8 }, saiyan: { f: 250, bright: 1.12 }, dot: { f: 290, bright: 1.15 }, zorvath: { f: 100, g: 28 }, zorvath2: { f: 86, g: 34 }, kragg: { f: 70, g: 22 }, nyx: { f: 230, bright: 1.14, g: 0 }, ffElite: { f: 158 }, boss: { f: 104, g: 25 } };
const VOWEL = { a: [800, 1200, 2700], e: [500, 1800, 2600], i: [320, 2300, 3000], o: [520, 860, 2500], u: [350, 650, 2400], n: [280, 1700, 2600] };
// segments: [vowel, seconds, pitch at start, pitch at end (x base), breathy "h" onset, gap after]
const LINES = {
  kiai: [['i', 0.06, 1.3, 1.45, 1, 0], ['a', 0.24, 1.5, 1.0, 0, 0]],
  ha: [['a', 0.5, 1.25, 0.95, 1, 0]],
  beam: [['a', 0.3, 1.0, 1.3, 1, 0], ['a', 1.5, 1.3, 1.45, 0, 0]],
  charge: [['n', 0.45, 0.9, 1.1, 0, 0], ['u', 0.35, 1.1, 1.35, 0, 0], ['a', 0.6, 1.35, 1.55, 0, 0]],
  hurt: [['u', 0.17, 1.3, 0.85, 1, 0]],
  laugh: [['a', 0.13, 1.35, 1.2, 1, 0.07], ['a', 0.13, 1.3, 1.15, 1, 0.07], ['a', 0.18, 1.25, 0.95, 1, 0]],
  death: [['a', 0.3, 1.3, 1.6, 1, 0], ['o', 1.1, 1.6, 0.55, 0, 0]],
};
const voiceBufs = {};
function playRecorded(keys, pos, vol) {
  const k = keys[Math.floor(Math.random() * keys.length)], url = VOICE_URLS[k];
  const go = b => { const s = ctx.createBufferSource(); s.buffer = b; out(s, pos, vol * 1.2, voiceBus); s.start(); };
  if (voiceBufs[k]) return go(voiceBufs[k]);
  fetch(url).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { voiceBufs[k] = b; go(b); }).catch(() => {});
}
export function shout(who, line, pos = null, vol = 1) {
  if (!ctx || !LINES[line] || throttle('sh' + who, 320)) return;
  const rec = Object.keys(VOICE_URLS).filter(k => k === who + '_' + line || k.startsWith(who + '_' + line + '_'));
  if (rec.length) return playRecorded(rec, pos, vol);
  const P = VPROF[who] || VPROF.boss, segs = LINES[line], br = P.bright || 1, base = P.f * rand(0.95, 1.06);
  const t0 = now() + 0.01; let tc = t0;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  const vb = ctx.createOscillator(); vb.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = base * 0.025; vb.connect(vg); vg.connect(o.frequency);
  const shape = ctx.createWaveShaper(); shape.curve = (() => { const c = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; c[i] = Math.tanh(x * 2.2); } return c; })();
  let src = o;
  if (P.g) { const am = ctx.createGain(); am.gain.value = 0.55; const l = ctx.createOscillator(); l.frequency.value = P.g; const lg = ctx.createGain(); lg.gain.value = 0.45; l.connect(lg); lg.connect(am.gain); o.connect(am); src = am; l.start(t0); l.stop(t0 + 4); }
  src.connect(shape);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  const bps = [1, 0.55, 0.28].map((amp, i) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = [7, 10, 12][i]; const ga = ctx.createGain(); ga.gain.value = amp * 3; shape.connect(bp); bp.connect(ga); ga.connect(g); return bp; });
  segs.forEach(([v, d, p0, p1, h, gap], i) => {
    const F = VOWEL[v];
    o.frequency.setValueAtTime(base * p0, tc); o.frequency.exponentialRampToValueAtTime(base * p1, tc + d);
    bps.forEach((bp, k) => bp.frequency.setTargetAtTime(F[k] * br, tc, 0.025));
    g.gain.linearRampToValueAtTime(1, tc + 0.025); g.gain.setValueAtTime(1, tc + Math.max(0.03, d - 0.05));
    if (gap || i === segs.length - 1) g.gain.linearRampToValueAtTime(0.0001, tc + d);
    if (h) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = F[1] * br; f.Q.value = 1.2; const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, tc); ng.gain.linearRampToValueAtTime(0.5, tc + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, tc + 0.09); s.connect(f); f.connect(ng); out(ng, pos, vol * 0.9, voiceBus); s.start(tc, Math.random()); s.stop(tc + 0.12); }
    tc += d + (gap || 0);
  });
  out(g, pos, vol * 0.55, voiceBus);
  o.start(t0); vb.start(t0); o.stop(tc + 0.1); vb.stop(tc + 0.1);
}

// ---------- Dialogue voice-blips (one blip per syllable-ish while text types) ----------
export const VOICES = {
  kenji: { f: 190, wave: 'square', spread: 0.15 },
  voss: { f: 260, wave: 'triangle', spread: 0.12 },
  hollis: { f: 105, wave: 'sawtooth', spread: 0.08 },
  quarro: { f: 230, wave: 'square', spread: 0.25 },
  tarra: { f: 300, wave: 'triangle', spread: 0.2 },
  kesh: { f: 140, wave: 'triangle', spread: 0.1 },
  linshui: { f: 170, wave: 'sine', spread: 0.18 },
  dot: { f: 380, wave: 'square', spread: 0.3 },
  zorvath: { f: 80, wave: 'sawtooth', spread: 0.05, growl: true },
  nyx: { f: 340, wave: 'sawtooth', spread: 0.2 },
  kragg: { f: 70, wave: 'sawtooth', spread: 0.15, growl: true },
  radio: { f: 210, wave: 'square', spread: 0.2, radio: true },
  command: { f: 150, wave: 'square', spread: 0.1, radio: true },
  ff: { f: 120, wave: 'sawtooth', spread: 0.2, radio: true },
  okafor: { f: 95, wave: 'triangle', spread: 0.1 },
  sato: { f: 330, wave: 'triangle', spread: 0.15 },
  grell: { f: 210, wave: 'square', spread: 0.35 },
  mom: { f: 300, wave: 'sine', spread: 0.1, radio: true },
  brandt: { f: 130, wave: 'square', spread: 0.08, radio: true },
  civ: { f: 280, wave: 'triangle', spread: 0.3 },
  yardmaster: { f: 120, wave: 'triangle', spread: 0.12 }, medic: { f: 310, wave: 'triangle', spread: 0.15 }, foreman: { f: 105, wave: 'square', spread: 0.12 },
  narrator: { f: 160, wave: 'sine', spread: 0.05 },
};
export function blip(speaker, ch) {
  if (!ctx || G.settings && G.settings.blips === false) return;
  const v = VOICES[speaker] || VOICES.radio; const t = now();
  const vowel = 'aeiouAEIOU'.includes(ch) ? 1.12 : 1; const punct = '!?'.includes(ch) ? 1.25 : 1;
  const f = v.f * vowel * punct * (1 + (Math.random() - 0.5) * v.spread * 2);
  const o = ctx.createOscillator(); o.type = v.wave; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.92, t + 0.06);
  const g = ctx.createGain(); env(g, t, 0.004, 0.22, 0.06);
  let node = o;
  if (v.radio) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2; o.connect(bp); node = bp; }
  if (v.growl) { const ws = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 4); } ws.curve = c; node.connect(ws); node = ws; }
  node.connect(g); g.connect(voiceBus);
  o.start(t); o.stop(t + 0.09);
}

// ---------- Looping sounds (jetpack, beam hum) ----------
export function loopSound(type = 'jet') {
  if (!ctx) return { set() {}, stop() {} };
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type === 'jet' ? 'bandpass' : 'lowpass'; f.frequency.value = type === 'jet' ? 900 : 400; f.Q.value = 1;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
  return {
    set(vol, freq) { g.gain.setTargetAtTime(vol, now(), 0.05); if (freq) f.frequency.setTargetAtTime(freq, now(), 0.05); },
    stop() { g.gain.setTargetAtTime(0, now(), 0.05); setTimeout(() => { try { s.stop(); } catch (e) {} }, 300); },
  };
}


// ---------- Procedural ROCK / METAL music engine ----------
// Distorted power-chord rhythm guitar, distorted lead guitar with composed melodies, bass, full drum kit.
// Intensity: 0 = ambient (pad, bass, light kit), 0.4+ = rhythm guitars + full kit, 0.75+ = lead guitar.
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11], phrygdom: [0, 1, 4, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10],
};
// melody: 32 eighth-note tokens over 4 bars. number = scale degree (0 = root), '-' = hold, '.' = rest
// rhythm: guitar pattern per 16th over one bar: 'C' chord hit, 'm' palm-mute chug, '.' rest, '-' sustain
export const TRACKS = {
  title: { bpm: 132, root: 40, scale: 'major', prog: [0, 4, 5, 3], rhythm: 'C--m.mC--m.mC-m.', kick: 'x..x..x.x..x..x.', mel: '4 - 4 5 4 2 0 - 1 - 1 2 4 - 2 - 2 - 2 4 5 - 4 2 3 - 2 1 0 - - -', fills: true },
  menu: { bpm: 120, root: 43, scale: 'dorian', prog: [0, 3, 4, 3], rhythm: 'C---m.m.C---m.m.', kick: 'x.......x.x.....', mel: '4 - 2 4 5 - 4 2 3 - 5 6 7 - 6 5 4 - 6 7 8 - 7 6 5 - 4 3 2 - - -' },
  war: { bpm: 160, root: 40, scale: 'phryg', prog: [0, 0, 5, 6], rhythm: 'mmCmmmCmmmC-mmCm', kick: 'xxx.xxx.xxx.x.x.', mel: '0 . 0 1 0 . 3 4 0 . 0 1 3 2 1 0 5 . 5 6 5 4 3 4 6 - 5 4 3 - 1 -', fills: true },
  tense: { bpm: 112, root: 42, scale: 'minor', prog: [0, 6, 5, 4], rhythm: 'm.m.m.mmm.m.m.C-', kick: 'x.....x.x.......', mel: '0 . . 2 3 . 2 . 6 . . 5 4 . 2 . 5 . . 4 3 . 2 . 4 - 3 - 2 - 1 -' },
  boss: { bpm: 176, root: 38, scale: 'phrygdom', prog: [0, 1, 0, 6], rhythm: 'mmmmCmmmmmmmC-C-', kick: 'xxxxxxxxxxxxxxxx', mel: '7 6 5 4 5 4 2 1 1 2 4 5 4 2 1 0 7 6 5 7 8 7 5 4 6 5 4 2 1 - 0 -', fills: true },
  hope: { bpm: 144, root: 45, scale: 'major', prog: [0, 4, 5, 3], rhythm: 'C-mmC-mmC-mmC-C-', kick: 'x.x.x.x.x.x.x.x.', mel: '7 - 6 7 9 - 7 6 4 - 2 4 6 - 4 - 5 - 4 5 7 - 9 8 7 - - 6 7 - - -', fills: true },
  final: { bpm: 184, root: 37, scale: 'phrygdom', prog: [0, 5, 6, 1], rhythm: 'mmCmmCmmCmmCC-C-', kick: 'xxxxxxxxxxxxxxxx', mel: '0 1 4 5 7 - 5 4 5 7 8 - 7 5 4 - 6 5 4 2 1 0 1 4 5 - 4 - 1 - 0 -', fills: true },
  sad: { bpm: 72, root: 45, scale: 'minor', prog: [0, 5, 3, 6], rhythm: 'C---------------', kick: '................', mel: '4 - - 2 3 - 2 0 2 - - 0 1 - 0 - 2 - - 4 5 - 4 2 3 - - - 2 - - -', clean: true },
};
const M = { track: null, step: 0, next: 0, intensity: 0, timer: null, gtr: null, lead: null };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function deg2midi(tr, deg, oct = 0) { const sc = SCALES[tr.scale]; const n = sc.length; const o = Math.floor(deg / n); return tr.root + sc[((deg % n) + n) % n] + 12 * (o + oct); }
function distCurve(k) { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }
function makeAmp(drive, cab, vol) {
  // pre-gain -> waveshaper -> cabinet (lowpass + mid peak) -> gain -> music bus
  const pre = ctx.createGain(); pre.gain.value = 1;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
  const ws = ctx.createWaveShaper(); ws.curve = distCurve(drive); ws.oversample = '2x';
  const peak = ctx.createBiquadFilter(); peak.type = 'peaking'; peak.frequency.value = 1400; peak.gain.value = 5; peak.Q.value = 0.9;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cab; lp.Q.value = 0.7;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = cab * 1.4;
  const g = ctx.createGain(); g.gain.value = vol;
  pre.connect(hp); hp.connect(ws); ws.connect(peak); peak.connect(lp); lp.connect(lp2); lp2.connect(g); g.connect(musicBus);
  return { input: pre, out: g };
}
function ensureAmps() {
  if (M.gtr) return;
  M.gtrL = makeAmp(14, 3600, 0.075); M.gtrR = makeAmp(14, 3400, 0.075);
  const pl = ctx.createStereoPanner(); pl.pan.value = -0.6; M.gtrL.out.disconnect(); M.gtrL.out.connect(pl); pl.connect(musicBus);
  const pr = ctx.createStereoPanner(); pr.pan.value = 0.6; M.gtrR.out.disconnect(); M.gtrR.out.connect(pr); pr.connect(musicBus);
  M.gtr = true; M.lead = makeAmp(22, 4200, 0.05); M.clean = makeAmp(1.2, 3000, 0.12);
}
function guitarHit(midi, t, dur, vol, muted, amp, detune) {
  // power chord: root, fifth, octave; two slightly detuned saws per note
  [0, 7, 12].forEach((iv, k) => {
    if (muted && k === 2) return;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi + iv); o.detune.value = detune + (k - 1) * 4;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(muted ? 0.0001 : vol * 0.5, t + (muted ? 0.11 : dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (muted) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; o.connect(f); node = f; }
    node.connect(g); g.connect(amp.input); o.start(t); o.stop(t + dur + 0.05);
  });
}
function leadNote(midi, t, dur, vol, clean) {
  const o = ctx.createOscillator(); o.type = clean ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(midi);
  const o2 = ctx.createOscillator(); o2.type = clean ? 'sine' : 'square'; o2.frequency.value = mtof(midi); o2.detune.value = 7;
  // delayed vibrato like a real guitarist
  const lfo = ctx.createOscillator(); lfo.frequency.value = 5.8; const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.3 ? 22 : 0, t + Math.min(dur, 0.35));
  lfo.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.setTargetAtTime(vol * 0.7, t + 0.05, 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
  o.connect(g); o2.connect(g); g.connect((clean ? M.clean : M.lead).input);
  [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + dur + 0.12); });
}
function bassNote(midi, t, dur, vol) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi);
  const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = mtof(midi);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1200, t); f.frequency.exponentialRampToValueAtTime(250, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f); s.connect(f); f.connect(g); g.connect(musicBus); o.start(t); s.start(t); o.stop(t + dur + 0.05); s.stop(t + dur + 0.05);
}
function padChord(tr, chord, t, dur, vol) {
  [0, 2, 4].forEach(k => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(deg2midi(tr, chord + k, 0)); o.detune.value = rand(-8, 8);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
  });
}
function drum(kind, t, vol) {
  if (kind === 'k') {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.25);
    const c = ctx.createBufferSource(); c.buffer = noiseBuf; const cf = ctx.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 3000; const cg = ctx.createGain(); cg.gain.setValueAtTime(vol * 0.25, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.015); c.connect(cf); cf.connect(cg); cg.connect(musicBus); c.start(t, Math.random()); c.stop(t + 0.03);
  } else if (kind === 's') {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.15);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(vol, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); s.connect(f); f.connect(sg); sg.connect(musicBus); s.start(t, Math.random()); s.stop(t + 0.22);
  } else if (kind === 'h' || kind === 'c' || kind === 'r') {
    const d = kind === 'h' ? 0.045 : kind === 'r' ? 0.35 : 1.6;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = kind === 'h' ? 8000 : 5000;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(musicBus); s.start(t, Math.random()); s.stop(t + d + 0.02);
  } else if (kind[0] === 't') {
    const fq = { t1: 220, t2: 160, t3: 110 }[kind];
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(fq, t); o.frequency.exponentialRampToValueAtTime(fq * 0.6, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.32);
  }
}
function schedule() {
  if (!M.track || !ctx) return;
  const tr = M.track; const spb = 60 / tr.bpm / 4; // seconds per 16th
  const melTokens = tr._mel || (tr._mel = tr.mel.split(' '));
  while (M.next < now() + 0.25) {
    const t = M.next, s16 = M.step % 16, barIdx = Math.floor(M.step / 16), bar = barIdx % tr.prog.length;
    const chord = tr.prog[bar]; const I = M.intensity; const rootMidi = deg2midi(tr, chord, -1);
    const phraseEnd = bar === tr.prog.length - 1 && s16 >= 12;
    // pad + bass foundation
    if (s16 === 0) padChord(tr, chord, t, spb * 16, I < 0.4 ? 0.03 : 0.018);
    if (tr.clean) { if (s16 === 0) bassNote(rootMidi - 12, t, spb * 14, 0.13); }
    else if (I < 0.4) { if (s16 % 8 === 0) bassNote(rootMidi - 12, t, spb * 7, 0.13); }
    else { const r = tr.rhythm[s16]; if (r === 'm' || r === 'C') bassNote(rootMidi - 12, t, spb * (r === 'C' ? 2 : 1), 0.12); }
    // rhythm guitars (double tracked L/R)
    if (I >= 0.4 && !tr.clean) {
      const r = tr.rhythm[s16];
      if (r === 'C' || r === 'm') {
        let dur = spb; for (let k = s16 + 1; k < 16 && tr.rhythm[k] === '-'; k++) dur += spb;
        guitarHit(rootMidi, t, r === 'm' ? spb * 0.9 : dur, r === 'C' ? 0.5 : 0.42, r === 'm', M.gtrL, -6);
        guitarHit(rootMidi, t + 0.006, r === 'm' ? spb * 0.9 : dur, r === 'C' ? 0.5 : 0.42, r === 'm', M.gtrR, 6);
      }
    } else if (tr.clean && s16 % 4 === 0) {
      [0, 2, 4, 7].forEach((k, i) => leadNote(deg2midi(tr, chord + k, 0), t + i * spb * 0.5, spb * 6, 0.06, true));
    }
    // drums
    if (!tr.clean) {
      if (I >= 0.15) {
        const fill = tr.fills && phraseEnd && I >= 0.4;
        if (fill) { drum(['t1', 't1', 't2', 't3'][s16 - 12], t, 0.5); if (s16 % 2 === 1) drum('s', t, 0.4); }
        else {
          if (I >= 0.4 ? tr.kick[s16] === 'x' : (s16 === 0 || s16 === 8)) drum('k', t, 0.55);
          if (s16 === 4 || s16 === 12) drum('s', t, I >= 0.4 ? 0.5 : 0.25);
          if (I >= 0.4) drum(tr.bpm > 150 ? 'r' : 'h', t, s16 % 4 === 0 ? 0.07 : 0.035);
          else if (s16 % 4 === 2) drum('h', t, 0.03);
        }
        if (s16 === 0 && bar === 0 && I >= 0.4) drum('c', t, 0.16);
      }
    }
    // lead guitar melody
    if ((I >= 0.75 || tr === TRACKS.title || tr === TRACKS.hope) && s16 % 2 === 0) {
      const idx = (barIdx % 4) * 8 + s16 / 2; const tok = melTokens[idx % melTokens.length];
      if (tok !== '-' && tok !== '.') {
        let len = 1; while (melTokens[(idx + len) % melTokens.length] === '-' && len < 8) len++;
        leadNote(deg2midi(tr, +tok, 1), t, spb * 2 * len * 0.95, tr.clean ? 0.12 : 0.22, !!tr.clean);
        if (I >= 0.95 && !tr.clean) leadNote(deg2midi(tr, +tok + 2, 1), t, spb * 2 * len * 0.95, 0.11, false); // harmony line in big moments
      }
    }
    M.step++; M.next += spb;
  }
}
// Streamed soundtrack (generated with ACE-Step 1.5). Two <audio> decks crossfade; loop points skip the fade-out tail.
// Plain media elements (not WebAudio) so it also works when opened from file://.
import LOOPS from '../assets/music/final/loops.json';
const decks = []; let deckI = 0;
function deck() { if (!decks.length) for (let i = 0; i < 2; i++) { const a = new window.Audio(); a.preload = 'auto'; a._vol = 0; a._target = 0; decks.push(a); } return decks; }
const MUTE = /[?&]mute=1/.test(location.search); // ?mute=1 silences everything (used for automated test runs)
let hiddenMute = false;
function musicVol() { if (MUTE || hiddenMute) return 0; const s = G.settings || {}; return (s.master ?? 0.8) * (s.music ?? 0.6); }
// a background tab / hidden window must not keep playing: pause the soundtrack and suspend SFX until it is visible again
document.addEventListener('visibilitychange', () => {
  hiddenMute = document.hidden;
  for (const a of decks) { if (hiddenMute) { a._held = !a.paused; a.pause(); } else if (a._held && a._target > 0 && !MUTE) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } }
  if (ctx) { if (hiddenMute) ctx.suspend(); else ctx.resume(); }
});
let fadeTimer = null;
function tickFade() {
  const mv = musicVol();
  for (const a of decks) {
    a._vol += (a._target - a._vol) * 0.12; if (Math.abs(a._target - a._vol) < 0.005) a._vol = a._target;
    a.volume = Math.max(0, Math.min(1, a._vol * mv));
    if (a !== decks[deckI] || !Music.current) a._target = 0; // only the active deck may ever be audible: nothing else can linger under it
    if (a._target === 0 && a._vol === 0 && !a.paused) a.pause();
    const L = a._loop; if (L && !a.paused && a.currentTime >= L.end) a.currentTime = L.start + (L.loopFrom || 0);
  }
}
const VARIANTS = { war: ['war', 'war2', 'war3'], boss: ['boss', 'boss2', 'boss3', 'boss4'] };
const queues = {};
function nextVariant(name) {
  const v = VARIANTS[name] && VARIANTS[name].filter(f => LOOPS[f]); if (!v || v.length < 2) return name;
  let q = queues[name]; if (!q || !q.length) { const last = q && q.last; q = v.slice().sort(() => Math.random() - 0.5); if (q[0] === last) q.push(q.shift()); queues[name] = q; }
  const f = q.shift(); q.last = f; return f;
}
export const Music = {
  current: null, intensity: 0.6,
  play(name, intensity) {
    if (intensity !== undefined) this.setIntensity(intensity);
    if (this.current === name) return; if (!LOOPS[name]) return;
    // battle and boss music rotate through several tracks: each new request for 'war' or 'boss' gets the next one in a shuffled order
    const file = nextVariant(name), L = LOOPS[file];
    deck(); if (!fadeTimer) fadeTimer = setInterval(tickFade, 50);
    const old = decks[deckI]; old._target = 0;
    deckI = 1 - deckI; const a = decks[deckI];
    if (old._vol < 0.02) { old._vol = 0; old.pause(); } // nothing audible to fade: cut it now
    a.src = 'music/' + file + '.mp3'; this.track = file; a._loop = L; a.currentTime = L.start; a._vol = 0; a._target = this.level();
    a.volume = 0; a.muted = MUTE; this.current = name; if (MUTE) return; // start silent; ?mute=1 never starts playback at all
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    this.current = name;
  },
  debug() { return decks.map(d => [d.src.split('/').pop(), d.paused, +d._vol.toFixed(2), d._target]); },
  level() { return 0.35 + 0.65 * Math.min(1, Math.max(0, this.intensity)); },
  stop() { for (const a of decks) a._target = 0; this.current = null; },
  setIntensity(i) { this.intensity = i; if (decks.length && this.current) decks[deckI]._target = this.level(); },
};
