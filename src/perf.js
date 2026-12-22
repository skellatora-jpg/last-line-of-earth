// Keeps the game smooth on a busy or slower machine.
import { G } from './core.js';

// Draw things that share a shader one after another: switching shader is the dearest thing the renderer does, and
// three.js only groups by material. LightPool notes each material's program id as it walks the scene.
const sortOpaque = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.material._pid | 0) - (b.material._pid | 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

const WIN = 1.5;
export const Perf = {
  level: 0, sort: true, shadowHz: 30, info: '',
  acc: 0, frames: [], t: 0, trial: null, holdUntil: 0, goodFor: 0, ups: 0, clock: 0,
  init() { G.renderer.setOpaqueSort(sortOpaque); G.renderer.shadowMap.autoUpdate = false; G.renderer.shadowMap.needsUpdate = true; },
  reset() { this.level = 0; this.trial = null; this.holdUntil = this.clock + 3; this.frames.length = 0; this.t = 0; this.goodFor = 0; this.ups = 0; },
  apply() {
    const r = G.renderer, c = G.composer, q = G.settings.quality;
    const base = q === 0 ? 0.75 : q === 1 ? 1 : Math.min(window.devicePixelRatio, 1.5), pr = base * [1, 1, 0.8, 0.65][this.level], s = q >= 2 && this.level === 0 ? 4 : 0;
    this.shadowHz = [30, 15, 15, 12][this.level];
    for (const t of [c.renderTarget1, c.renderTarget2]) if (t.samples !== s) { t.samples = s; t.dispose(); }
    if (Math.abs(r.getPixelRatio() - pr) > 0.001) { r.setPixelRatio(pr); c.setPixelRatio(pr); }
  },
  // raw: real seconds since the last frame
  update(raw) {
    this.clock += raw; this.acc += raw;
    if (this.acc >= 1 / this.shadowHz - 0.002) { this.acc = 0; G.renderer.shadowMap.needsUpdate = true; } // shadows do not need redrawing at the full frame rate
    if (G.settings.autoQuality === false || G.state !== 'play' || document.hidden || raw > 0.25 || this.clock < this.holdUntil) { this.frames.length = 0; this.t = 0; return; }
    this.frames.push(raw); this.t += raw; if (this.t < WIN) return;
    const f = this.frames.sort((a, b) => a - b), med = f[f.length >> 1]; this.frames = []; this.t = 0;
    if (this.trial) { // did the last step down help? if not (the processor is the limit) give the picture back
      const { from, was } = this.trial; this.trial = null;
      if (med > was * 0.94) { this.level = from; this.apply(); this.holdUntil = this.clock + 30; return; }
    }
    if (med > 1 / 55 && this.level < 3) { this.trial = { from: this.level, was: med }; this.level++; this.apply(); this.holdUntil = this.clock + 0.6; this.goodFor = 0; }
    else if (med < 1 / 95 && this.level > 0 && this.ups < 2) { if ((this.goodFor += WIN) > 30) { this.goodFor = 0; this.ups++; this.level--; this.apply(); this.holdUntil = this.clock + 1; } }
    else this.goodFor = 0;
  },
};
