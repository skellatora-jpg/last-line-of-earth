// VFX: GPU particle pool, explosions, flash lights, beams, tracers, debris physics, decals, telegraph markers.
import { THREE, G, rand, V3, clamp, Tasks } from './core.js';
import { SFX } from './audio.js';
import { UI_URLS } from './spriteAssets.js';

// hand-drawn effect art (assets/ui_user/fx_*.png)
const artTex = {};
export function fxTex(name) {
  if (artTex[name] !== undefined) return artTex[name];
  const url = UI_URLS['fx_' + name]; if (!url) return (artTex[name] = null);
  const t = new THREE.Texture(); const img = new Image(); img.onload = () => { t.image = img; t.userData.aspect = img.width / img.height; t.needsUpdate = true; }; img.src = url;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.userData.aspect = 1;
  return (artTex[name] = t);
}
const BOOM = ['boom1', 'boom2', 'boom3', 'boom4', 'dust'];

// ---------- Particles (single Points draw call, additive + alpha variants) ----------
const MAXP = 6000;
class ParticlePool {
  constructor(blending) {
    this.pos = new Float32Array(MAXP * 3); this.col = new Float32Array(MAXP * 4); this.size = new Float32Array(MAXP);
    this.vel = new Float32Array(MAXP * 3); this.life = new Float32Array(MAXP); this.maxLife = new Float32Array(MAXP);
    this.grav = new Float32Array(MAXP); this.drag = new Float32Array(MAXP); this.s0 = new Float32Array(MAXP); this.s1 = new Float32Array(MAXP);
    this.c0 = new Float32Array(MAXP * 4); this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: window.innerHeight * 0.5 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; varying float vN; uniform float uScale;
        void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uScale/max(0.1,-mv.z); vN=clamp(floor(gl_PointSize/(uScale/160.0)),3.0,48.0); vC.a*=clamp(1.7-gl_PointSize/(uScale*0.4),0.0,1.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: blending === 'add'
        ? `varying vec4 vC; varying float vN; void main(){ vec2 q=(floor(gl_PointCoord*vN)+0.5)/vN; vec2 c=q-0.5; float d=max(length(c), (abs(c.x)+abs(c.y))*0.72); float a=smoothstep(0.5,0.0,d); a=floor(a*4.0+0.35)/4.0; if(a<=0.0) discard; vec3 col=mix(vC.rgb, vec3(1.0), step(0.74,a)*0.65); gl_FragColor=vec4(col*a*vC.a*2.0, 1.0); }`
        : `varying vec4 vC; varying float vN; void main(){ vec2 q=(floor(gl_PointCoord*vN)+0.5)/vN; vec2 c=q-0.5; float d=length(c); if(d>0.47) discard; float sh=step(0.3,d)*step(0.0,c.y+c.x*0.3); vec3 col=vC.rgb*(1.0-sh*0.35)+step(d,0.18)*step(c.y,-0.05)*0.12; gl_FragColor=vec4(col, step(0.25,vC.a*1.2)*min(1.0,vC.a*1.6)); }`,
      transparent: true, depthWrite: false,
      blending: blending === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false;
    this.points.renderOrder = blending === 'add' ? 10 : 9;
    this.geo = geo; this.mat = mat;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % MAXP;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag;
    this.c0[i * 4] = r; this.c0[i * 4 + 1] = g; this.c0[i * 4 + 2] = b; this.c0[i * 4 + 3] = a;
  }
  update(dt) {
    const p = this.pos, v = this.vel, L = this.life;
    for (let i = 0; i < MAXP; i++) {
      if (L[i] <= 0) { if (this.size[i] !== 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; } continue; }
      L[i] -= dt; const t = 1 - L[i] / this.maxLife[i];
      const dr = Math.exp(-this.drag[i] * dt);
      v[i * 3] *= dr; v[i * 3 + 1] = v[i * 3 + 1] * dr - this.grav[i] * dt; v[i * 3 + 2] *= dr;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.05 && this.grav[i] > 0) { p[i * 3 + 1] = 0.05; v[i * 3 + 1] *= -0.3; }
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.col[i * 4] = this.c0[i * 4]; this.col[i * 4 + 1] = this.c0[i * 4 + 1]; this.col[i * 4 + 2] = this.c0[i * 4 + 2];
      this.col[i * 4 + 3] = this.c0[i * 4 + 3] * (1 - t) * Math.min(1, t * 12 + 0.2);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
    this.mat.uniforms.uScale.value = window.innerHeight * 0.5 / Math.tan(G.camera.fov * Math.PI / 360);
  }
  clear() { this.life.fill(0); }
}

// ---------- Debris (instanced boxes with simple physics) ----------
const MAXD = 400;
class DebrisPool {
  constructor() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAXD); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.items = []; for (let i = 0; i < MAXD; i++) this.items.push({ life: 0, p: V3(), v: V3(), r: V3(), rv: V3(), s: 1 });
    this.cursor = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.sv = V3();
    const c = new THREE.Color(0x777777); for (let i = 0; i < MAXD; i++) { this.mesh.setColorAt(i, c); this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
  }
  spawn(pos, vel, size, color) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % MAXD; const d = this.items[i];
    d.life = rand(3, 6); d.p.copy(pos); d.v.copy(vel); d.r.set(rand(0, 6), rand(0, 6), rand(0, 6)); d.rv.set(rand(-8, 8), rand(-8, 8), rand(-8, 8)); d.s = size;
    this.mesh.setColorAt(i, new THREE.Color(color)); this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    for (let i = 0; i < MAXD; i++) {
      const d = this.items[i]; if (d.life <= 0) continue;
      d.life -= dt; d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt); d.r.addScaledVector(d.rv, dt);
      const floor = d.s * 0.5;
      if (d.p.y < floor) { d.p.y = floor; d.v.y *= -0.35; d.v.x *= 0.6; d.v.z *= 0.6; d.rv.multiplyScalar(0.6); }
      const sc = d.life < 0.5 ? d.s * (d.life / 0.5) : d.s;
      this.q.setFromEuler(this.e.set(d.r.x, d.r.y, d.r.z)); this.sv.set(sc, sc, sc);
      this.m.compose(d.p, this.q, this.sv); this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.items.forEach((d, i) => { d.life = 0; this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }); this.mesh.instanceMatrix.needsUpdate = true; }
}

// ---------- Glow material for beams/rings ----------

// ---------- anime screen effects: radial speed lines, one-frame impact inversions, star flares ----------
const Anime = { cv: null, x: null, lines: 0, inv: null, white: null, impactT: 0, last: -9 };
function animeLayer() {
  if (Anime.cv) return true;
  const host = document.getElementById('game'); if (!host) return false;
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const inv = document.createElement('div'); inv.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:#fff;mix-blend-mode:difference;display:none';
  const white = document.createElement('div'); white.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:#fff8e0;opacity:0';
  host.append(cv, inv, white); Anime.cv = cv; Anime.x = cv.getContext('2d'); Anime.inv = inv; Anime.white = white; return true;
}
function animeUpdate(dt) {
  if (!animeLayer()) return;
  const S = G.settings || {}, cv = Anime.cv, x = Anime.x;
  const P = G.player; let want = 0;
  if (P && P.vel && G.state === 'play') { const sp = Math.hypot(P.vel.x, P.vel.z); want = clamp((sp - 15.5) / 12, 0, 0.7); }
  Anime.lines = Math.max(want, Anime.lines - dt * 3.2);
  const w = Math.round(innerWidth / 2), h = Math.round(innerHeight / 2);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  x.clearRect(0, 0, w, h);
  if (S.speedLines !== false && Anime.lines > 0.02) {
    const cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy), n = Math.round(40 + 50 * Anime.lines);
    x.fillStyle = `rgba(255,255,255,${0.16 + 0.34 * Anime.lines})`;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r0 = R * (0.92 - 0.42 * Anime.lines * Math.random()), wd = 0.004 + Math.random() * 0.012;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      x.lineTo(cx + Math.cos(a - wd) * R * 1.05, cy + Math.sin(a - wd) * R * 1.05); x.lineTo(cx + Math.cos(a + wd) * R * 1.05, cy + Math.sin(a + wd) * R * 1.05); x.fill();
    }
  }
  if (Anime.impactT > 0) {
    Anime.impactT -= dt; const t = Anime.impactT;
    Anime.inv.style.display = t > 0.13 ? 'block' : 'none';
    Anime.white.style.opacity = t > 0 && t <= 0.13 ? (t / 0.13 * 0.35).toFixed(3) : '0';
  }
}
let _star = null;
function starTex() {
  if (_star) return _star;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#fff';
  for (const [l, wd] of [[62, 5], [40, 3]]) for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + (wd === 3 ? Math.PI / 4 : 0);
    x.beginPath(); x.moveTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); x.lineTo(64 + Math.cos(a + 1.5708) * wd, 64 + Math.sin(a + 1.5708) * wd); x.lineTo(64 - Math.cos(a) * 4, 64 - Math.sin(a) * 4); x.lineTo(64 + Math.cos(a - 1.5708) * wd, 64 + Math.sin(a - 1.5708) * wd); x.fill();
  }
  _star = new THREE.CanvasTexture(c); _star.colorSpace = THREE.SRGBColorSpace; return _star;
}

export function glowMat(color, opacity = 1, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity,uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ float f=abs(dot(vN,vV)); float core=pow(f,2.5); vec3 c=mix(uColor,vec3(1.0),core*0.85); float flick=0.9+0.1*sin(uTime*40.0+vUv.y*30.0);
      gl_FragColor=vec4(c*(0.6+core*1.6)*flick*uOpacity, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side,
  });
}

// ---------- Telegraph ground decal shader (filling ring) ----------
function teleMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uProg: { value: 0 }, uTime: { value: 0 }, uRing: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uProg,uTime,uRing; varying vec2 vUv;
      void main(){ vec2 c=vUv-0.5; float d=length(c)*2.0; if(d>1.0) discard;
        float edge=smoothstep(0.9,0.97,d)*smoothstep(1.0,0.97,d);
        float fill=step(d,uProg)*0.35; float stripes=step(0.5,fract((c.x+c.y)*6.0-uTime*1.5))*0.12;
        float pulse=0.6+0.4*sin(uTime*14.0);
        float a=edge*1.4+fill+stripes*uRing; gl_FragColor=vec4(uColor*a*pulse*1.6,1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
function laneMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uProg: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uProg,uTime; varying vec2 vUv;
      void main(){ float e=smoothstep(0.0,0.06,vUv.x)*smoothstep(1.0,0.94,vUv.x); float border=1.0-smoothstep(0.03,0.1,min(vUv.x,1.0-vUv.x));
        float chev=step(0.6,fract(vUv.y*12.0-uTime*3.0))*0.25; float fill=step(vUv.y,uProg)*0.3; float pulse=0.6+0.4*sin(uTime*16.0);
        gl_FragColor=vec4(uColor*(border*1.5+chev+fill)*e*pulse*1.5,1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// ---------- Point light pool (fixed count avoids shader recompiles) ----------
const NLIGHTS = 6;

export const FX = {
  init() {
    this.add = new ParticlePool('add'); this.smoke = new ParticlePool('alpha'); this.debris = new DebrisPool();
    G.scene.add(this.add.points, this.smoke.points, this.debris.mesh);
    this.lights = []; for (let i = 0; i < NLIGHTS; i++) { const l = new THREE.PointLight(0xffaa55, 0, 30, 1.6); l.userData.life = 0; G.scene.add(l); this.lights.push(l); }
    this.transient = []; // {obj, life, max, update}
    this.decals = []; this.decalGeo = new THREE.PlaneGeometry(1, 1); this.decalGeo.rotateX(-Math.PI / 2);
    this.scorchTex = (() => { // pixel-art scorch: 32x32 texels, jagged edge, dithered falloff, a few embers
      const N = 32, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const im = x.createImageData(N, N);
      const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const dx = i - N / 2 + 0.5, dy = j - N / 2 + 0.5, ang = Math.atan2(dy, dx);
        const r = Math.hypot(dx, dy) / (N / 2) * (1 + 0.18 * Math.sin(ang * 5 + 1.3) + 0.1 * Math.sin(ang * 11));
        const t = 1 - r + (B[(j & 3) * 4 + (i & 3)] / 16 - 0.5) * 0.35; const k = (j * N + i) * 4;
        if (t <= 0.05) continue;
        const lvl = t > 0.6 ? 0 : t > 0.35 ? 1 : 2; const col = [[8, 6, 6], [26, 20, 16], [48, 38, 30]][lvl];
        im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = [235, 190, 130][lvl];
        if (lvl === 0 && ((i * 7 + j * 13) % 29) === 0) { im.data[k] = 255; im.data[k + 1] = 140; im.data[k + 2] = 40; im.data[k + 3] = 255; }
      }
      x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.scorchMat = new THREE.MeshBasicMaterial({ map: this.scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  },
  reset() {
    this.add.clear(); this.smoke.clear(); this.debris.clear();
    this.transient.forEach(t => { G.scene.remove(t.obj); t.dispose && t.dispose(); }); this.transient = [];
    this.decals.forEach(d => G.scene.remove(d)); this.decals = [];
    this.lights.forEach(l => { l.intensity = 0; l.userData.life = 0; });
  },
  update(dt) {
    animeUpdate(dt);
    this.add.update(dt); this.smoke.update(dt); this.debris.update(dt);
    for (const l of this.lights) { if (l.userData.life > 0) { l.userData.life -= dt; l.intensity = Math.max(0, l.userData.peak * (l.userData.life / l.userData.max)); } else l.intensity = 0; }
    for (let i = this.transient.length - 1; i >= 0; i--) {
      const t = this.transient[i]; t.life -= dt;
      if (t.obj.material && t.obj.material.uniforms && t.obj.material.uniforms.uTime) t.obj.material.uniforms.uTime.value = G.time;
      if (t.update) t.update(t, 1 - t.life / t.max, dt);
      if (t.life <= 0) { G.scene.remove(t.obj); if (t.dispose) t.dispose(); this.transient.splice(i, 1); }
    }
  },
  // anime FX API
  speedLines(k = 1) { Anime.lines = Math.max(Anime.lines, k); },
  impactFrame(force = false) {
    const S = G.settings || {}; if (S.impactFlash === false) return;
    if (!force && G.time - Anime.last < 1.2) return; Anime.last = G.time; Anime.impactT = 0.18;
  },
  star(pos, color = 0xffffff, size = 2, life = 0.22) {
    if (G.camera) { const d = G.camera.position.distanceTo(pos); size *= clamp(d / (size * 3), 0.06, 1); } // a flare that goes off on the camera would cover the whole screen (it ignores depth)
    const s = this.take('star', () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); s.renderOrder = 998; return s; });
    const m = s.material; m.color.set(color); m.opacity = 1; s.position.copy(pos); s.scale.setScalar(size * 0.4); m.rotation = Math.random() * 0.6 - 0.3;
    this.addTransient(s, life, (t, k) => { const e = k < 0.25 ? k / 0.25 : 1; s.scale.setScalar(size * (0.4 + 0.9 * e)); m.opacity = 1 - Math.max(0, (k - 0.3) / 0.7); }, () => this.give('star', s));
  },
  zip(pos, height = 3, color = 0xd8ecff, life = 0.25) { // flash-step streak: a thin vertical slash of light
    const s = this.take('zip', () => new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const m = s.material; m.color.set(color); m.opacity = 1; s.position.copy(pos); s.scale.set(0.55, height, 1);
    this.addTransient(s, life, (t, k) => { s.scale.set(0.5 * (1 - k) + 0.05, height * (1 + k * 0.8), 1); m.opacity = 1 - k; }, () => this.give('zip', s));
  },
  // reusable effect objects: one material per pooled object, made once, so shots and kills never build shaders, geometry or textures mid-fight
  take(key, make) { const p = (this.pools || (this.pools = {}))[key] || (this.pools[key] = []); return p.pop() || make(); },
  give(key, o) { const p = this.pools[key]; if (p.length < 96) p.push(o); else if (o.material) o.material.dispose(); },
  addTransient(obj, life, update, dispose) { G.scene.add(obj); const t = { obj, life, max: life, update, dispose }; this.transient.push(t); return t; },
  flash(pos, color = 0xffaa55, intensity = 40, life = 0.25, dist = 30) {
    let best = this.lights[0]; for (const l of this.lights) if (l.userData.life < best.userData.life) best = l;
    best.position.copy(pos); best.color.set(color); best.distance = dist; best.userData.life = life; best.userData.max = life; best.userData.peak = intensity; best.intensity = intensity;
  },
  sparks(pos, n = 10, color = [1, 0.8, 0.3], speed = 10, size = 0.15) {
    for (let i = 0; i < n; i++) this.add.emit(pos.x, pos.y, pos.z, rand(-1, 1) * speed, rand(-0.3, 1.2) * speed, rand(-1, 1) * speed, rand(0.2, 0.5), size, 0.01, color[0], color[1], color[2], 1, 18, 1);
  },
  blood(pos, n = 8, color = [0.6, 0.0, 0.6]) { // alien blood colors vary by faction
    for (let i = 0; i < n; i++) this.smoke.emit(pos.x, pos.y, pos.z, rand(-3, 3), rand(0, 5), rand(-3, 3), rand(0.4, 0.8), 0.25, 0.1, color[0], color[1], color[2], 1, 15, 1);
    if (n >= 6 && pos.y < 3.5 && Math.random() < 0.6) this.splat(pos, color, rand(0.7, 1.5));
  },
  splat(pos, color, size) { // pixel-art splatter decal on the ground, tinted per faction
    if (!this.splatTex) this.splatTex = [0, 1, 2].map(v => { const N = 24, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const im = x.createImageData(N, N);
      let sd = 7 + v * 31; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const blobs = [[12, 12, 5.5]]; for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = 4 + R() * 7; blobs.push([12 + Math.cos(a) * d, 12 + Math.sin(a) * d, 0.8 + R() * 2.2]); }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let m = 9; for (const [bx, by, br] of blobs) m = Math.min(m, Math.hypot(i + 0.5 - bx, j + 0.5 - by) / br); if (m > 1) continue; const k = (j * N + i) * 4; const l = m < 0.45 ? 150 : m < 0.8 ? 255 : 190; im.data[k] = im.data[k + 1] = im.data[k + 2] = l; im.data[k + 3] = 235; }
      x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; });
    const key = (color[0] * 255 | 0) << 16 | (color[1] * 255 | 0) << 8 | (color[2] * 255 | 0); this.splatMats = this.splatMats || {}; const v = Math.random() * 3 | 0;
    const m = this.splatMats[key + '_' + v] || (this.splatMats[key + '_' + v] = new THREE.MeshBasicMaterial({ map: this.splatTex[v], color: new THREE.Color(color[0] * 0.8, color[1] * 0.8, color[2] * 0.8), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    const d = new THREE.Mesh(this.decalGeo, m); d.position.set(pos.x + rand(-0.5, 0.5), 0.035 + Math.random() * 0.01, pos.z + rand(-0.5, 0.5)); d.scale.set(size, 1, size); d.rotation.y = (Math.random() * 4 | 0) * Math.PI / 2;
    G.scene.add(d); this.decals.push(d); if (this.decals.length > 60) G.scene.remove(this.decals.shift());
  },
  puff(pos, n = 4, col = [0.6, 0.55, 0.5], size = 0.6) {
    for (let i = 0; i < n; i++) this.smoke.emit(pos.x, pos.y, pos.z, rand(-1, 1), rand(0.5, 2), rand(-1, 1), rand(0.6, 1.2), size * 0.5, size * 2, col[0], col[1], col[2], 0.5, -0.5, 1);
  },
  kiBurst(pos, color = [0.4, 0.8, 1], n = 30, speed = 12, size = 0.4) {
    for (let i = 0; i < n; i++) { const v = V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1)); this.add.emit(pos.x, pos.y, pos.z, v.x, v.y, v.z, rand(0.3, 0.7), size, 0.02, color[0], color[1], color[2], 1, 0, 3); }
  },
  // flipbook explosion from the drawn frames: fireball -> blast -> smoke -> dust
  boomSprite(pos, radius, tint) {
    const frames = BOOM.map(fxTex); if (!frames[0]) return;
    const s = this.take('boom', () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: frames[0], transparent: true, alphaTest: 0.08, depthWrite: false, fog: true, toneMapped: false })); s.renderOrder = 12; return s; });
    const mat = s.material; mat.map = frames[0]; mat.opacity = 1;
    if (tint) mat.color.setRGB(0.55 + tint[0] * 0.45, 0.55 + tint[1] * 0.45, 0.55 + tint[2] * 0.45); else mat.color.setRGB(1, 1, 1);
    s.position.copy(pos); s.position.y += radius * 0.25; let sz = radius * 2.3; if (G.camera) sz *= clamp(G.camera.position.distanceTo(pos) / (sz * 1.2), 0.12, 1); s.scale.set(sz, sz, 1); s.renderOrder = 12;
    const life = 0.55 + radius * 0.06;
    this.addTransient(s, life, (t, k) => { const f = Math.min(frames.length - 1, Math.floor(k * frames.length)); if (mat.map !== frames[f]) mat.map = frames[f]; const g = sz * (0.8 + k * 0.6); s.scale.set(g, g, 1); mat.opacity = k > 0.75 ? 1 - (k - 0.75) * 4 : 1; s.position.y += 0.6 * G.dt; }, () => this.give('boom', s));
    if (radius > 5.5 && fxTex('smokeRing')) { const r = this.take('ring', () => new THREE.Sprite(new THREE.SpriteMaterial({ map: fxTex('smokeRing'), transparent: true, depthWrite: false, fog: true }))); const rm = r.material; rm.opacity = 1; r.scale.set(radius * 1.5, radius * 0.75, 1); r.position.copy(pos); r.position.y += 0.5; this.addTransient(r, 0.7, (t, k) => { const g = radius * (1.5 + k * 3); r.scale.set(g, g * 0.5, 1); rm.opacity = 1 - k; }, () => this.give('ring', r)); }
  },
  // small hit burst (projectile impacts)
  hitSprite(pos, color, size = 0.7) {
    const key = color && color.r > 0.8 && color.g < 0.4 ? 'sparkRed' : 'burst', tex = fxTex(key); if (!tex) return;
    const s = this.take('hs' + key, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.08, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })));
    const mat = s.material; mat.opacity = 1; s.position.copy(pos); mat.rotation = Math.random() * 6.28; s.scale.set(size, size, 1);
    this.addTransient(s, 0.12, (t, k) => { s.scale.setScalar(size * (1 + k)); mat.opacity = 1 - k; }, () => this.give('hs' + key, s));
  },
  explosion(pos, radius = 4, opts = {}) {
    const col = opts.color || [1, 0.55, 0.15];
    this.boomSprite(pos, radius, opts.color);
    const n = Math.min(70, 16 + radius * 7);
    for (let i = 0; i < n; i++) {
      const v = V3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(radius * rand(1, 4));
      this.add.emit(pos.x, pos.y, pos.z, v.x, v.y, v.z, rand(0.3, 0.8), radius * 0.6, radius * 0.1, col[0], col[1] * rand(0.7, 1.1), col[2], 1, 2, 3);
    }
    for (let i = 0; i < n / 3; i++) { const v = V3(rand(-1, 1), rand(0, 1.5), rand(-1, 1)).multiplyScalar(radius * 0.8); this.smoke.emit(pos.x + rand(-1, 1), pos.y, pos.z + rand(-1, 1), v.x, v.y, v.z, rand(1.5, 3), radius * 0.4, radius * 1.4, 0.15, 0.13, 0.12, 0.7, -1, 1.5); }
    this.sparks(pos, 20, [1, 0.8, 0.4], radius * 4, 0.12);
    this.flash(pos, opts.light || 0xff8833, 60 * Math.min(3, radius / 3), 0.4, radius * 8);
    this.shockwave(pos, radius * 2.5, opts.ring || 0xffaa55, 0.4);
    this.star(pos.clone().setY(pos.y + radius * 0.3), 0xfff0c0, radius * 2.2, 0.2);
    if (radius > 7 && G.camera.position.distanceTo(pos) < radius * 7) this.impactFrame();
    if (!opts.noDebris) for (let i = 0; i < Math.min(14, radius * 2); i++) this.debris.spawn(pos, V3(rand(-1, 1) * radius * 3, rand(4, 12), rand(-1, 1) * radius * 3), rand(0.15, 0.5), opts.debrisColor || 0x555044);
    if (pos.y < 2 && !opts.noScorch) this.scorch(pos, radius * 1.6);
    if (!opts.silent) SFX.play(radius > 7 ? 'bigExplosion' : 'explosion', pos);
    const d = G.camera.position.distanceTo(pos); G.shake = Math.max(G.shake, clamp((radius * 3) / (d + 2), 0, 1.2));
  },
  shockwave(pos, radius, color = 0xffffff, life = 0.5, y = null) {
    if (!this.ringGeo) { this.ringGeo = new THREE.RingGeometry(0.85, 1, 48); this.ringGeo.rotateX(-Math.PI / 2); }
    const m = this.take('wave', () => new THREE.Mesh(this.ringGeo, glowMat(color, 1, THREE.DoubleSide))); m.material.uniforms.uColor.value.set(color); m.material.uniforms.uOpacity.value = 1; m.scale.set(0.5, 1, 0.5);
    m.position.copy(pos); if (y !== null) m.position.y = y; else m.position.y = Math.max(0.15, pos.y);
    this.addTransient(m, life, (t, k) => { const s = 0.5 + radius * k; m.scale.set(s, 1, s); m.material.uniforms.uOpacity.value = 1 - k; }, () => this.give('wave', m));
  },
  sphereBlast(pos, radius, color = 0xffeeaa, life = 0.6) {
    if (!this.ballGeo) this.ballGeo = new THREE.SphereGeometry(1, 24, 16);
    const m = this.take('ball', () => new THREE.Mesh(this.ballGeo, glowMat(color))); m.material.uniforms.uColor.value.set(color); m.material.uniforms.uOpacity.value = 1; m.scale.setScalar(radius * 0.3); m.position.copy(pos);
    this.addTransient(m, life, (t, k) => { const s = radius * (0.3 + 0.7 * Math.sqrt(k)); m.scale.setScalar(s); m.material.uniforms.uOpacity.value = 1 - k * k; }, () => this.give('ball', m));
  },
  scorch(pos, size) {
    const d = new THREE.Mesh(this.decalGeo, this.scorchMat); d.position.set(pos.x, 0.03 + Math.random() * 0.01, pos.z); d.scale.set(size, 1, size); d.rotation.y = rand(0, 6);
    G.scene.add(d); this.decals.push(d); if (this.decals.length > 60) G.scene.remove(this.decals.shift());
  },
  tracer(from, to, color = 0xffdd88, width = 0.03, life = 0.06) {
    const len = from.distanceTo(to); if (len < 0.1) return;
    if (!this.trGeo) { this.trGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); this.trGeo.translate(0, 0.5, 0); this.trGeo.rotateX(Math.PI / 2); }
    const m = this.take('tr', () => new THREE.Mesh(this.trGeo, glowMat(color))); m.material.uniforms.uColor.value.set(color); m.material.uniforms.uOpacity.value = 1;
    m.position.copy(from); m.lookAt(to); m.scale.set(width, width, len);
    this.addTransient(m, life, (t, k) => { m.material.uniforms.uOpacity.value = 1 - k; }, () => this.give('tr', m));
  },
  // Big Dragon Ball style beam (visual only; damage handled by caller). Returns handle to update/stop.
  beam(from, to, radius = 1, color = 0x66ccff, life = 1.5) {
    const grp = new THREE.Group();
    const geo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    const outer = new THREE.Mesh(geo, glowMat(color, 0.9)); const inner = new THREE.Mesh(geo, glowMat(0xffffff, 1));
    inner.scale.set(0.45, 0.45, 1); grp.add(outer, inner);
    const tipGeo = new THREE.SphereGeometry(1, 16, 12); const tip = new THREE.Mesh(tipGeo, glowMat(color)); const head = new THREE.Mesh(tipGeo, glowMat(color));
    grp.add(tip); G.scene.add(head);
    const h = { from: from.clone(), to: to.clone(), radius, alive: true };
    const upd = (t, k) => {
      const len = h.from.distanceTo(h.to); grp.position.copy(h.from); grp.lookAt(h.to);
      const pulse = 1 + Math.sin(G.time * 50) * 0.08; const fade = k > 0.85 ? (1 - k) / 0.15 : Math.min(1, k * 8);
      const r = h.radius * pulse * fade; outer.scale.set(r, r, len); inner.scale.set(r * 0.45, r * 0.45, len);
      tip.scale.setScalar(r * 1.6); head.position.copy(h.to); head.scale.setScalar(r * 2.2);
      outer.material.uniforms.uTime.value = G.time; inner.material.uniforms.uTime.value = G.time;
      if (Math.random() < 0.7) { const p = h.to; this.add.emit(p.x, p.y, p.z, rand(-1, 1) * 10, rand(0, 1) * 10, rand(-1, 1) * 10, 0.4, r * 1.2, 0, 0.8, 0.9, 1, 1, 0, 2); }
      this.flash(h.to, color, 30, 0.1, 25);
    };
    h.t = this.addTransient(grp, life, upd, () => { G.scene.remove(head); geo.dispose(); tipGeo.dispose(); });
    h.stop = () => { h.t.life = Math.min(h.t.life, 0.15); };
    return h;
  },
  // ---------- Telegraphs ----------
  // circle warning on ground that fills over `time` seconds then calls cb
  teleCircle(pos, radius, time, color = 0xff3322, cb) {
    const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, teleMat(color)); m.position.set(pos.x, (pos.y || 0) + 0.06, pos.z); m.scale.set(radius, 1, radius); m.renderOrder = 5;
    SFX.play('warn', pos, 0.6);
    return this.addTransient(m, time, (t, k) => { m.material.uniforms.uProg.value = k; if (k >= 1 - 1e-3 && !t.fired) { } }, () => { geo.dispose(); m.material.dispose(); if (cb) cb(); });
  },
  // rectangular lane warning (for beam paths, charges); from -> dir, length, width
  teleLane(from, dir, length, width, time, color = 0xff2222, cb) {
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, laneMat(color)); m.position.set(from.x, 0.07, from.z);
    m.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI; m.scale.set(width, 1, length); m.renderOrder = 5;
    // geometry extends along -Z after rotateX; rotation.y aligns it to dir
    return this.addTransient(m, time, (t, k) => { m.material.uniforms.uProg.value = k; }, () => { geo.dispose(); m.material.dispose(); if (cb) cb(); });
  },
  // thin laser targeting line from a to b (updated via handle)
  laserLine(a, b, time, color = 0xff1111) {
    const geo = new THREE.CylinderGeometry(0.03, 0.03, 1, 4, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, glowMat(color)); const h = { a: a.clone(), b: b.clone() };
    h.t = this.addTransient(m, time, (t, k) => { m.position.copy(h.a); m.lookAt(h.b); m.scale.set(1 + k * 3, 1 + k * 3, h.a.distanceTo(h.b)); m.material.uniforms.uOpacity.value = 0.5 + 0.5 * Math.sin(G.time * (10 + k * 40)); }, () => { geo.dispose(); m.material.dispose(); });
    return h;
  },
  // translucent preview tube along a beam path
  beamPreview(from, to, radius, time, color = 0xff4444) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, glowMat(color, 0.25)); const h = { from: from.clone(), to: to.clone() };
    h.t = this.addTransient(m, time, (t, k) => { m.position.copy(h.from); m.lookAt(h.to); const r = radius * (0.3 + 0.7 * k); m.scale.set(r, r, h.from.distanceTo(h.to)); m.material.uniforms.uOpacity.value = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(G.time * 20)); }, () => { geo.dispose(); m.material.dispose(); });
    return h;
  },
  // swirling charge-up orb (aura gathering particles) at a position getter
  chargeUp(getPos, time, color = [1, 0.3, 0.9], radius = 3) {
    SFX.play('charge', getPos(), 0.9);
    return Tasks.run((function* () {
      let t = 0; while (t < time) {
        const p = getPos(); const k = t / time;
        for (let i = 0; i < 6; i++) { const d = V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(radius * (1.5 - k)); FX.add.emit(p.x + d.x, p.y + d.y, p.z + d.z, -d.x * 2.5, -d.y * 2.5, -d.z * 2.5, 0.35, 0.3 + k * 0.4, 0.05, color[0], color[1], color[2], 1, 0, 0); }
        FX.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.1, radius * 0.5 * k + 0.3, radius * 0.5 * k, color[0], color[1], color[2], 1);
        FX.flash(p, new THREE.Color(color[0], color[1], color[2]).getHex(), 15 + k * 30, 0.08, 20);
        t += G.dt; yield null;
      }
    })());
  },
  aura(pos, color = [1, 0.85, 0.3], intensity = 1) {
    for (let i = 0; i < 3 * intensity; i++) this.add.emit(pos.x + rand(-0.6, 0.6), pos.y + rand(-1, 0.8), pos.z + rand(-0.6, 0.6), 0, rand(3, 6), 0, rand(0.2, 0.4), rand(0.3, 0.6), 0.05, color[0], color[1], color[2], 0.9, 0, 1);
  },
};
