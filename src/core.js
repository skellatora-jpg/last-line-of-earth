// Core engine: renderer, post-processing, input, task scheduler, math helpers, shared state.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
export { THREE };

// ---------- Shared global state ----------
export const G = {
  scene: null, camera: null, renderer: null, composer: null, bloom: null, post: null,
  time: 0, dt: 0, timeScale: 1,
  player: null, world: null, actors: [], bosses: [], pickups: [],
  state: 'title', // title | menu | play | cutscene | paused | dead | debrief
  mission: null, missionCtx: null,
  settings: null, save: null,
  shake: 0, damageFlash: 0, healFlash: 0,
  hostile: null, // function(teamA, teamB) -> bool
  difficulty: 1,
  stats: null,
};

// ---------- Math helpers ----------
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const tmpV = [V3(), V3(), V3(), V3(), V3(), V3()];
// hit stop: a few frames of near-frozen time on heavy impacts (real seconds; rate-limited so automatic fire never stutters)
G.hitStop = 0; G.lastStop = -9;
G.freeze = (s, force = false) => { if (!(s > 0)) return; const t = performance.now() / 1000; if (!force && t - G.lastStop < 0.6) return; G.lastStop = t; G.hitStop = Math.max(G.hitStop, s); };
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
export function angleWrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

// ---------- Task scheduler (generator coroutines) ----------
// yield <number>  -> wait seconds (scaled game time)
// yield <function> -> wait until function returns truthy
// yield <generator/Task> -> wait for sub-task
export class Task {
  constructor(gen, owner) { this.gen = gen; this.owner = owner; this.wait = 0; this.cond = null; this.sub = null; this.done = false; this.killed = false; }
  kill() { this.killed = true; this.done = true; if (this.sub) this.sub.kill(); }
  step(dt) {
    if (this.done) return;
    if (this.owner && this.owner.dead) { this.kill(); return; }
    if (this.sub) { this.sub.step(dt); if (!this.sub.done) return; this.sub = null; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return; }
    if (this.cond) { if (!this.cond()) return; this.cond = null; }
    for (let guard = 0; guard < 64; guard++) {
      let r;
      try { r = this.gen.next(); } catch (e) { console.error('Task error', e); this.done = true; return; }
      if (r.done) { this.done = true; return; }
      const v = r.value;
      if (typeof v === 'number') { this.wait = v; if (v > 0) return; }
      else if (typeof v === 'function') { if (!v()) { this.cond = v; return; } }
      else if (v instanceof Task) { this.sub = v; if (!v.done) return; this.sub = null; }
      else if (v && typeof v.next === 'function') { this.sub = new Task(v, this.owner); this.sub.step(0); if (!this.sub.done) return; this.sub = null; }
      else return; // yield null = next frame
    }
  }
}
export const Tasks = {
  list: [],
  run(gen, owner) { const t = new Task(gen, owner); this.list.push(t); t.step(0); return t; },
  update(dt) { for (let i = 0; i < this.list.length; i++) this.list[i].step(dt); this.list = this.list.filter(t => !t.done); },
  clear() { this.list.forEach(t => t.kill()); this.list = []; },
};

// ---------- Renderer & post ----------
const PostShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uDamage: { value: 0 }, uHeal: { value: 0 },
    uVignette: { value: 0.9 }, uAberr: { value: 0.0 }, uFade: { value: 0 }, uBright: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime,uDamage,uHeal,uVignette,uAberr,uFade,uBright; varying vec2 vUv;
    void main(){
      vec2 c=vUv-0.5; float d=length(c);
      float ab=uAberr*0.012+uDamage*0.006;
      vec3 col;
      col.r=texture2D(tDiffuse,vUv+c*ab).r; col.g=texture2D(tDiffuse,vUv).g; col.b=texture2D(tDiffuse,vUv-c*ab).b;
      float vig=smoothstep(0.85,0.25,d*uVignette); col*=mix(0.74,1.0,vig);
      float lum=dot(max(col,0.0),vec3(0.3,0.59,0.11)); col*=uBright*(1.0+1.1*uBright*exp(-lum*16.0)); // open up the shadows: dark rooms stay moody, but you can see what is in them
      col=mix(col,vec3(0.9,0.05,0.02),uDamage*smoothstep(0.2,0.75,d)*0.85);
      col=mix(col,vec3(0.2,1.0,0.4),uHeal*smoothstep(0.3,0.8,d)*0.4);
      col=mix(col,vec3(0.0),uFade);
      gl_FragColor=vec4(col,1.0);
    }`,
};

export function initRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.05, 2500);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 0 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.75, 0.55, 0.82);
  composer.addPass(bloom);
  const post = new ShaderPass(PostShader);
  composer.addPass(post);
  composer.addPass(new OutputPass());

  Object.assign(G, { renderer, scene, camera, composer, bloom, post });
  window.addEventListener('resize', onResize);
  return G;
}
export function applyQuality(q) {
  // q: 0 low, 1 medium, 2 high
  const r = G.renderer; if (!r) return;
  r.setPixelRatio(q === 0 ? 0.75 : q === 1 ? 1 : Math.min(window.devicePixelRatio, 1.5));
  r.shadowMap.enabled = q > 0;
  G.bloom.enabled = q > 0;
  G.composer.setPixelRatio(r.getPixelRatio()); // the picture is drawn by the composer, which keeps its own ratio: without this the setting never changed the resolution
  for (const t of [G.composer.renderTarget1, G.composer.renderTarget2]) { const s = q >= 2 ? 4 : 0; if (t.samples !== s) { t.samples = s; t.dispose(); } } // smooth geometry edges on High
  onResize();
}
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  G.renderer.setSize(w, h); G.composer.setSize(w, h);
}

// ---------- Input ----------
export const Input = {
  keys: {}, pressed: {}, released: {}, mdx: 0, mdy: 0, mouse: [false, false, false], mousePressed: [false, false, false], wheel: 0, locked: false,
  init(canvas) {
    window.addEventListener('keydown', e => {
      // crouch is Ctrl: keep Ctrl+S / Ctrl+D / Ctrl+F and friends from opening browser dialogs mid-fight (they also eat the key-up)
      if (['Tab', 'Space', 'AltLeft', 'ControlLeft'].includes(e.code) || (e.ctrlKey && (e.code === 'KeyW' || (this.locked && /^(Key|Digit)/.test(e.code))))) e.preventDefault();
      if (!this.keys[e.code]) this.pressed[e.code] = true; this.keys[e.code] = true;
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; this.released[e.code] = true; });
    // a key released while the window is not focused never sends its key-up: drop everything held when focus goes
    const letGo = () => { this.keys = {}; this.mouse = [false, false, false]; };
    window.addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
    window.addEventListener('mousemove', e => { if (this.locked) { this.mdx += e.movementX; this.mdy += e.movementY; } });
    window.addEventListener('mousedown', e => { this.mouse[e.button] = true; this.mousePressed[e.button] = true; });
    window.addEventListener('mouseup', e => { this.mouse[e.button] = false; if (e.button > 2) e.preventDefault(); }); // side buttons dash: they must not also page the browser back
    window.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) this.onUnlock && this.onUnlock(); });
    this.canvas = canvas;
  },
  lock() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  endFrame() { this.pressed = {}; this.released = {}; this.mdx = 0; this.mdy = 0; this.mousePressed = [false, false, false]; this.wheel = 0; },
  down(code) { return !!this.keys[code]; },
  hit(code) { return !!this.pressed[code]; },
};

// free the GPU memory behind an object that has left the scene (three.js never does it by itself); anything shared simply uploads again if it is still in use
export function trash(obj, textures = false) {
  obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (textures && o.material) for (const m of [].concat(o.material)) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap']) if (m[k]) m[k].dispose(); });
}
// ---------- Canvas texture helpers ----------
export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (opts.nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; }
  t.anisotropy = 4;
  return t;
}
export function noiseFill(ctx, w, h, base, variance, scale = 1) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * variance;
    d[i] = clamp(base[0] + n, 0, 255); d[i + 1] = clamp(base[1] + n, 0, 255); d[i + 2] = clamp(base[2] + n * scale, 0, 255); d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
