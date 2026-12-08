// Runtime for pre-rendered 3D->pixel sprites (built by tools/sprites/build_sprites.py in Blender).
// Each atlas: 20 frames (columns) x 5 view angles (rows: 0,45,90,135,180 deg); 225..315 are mirrored.
import { THREE, G } from './core.js';
import { ATLAS_URLS, PORTRAIT_URLS } from './spriteAssets.js';

export const PPM = 46;
export const CW = 120, CH = 136;
export const ROWS = 5, NF = 20;
export const FRAMES = { idle: [0], walk: [1, 2, 3, 4], aim: [5], fire: [6], pain: [7], death: [8, 9, 10, 11, 12, 13], leap: [14], kiThrow: [15], charge: [16], beam: [17], powerUp: [18], hover: [19] };

// per-sprite gameplay visuals (blood colour, scale)
export const LOOKS = {
  ffSoldier: { blood: [0.4, 0.1, 0.6] }, ffHeavy: { blood: [0.6, 0.1, 0.3], scale: 1.15 }, ffElite: { blood: [0.4, 0.1, 0.6] },
  saibaman: { blood: [0.3, 0.7, 0.2], scale: 0.75 }, rrTrooper: { blood: [0.6, 0.05, 0.05] }, rrRobot: { blood: [0.3, 0.3, 0.3], scale: 1.15, armor: '#b02020' },
  gpOfficer: { blood: [0.6, 0.05, 0.05] }, resistance: { blood: [0.6, 0.05, 0.05] }, saiyan: { blood: [0.6, 0.05, 0.05] }, namekian: { blood: [0.6, 0.2, 0.6] },
  civilian: { blood: [0.6, 0.05, 0.05] }, kragg: { blood: [0.6, 0.1, 0.3], scale: 1.6 }, nyx: { blood: [0.4, 0.1, 0.6], scale: 1.25 }, zorvath: { blood: [0.5, 0.1, 0.5], scale: 1.45 },
  voss: { blood: [0.6, 0.05, 0.05] }, zorvath2: { blood: [0.5, 0.1, 0.5], scale: 1.5 }, rrBazooka: { blood: [0.6, 0.05, 0.05] }, rrDrone: { blood: [0.3, 0.3, 0.3], scale: 1.2 }, rrHeli: { blood: [0.3, 0.3, 0.3], scale: 2.4, armor: '#b02020' }, rrTank: { blood: [0.3, 0.3, 0.3], scale: 2.6, armor: '#808060' }, hollis: { blood: [0.6, 0.05, 0.05] }, resistance_4: { blood: [0.6, 0.05, 0.05], weapon: { kind: 'rocket', dmg: 18, rate: 3.6, burst: 1, speed: 26, spread: 0.03, color: 0xff7030, explode: 2.6 } }, quarro: { blood: [0.6, 0.05, 0.05] }, frostDemon: { blood: [0.4, 0.1, 0.6] }, rrBattleship: { blood: [0.3, 0.3, 0.3] }, linshui: { blood: [0.6, 0.05, 0.05] }, dot: { blood: [0.6, 0.05, 0.05] },
};

// ---------- Loading ----------
const ATLAS = {};
export function preloadSprites() {
  const jobs = Object.entries(ATLAS_URLS).map(([k, url]) => new Promise(res => {
    const img = new Image(); img.onload = () => {
      const t = new THREE.Texture(img); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      ATLAS[k] = { tex: t, img, type: k }; res();
    }; img.onerror = () => { console.warn('sprite missing', k); res(); }; img.src = url;
  }));
  return Promise.all(jobs);
}
export function getAtlas(type) { return ATLAS[type] || ATLAS.ffSoldier; }
// Look variants: an atlas named '<sprite>_<n>' is another face for the same unit (e.g. ffSoldier_3).
export function pickSprite(base) {
  const pool = Object.keys(ATLAS).filter(k => k === base || (k.startsWith(base + '_') && /^\d+$/.test(k.slice(base.length + 1))));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : base;
}
export function lookOf(key) { return LOOKS[key] || LOOKS[key.replace(/_\d+$/, '')] || {}; }

// ---------- Portraits ----------
export const CAST = {
  kenji: { p: 'kenji_g', name: 'Pvt. Kenji Akagi' }, voss: { p: 'voss2', name: 'Sgt. Mara Voss' }, hollis: { p: 'hollis_g', name: 'General Hollis' },
  quarro: { p: 'quarro2', name: 'Inspector Quarro' }, tarra: { p: 'tarra', name: 'Tarra' }, kesh: { p: 'kesh_g', name: 'Kesh' },
  linshui: { p: 'linshui2', name: 'Master Lin Shui' }, dot: { p: 'dot_g', name: 'Dot' }, zorvath: { p: 'zorvath_g', name: 'Admiral Zorvath' },
  nyx: { p: 'nyx_g', name: 'Captain Nyx' }, kragg: { p: 'kragg_g', name: 'Kragg the Breaker' }, command: { p: 'command_g', name: 'RR Command' },
  radio: { p: 'radio_g', name: 'Radio' }, okafor: { p: 'okafor_g', name: 'Cpl. Okafor' }, sato: { p: 'sato_g', name: 'Pvt. Sato' }, grell: { p: 'grell_g', name: 'Pvt. Grell' },
  mom: { p: 'mom', name: 'Mom (phone)' }, brandt: { p: 'brandt_g', name: 'Capt. Brandt, RR Security' }, ff: { p: 'ffsoldier_g', name: 'Frieza Force' }, civ: { p: 'civilian_g', name: 'Civilian' }, narrator: { p: null, name: '' }, scientist: { p: 'scientist_g', name: 'Dr. Ume, Capsule Corp.' }, ninja: { p: 'ninja_g', name: 'Shade, RR Infiltration' },
  okran: { p: 'okran', name: 'Okran' }, frostDemon: { p: 'frostDemon', name: 'Lord Kryost' }, pilot: { p: 'gpOfficer', name: 'Wing Lead Ferra, GP' }, gpPilot: { p: 'gpOfficer', name: 'Patrol Pilot' }, brenn: { p: 'gpOfficer', name: 'Officer Brenn, GP' },
  yardmaster: { p: 'civilian_g', name: 'Yardmaster Ito' }, medic: { p: 'civilian_g', name: 'Nurse Haya' }, foreman: { p: 'civilian_g', name: 'Foreman Duro' },
};
export function portrait(id) { const c = CAST[id]; return c && c.p ? PORTRAIT_URLS[c.p] || null : null; }
export function castName(id) { return CAST[id] ? CAST[id].name : id; }

// ---------- Billboard ----------
export class SpriteBody {
  constructor(type, variant = 0, scale = 1) {
    this.atlas = getAtlas(type); const look = lookOf(type); const s = (look.scale || 1) * scale; this.scale = s;
    this.w = CW / PPM * s; this.h = CH / PPM * s;
    const geo = new THREE.PlaneGeometry(this.w, this.h); geo.translate(0, this.h / 2 - 6 / PPM * s, 0);
    this.mat = new THREE.MeshBasicMaterial({ map: this.atlas.tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: true });
    this.mesh = new THREE.Mesh(geo, this.mat); this.uv = geo.attributes.uv;
    const sh = new THREE.Mesh(BLOB.geo, BLOB.mat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; sh.scale.set(s, s, 1); this.shadow = sh;
    this.group = new THREE.Group(); this.group.add(this.mesh); this.group.add(sh);
    this.frame = -1; this.row = -1; this.flip = null; this.tint = new THREE.Color(1, 1, 1); this.flashT = 0;
    this.setFrame(0, 0, false);
  }
  setFrame(frame, row, flip) {
    if (frame === this.frame && row === this.row && flip === this.flip) return;
    this.frame = frame; this.row = row; this.flip = flip;
    const u0 = frame / NF, u1 = (frame + 1) / NF, v1 = 1 - row / ROWS, v0 = 1 - (row + 1) / ROWS;
    const a = flip ? u1 : u0, b = flip ? u0 : u1;
    this.uv.setXY(0, a, v1); this.uv.setXY(1, b, v1); this.uv.setXY(2, a, v0); this.uv.setXY(3, b, v0); this.uv.needsUpdate = true;
  }
  // facing = world yaw the character faces (0 = +Z). Chooses the view row from the camera angle; billboards around Y.
  update(pos, facing, frame, dt, ambient = 1) {
    this.group.position.copy(pos);
    const cam = G.camera.position; const viewYaw = Math.atan2(cam.x - pos.x, cam.z - pos.z);
    this.mesh.rotation.y = viewYaw;
    let rel = viewYaw - facing; rel = ((rel % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    // hysteresis: keep the current view until the angle is clearly past the boundary, so sprites don't flicker between views/mirrors
    const f = rel / (Math.PI / 4); let idx = Math.round(f);
    if (this.vIdx !== undefined) { const d = Math.abs(((f - this.vIdx) % 8 + 12) % 8 - 4); if (d < 0.68) idx = this.vIdx; }
    this.vIdx = idx; let row = Math.min(4, Math.abs(idx));
    // rendered rows rotate the character to its left (+yaw); mirror for the other side
    this.setFrame(frame, row, idx > 0 && row !== 0 && row !== 4);
    if (this.flashT > 0) { this.flashT -= dt; this.mat.color.setRGB(2.4, 2.4, 2.4); }
    else this.mat.color.setRGB(this.tint.r * ambient * 0.76, this.tint.g * ambient * 0.76, this.tint.b * ambient * 0.76);
  }
  flash(t = 0.06) { this.flashT = t; }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
const BLOB = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 4, 32, 32, 30); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return { geo: new THREE.PlaneGeometry(1.4, 1.4), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }) };
})();
