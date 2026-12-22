// World: procedural themed level generation, AABB collision, raycasts, destructibles, sky, background war.
import { THREE, G, rand, randi, pick, clamp, V3, seeded, canvasTex, noiseFill, Tasks, trash } from './core.js';
import { FX, glowMat } from './fx.js';
import { SFX } from './audio.js';
import { buildCity, updateFires } from './city.js';
import { pxGround, pxBrick, pxMetal, pxRock, pxConcrete, pxFacade, pxCrate, pxBarrel, pxSandbag, pxGrate, pxDebris, pxHull } from './pixeltex.js';
import { buildCar, buildTank } from './vehicles.js';
import { dressProps } from './props.js';
import { flickerLights } from './terrainkit.js';

// ---------- Texture factory (cached) ----------
const TEX = {};
function tex(name, fn) { return TEX[name] || (TEX[name] = fn()); }
function windowsTex(base, win, lit, night) {
  return pxFacade(Array.isArray(base) ? '#' + base.map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('') : base, night, 0);
  return canvasTex(128, 128, (x, w, h) => {
    noiseFill(x, w, h, base, 18);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const on = night ? Math.random() < 0.35 : false;
      x.fillStyle = on ? lit : win; x.fillRect(c * 32 + 6, r * 32 + 7, 20, 18);
      x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(c * 32 + 6, r * 32 + 7, 20, 3);
    }
  }, { repeat: true });
}
function emissiveWindowsTex(lit) {
  return canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (Math.random() < 0.4) { x.fillStyle = lit; x.fillRect(c * 32 + 6, r * 32 + 7, 20, 18); } }, { repeat: true });
}
// pixel-art texture set (see pixeltex.js)
const groundTex = (theme) => pxGround(theme);
const brickTex = () => pxBrick();
const metalTex = (tint = [70, 64, 90]) => pxMetal(tint);
const rockTex = () => pxRock();
const concTex = () => pxConcrete();

// Box geometry with UVs scaled by world size so textures tile at constant density
function boxGeo(w, h, d, tile = 8) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}

// ---------- Sky ----------
const SKIES = {
  day: { top: 0x3a7bd5, mid: 0x9cc9f0, bot: 0xe8d6b0, sun: 0xfff1c0, fog: 0xbfd3e0, amb: 0.75, sunI: 2.6, sunDir: [0.4, 0.8, 0.3] },
  dusk: { top: 0x1d2b64, mid: 0xc0587e, bot: 0xf8b26a, sun: 0xffa060, fog: 0xc98a78, amb: 0.55, sunI: 2.2, sunDir: [-0.6, 0.35, -0.4] },
  war: { top: 0x2a0d0d, mid: 0x8a3a1a, bot: 0xd27a3a, sun: 0xff8a4a, fog: 0x7a4a3a, amb: 0.55, sunI: 2.0, sunDir: [0.5, 0.4, -0.6] },
  night: { top: 0x020414, mid: 0x0d1a3a, bot: 0x2a3050, sun: 0x8aa0ff, fog: 0x141a30, amb: 0.62, sunI: 1.15, sunDir: [0.3, 0.7, 0.4] },
  orbit: { top: 0x000004, mid: 0x02020c, bot: 0x050318, sun: 0xfff4e0, fog: 0x02020a, amb: 0.8, sunI: 2.4, sunDir: [0.6, 0.35, -0.5] },
  space: { top: 0x000005, mid: 0x0a0520, bot: 0x1a0a35, sun: 0xd0c0ff, fog: 0x120a22, amb: 0.85, sunI: 1.8, sunDir: [0.5, 0.6, 0.2] },
  storm: { top: 0x1a1a22, mid: 0x3a3a48, bot: 0x5a5a60, sun: 0xb0b8d0, fog: 0x4a4a55, amb: 0.6, sunI: 1.3, sunDir: [0.2, 0.9, 0.2] },
};
function makeSky(k) {
  const s = SKIES[k];
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(s.top) }, mid: { value: new THREE.Color(s.mid) }, bot: { value: new THREE.Color(s.bot) }, sunC: { value: new THREE.Color(s.sun) }, sunD: { value: V3(...s.sunDir).normalize() }, uTime: { value: 0 }, stars: { value: k === 'orbit' ? 2 : k === 'night' || k === 'space' ? 1 : 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
    fragmentShader: `uniform vec3 top,mid,bot,sunC,sunD; uniform float uTime,stars; varying vec3 vD;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); float a=h(vec3(i,0.)),b=h(vec3(i+vec2(1,0),0.)),c=h(vec3(i+vec2(0,1),0.)),d=h(vec3(i+vec2(1,1),0.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
      void main(){ float y=vD.y; vec3 c= y>0.0 ? mix(mid,top,pow(y,0.6)) : mix(mid,bot,pow(-y,0.4));
        c=mix(c,bot,smoothstep(0.15,-0.05,y)*0.6);
        float sd=max(0.0,dot(vD,sunD)); c+=sunC*(pow(sd,600.0)*4.0+pow(sd,12.0)*0.35);
        if(y>0.0 && stars<1.5){ vec2 uv=vD.xz/(y+0.15)*1.5; float cl=n2(uv*1.2+uTime*0.01)*0.6+n2(uv*3.0-uTime*0.02)*0.4; cl=smoothstep(0.55,0.85,cl)*smoothstep(0.0,0.25,y); c=mix(c,mix(mid,vec3(1.0),0.5),cl*0.45*(1.0-stars*0.7)); }
        if(stars>0.5 && (y>0.0 || stars>1.5)){ vec3 q=floor(vD*300.0); float st=step(0.997,h(q)); c+=vec3(st)*0.9*(stars>1.5 ? 0.8+0.2*h(q+1.0) : smoothstep(0.0,0.3,y)); }
        if(stars>1.5){ float neb=n2(vD.xy*3.0+vD.z)*n2(vD.zy*5.0); c+=vec3(0.35,0.12,0.5)*smoothstep(0.25,0.6,neb)*0.6; }
        gl_FragColor=vec4(c,1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat); m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

// ---------- World ----------
export class World {
  constructor(def) {
    this.def = def; this.theme = def.theme || 'city'; this.S = def.size || 110;
    this.colliders = []; this.destructibles = []; this.root = new THREE.Group(); this.dynamic = []; this.fires = [];
    this.rng = seeded(def.seed || 1234); this.clear = def.clear || [];
    this.ambient = { intensity: def.war ?? 0.5, enabled: true };
    G.scene.add(this.root);
    this.buildEnv();
    if (!def.noGround) this.buildGround();
    const b = BUILDERS[this.theme] || BUILDERS.city; b.call(this);
    this.buildBounds();
    if (!def.noPerimeter) this.buildPerimeter();
    if (def.extra) def.extra(this);
    Tasks.run((function* (W) { yield 0.15; let last = -1, still = 0; for (let t = 0; t < 1800 && still < 8; t++) { yield 0.1; if (G.mission && !(G.missionCtx && G.missionCtx.laidOut)) continue; if ((G.state === 'play' || G.state === 'cutscene') && W.colliders.length === last) still++; else still = 0; last = W.colliders.length; } if (G.world === W) yield* dressProps(W); })(this)); // once the mission script has built its layout (after any intro cutscene)
    this.ambientTask = Tasks.run(this.ambientWar());
  }
  dispose() {
    this.ambientTask && this.ambientTask.kill();
    G.scene.remove(this.root); G.scene.remove(this.sky); G.scene.remove(this.sun); G.scene.remove(this.sun.target); G.scene.remove(this.hemi);
    trash(this.root, true); trash(this.sky);
    this.dynamic.forEach(d => { G.scene.remove(d.obj); trash(d.obj); });
  }
  // ----- environment -----
  buildEnv() {
    const s = SKIES[this.def.sky || 'day']; this.skyDef = s;
    this.sky = makeSky(this.def.sky || 'day'); G.scene.add(this.sky);
    G.scene.fog = new THREE.FogExp2(s.fog, this.def.fog ?? 0.0055);
    G.scene.background = new THREE.Color(s.fog);
    this.hemi = this.def.amb ? new THREE.HemisphereLight(0x8a96b8, 0x3a3440, this.def.amb) : new THREE.HemisphereLight(s.mid, s.bot, s.amb * 1.4); G.scene.add(this.hemi);
    // a soft neutral fill under everything, so asphalt, vehicles and unlit corners keep their shape instead of going solid black
    const fill = this.theme === 'ship' ? 0.8 : ({ day: 0.3, dusk: 0.75, war: 0.75, night: 0.5, storm: 0.7 })[this.def.sky || 'day'] ?? 0.7;
    this.hemi.add(new THREE.AmbientLight(0xa8b0cc, fill));
    if (this.theme === 'ship') { this.hemi.color.set(0x7a6ab8); this.hemi.groundColor.set(0x3a3052); this.hemi.intensity = 1.1; } // ship interiors: violet fill so deck plates read
    const sun = new THREE.DirectionalLight(s.sun, s.sunI); sun.position.set(...s.sunDir).multiplyScalar(120);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.far = 400; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    G.scene.add(sun); G.scene.add(sun.target); this.sun = sun; this.sunOffset = V3(...s.sunDir).normalize().multiplyScalar(150);
  }
  updateEnv() {
    flickerLights(this, G.time);
    this.sky.position.copy(G.camera.position); this.sky.material.uniforms.uTime.value = G.time; if (this.earth) this.earth.rotation.y = G.time * 0.004; if (this.earthClouds) this.earthClouds.rotation.y = G.time * 0.0055;
    const p = G.player ? G.player.pos : G.camera.position;
    this.sun.position.copy(p).add(this.sunOffset); this.sun.target.position.copy(p);
    updateFires(this);
  }
  buildGround() {
    const t = groundTex(this.theme).clone(); t.needsUpdate = true; t.repeat.set(this.S / 6, this.S / 6);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(this.S * 6, this.S * 6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
    t.repeat.set(this.S, this.S);
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.root.add(g);
    if (this.theme === 'ship') { g.material.emissive.set(0xffffff); g.material.emissiveMap = t; g.material.emissiveIntensity = 0.12; } // deck self-lit so plates read in dark interiors
    if (this.theme === 'harbor') {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: 0x1a4a6a, roughness: 0.15, metalness: 0.6 }));
      water.rotation.x = -Math.PI / 2; water.position.y = -0.4; this.root.add(water);
      g.scale.set(0.34, 0.34, 1);
      if (this.def.shoreZ !== undefined) { const z0 = this.def.shoreZ, z1 = 112; g.scale.set(0.34, (z1 - z0) / (this.S * 6), 1); g.position.z = (z0 + z1) / 2; t.repeat.set(this.S * 0.34, this.S * (z1 - z0) / (this.S * 6)); }
    }
  }
  isClear(x, z, r, maxY = Infinity) {
    if (Math.abs(x) > this.S - r - 4 || Math.abs(z) > this.S - r - 4) return false;
    for (const c of this.clear) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
    for (const c of this.colliders) { if (c.min.y < maxY && x + r > c.min.x - 1.5 && x - r < c.max.x + 1.5 && z + r > c.min.z - 1.5 && z - r < c.max.z + 1.5) return false; }
    return true;
  }
  // ----- primitive placement -----
  addBox(x, y, z, w, h, d, mat, opts = {}) {
    const m = new THREE.Mesh(opts.geo || boxGeo(w, h, d, opts.tile || 8), mat); m.position.set(x, y + h / 2, z);
    m.castShadow = opts.shadow !== false; m.receiveShadow = true; this.root.add(m);
    let col = null;
    if (opts.collide !== false) { col = { min: V3(x - w / 2, y, z - d / 2), max: V3(x + w / 2, y + h, z + d / 2), mesh: m }; this.colliders.push(col); this.gridDirty = true; }
    if (opts.hp) { const dd = { col, mesh: m, hp: opts.hp, maxHp: opts.hp, explosive: opts.explosive, color: opts.debrisColor || 0x666666, pos: V3(x, y + h / 2, z), size: Math.max(w, h, d) }; this.destructibles.push(dd); if (col) col.dd = dd; }
    return m;
  }
  addVisual(obj) { this.root.add(obj); return obj; }
  addCollider(x0, y0, z0, x1, y1, z1) { const c = { min: V3(x0, y0, z0), max: V3(x1, y1, z1) }; this.colliders.push(c); this.gridDirty = true; return c; }
  // Visible edge of the playable area, so the invisible bounds are never what stops the player:
  // city = a ring of shattered high-rise facades with rubble at their feet, wasteland = canyon walls,
  // harbor = stacked container walls (open water side stays open: falling in is handled by Level.water).
  buildPerimeter() {
    const S = this.S, th = this.theme, rng = this.rng, R = (a, b) => a + rng() * (b - a);
    if (th === 'base' || th === 'ship') return; // these already build their own perimeter walls
    const night = this.def.sky === 'night';
    const rubbleM = [new THREE.MeshStandardMaterial({ color: 0x8e8a82, roughness: 0.95, flatShading: true }), new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 1, flatShading: true })];
    const mats = th === 'city' || th === 'ruins' ? [0, 1, 2, 3].map(() => cityMat(night, rng)) : null;
    const rockM = th === 'wasteland' ? new THREE.MeshStandardMaterial({ map: rockTex(), roughness: 1, flatShading: true }) : null;
    const cm = this.containerMats;
    const D = 3.5; // depth of the edge band (S-D .. S)
    const sides = [[1, 0, -1], [1, 0, 1], [0, 1, -1], [0, 1, 1]]; // [alongX, alongZ, which side]
    for (const [ax, az, sg] of sides) {
      let t = -S;
      while (t < S) {
        const w = th === 'harbor' ? 6 : R(8, 15), c = t + w / 2; t += w;
        const x = ax ? c : sg * (S - D / 2), z = az ? c : sg * (S - D / 2);
        if (th === 'harbor' && this.def.shoreZ !== undefined && z < this.def.shoreZ + 2) continue;
        const bw = ax ? w : D, bd = ax ? D : w;
        if (mats) {
          const h = R(14, 34); this.addBox(x, 0, z, bw + 0.2, h, bd, mats[(rng() * 4) | 0], { tile: 4 });
          if (rng() < 0.55) { const h2 = R(3, 8); this.addBox(x + (ax ? R(-2, 2) : 0), h, z + (az ? R(-2, 2) : 0), ax ? w * R(0.3, 0.6) : D, h2, az ? w * R(0.3, 0.6) : D, mats[(rng() * 4) | 0], { tile: 4 }); }
          for (let k = 0; k < 3; k++) { const r = R(0.8, 2); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rubbleM[k % 2]); m.position.set(x + (ax ? R(-w / 2, w / 2) : -sg * (D / 2 + R(0, 1.2))), r * 0.45, z + (az ? R(-w / 2, w / 2) : -sg * (D / 2 + R(0, 1.2)))); m.rotation.set(R(0, 3), R(0, 3), R(0, 3)); m.castShadow = m.receiveShadow = true; this.root.add(m); }
        } else if (rockM) {
          const h = R(12, 26); const m = new THREE.Mesh(new THREE.BoxGeometry(bw + 1, h, bd + R(0, 2), 2, 3, 2), rockM);
          const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { if (pos.getY(i) > -h / 2 + 0.1) { pos.setX(i, pos.getX(i) + R(-1.2, 1.2)); pos.setZ(i, pos.getZ(i) + R(-1.2, 1.2)); } }
          m.geometry.computeVertexNormals(); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; this.root.add(m);
          this.addCollider(x - bw / 2, 0, z - bd / 2, x + bw / 2, h, z + bd / 2);
          for (let k = 0; k < 2; k++) { const r = R(1, 2.5); const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockM); b.position.set(x + (ax ? R(-w / 2, w / 2) : -sg * (D / 2 + R(0, 1))), r * 0.4, z + (az ? R(-w / 2, w / 2) : -sg * (D / 2 + R(0, 1)))); this.root.add(b); }
        } else if (cm) {
          const n = 3 + (rng() < 0.4 ? 1 : 0); for (let k = 0; k < n; k++) this.addBox(x, k * 2.6, z, ax ? 6 : 2.6, 2.6, ax ? 2.6 : 6, cm[(rng() * cm.length) | 0], { tile: 3 });
        }
      }
    }
    this.gridDirty = true;
  }
  buildBounds() {
    const S = this.S, H = 200;
    this.addCollider(-S - 5, -10, -S - 5, S + 5, H, -S); this.addCollider(-S - 5, -10, S, S + 5, H, S + 5);
    this.addCollider(-S - 5, -10, -S, -S, H, S); this.addCollider(S, -10, -S, S + 5, H, S);
    this.addCollider(-S, H, -S, S, H + 5, S); // ceiling
  }
  damageProp(dd, dmg, point) {
    if (dd.hp <= 0) return; dd.hp -= dmg;
    FX.sparks(point || dd.pos, 4, [0.9, 0.8, 0.6], 6);
    if (dd.hp <= 0) this.destroyProp(dd);
  }
  destroyProp(dd) {
    dd.hp = 0; this.root.remove(dd.mesh);
    if (dd.col) { const i = this.colliders.indexOf(dd.col); if (i >= 0) this.colliders.splice(i, 1); this.gridDirty = true; }
    const n = Math.min(24, 6 + dd.size * 3);
    for (let i = 0; i < n; i++) FX.debris.spawn(V3(dd.pos.x + rand(-1, 1), dd.pos.y + rand(-0.5, 1), dd.pos.z + rand(-1, 1)), V3(rand(-6, 6), rand(3, 11), rand(-6, 6)), rand(0.2, 0.7), dd.color);
    FX.puff(dd.pos, 8, [0.5, 0.48, 0.45], 1.5); SFX.play('debris', dd.pos);
    if (dd.explosive) { FX.explosion(dd.pos, 5); G.combat && G.combat.radiusDamage(dd.pos, 7, 80, 'env', null); }
    if (dd.onDestroy) dd.onDestroy(dd);
    G.stats && G.stats.propsDestroyed++;
  }
  // ----- natural terrain: terraced rock strata (walkable mounds, ridges, plateaus) -----
  // Generated shortly after the mission has laid out its own geometry, so features only go where nothing else is.
  // the random rock pillars are placed before a mission lays out its own buildings: drop every one that is in the way
  dropSpires(hit) {
    if (!this.spires) return; this.spires = this.spires.filter(s => { if (!hit(s)) return true; this.root.remove(s.mesh); trash(s.mesh); const i = this.colliders.indexOf(s.col); if (i >= 0) this.colliders.splice(i, 1); this.gridDirty = true; return false; });
  }
  buildTerrain() {
    this.terrainDone = true;
    if (this.spires) { const own = new Set(this.spires.map(s => s.col)), built = this.colliders.filter(c => !own.has(c) && !c.terrain && c.max.y < 19 && c.max.y - c.min.y > 0.2 && c.max.x - c.min.x < 60 && c.max.z - c.min.z < 60);
      this.dropSpires(s => built.some(c => s.x + s.r + 1 > c.min.x && s.x - s.r - 1 < c.max.x && s.z + s.r + 1 > c.min.z && s.z - s.r - 1 < c.max.z)); }
    const N = { wasteland: 14, ruins: 11, base: 8, harbor: 6 }[this.theme] || 0; if (!N || this.def.terrain === false) return;
    const S = this.S, STEP = 0.45, rng = seeded((this.def.seed || 1) * 7 + 13), R = (a, b) => a + rng() * (b - a);
    const tex = rockTex(this.theme === 'base' || this.theme === 'harbor' ? [150, 146, 136] : undefined);
    const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    const topT = groundTex(this.theme).clone(); topT.needsUpdate = true; const top = new THREE.MeshStandardMaterial({ map: topT, roughness: 0.95 });
    // military and dock maps get man-made height instead of rock: stepped concrete emplacements with a hazard-plated deck
    const man = this.theme === 'base' || this.theme === 'harbor'; let deck = top;
    if (man) { side.map = pxConcrete('#8c8a84'); top.map = pxConcrete('#a09c92'); deck = new THREE.MeshStandardMaterial({ map: pxMetal([86, 84, 96], true), roughness: 0.7, metalness: 0.3 }); for (const [m, e] of [[deck, 0.3], [side, 0.12], [top, 0.12]]) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = e; } } // faint self-light so the steps still read on night maps
    const keep = []; const P = G.player; if (P) keep.push([P.pos.x, P.pos.z, 12]); const st = this.def.start || (G.mission && G.mission.start); if (st && st.pos) keep.push([st.pos.x, st.pos.z, 14]);
    if (G.actors) for (const a of G.actors) keep.push([a.pos.x, a.pos.z, 4]);
    const free = (x, z, rx, rz, edge) => {
      if (!edge && (Math.abs(x) > S - rx - 6 || Math.abs(z) > S - rz - 6)) return false;
      for (const c of this.clear) if (Math.hypot(x - c.x, z - c.z) < c.r + Math.max(rx, rz)) return false;
      for (const [kx, kz, kr] of keep) if (Math.abs(x - kx) < rx + kr && Math.abs(z - kz) < rz + kr) return false;
      for (const c of this.colliders) { if (c.max.y > 150 || c.max.y - c.min.y < 0.2 || (edge && c.terrain)) continue; if (x + rx + 1.5 > c.min.x && x - rx - 1.5 < c.max.x && z + rz + 1.5 > c.min.z && z - rz - 1.5 < c.max.z) return false; }
      return true;
    };
    let made = 0;
    // rim: tall stepped cliffs along the map edge on open-country maps, so the horizon is never a flat line
    const rim = []; if (this.theme === 'wasteland' || this.theme === 'ruins') for (let side = 0; side < 4; side++) for (let t = -S + 6; t < S - 6; t += R(9, 15)) { const d = S - R(1, 4); rim.push(side === 0 ? [t, -d] : side === 1 ? [t, d] : side === 2 ? [-d, t] : [d, t]); }
    for (let tries = 0; tries < 1200 + rim.length && (made < N || rim.length); tries++) {
      const edge = rim.length ? rim.pop() : null;
      const kind = edge ? 0.9 : rng(); const steps = edge ? 7 + (rng() * 7 | 0) : kind < 0.45 ? 3 + (rng() * 5 | 0) : kind < 0.75 ? 2 + (rng() * 3 | 0) : 5 + (rng() * 5 | 0);
      const topR = kind < 0.45 ? R(2, 4.5) : kind < 0.75 ? R(6, 11) : R(3, 6), run = man ? 0.6 : R(0.95, 1.5), elong = kind < 0.45 && rng() < 0.5 ? R(1.5, 2.6) : 1, rot = rng() < 0.5;
      const baseR = topR + steps * run, rx = baseR * (rot ? 1 : elong), rz = baseR * (rot ? elong : 1);
      let x = R(-S, S), z = R(-S, S); if (edge) { x = edge[0]; z = edge[1]; } if (!free(x, z, rx, rz, edge)) continue;
      const added = [], meshes = [];
      for (let i = 0; i < steps; i++) {
        const r = baseR - i * run, y0 = i * STEP, y1 = y0 + STEP, ex = rot ? 1 : elong, ez = rot ? elong : 1;
        const g = man ? new THREE.BoxGeometry(2 * r * ex, STEP, 2 * r * ez) : new THREE.CylinderGeometry(r * (i === steps - 1 ? 0.97 : 0.93), r, STEP, 10, 1); if (!man) g.scale(ex, 1, ez);
        const uv = g.attributes.uv; if (man) { const nrm = g.attributes.normal; for (let k = 0; k < uv.count; k++) { const up = Math.abs(nrm.getY(k)) > 0.5, alongX = Math.abs(nrm.getZ(k)) > 0.5; uv.setXY(k, uv.getX(k) * (up || alongX ? r * ex : r * ez) * 0.5, up ? uv.getY(k) * r * ez * 0.5 : uv.getY(k) * 0.2 + i * 0.2); } }
        else for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * Math.max(2, Math.round(r * 1.2)), uv.getY(k) * 0.25 + i * 0.25);
        const m = new THREE.Mesh(g, man ? [side, side, i === steps - 1 ? deck : top, side, side, side] : [side, top, side]); m.position.set(x, y0 + STEP / 2, z); m.rotation.y = man ? 0 : i * 0.31; m.castShadow = true; m.receiveShadow = true; this.root.add(m); meshes.push(m);
        const k = man ? 1 : 0.78; const c = this.addCollider(x - r * ex * k, y0 - (i ? 0 : 1), z - r * ez * k, x + r * ex * k, y1, z + r * ez * k); c.terrain = true; added.push(c);
      }
      keep.push([x, z, Math.max(rx, rz) * (edge ? 0.3 : 0.6)]); if (!edge) made++; else this.rimCount = (this.rimCount || 0) + 1; (this.mounds = this.mounds || []).push({ x, z, r: Math.max(rx, rz), meshes });
    }
    this.terrainCount = made;
  }
  // cutscene cameras are scripted for flat ground: hide any hill the camera sits in or right behind
  terrainCull(cam, cine) {
    for (const m of this.mounds || []) { const v = !(cine && Math.hypot(cam.x - m.x, cam.z - m.z) < m.r + 5); if (m.vis !== v) { m.vis = v; for (const o of m.meshes) o.visible = v; } }
  }
  // ----- physics queries -----
  // Resolve a vertical cylinder (feet position) against colliders. Returns {ground:bool, ceil:bool, wall:bool}
  collide(pos, vel, radius, height, step = 0.55) {
    const res = { ground: false, ceil: false, wall: false, wallNormal: null };
    if (pos.y < 0) { pos.y = 0; if (vel.y < 0) vel.y = 0; res.ground = true; }
    const list = this.near(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius);
    for (let it = 0; it < 2; it++) for (const c of list) {
      if (pos.x + radius <= c.min.x || pos.x - radius >= c.max.x || pos.z + radius <= c.min.z || pos.z - radius >= c.max.z) continue;
      if (pos.y >= c.max.y || pos.y + height <= c.min.y) continue;
      // step up / land on top
      const up = c.max.y - pos.y;
      if (c.terrain && pos.x > c.min.x && pos.x < c.max.x && pos.z > c.min.z && pos.z < c.max.z) { pos.y = c.max.y; if (vel.y < 0) vel.y = 0; res.ground = true; continue; } // anything that ends up inside a hill is lifted onto it
      if (up <= step && vel.y <= 0.5) { pos.y = c.max.y; if (vel.y < 0) vel.y = 0; res.ground = true; continue; }
      const down = pos.y + height - c.min.y;
      const px1 = c.max.x - (pos.x - radius), px2 = (pos.x + radius) - c.min.x;
      const pz1 = c.max.z - (pos.z - radius), pz2 = (pos.z + radius) - c.min.z;
      const mx = Math.min(px1, px2), mz = Math.min(pz1, pz2);
      if (down < 0.4 && vel.y > 0 && down < mx && down < mz) { pos.y = c.min.y - height; vel.y = 0; res.ceil = true; continue; }
      if (mx < mz) { if (px1 < px2) { pos.x += px1; if (vel.x < 0) vel.x = 0; res.wallNormal = V3(1, 0, 0); } else { pos.x -= px2; if (vel.x > 0) vel.x = 0; res.wallNormal = V3(-1, 0, 0); } }
      else { if (pz1 < pz2) { pos.z += pz1; if (vel.z < 0) vel.z = 0; res.wallNormal = V3(0, 0, 1); } else { pos.z -= pz2; if (vel.z > 0) vel.z = 0; res.wallNormal = V3(0, 0, -1); } }
      res.wall = true;
    }
    return res;
  }
  groundHeightAt(x, z, y = 1000) {
    let h = 0; for (const c of this.colliders) { if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z && c.max.y <= y + 0.6 && c.max.y > h && c.max.y < 150) h = c.max.y; } return h;
  }
  // Ray vs AABBs. Returns {t, point, normal, col} or null
  raycast(o, d, maxT = 500, linear = false) {
    let best = maxT, bc = null, bn = null;
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; bc = 'ground'; bn = V3(0, 1, 0); } }
    const test = c => {
      let t0 = 0, t1 = best, nAxis = -1, nSign = 0;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        const oa = a === 0 ? o.x : a === 1 ? o.y : o.z, da = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const mn = a === 0 ? c.min.x : a === 1 ? c.min.y : c.min.z, mx = a === 0 ? c.max.x : a === 1 ? c.max.y : c.max.z;
        if (Math.abs(da) < 1e-9) { if (oa < mn || oa > mx) { ok = false; break; } continue; } // parallel to this pair of faces
        let ta = (mn - oa) / da, tb = (mx - oa) / da, s = -1;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; s = 1; }
        if (ta > t0) { t0 = ta; nAxis = a; nSign = s; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < best && t0 > 0) { best = t0; bc = c; bn = V3(nAxis === 0 ? nSign : 0, nAxis === 1 ? nSign : 0, nAxis === 2 ? nSign : 0); }
    };
    if (linear) this.colliders.forEach(test);
    else { // step from cell to cell along the ray and stop at the first cell that starts beyond the nearest hit
      if (this.gridDirty !== false || !this.grid || this.gridN !== this.colliders.length) this.buildGrid();
      const C = this.gridC, stamp = this.rayId = (this.rayId || 0) + 1; let cx = Math.floor(o.x / C), cz = Math.floor(o.z / C);
      const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, dx = Math.abs(d.x) > 1e-9 ? C / Math.abs(d.x) : Infinity, dz = Math.abs(d.z) > 1e-9 ? C / Math.abs(d.z) : Infinity;
      let tx = dx === Infinity ? Infinity : ((sx > 0 ? (cx + 1) * C - o.x : o.x - cx * C) / Math.abs(d.x)), tz = dz === Infinity ? Infinity : ((sz > 0 ? (cz + 1) * C - o.z : o.z - cz * C) / Math.abs(d.z)), t = 0;
      for (let n = 0; n < 400 && t <= best; n++) {
        const l = this.grid.get((cx + 1000) * 4096 + cz + 1000); if (l) for (const c of l) if (c._ray !== stamp) { c._ray = stamp; test(c); }
        if (tx < tz) { t = tx; tx += dx; cx += sx; } else { t = tz; tz += dz; cz += sz; }
        if (t === Infinity) break;
      }
    }
    if (!bc) return null;
    return { t: best, point: o.clone().addScaledVector(d, best), normal: bn, col: bc };
  }
  lineOfSight(a, b) { const d = b.clone().sub(a); const L = d.length(); d.divideScalar(L); const h = this.raycast(a, d, L); return !h || h.t >= L - 0.3; }
  // colliders that can touch a small footprint, in level order
  near(x0, z0, x1, z1) {
    if (this.gridDirty !== false || !this.grid || this.gridN !== this.colliders.length) this.buildGrid();
    const C = this.gridC, a0 = Math.floor(x0 / C), a1 = Math.floor(x1 / C), b0 = Math.floor(z0 / C), b1 = Math.floor(z1 / C), g = this.grid;
    if (a0 === a1 && b0 === b1) return g.get((a0 + 1000) * 4096 + b0 + 1000) || [];
    const s = new Set(); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const l = g.get((a + 1000) * 4096 + b + 1000); if (l) for (const c of l) s.add(c); }
    return [...s].sort((p, q) => p._i - q._i);
  }
  buildGrid() {
    const C = 8; this.grid = new Map(); this.gridC = C; this.gridN = this.colliders.length; let n = 0;
    for (const c of this.colliders) {
      c._i = n++;
      const x0 = Math.floor(c.min.x / C), x1 = Math.floor(c.max.x / C), z0 = Math.floor(c.min.z / C), z1 = Math.floor(c.max.z / C);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = (x + 1000) * 4096 + (z + 1000); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(c); }
    }
    this.gridDirty = false;
  }
  solidAt(p) {
    if (this.gridDirty !== false || !this.grid || this.gridN !== this.colliders.length) this.buildGrid();
    const C = this.gridC; const l = this.grid.get((Math.floor(p.x / C) + 1000) * 4096 + (Math.floor(p.z / C) + 1000)); if (!l) return null;
    for (const c of l) if (p.x > c.min.x && p.x < c.max.x && p.y > c.min.y && p.y < c.max.y && p.z > c.min.z && p.z < c.max.z) return c;
    return null;
  }
  pointInSolid(p) { if (p.y < 0) return true; for (const c of this.colliders) if (p.x > c.min.x && p.x < c.max.x && p.y > c.min.y && p.y < c.max.y && p.z > c.min.z && p.z < c.max.z) return c; return null; }
  // is there room for a body (feet at y) here?
  roomAt(x, z, r = 0.55, h = 1.8, y = 0) {
    if (Math.abs(x) > this.S - 1.5 || Math.abs(z) > this.S - 1.5) return false;
    for (const c of this.near(x - r, z - r, x + r, z + r)) if (!c.terrain && x + r > c.min.x && x - r < c.max.x && z + r > c.min.z && z - r < c.max.z && c.max.y > y + 0.5 && c.min.y < y + h) return false;
    return true;
  }
  // move a body that was put inside something to the nearest place it fits: beside it, else on top of it
  settle(pos, r = 0.45, h = 1.85) {
    if (this.roomAt(pos.x, pos.z, r, h, pos.y)) return pos;
    for (let d = 0.6; d <= 9; d += 0.6) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d; if (this.roomAt(x, z, r + 0.1, h, pos.y)) { pos.x = x; pos.z = z; return pos; } }
    let top = pos.y; for (let k = 0; k < 6; k++) { let up = top; for (const c of this.near(pos.x - r, pos.z - r, pos.x + r, pos.z + r)) if (pos.x + r > c.min.x && pos.x - r < c.max.x && pos.z + r > c.min.z && pos.z - r < c.max.z && c.max.y > up && c.min.y < up + h) up = c.max.y; if (up === top) break; top = up; }
    pos.y = top; return pos;
  }
  randomOpenPoint(cx, cz, rMin, rMax, tries = 40, y = 0) {
    // room to stand, and for a group round a spot, on the same side of the walls as the spot itself
    const see = rMax <= 12 && this.roomAt(cx, cz, 0.3, 1.8, y), a0 = V3(cx, y + 1.4, cz);
    for (let i = 0; i < tries * 2; i++) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax) * (i > tries ? 0.6 : 1); const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!this.roomAt(x, z, 0.55, 1.8, y)) continue; if (see && r > 0.2 && !this.lineOfSight(a0, V3(x, y + 1.4, z))) continue;
      return V3(x, 0, z);
    }
    for (let i = 0; i < tries; i++) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax); const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.abs(x) > this.S - 3 || Math.abs(z) > this.S - 3) continue;
      if (!this.pointInSolid(V3(x, 1, z))) return V3(x, 0, z);
    }
    return V3(cx, 0, cz);
  }

  // ---------- Background war (illusion of planetary scale) ----------
  *ambientWar() {
    const far = () => { const a = rand(0, Math.PI * 2), r = this.S + rand(60, 380); return V3(Math.cos(a) * r, rand(0, 20), Math.sin(a) * r); };
    // persistent smoke columns
    const columns = []; for (let i = 0; i < (this.theme === 'ship' || this.theme === 'orbit' ? 0 : 7); i++) columns.push(far());
    let tFlash = 0, tDuel = 2, tShip = 4, tSmoke = 0;
    while (true) {
      const I = this.ambient.enabled ? this.ambient.intensity : 0; const dt = G.dt;
      if (I > 0 && this.theme !== 'ship' && this.theme !== 'orbit') {
        tSmoke -= dt; if (tSmoke <= 0) { tSmoke = 0.12; const c = pick(columns); if (c) FX.smoke.emit(c.x + rand(-4, 4), c.y + rand(0, 10), c.z + rand(-4, 4), rand(-1, 1) + 2, rand(5, 9), rand(-1, 1), rand(8, 14), 12, 45, 0.12, 0.1, 0.1, 0.55, -0.2, 0.1); }
        tFlash -= dt; if (tFlash <= 0) {
          tFlash = rand(0.4, 2.5) / I; const p = far(); p.y = rand(0, 10);
          for (let i = 0; i < 14; i++) FX.add.emit(p.x, p.y, p.z, rand(-10, 10), rand(0, 20), rand(-10, 10), rand(0.5, 1.2), rand(8, 22), 2, 1, rand(0.4, 0.7), 0.15, 1, 3, 1);
          FX.smoke.emit(p.x, p.y + 5, p.z, 0, 4, 0, 6, 15, 40, 0.15, 0.12, 0.1, 0.6, -0.3, 0.2);
          if (Math.random() < 0.35) setTimeout(() => SFX.play('distantBoom', null, 0.6 * I), 300 + Math.random() * 900);
        }
        tDuel -= dt; if (tDuel <= 0) { tDuel = rand(5, 14) / I; this.skyDuel(); }
      }
      if (I > 0) { tShip -= dt; if (tShip <= 0) { tShip = rand(8, 20) / I; this.flyover(); } }
      yield null;
    }
  }
  // Two elite warriors fighting far away, the way the shows stage it: they rush in and SLAM together (white flash,
  // shockwave ring, sparks), grind in a lock, get knocked apart, trade ki volleys that sometimes meet mid-air,
  // flash-step behind each other for a hit, and now and then finish in a beam struggle.
  skyDuel(finale = Math.random() < 0.25, at = null, dur = null) {
    const ang = rand(0, Math.PI * 2), rr = rand(170, 380); const c = at ? at.clone() : V3(Math.cos(ang) * rr, rand(60, 150), Math.sin(ang) * rr);
    const ca = pick([[1, 0.85, 0.2], [0.3, 0.7, 1], [0.8, 0.3, 1], [1, 0.3, 0.3]]), cb = pick([[0.6, 0.2, 1], [1, 0.45, 0.15], [0.3, 1, 0.5], [0.9, 0.9, 1]]);
    const world = this;
    // effects scale with distance so a far-off fight still reads (sizes and spark speeds), capped for very far ones
    const S = clamp(c.distanceTo(G.camera.position) / 150, 0.9, 2.6);
    const E = (x, y, z, vx, vy, vz, life, s0, s1, r, g, b, al, gr = 0, dr = 0) => FX.add.emit(x, y, z, vx * S, vy * S, vz * S, life, s0 * S, s1 * S, r, g, b, al, gr, dr);
    Tasks.run((function* () {
      const F = [{ p: c.clone().add(V3(-40, rand(-8, 8), rand(-10, 10))), v: V3(), col: ca, hidden: 0 }, { p: c.clone().add(V3(40, rand(-8, 8), rand(-10, 10))), v: V3(), col: cb, hidden: 0 }];
      const dist = () => { const d = c.distanceTo(G.camera.position); return d; };
      const boom = (v) => { const d = dist(); SFX.play('distantBoom', null, Math.min(1, v * 220 / Math.max(120, d))); };
      const far = (n, v) => SFX.play(n, null, Math.min(1, v * 200 / Math.max(120, dist())));
      const last = F.map(f => f.p.clone());
      const draw = () => { // aura + white core + a trail that stays continuous at high speed
        F.forEach((f, i) => {
          if (f.hidden > 0) { last[i].copy(f.p); return; }
          const steps = Math.min(8, 1 + Math.floor(last[i].distanceTo(f.p) / 2.5));
          for (let k = 1; k <= steps; k++) { const q = last[i].clone().lerp(f.p, k / steps); E(q.x, q.y, q.z, 0, 0, 0, 0.4, 3.4, 0.8, f.col[0], f.col[1], f.col[2], 1); }
          E(f.p.x, f.p.y, f.p.z, rand(-2, 2), rand(1, 5), rand(-2, 2), 0.18, 5 + Math.random() * 2, 2.5, f.col[0] * 0.8, f.col[1] * 0.8, f.col[2] * 0.8, 1);
          E(f.p.x, f.p.y, f.p.z, 0, 0, 0, 0.06, 1.5, 1.5, 1, 1, 1, 1);
          last[i].copy(f.p);
        });
      };
      const clash = (m, big = 1) => {
        E(m.x, m.y, m.z, 0, 0, 0, 0.2, 16 * big, 30 * big, 1, 1, 0.95, 1);
        E(m.x, m.y, m.z, 0, 0, 0, 0.4, 12 * big, 30 * big, (ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2, 0.8);
        const ax = V3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize(), u = V3(0, 1, 0).cross(ax).normalize(), w = ax.clone().cross(u);
        for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2; const d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)).multiplyScalar(95 * big); E(m.x, m.y, m.z, d.x, d.y, d.z, 0.42, 3, 0.5, 1, 0.95, 0.8, 1, 0, 3); }
        for (let i = 0; i < 26; i++) E(m.x, m.y, m.z, rand(-60, 60), rand(-60, 60), rand(-60, 60), rand(0.25, 0.6), 2.2, 0.2, 1, rand(0.8, 1), 0.6, 1, 0, 2);
        boom(0.55 * big); far('clash', 0.6 * big);
      };
      const bolt = (from, to, col) => Tasks.run((function* () {
        const a = from.clone(), b = to.clone().add(V3(rand(-4, 4), rand(-4, 4), rand(-4, 4))), dur = rand(0.35, 0.6); let t = 0, prev = a.clone();
        while (t < dur) { t += G.dt; const q = a.clone().lerp(b, Math.min(1, t / dur)); for (let k = 1; k <= 3; k++) { const s = prev.clone().lerp(q, k / 3); E(s.x, s.y, s.z, 0, 0, 0, 0.12, 2.6, 1.2, col[0], col[1], col[2], 1); } E(q.x, q.y, q.z, 0, 0, 0, 0.05, 3.4, 3.4, 1, 1, 1, 1); prev = q; yield null; }
        E(b.x, b.y, b.z, 0, 0, 0, 0.25, 6, 14, col[0], col[1], col[2], 1); for (let i = 0; i < 8; i++) E(b.x, b.y, b.z, rand(-25, 25), rand(-25, 25), rand(-25, 25), 0.35, 1.8, 0.2, 1, 0.9, 0.7, 1);
      })());
      const moveTo = function* (f, tgt, speed, tMax = 1.2) { let t = 0; while (t < tMax && f.p.distanceTo(tgt) > 2) { t += G.dt; const d = tgt.clone().sub(f.p); const step = Math.min(d.length(), speed * G.dt); f.p.addScaledVector(d.normalize(), step); draw(); yield null; } };
      let T = dur || rand(9, 14), first = true;
      while (T > 0) {
        const mode = first ? 'rush' : pick(['rush', 'rush', 'volley', 'volley', 'blink']); first = false; const t0 = G.time;
        if (mode === 'rush') { // both charge in and SLAM together, grind, then knock apart
          const m = F[0].p.clone().lerp(F[1].p, 0.5).add(V3(rand(-6, 6), rand(-4, 4), rand(-6, 6)));
          let t = 0; while (t < 1.4 && F[0].p.distanceTo(F[1].p) > 3) { t += G.dt; for (const f of F) { const d = m.clone().sub(f.p); f.p.addScaledVector(d.normalize(), Math.min(d.length(), (60 + t * 180) * G.dt)); } draw(); yield null; }
          clash(m, 1.1); far('flurry', 0.7); const ax = F[1].p.clone().sub(F[0].p).normalize(); const lock = rand(0.3, 0.8); t = 0;
          while (t < lock) { t += G.dt; const j = V3(rand(-0.6, 0.6), rand(-0.6, 0.6), rand(-0.6, 0.6)); F[0].p.copy(m).addScaledVector(ax, -1.6).add(j); F[1].p.copy(m).addScaledVector(ax, 1.6).sub(j); for (let i = 0; i < 5; i++) E(m.x, m.y, m.z, rand(-40, 40), rand(-40, 40), rand(-40, 40), 0.3, 1.8, 0.2, 1, 0.95, 0.7, 1, 0, 2); E(m.x, m.y, m.z, 0, 0, 0, 0.06, 8 + Math.random() * 6, 8, 1, 1, 0.9, 1); if (Math.random() < 0.12) clash(m, 0.45); draw(); yield null; }
          clash(m, 0.8); F[0].v.copy(ax).multiplyScalar(-rand(70, 110)).add(V3(rand(-20, 20), rand(-15, 25), rand(-20, 20))); F[1].v.copy(ax).multiplyScalar(rand(70, 110)).add(V3(rand(-20, 20), rand(-15, 25), rand(-20, 20)));
          t = 0; while (t < 0.6) { t += G.dt; for (const f of F) { f.p.addScaledVector(f.v, G.dt); f.v.multiplyScalar(Math.pow(0.04, G.dt)); } draw(); yield null; }
        } else if (mode === 'volley') { // hold apart and trade ki blasts; some meet mid-air
          const ax = F[1].p.clone().sub(F[0].p); const len = ax.length(); ax.normalize(); const side = V3(0, 1, 0).cross(ax).normalize();
          if (len < 40) { const m = F[0].p.clone().lerp(F[1].p, 0.5); yield* moveTo(F[0], m.clone().addScaledVector(ax, -30), 120, 0.4); }
          let t = 0, cd = [0, 0.1]; const dur = rand(1.2, 2);
          while (t < dur) { t += G.dt; for (const [i, f] of F.entries()) { f.p.addScaledVector(side, Math.sin(G.time * 5 + i * 2) * 28 * G.dt).add(V3(0, Math.cos(G.time * 4 + i) * 10 * G.dt, 0)); cd[i] -= G.dt; if (cd[i] <= 0) { cd[i] = rand(0.1, 0.22); const o = F[1 - i]; if (Math.random() < 0.18) { const mid = f.p.clone().lerp(o.p, rand(0.4, 0.6)); bolt(f.p, mid, f.col); bolt(o.p, mid, o.col); Tasks.run((function* () { yield 0.45; clash(mid, 0.4); })()); } else bolt(f.p, o.p, f.col); } } draw(); yield null; }
        } else { // flash step: one vanishes, reappears behind the other and strikes it away
          const [a, b] = Math.random() < 0.5 ? F : [F[1], F[0]];
          E(a.p.x, a.p.y, a.p.z, 0, 0, 0, 0.2, 10, 1, 1, 1, 1, 1); far('vanish', 0.6); a.hidden = 1; let t = 0; while (t < 0.25) { t += G.dt; draw(); yield null; }
          const dir = b.p.clone().sub(a.p).setY(0).normalize(); a.p.copy(b.p).addScaledVector(dir, 5).add(V3(0, 2, 0)); a.hidden = 0; E(a.p.x, a.p.y, a.p.z, 0, 0, 0, 0.2, 10, 1, 1, 1, 1, 1);
          t = 0; while (t < 0.12) { t += G.dt; draw(); yield null; }
          clash(b.p.clone(), 0.9); b.v.copy(dir).multiplyScalar(-150).add(V3(0, -40, 0));
          t = 0; while (t < 0.7) { t += G.dt; b.p.addScaledVector(b.v, G.dt); b.v.multiplyScalar(Math.pow(0.05, G.dt)); a.p.addScaledVector(dir, -40 * G.dt); draw(); yield null; }
        }
        T -= G.time - t0;
        // keep the fight from drifting away from where it started
        for (const f of F) if (f.p.distanceTo(c) > 90) f.p.lerp(c, 0.3);
      }
      if (finale) { const ax = F[1].p.clone().sub(F[0].p).normalize(); const m = F[0].p.clone().lerp(F[1].p, 0.5); world.beamClash(m.clone().addScaledVector(ax, -50), m.clone().addScaledVector(ax, 50), 3.5, ca, cb); return; }
      // part ways: both streak off
      far('takeoff', 0.7);
      const away = [V3(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).normalize(), V3(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).normalize()];
      let t = 0; while (t < 0.8) { t += G.dt; F.forEach((f, i) => f.p.addScaledVector(away[i], 160 * G.dt)); draw(); yield null; }
    })());
  }
  beamClash(a, b, dur = 5, ca = [0.3, 0.7, 1], cb = [1, 0.85, 0.2], loud = false) {
    const mid = a.clone().lerp(b, 0.5); const ha = FX.beam(a, mid, 4, new THREE.Color(...ca).getHex(), dur); const hb = FX.beam(b, mid, 4, new THREE.Color(...cb).getHex(), dur);
    if (loud) SFX.play('beam', null, 0.6);
    Tasks.run((function* () {
      let t = 0, st = 0; while (t < dur) {
        t += G.dt; st -= G.dt; if (st <= 0) { st = 2.4; SFX.play('struggle', null, loud ? 0.8 : 0.3); } const push = Math.sin(t * 1.3) * 0.15; const m = a.clone().lerp(b, 0.5 + push);
        ha.to.copy(m); hb.to.copy(m);
        FX.add.emit(m.x, m.y, m.z, 0, 0, 0, 0.2, 30 + Math.sin(t * 30) * 6, 10, 1, 1, 0.9, 1);
        for (let i = 0; i < 4; i++) FX.add.emit(m.x, m.y, m.z, rand(-40, 40), rand(-40, 40), rand(-40, 40), 0.6, 4, 0, 1, 0.9, 0.7, 1);
        G.shake = Math.max(G.shake, loud ? 0.15 : 0.04);
        yield null;
      }
      FX.sphereBlast(a.clone().lerp(b, 0.5), 60, 0xffffee, 1.5); SFX.play('distantBoom', null, 1);
    })());
  }
  // Dropship / fighter flyover; optionally deploys troops at a ground position
  flyover(opts = {}) {
    const ship = makeDropship(opts.faction || (Math.random() < 0.6 ? 'ff' : 'gp')); const y = opts.y || rand(35, 70);
    const a = rand(0, Math.PI * 2); const from = opts.from || V3(Math.cos(a) * 500, y, Math.sin(a) * 500); const to = opts.to || V3(-from.x, y, -from.z);
    ship.position.copy(from); ship.lookAt(to); G.scene.add(ship);
    const d = { obj: ship }; this.dynamic.push(d); const world = this;
    Tasks.run((function* () {
      const dur = from.distanceTo(to) / (opts.speed || 70); let t = 0;
      while (t < dur) { t += G.dt; ship.position.lerpVectors(from, to, t / dur); const e = ship.userData.engines; if (e) e.forEach(p => { const w = p.getWorldPosition(V3()); FX.add.emit(w.x, w.y, w.z, 0, 0, 0, 0.3, 2.5, 0.2, 0.6, 0.4, 1, 1); }); yield null; }
      G.scene.remove(ship); trash(ship); world.dynamic.splice(world.dynamic.indexOf(d), 1);
    })());
    return ship;
  }
  // Dropship descends to drop point, hovers while cb spawns troops, then leaves
  dropship(pos, faction, cb) {
    const ship = makeDropship(faction); const hover = V3(pos.x, 14, pos.z); const start = V3(pos.x + 200, 90, pos.z + 120);
    ship.position.copy(start); G.scene.add(ship); const d = { obj: ship }; this.dynamic.push(d); const world = this;
    SFX.play('jump', hover, 0.5);
    Tasks.run((function* () {
      let t = 0; const T = 3.5;
      while (t < T) { t += G.dt; const k = 1 - Math.pow(1 - t / T, 3); ship.position.lerpVectors(start, hover, k); ship.lookAt(hover.x - 200, 14, hover.z - 120); trail(); yield null; }
      FX.puff(V3(pos.x, 0.5, pos.z), 20, [0.6, 0.55, 0.5], 3); G.shake = Math.max(G.shake, 0.2);
      if (cb) cb(V3(pos.x, 0, pos.z));
      t = 0; while (t < 2.5) { t += G.dt; ship.position.y = 14 + Math.sin(t * 3) * 0.4; trail(); yield null; }
      const end = V3(pos.x - 300, 120, pos.z - 200); const s2 = ship.position.clone(); t = 0;
      while (t < 4) { t += G.dt; const k = Math.pow(t / 4, 2); ship.position.lerpVectors(s2, end, k); trail(); yield null; }
      G.scene.remove(ship); trash(ship); world.dynamic.splice(world.dynamic.indexOf(d), 1);
    })());
    function trail() { const e = ship.userData.engines; if (e) e.forEach(p => { const w = p.getWorldPosition(V3()); FX.add.emit(w.x, w.y, w.z, 0, -6, 0, 0.3, 2, 0.2, 0.6, 0.4, 1, 1); }); }
    return ship;
  }
  // Scripted set piece: a ship trailing fire and smoke dives into the ground at `at` and stays there as a burning wreck
  // (with a collider, so it can block a street). Returns a promise-like task; onImpact fires on the hit.
  shipCrash(at, faction = 'ff', o = {}) {
    const ship = makeDropship(faction); const from = o.from || V3(at.x + rand(-160, 160), 110, at.z - 220); const world = this;
    ship.position.copy(from); G.scene.add(ship); SFX.play('distantBoom', at, 0.6);
    return Tasks.run((function* () {
      let t = 0; const T = o.dur || 3.2; const ctrl = V3((from.x + at.x) / 2, from.y * 0.75, (from.z + at.z) / 2);
      while (t < T) {
        t += G.dt; const k = Math.min(1, t / T), a = 1 - k; const p = V3(a * a * from.x + 2 * a * k * ctrl.x + k * k * at.x, a * a * from.y + 2 * a * k * ctrl.y + k * k * (at.y + 2), a * a * from.z + 2 * a * k * ctrl.z + k * k * at.z);
        ship.lookAt(p); ship.position.copy(p); ship.rotateZ(t * 2.2);
        FX.smoke.emit(p.x, p.y, p.z, rand(-1, 1), rand(0, 2), rand(-1, 1), 3, 1.2, 4, 0.18, 0.16, 0.15, 0.9);
        for (let i = 0; i < 2; i++) FX.add.emit(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), rand(-2, 2), rand(-2, 2), rand(-2, 2), 0.6, 1.6, 0.25, 1, 0.5, 0.15, 1);
        if (Math.random() < 0.06) FX.explosion(p.clone(), 2, { silent: true });
        yield null;
      }
      FX.explosion(V3(at.x, 1.5, at.z), 10); FX.sphereBlast && FX.sphereBlast(V3(at.x, 2, at.z), 14, 0xffaa55, 0.6); SFX.play('bigExplosion', at); G.shake = Math.max(G.shake, 1.2 / Math.max(1, G.camera.position.distanceTo(at) / 25));
      G.combat && G.combat.radiusDamage(V3(at.x, 1, at.z), 8, 120, 'env', null);
      ship.position.set(at.x, 1.2, at.z); ship.rotation.set(rand(-0.25, 0.25), o.yaw !== undefined ? o.yaw : rand(0, 6), rand(0.3, 0.6));
      ship.traverse(m => { if (m.isMesh && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.multiplyScalar(0.35); if (m.material.emissive) m.material.emissive.setHex(0x110500); } });
      world.root.attach(ship); world.addCollider(at.x - 4, 0, at.z - 4, at.x + 4, 3.5, at.z + 4); world.gridDirty = true;
      world.fires.push({ p: V3(at.x, 3, at.z), s: 2.6, t: 0 }, { p: V3(at.x + 2.5, 2, at.z - 1.5), s: 1.4, t: 0 });
      o.onImpact && o.onImpact(ship);
    })());
  }
  // Artillery strike with fair telegraph
  artillery(pos, radius = 5, delay = 1.6, dmg = 60) {
    FX.teleCircle(pos, radius, delay, 0xff5522, () => {
      FX.explosion(V3(pos.x, 0.5, pos.z), radius); G.combat && G.combat.radiusDamage(V3(pos.x, 0.5, pos.z), radius, dmg, 'env', null);
    });
    // falling shell streak
    Tasks.run((function* () { let t = 0; while (t < delay) { t += G.dt; const k = t / delay; FX.add.emit(pos.x + (1 - k) * 30, 80 * (1 - k), pos.z, 0, 0, 0, 0.15, 1.2, 0.2, 1, 0.7, 0.3, 1); yield null; } })());
  }
}

// ---------- Vehicle models (3D) ----------
export function makeDropship(faction = 'ff') {
  const g = new THREE.Group();
  const hullC = faction === 'ff' ? 0xd8d0e8 : faction === 'rr' ? 0x8a2a22 : 0x2a2a30;
  const accC = faction === 'ff' ? 0x7a3aa0 : faction === 'rr' ? 0xe0d0b0 : 0xf0f0f0;
  const hull = new THREE.MeshStandardMaterial({ map: pxHull('#' + new THREE.Color(hullC).getHexString(), faction === 'ff' ? '#c070ff' : '#60c0ff'), metalness: 0.5, roughness: 0.4 });
  const acc = new THREE.MeshStandardMaterial({ map: pxHull('#' + new THREE.Color(accC).getHexString(), '#ffd060'), metalness: 0.4, roughness: 0.45 });
  const glow = new THREE.MeshBasicMaterial({ color: faction === 'ff' ? 0xc070ff : 0x60c0ff });
  if (faction === 'ff') { // round saucer pod-carrier, Frieza Force style silhouette
    const body = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12), hull); body.scale.set(1.6, 0.55, 1.6); g.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.8, 8, 32), acc); ring.rotation.x = Math.PI / 2; g.add(ring);
    for (let i = 0; i < 10; i++) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), glow); const a = i / 10 * Math.PI * 2; w.position.set(Math.cos(a) * 8.2, 0.6, Math.sin(a) * 8.2); g.add(w); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9050c0, metalness: 0.2, roughness: 0.1, emissive: 0x301050 })); dome.position.y = 2.5; g.add(dome);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(5, 3.5, 14), hull); g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5, 4), hull); nose.rotation.x = Math.PI / 2; nose.rotation.y = Math.PI / 4; nose.position.z = 9; g.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 4), acc); wing.position.z = -2; g.add(wing);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 3), acc); fin.position.set(0, 3, -6); g.add(fin);
    const cock = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0x103050, emissive: 0x0a2040, roughness: 0.1 })); cock.position.set(0, 2, 5); g.add(cock);
  }
  g.userData.engines = [];
  const enginePts = faction === 'ff' ? [[0, -2, 0], [4, -1.5, 4], [-4, -1.5, -4]] : [[-7, 0, -4], [7, 0, -4], [0, 0, -7.5]];
  enginePts.forEach(p => { const e = new THREE.Object3D(); e.position.set(...p); g.add(e); g.userData.engines.push(e); });
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- Theme builders ----------
const PASTELS = [[230, 220, 200], [200, 220, 235], [235, 205, 190], [215, 230, 205], [240, 235, 215], [220, 200, 225], [190, 200, 210]];
function cityMat(night, rng) {
  const base = PASTELS[Math.floor(rng() * PASTELS.length)];
  const t = windowsTex(base, night ? '#151a28' : '#4a6a8a', '#ffd890', night);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
  if (night) { m.emissiveMap = emissiveWindowsTex('#ffcc77'); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.9; }
  return m;
}
const BUILDERS = {
  city() { buildCity(this); },
  // open space high above Earth: the planet fills the bottom of the view, the Moon hangs off to one side.
  // Missions build their own stations and asteroids; the play volume is y 0..200 (centre ~100), no ground.
  orbit() {
    // tileable fbm value noise, so the textures can repeat across the huge sphere without seams
    const fbm = (P, oct, seed) => { const g = []; for (let i = 0; i < 4096; i++) g.push(Math.random());
      const L = (ix, iy, p) => g[(((ix % p) + p) % p * 61 + (((iy % p) + p) % p) * 13 + seed * 7) & 4095];
      return (u, v) => { let s = 0, a = 0.5, p = P; for (let o = 0; o < oct; o++, a *= 0.5, p *= 2) { const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a0 = L(ix, iy, p) + (L(ix + 1, iy, p) - L(ix, iy, p)) * sx, a1 = L(ix, iy + 1, p) + (L(ix + 1, iy + 1, p) - L(ix, iy + 1, p)) * sx; s += a * (a0 + (a1 - a0) * sy); } return s; }; };
    const land = fbm(4, 6, 1), dry = fbm(3, 4, 2), cloud = fbm(5, 6, 3), swirl = fbm(2, 3, 4);
    const W = 1024, H = 512;
    const earthT = canvasTex(W, H, (x) => { const img = x.createImageData(W, H), d = img.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i / W, v = j / H, n = land(u, v), k = (j * W + i) * 4;
        let r, gg, b;
        if (n < 0.54) { const t = Math.min(1, (0.54 - n) * 5); r = 30 - 18 * t; gg = 90 - 50 * t; b = 150 - 40 * t; if (n > 0.515) { r += 30; gg += 50; b += 30; } } // ocean, shallows near coasts
        else { const dd = dry(u, v), m = Math.min(1, (n - 0.54) * 6); r = 60 + 110 * dd; gg = 100 + 40 * dd - 20 * m; b = 50 + 30 * dd; if (n > 0.66) { r = gg = b = 150 + 60 * (n - 0.66) * 6; } } // green to desert, snowy peaks
        d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 255; }
      x.putImageData(img, 0, 0); });
    const cloudT = canvasTex(W, H, (x) => { const img = x.createImageData(W, H), d = img.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i / W, v = j / H, w2 = swirl(u, v) * 0.25, c = cloud(u + w2, v + w2 * 0.6), k = (j * W + i) * 4;
        d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.max(0, Math.min(235, (c - 0.57) * 1500)); }
      x.putImageData(img, 0, 0); });
    for (const t of [earthT, cloudT]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 5); t.anisotropy = 8; }
    // a near horizon: radius 2350 with its top 30 m under the play volume, so the planet's curve sits ~19 deg under
    // eye level and fills the lower view (the camera far plane is 2500, so it cannot be much bigger)
    const R = 2350, C = V3(0, -30 - R, -150);
    const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 64), new THREE.MeshStandardMaterial({ map: earthT, roughness: 0.85, metalness: 0.05, fog: false, emissive: 0x081830, emissiveIntensity: 0.6 }));
    earth.position.copy(C); earth.rotation.x = Math.PI / 2; this.root.add(earth); // poles to the side: the visible cap is equator
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(R + 6, 128, 64), new THREE.MeshStandardMaterial({ map: cloudT, transparent: true, depthWrite: false, roughness: 1, fog: false, emissive: 0x203040, emissiveIntensity: 0.5 }));
    clouds.position.copy(C); clouds.rotation.x = Math.PI / 2; this.root.add(clouds);
    const atmoM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f=1.0-abs(dot(vN,vV)); gl_FragColor=vec4(vec3(0.35,0.62,1.0)*pow(f,6.0)*2.2, 1.0); }' });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R + 70, 128, 64), atmoM); atmo.position.copy(C); this.root.add(atmo); // blue limb glow along the horizon
    const moon = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.MeshStandardMaterial({ map: rockTex(), color: 0xc8c4bc, roughness: 1, fog: false })); moon.position.set(-900, 380, -1100); this.root.add(moon);
    this.earth = earth; this.earthClouds = clouds;
  },
  cityOld() {
    const S = this.S, night = this.def.sky === 'night', rng = this.rng;
    const mats = []; for (let i = 0; i < 6; i++) mats.push(cityMat(night, rng));
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.9 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8c860 });
    // roads grid
    for (let k = -S + 30; k < S; k += 40) {
      const r1 = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, 10), roadMat); r1.rotation.x = -Math.PI / 2; r1.position.set(0, 0.02, k); r1.receiveShadow = true; this.root.add(r1);
      const r2 = new THREE.Mesh(new THREE.PlaneGeometry(10, S * 2), roadMat); r2.rotation.x = -Math.PI / 2; r2.position.set(k, 0.021, 0); r2.receiveShadow = true; this.root.add(r2);
      for (let j = -S; j < S; j += 8) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.3), lineMat); l.rotation.x = -Math.PI / 2; l.position.set(j, 0.03, k); this.root.add(l); }
    }
    // blocks
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.5, metalness: 0.1 });
    for (let bx = -S + 10; bx < S - 10; bx += 20) for (let bz = -S + 10; bz < S - 10; bz += 20) {
      const x = bx + rand(-2, 2), z = bz + rand(-2, 2);
      if (Math.abs(((bx + S - 30) % 40 + 40) % 40) < 8 || Math.abs(((bz + S - 30) % 40 + 40) % 40) < 8) continue; // keep roads
      const w = rand(9, 15), d = rand(9, 15);
      if (!this.isClear(x, z, Math.max(w, d) / 2)) continue;
      const edge = Math.max(Math.abs(x), Math.abs(z)) > S - 25;
      const r = rng();
      if (r < 0.22 && !edge) { // Capsule-style dome building
        const rad = Math.min(w, d) / 2, h = rand(6, 12);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 24), pick(mats)); cyl.position.set(x, h / 2, z); cyl.castShadow = cyl.receiveShadow = true; this.root.add(cyl);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.position.set(x, h, z); dome.castShadow = true; this.root.add(dome);
        const i = rad * 0.8; this.addCollider(x - i, 0, z - i, x + i, h + rad * 0.6, z + i);
      } else if (r < 0.32) { // ruined building / rubble
        const h = rand(2, 6); this.addBox(x, 0, z, w, h, d, pick(mats), { tile: 8 });
        for (let i = 0; i < 6; i++) this.addBox(x + rand(-w, w) * 0.6, 0, z + rand(-d, d) * 0.6, rand(1, 3), rand(0.6, 2), rand(1, 3), new THREE.MeshStandardMaterial({ color: 0x77706a }), { collide: false });
      } else {
        const h = edge ? rand(25, 50) : rand(10, 34);
        this.addBox(x, 0, z, w, h, d, pick(mats), { tile: 8 });
        if (rng() < 0.5) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6), new THREE.MeshStandardMaterial({ color: 0x888888 })); t.position.set(x, h + 3, z); this.root.add(t); }
      }
    }
    scatterProps.call(this, 'city');
  },
  wasteland() {
    const S = this.S, rng = this.rng; const m = new THREE.MeshStandardMaterial({ map: rockTex(), roughness: 0.95 });
    const stD = this.def.start || (G.mission && G.mission.start) || (G.pendingMission && G.pendingMission.start), st = stD && stD.pos;
    const spire = (x, z, r, h) => {
      const geo = new THREE.CylinderGeometry(r * rand(0.6, 0.9), r, h, 10, 6); const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(p.getY(i) * 0.7 + i) * 0.08) + rand(-0.06, 0.06); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      geo.computeVertexNormals(); const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, h / 2, z); mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh);
      const i = r * 0.7; const col = this.addCollider(x - i, 0, z - i, x + i, h, z + i); (this.spires = this.spires || []).push({ x, z, r, mesh, col });
    };
    const bare = this.def.bare;
    for (let i = 0; i < (bare ? 90 : 70); i++) { let x = rand(-S, S), z = rand(-S, S), r = rand(4, 10); const edge = Math.max(Math.abs(x), Math.abs(z)) > S - 20; if (bare && !edge) continue; if (!edge && !this.isClear(x, z, r)) continue; if (this.clear.some(c => Math.hypot(x - c.x, z - c.z) < c.r + r)) continue; if (st && Math.hypot(x - st.x, z - st.z) < r + 16) continue; spire(x, z, r, edge ? rand(30, 70) : rand(8, 30)); }
    // distant mesas outside bounds for vista
    for (let i = 0; i < 30; i++) { const a = rand(0, 6.28), d = S + rand(40, 300); const x = Math.cos(a) * d, z = Math.sin(a) * d; const r = rand(10, 30), h = rand(30, 120); const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 9), m); mesh.position.set(x, h / 2, z); this.root.add(mesh); }
    const boulderM = new THREE.MeshStandardMaterial({ map: rockTex(), roughness: 1, flatShading: true });
    this.rockMat = m; this.boulderMat = boulderM; if (bare) return;
    for (let i = 0; i < 50; i++) { const x = rand(-S, S), z = rand(-S, S), s = rand(1, 3); if (!this.isClear(x, z, s)) continue; const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), boulderM); b.position.set(x, s * 0.5, z); b.rotation.set(rand(0, 3), rand(0, 3), 0); b.castShadow = true; this.root.add(b); this.addCollider(x - s * 0.7, 0, z - s * 0.7, x + s * 0.7, s * 1.2, z + s * 0.7); }
    scatterProps.call(this, 'wasteland');
  },
  base() {
    const S = this.S; const brick = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.9 });
    const conc = new THREE.MeshStandardMaterial({ map: concTex(), roughness: 0.85 });
    const red = new THREE.MeshStandardMaterial({ map: pxMetal([150, 40, 32], true), roughness: 0.6 });
    // perimeter walls
    for (let k = -S; k < S; k += 20) { this.addBox(k + 10, 0, -S + 1, 20, 9, 2, brick, { tile: 4 }); this.addBox(k + 10, 0, S - 1, 20, 9, 2, brick, { tile: 4 }); this.addBox(-S + 1, 0, k + 10, 2, 9, 20, brick, { tile: 4 }); this.addBox(S - 1, 0, k + 10, 2, 9, 20, brick, { tile: 4 }); }
    this.brickMat = brick; this.concMat = conc; if (this.def.bare) return;
    // hangars, barracks, towers
    for (let i = 0; i < 26; i++) {
      const x = rand(-S + 15, S - 15), z = rand(-S + 15, S - 15); const t = Math.random();
      if (t < 0.4) { const w = rand(14, 24), d = rand(10, 18), h = rand(7, 12); if (!this.isClear(x, z, Math.max(w, d) / 2)) continue; this.addBox(x, 0, z, w, h, d, brick, { tile: 4 }); this.addBox(x, h, z, w + 1, 1, d + 1, red, { collide: true }); }
      else if (t < 0.6) { if (!this.isClear(x, z, 4)) continue; this.addBox(x, 0, z, 4, 16, 4, conc, { tile: 4 }); this.addBox(x, 16, z, 7, 3, 7, red); const l = new THREE.PointLight(0xff3020, 8, 25); l.position.set(x, 21, z); this.root.add(l); }
      else if (t < 0.8) { if (!this.isClear(x, z, 3)) continue; const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 6, 16), new THREE.MeshStandardMaterial({ map: pxMetal([190, 176, 140]), metalness: 0.3, roughness: 0.5 })); tank.position.set(x, 3, z); tank.castShadow = true; this.root.add(tank); const dd = { col: this.addCollider(x - 2, 0, z - 2, x + 2, 6, z + 2), mesh: tank, hp: 60, maxHp: 60, explosive: true, color: 0xc8b890, pos: V3(x, 3, z), size: 5 }; dd.col.dd = dd; this.destructibles.push(dd); }
      else { const w = rand(8, 12); if (!this.isClear(x, z, w / 2)) continue; this.addBox(x, 0, z, w, 3, 2, conc, { tile: 4, hp: 150, debrisColor: 0x999088 }); }
    }
    scatterProps.call(this, 'base');
  },
  harbor() {
    const S = this.S * 0.34 * 3; this.S = Math.min(this.S, S);
    const colors = [0xb03020, 0x2050a0, 0x208050, 0xc0a020, 0x804090, 0xd06020];
    const cm = colors.map(c => new THREE.MeshStandardMaterial({ map: metalTex([128, 128, 128]), color: c, roughness: 0.6 }));
    this.containerMats = cm; if (this.def.bare) return;
    for (let i = 0; i < 60; i++) {
      const x = rand(-this.S + 8, this.S - 8), z = rand(-this.S + 8, this.S - 8); const rot = Math.random() < 0.5; const w = rot ? 6 : 2.6, d = rot ? 2.6 : 6;
      if (!this.isClear(x, z, 3.5)) continue; const stack = randi(1, 3);
      for (let s = 0; s < stack; s++) this.addBox(x, s * 2.6, z, w, 2.6, d, pick(cm), { tile: 3, hp: s === stack - 1 ? 300 : 0, debrisColor: 0x884433 });
    }
    // cranes
    const crM = new THREE.MeshStandardMaterial({ map: pxMetal([200, 160, 40], true), metalness: 0.3, roughness: 0.5 });
    for (let i = 0; i < 4; i++) { const x = rand(-this.S + 15, this.S - 15), z = this.S - 12; for (const dx of [-4, 4]) this.addBox(x + dx, 0, z, 1.2, 28, 1.2, crM); this.addBox(x, 28, z - 10, 2, 2, 34, crM); }
    scatterProps.call(this, 'harbor');
  },
  ship() {
    const S = this.S; const wall = new THREE.MeshStandardMaterial({ map: metalTex([90, 80, 120]), roughness: 0.5, metalness: 0.6 });
    const glowStrip = new THREE.MeshBasicMaterial({ color: 0xb060ff });
    const H = 26;
    for (let k = -S; k < S; k += 16) { // outer walls with glowing strips
      this.addBox(k + 8, 0, -S + 1, 16, H, 2, wall, { tile: 6 }); this.addBox(k + 8, 0, S - 1, 16, H, 2, wall, { tile: 6 });
      this.addBox(-S + 1, 0, k + 8, 2, H, 16, wall, { tile: 6 }); this.addBox(S - 1, 0, k + 8, 2, H, 16, wall, { tile: 6 });
    }
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 0.4, 0.2), glowStrip); st.position.set(0, 3, s * (S - 2.1)); this.root.add(st); const st2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, S * 2), glowStrip); st2.position.set(s * (S - 2.1), 3, 0); this.root.add(st2); }
    this.shipWall = wall; this.glowStrip = glowStrip;
    // pillars and corridor blocks
    for (let i = 0; i < (this.def.bare ? 0 : 40); i++) {
      const x = rand(-S + 10, S - 10), z = rand(-S + 10, S - 10);
      if (Math.random() < 0.5) { if (!this.isClear(x, z, 3)) continue; const p = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.5, H, 8), wall); p.position.set(x, H / 2, z); p.castShadow = true; this.root.add(p); const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.15, 6, 16), glowStrip); ring.rotation.x = Math.PI / 2; ring.position.set(x, 4, z); this.root.add(ring); this.addCollider(x - 1.8, 0, z - 1.8, x + 1.8, H, z + 1.8); }
      else { const w = rand(6, 16), d = rand(3, 6); const r = Math.random() < 0.5; if (!this.isClear(x, z, Math.max(w, d) / 2)) continue; this.addBox(x, 0, z, r ? w : d, rand(3, 8), r ? d : w, wall, { tile: 6 }); }
    }
    if (!this.def.bare) shipDressing.call(this, wall);
    // ceiling with skylight view (open top shows space)
    const ceilM = new THREE.MeshStandardMaterial({ map: pxMetal([40, 34, 60]), metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
    for (const [x, z] of [[-S / 2, 0], [S / 2, 0]]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.7, S * 2), ceilM); c.rotation.x = Math.PI / 2; c.position.set(x * 1.3, H, z); this.root.add(c); }
    // Earth below/in view through skylight
    const earth = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.MeshStandardMaterial({ map: earthTex(), roughness: 0.8, emissive: 0x0a1a30 }));
    earth.position.set(0, -200, -900); this.root.add(earth); this.earth = earth;
    for (let i = 0; i < 12; i++) { const l = new THREE.PointLight(0xa050ff, 10, 30); l.position.set(rand(-S, S) * 0.8, 6, rand(-S, S) * 0.8); this.root.add(l); if (i > 4) break; }
  },
};
function earthTex() {
  return tex('earth', () => canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#1a4a8a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgb(${50 + rand(0, 40)},${110 + rand(0, 40)},${50 + rand(0, 30)})`; x.beginPath(); x.ellipse(rand(0, w), rand(30, h - 30), rand(10, 50), rand(6, 25), rand(0, 3), 0, 7); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 80; i++) { x.beginPath(); x.ellipse(rand(0, w), rand(0, h), rand(10, 40), rand(2, 6), rand(-0.3, 0.3), 0, 7); x.fill(); }
  }));
}
function scatterProps(theme) {
  const S = this.S;
  const carColors = [0xc03030, 0x3060c0, 0xe0e0e0, 0x30a050, 0xe0b020, 0x202020];
  const crateM = new THREE.MeshStandardMaterial({ map: pxCrate(), roughness: 0.9 });
  const barrierM = new THREE.MeshStandardMaterial({ map: concTex(), roughness: 0.9 });
  const n = theme === 'city' ? 60 : 35;
  for (let i = 0; i < n; i++) {
    const x = rand(-S + 6, S - 6), z = rand(-S + 6, S - 6); if (!this.isClear(x, z, 2.5)) continue;
    const t = Math.random();
    if (theme === 'city' && t < 0.4) { // car (explosive)
      const g = buildCar(pick(carColors), Math.random() < 0.35);
      g.position.set(x, 0, z); g.rotation.y = Math.random() < 0.5 ? 0 : Math.PI / 2; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.root.add(g);
      const rot = g.rotation.y !== 0; const hw = rot ? 2.1 : 1, hd = rot ? 1 : 2.1;
      const dd = { col: this.addCollider(x - hw, 0, z - hd, x + hw, 1.6, z + hd), mesh: g, hp: 70, maxHp: 70, explosive: true, color: 0x444444, pos: V3(x, 1, z), size: 3 }; dd.col.dd = dd; this.destructibles.push(dd);
    } else if (t < 0.7) { const s = rand(1, 1.6); this.addBox(x, 0, z, s, s, s, crateM, { tile: s, hp: 30, debrisColor: 0x8a6a3a }); if (Math.random() < 0.4) this.addBox(x, s, z, s * 0.8, s * 0.8, s * 0.8, crateM, { tile: s, hp: 20, debrisColor: 0x8a6a3a }); }
    else { const r = Math.random() < 0.5; this.addBox(x, 0, z, r ? 4 : 0.8, 1.2, r ? 0.8 : 4, barrierM, { tile: 2, hp: 120, debrisColor: 0x9a9890 }); }
  }
  clutter.call(this, theme);
}

// Alien ship interior dressing: control consoles with glowing screens, cargo capsules, sealed crates, floor grates, cable runs.
function shipDressing(wall, box, count = 70, avoid = null) {
  const S = this.S; const [ax, az, bx, bz] = box || [-S + 8, -S + 8, S - 8, S - 8];
  const darkM = new THREE.MeshStandardMaterial({ map: metalTex([50, 44, 70]), roughness: 0.4, metalness: 0.7 });
  const scrM = [0xb060ff, 0x40e0ff, 0xff4080].map(c => new THREE.MeshBasicMaterial({ color: c }));
  const podM = new THREE.MeshStandardMaterial({ color: 0x6a5a90, roughness: 0.3, metalness: 0.8 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x60ffb0, emissive: 0x20a060, transparent: true, opacity: 0.55, roughness: 0.1 });
  const grateM = new THREE.MeshStandardMaterial({ map: pxGrate(), roughness: 0.6, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  const cableM = new THREE.MeshStandardMaterial({ color: 0x18141f, roughness: 0.8 });
  for (let i = 0; i < count; i++) {
    const x = rand(ax, bx), z = rand(az, bz), t = Math.random(), ry = randi(0, 3) * Math.PI / 2;
    if (avoid && avoid(x, z)) continue;
    if (t < 0.25) { // console bank
      if (!this.isClear(x, z, 2, 5)) continue;
      const g = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.0), darkM); base.position.y = 0.5; g.add(base);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.9), darkM); top.position.set(0, 1.1, 0.1); top.rotation.x = -0.5; g.add(top);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.6), pick(scrM)); scr.position.set(0, 1.18, 0.12); scr.rotation.x = -0.5 - Math.PI / 2; g.add(scr);
      const mon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.1), darkM); mon.position.set(0, 1.9, -0.4); g.add(mon);
      const ms = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.85), pick(scrM)); ms.position.set(0, 1.9, -0.34); g.add(ms);
      g.position.set(x, 0, z); g.rotation.y = ry; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.root.add(g);
      const r = ry % Math.PI !== 0; this.addCollider(x - (r ? 0.6 : 1.3), 0, z - (r ? 1.3 : 0.6), x + (r ? 0.6 : 1.3), 1.4, z + (r ? 1.3 : 0.6));
    } else if (t < 0.4) { // specimen / cargo capsule
      if (!this.isClear(x, z, 1.6, 5)) continue;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 12), podM); base.position.set(x, 0.25, z); this.root.add(base);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.4, 12, 1, true), glassM); gl.position.set(x, 1.7, z); this.root.add(gl);
      const cap = base.clone(); cap.position.y = 3.1; this.root.add(cap);
      const dd = { col: this.addCollider(x - 1.1, 0, z - 1.1, x + 1.1, 3.3, z + 1.1), mesh: gl, hp: 40, maxHp: 40, explosive: false, color: 0x60ffb0, pos: V3(x, 1.7, z), size: 2 }; dd.col.dd = dd; this.destructibles.push(dd);
    } else if (t < 0.6) { // sealed crate stack
      if (!this.isClear(x, z, 1.6, 5)) continue; const s = rand(1.2, 1.8);
      this.addBox(x, 0, z, s, s, s, darkM, { tile: s, hp: 60, debrisColor: 0x5a4a80 });
      const band = new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.12, s + 0.04), pick(scrM)); band.position.set(x, s * 0.5, z); this.root.add(band);
      if (Math.random() < 0.45) this.addBox(x + rand(-0.2, 0.2), s, z + rand(-0.2, 0.2), s * 0.75, s * 0.75, s * 0.75, darkM, { tile: s, hp: 40, debrisColor: 0x5a4a80 });
    } else if (t < 0.8) { // floor grate
      const d = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), grateM); d.rotation.set(-Math.PI / 2, 0, ry); d.position.set(x, 0.02, z); d.receiveShadow = true; this.root.add(d);
    } else { // cable run along the floor
      const len = rand(5, 12); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 6), cableM); c.rotation.set(Math.PI / 2, 0, 0); c.rotation.y = ry + rand(-0.3, 0.3); c.rotation.order = 'YXZ'; c.position.set(x, 0.09, z); this.root.add(c);
      const c2 = c.clone(); c2.position.x += 0.22; this.root.add(c2);
    }
  }
}

// Dense set dressing: barrel clusters, sandbag walls, rubble piles, floor grates, debris/casing decals, mood lamps.
function clutter(theme) {
  const S = this.S, indoor = theme === 'ship';
  const barrelMs = [pxBarrel('#b03a2a'), pxBarrel('#3a6a8a'), pxBarrel('#6a6a40')].map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3 }));
  const lidM = new THREE.MeshStandardMaterial({ map: metalTex([90, 90, 96]), roughness: 0.5 });
  const bagM = new THREE.MeshStandardMaterial({ map: pxSandbag(), roughness: 1 });
  const rubM = [new THREE.MeshStandardMaterial({ map: concTex(), roughness: 1, flatShading: true }), new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 1, flatShading: true })];
  const grateM = new THREE.MeshStandardMaterial({ map: pxGrate(), roughness: 0.6, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  const debM = [0, 1, 2].map(i => new THREE.MeshStandardMaterial({ map: pxDebris(i), transparent: true, alphaTest: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  const decal = (m, x, z, s) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m); d.rotation.set(-Math.PI / 2, 0, rand(0, 6.28)); d.position.set(x, 0.02, z); d.receiveShadow = true; this.root.add(d); };
  const placed = (x, z, r) => this.isClear(x, z, r);
  let lamps = 0;
  for (let i = 0; i < (theme === 'city' ? 70 : 55); i++) {
    const x = rand(-S + 6, S - 6), z = rand(-S + 6, S - 6), t = Math.random();
    if (t < 0.22) { // barrel cluster; red ones explode
      if (!placed(x, z, 2)) continue;
      for (let k = 0, n = randi(1, 4); k < n; k++) {
        const bx = x + rand(-1, 1), bz = z + rand(-1, 1), mi = randi(0, 2);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), [barrelMs[mi], lidM, lidM]); b.position.set(bx, 0.6, bz); b.castShadow = true; this.root.add(b);
        const dd = { col: this.addCollider(bx - 0.45, 0, bz - 0.45, bx + 0.45, 1.2, bz + 0.45), mesh: b, hp: 25, maxHp: 25, explosive: mi === 0, color: 0x884433, pos: V3(bx, 0.6, bz), size: 1.2 }; dd.col.dd = dd; this.destructibles.push(dd);
      }
    } else if (t < 0.36 && !indoor) { // sandbag wall (cover)
      if (!placed(x, z, 3)) continue; const r = Math.random() < 0.5;
      this.addBox(x, 0, z, r ? 4.2 : 1.1, 1.1, r ? 1.1 : 4.2, bagM, { tile: 2, hp: 160, debrisColor: 0xa89468 });
    } else if (t < 0.52) { // rubble pile (no collision, walk over it)
      const m = pick(rubM);
      for (let k = 0, n = randi(4, 9); k < n; k++) { const s = rand(0.25, 0.8); const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), m); r.position.set(x + rand(-1.6, 1.6), s * 0.35, z + rand(-1.6, 1.6)); r.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); r.castShadow = true; this.root.add(r); }
    } else if (t < 0.62) { decal(grateM, x, z, rand(2, 3.2)); }
    else if (t < 0.94) { decal(pick(debM), x, z, rand(1.6, 2.6)); }
    else if (lamps < 6) { // mood lamp: post with a warm or green bulb and a real light
      if (!placed(x, z, 1)) continue; lamps++;
      const green = Math.random() < 0.4, c = green ? 0x60ff70 : 0xffa040;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), lidM); post.position.set(x, 1.6, z); this.root.add(post);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshBasicMaterial({ color: c })); bulb.position.set(x, 3.3, z); this.root.add(bulb);
      const l = new THREE.PointLight(c, 6, 14, 1.6); l.position.set(x, 3.2, z); this.root.add(l);
    }
  }
}
export { brickTex, metalTex, rockTex, concTex, shipDressing };
