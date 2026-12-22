// Dev audit: bot-plays missions in Electron and reports errors, stalls, things buried in walls, markers nobody can walk to,
// doors that can be walked round and open map edges. Serves the built game itself, on a port of its own, from this process.
// usage: node tools/build.js && ./node_modules/.bin/electron tools/audit.cjs <outdir> <port> <mode> <id,id,...>
//   mode "bot"  = teleporting route test with placement checks and a screenshot per objective
//   mode "fuzz" = no god mode, random real input for 45 s per mission, looking for errors, falls and broken values
const { app, BrowserWindow } = require('electron'); const http = require('http'), fs = require('fs'), path = require('path');
process.on('uncaughtException', e => { console.error(e); process.exit(1); }); // never a dialog on screen
const args = process.argv.slice(process.argv.findIndex(a => /audit\.cjs$/.test(a)) + 1);
const OUT = args[0], PORT = +args[1] || 8791, MODE = args[2] || 'bot', IDS = (args[3] || 'm1').split(',');
const ROOT = path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..', 'game')); // GAME_ROOT: test another build, to compare
app.setPath('userData', path.join(OUT, 'profile' + PORT));
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); app.commandLine.appendSwitch('disable-backgrounding-occluded-windows'); app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('force_high_performance_gpu');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));

function pageKit() { // runs in the page
  const G = DBG.G, A = window.AUD = { issues: [], seen: new Set(), objs: [], fps: [] };
  A.note = (k, t) => { const s = k + ': ' + t; if (!A.seen.has(s)) { A.seen.add(s); A.issues.push(s); } };
  const V = (x, y, z) => new (G.camera.position.constructor)(x, y, z);
  // height-aware walk test on a 1 m grid. `jump` is how high a ledge may be. Doors count as open.
  A.flood = (from, jump = 1.7) => {
    const W = G.world, S = W.S, C = 8, doors = new Set(DBG.Level.items.filter(i => i.isDoor).map(d => d.col)); const grid = new Map();
    for (const c of W.colliders) { if (doors.has(c) || c.field || c.dd || c.max.y > 190) continue; for (let x = Math.floor((c.min.x - 1) / C); x <= Math.floor((c.max.x + 1) / C); x++) for (let z = Math.floor((c.min.z - 1) / C); z <= Math.floor((c.max.z + 1) / C); z++) { const k = x * 4096 + z; (grid.get(k) || grid.set(k, []).get(k)).push(c); } }
    const near = (x, z) => grid.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) || [], R = 0.38;
    const stand = (x, z, y) => { // top surface reachable from height y, with room for the body
      let h = 0; const l = near(x, z); for (const c of l) if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z && c.max.y <= y + jump && c.max.y > h) h = c.max.y;
      for (const c of l) if (x + R > c.min.x && x - R < c.max.x && z + R > c.min.z && z - R < c.max.z && c.max.y > h + 1.05 && c.min.y < h + 1.7) return null; return h; };
    const Q = 0.5, seen = new Map(), q = []; const push = (i, j, y) => { const k = (i + 600) * 2048 + j + 600, l = seen.get(k); if (l) { if (l.some(v => Math.abs(v - y) < 0.4)) return; l.push(y); } else seen.set(k, [y]); q.push([i, j, y]); };
    const lifts = DBG.Level.items.filter(i => i.isLift), i0 = Math.round(from.x / Q), j0 = Math.round(from.z / Q);
    for (let a = -4; a <= 4; a += 2) for (let b = -4; b <= 4; b += 2) { const h = stand((i0 + a) * Q, (j0 + b) * Q, from.y); if (h !== null) push(i0 + a, j0 + b, h); }
    for (let n = 0; n < q.length && n < 600000; n++) { const [i, j, y] = q[n]; for (const L of lifts) if (Math.abs(L.x - i * Q) < 1.1 && Math.abs(L.z - j * Q) < 1.1) { push(i, j, L.y0); push(i, j, L.y1); } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = (i + a) * Q, z = (j + b) * Q; if (Math.abs(x) > S - 1 || Math.abs(z) > S - 1) continue; const h = stand(x, z, y); if (h !== null) push(i + a, j + b, h); } }
    return { seen, near: (p, r, dy = 3) => { const n = Math.ceil(r / Q), I = Math.round(p.x / Q), J = Math.round(p.z / Q); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { if (Math.hypot(a, b) * Q > r) continue; const l = seen.get((I + a + 600) * 2048 + J + b + 600); if (l && l.some(y => Math.abs(y - p.y) < dy)) return true; } return false; }, size: seen.size };
  };
  A.hist = []; A.pend = [];
  A.can = (p, r, dy) => { const W = G.world; for (const h of A.hist) { if (h.n !== W.colliders.length) { h.f = A.flood(h.p); h.n = W.colliders.length; } if (h.f.near(p, r, dy)) return true; } return false; };
  const known = new WeakSet(), marked = new Map(); let mission = null, floodAt = null, fl = null, flN = -1;
  const f1 = v => [v.x, v.y, v.z].map(n => n.toFixed(1)).join(',');
  A.tick = () => {
    if (!G.player || !G.world || G.state !== 'play' || (G.mission && G.mission.player)) return;
    const P = G.player, W = G.world, id = G.mission.id;
    if (![P.pos.x, P.pos.y, P.pos.z, P.hp, P.ki, P.shield].every(Number.isFinite)) A.note(id, 'player has a non-number');
    for (const a of G.actors) { if (known.has(a)) continue; known.add(a); if (a.fly) continue; const c = W.pointInSolid(V(a.pos.x, a.pos.y + 0.9, a.pos.z)); if (c && !c.terrain) A.note(id, `${a.type} spawned inside a solid at ${f1(a.pos)} (box ${f1(c.min)} to ${f1(c.max)})`); }
    for (const m of DBG.UI.markerList) {
      const p = m.getPos(); if (!p) continue; const key = m; let t = marked.get(key); if (t === undefined) { marked.set(key, G.time); continue; } if (t < 0 || G.time - t < 0.5) continue; marked.set(key, -1);
      const target = (G.structures || []).some(s => s.center().distanceTo(p) < 7) || /TURRET|CANNON|MORTAR|PYLON|%/.test(m.label); // things to shoot, not places to stand
      if (!target && !A.can(p, 4.5, 6)) A.note(id, `marker "${m.label}" at ${f1(p)} cannot be walked to`);
      const inside = !target && W.pointInSolid(p); if (inside && !inside.terrain) A.note(id, `marker "${m.label}" at ${f1(p)} is inside a solid ${f1(inside.min)} to ${f1(inside.max)}`);
    }
    for (const p of DBG.Pickups.list) { if (known.has(p) || p.t < 2 || p.life < 1e6) continue; known.add(p); const c = W.pointInSolid(p.pos); if (c) A.note(id, `pickup ${p.type} ${p.data || ''} buried at ${f1(p.pos)} in ${f1(c.min)} to ${f1(c.max)}${c.terrain ? ' (hill)' : ''}`); else A.pend.push({ k: `pickup ${p.type} ${p.data || ''} never within reach at ${f1(p.pos)}`, p: p.pos.clone(), id }); }
    if ((A.n = (A.n || 0) + 1) % 8 === 0) A.pend = A.pend.filter(q => q.id === id && !A.can(q.p, 2, 3)); // gates open as the mission goes on: only what is never reachable counts
    if (!A.hist.some(h => h.p.distanceTo(P.pos) < 8)) { A.hist.unshift({ p: P.pos.clone(), n: -1 }); if (A.hist.length > 6) A.hist.pop(); }
  };
  setInterval(() => { try { A.tick(); } catch (e) { A.note('audit', e.stack); } }, 60);
  let lt = performance.now(); const fr = () => { const n = performance.now(); A.fps.push(n - lt); lt = n; requestAnimationFrame(fr); }; fr();
}

app.whenReady().then(async () => {
  await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
  const w = new BrowserWindow({ x: 40 + (PORT % 10) * 60, y: 20, width: 1280, height: 720, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false } });
  w.showInactive(); w.webContents.setAudioMuted(true);
  const rep = {}; let cur = 'boot'; const log = (id, s) => { (rep[id] = rep[id] || []).push(s); fs.appendFileSync(path.join(OUT, `report_${MODE}_${PORT}.txt`), `[${id}] ${s}\n`); };
  const errs = {}; w.webContents.on('console-message', (e, lvl, msg, line, src) => { const L = typeof e.level === 'string' ? e.level : lvl, M = e.message || msg; if (L === 'error' || L === 3) { const k = cur + M.slice(0, 200); errs[k] = (errs[k] || 0) + 1; if (errs[k] === 1) log(cur, 'CONSOLE ' + M.slice(0, 700)); } });
  w.webContents.on('render-process-gone', (e, d) => log(cur, 'RENDERER GONE ' + d.reason));
  const js = c => w.webContents.executeJavaScript(c, true);
  const snap = async n => { try { const i = await w.webContents.capturePage(); fs.writeFileSync(path.join(OUT, n + '.jpg'), i.resize({ width: 960 }).toJPEG(80)); } catch (e) { log(cur, 'snap ' + e.message); } };
  const ready = async () => { await w.loadURL(`http://localhost:${PORT}/index.html?mute=1&touch=0`); for (let i = 0; i < 80 && !(await js('!!window.DBG && !!document.querySelector(".title")')); i++) await wait(250); };
  const play = async id => { await js(`DBG.start('${id}');0`); for (let i = 0; i < 200; i++) { const st = await js('DBG.G.state'); if (st === 'play' && (await js('!!DBG.G.missionCtx.laidOut&&DBG.G.world.terrainDone&&DBG.G.time-DBG.G.missionCtx.t0>1'))) { await wait(400); if ((await js('DBG.G.state')) === 'play') return; } if (st === 'cutscene') await js('DBG.skip();0'); await wait(150); } };
  // mode "probe": run a small script of your own, given by path instead of mission ids, with the same helpers
  if (MODE === 'probe') { cur = 'probe'; await ready(); try { await new (Object.getPrototypeOf(async function () {}).constructor)('js', 'play', 'wait', 'snap', 'log', 'w', fs.readFileSync(args[3], 'utf8'))(js, play, wait, snap, t => log('probe', typeof t === 'string' ? t : JSON.stringify(t)), w); } catch (e) { log('probe', 'FAILED ' + e.stack); } srv.close(); app.exit(0); return; }
  if (MODE === 'unit') { cur = 'unit'; const T = (n, v) => log('unit', (v === true ? 'PASS ' : 'FAIL ') + n + (v === true ? '' : ' -> ' + JSON.stringify(v))); await ready();
    for (const id of IDS) { await play(id); await wait(1500);
      T(id + ' ray grid equals full test', await js(`(()=>{const W=DBG.G.world,V=DBG.G.camera.position.constructor;let bad=0,a=0,b=0;const R=[];for(let i=0;i<4000;i++){R.push([new V((Math.random()-.5)*2*W.S,Math.random()*20+.2,(Math.random()-.5)*2*W.S),new V(Math.random()-.5,(Math.random()-.5)*.5,Math.random()-.5).normalize()]);}let t=performance.now();const L=R.map(r=>W.raycast(r[0],r[1],300,true));a=performance.now()-t;t=performance.now();const N=R.map(r=>W.raycast(r[0],r[1],300));b=performance.now()-t;L.forEach((l,i)=>{const n=N[i];if(!!l!==!!n||(l&&Math.abs(l.t-n.t)>1e-6))bad++;});window._ray=[a,b];return bad===0||bad})()`)); log('unit', 'rays ms full/grid ' + JSON.stringify(await js('window._ray'))); }
    for (let i = 0; i < 80 && !(await js("DBG.G.player.dead")); i++) { await js("if(DBG.G.state==='cutscene')DBG.skip();DBG.G.player.iframes=0;DBG.G.player.damage(99999,null,null,null);0"); await wait(150); } await wait(3000); await snap('unit_down'); const t1 = await js('DBG.G.time'); await wait(700); T('world waits while down', (await js('DBG.G.time')) === t1 || 'time moved');
    await js("document.querySelector('#b_up').click();0"); await wait(400); T('back up', await js("(()=>{const P=DBG.G.player;return DBG.G.state==='play'&&!P.dead&&P.hp===P.maxHp&&Number.isFinite(P.pos.y)||[DBG.G.state,P.dead,P.hp]})()")); await wait(600); await snap('unit_up');
    await js(`DBG.start('m2');0`); for (let i = 0; i < 100 && (await js('DBG.G.state')) !== 'cutscene'; i++) await wait(100); await wait(500);
    w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await wait(300); if (await js("DBG.G.state") !== 'paused') log('unit', 'pause key gave ' + await js('DBG.G.state'));
    await js("document.querySelector('#b_set').click();0"); await wait(150); await snap('unit_settings'); await js("document.querySelector('#b_back').click();0"); await wait(150); await js("document.querySelector('#b_res').click();0"); await wait(200); T('cutscene survives settings', await js("DBG.G.state==='cutscene'||DBG.G.state"));
    await play('m5'); T('empty magazine and reserve falls back to the gauntlet', await js("(async()=>{const P=DBG.G.player,I=DBG.Input;P.selectWeapon('rifle',true);P.mag.rifle=0;P.ammo.rifle=0;P.swapT=0;P.reloadT=0;I.mouse[0]=true;I.mousePressed[0]=true;await new Promise(r=>setTimeout(r,120));I.mouse[0]=false;return P.cur==='blaster'||P.cur})()"));
    T('no grain in the picture', await js("!('uGrain' in DBG.G.post.uniforms)"));
    const px = {}; for (const q of [0, 1, 2]) { px[q] = await js(`(()=>{DBG.applyQuality(${q});return [DBG.G.composer.renderTarget1.width,DBG.G.composer.renderTarget1.samples]})()`); await wait(600); } log('unit', 'quality target width/samples ' + JSON.stringify(px)); T('quality changes resolution', px[0][0] < px[1][0] || px);
    const mem = []; for (let k = 0; k < 6; k++) { await play(['m1', 'm3'][k % 2]); await wait(1200); mem.push(await js('[DBG.G.renderer.info.memory.geometries,DBG.G.renderer.info.memory.textures]')); } log('unit', 'geometries/textures over 6 loads ' + JSON.stringify(mem));
    srv.close(); app.exit(0); return; }
  for (const id of IDS) {
    cur = id; await w.loadURL(`http://localhost:${PORT}/index.html?mute=1&touch=0`); for (let i = 0; i < 80 && !(await js('!!window.DBG && !!document.querySelector(".title")')); i++) await wait(250);
    await js('window.addEventListener("error",e=>console.error("UNCAUGHT "+(e.error&&e.error.stack||e.message)));window.addEventListener("unhandledrejection",e=>console.error("REJECT "+(e.reason&&e.reason.stack||e.reason)));0');
    await js(`(${pageKit})();0`); const t0 = Date.now();
    if (MODE === 'bot') {
      await js(`DBG.auto(${JSON.stringify(id)}, {speed: 3});0`); let n = 0, last = '', lastT = Date.now(), shot = 0;
      while (true) {
        await wait(1000); const s = await js(`({done: DBG.H.done, last: DBG.H.last, sub: (document.querySelector('#objective .os')||{}).innerText||'', st: DBG.G.state})`);
        if (s.done) break; if (s.st === 'paused') await js(`(document.querySelector('#b_res')||{click(){}}).click();0`);
        if (s.last !== last) { last = s.last; lastT = Date.now(); shot = 0; }
        if (last && s.st === 'play' && !shot && Date.now() - lastT > 1500) { shot = 1; await snap(`${id}_${String(n++).padStart(2, '0')}`); log(id, `objective ${n - 1}: ${last} | ${s.sub}`); }
        if (Date.now() - lastT > 150000) { log(id, `STALL on "${last}" | ${s.sub} | state ${s.st} | ` + await js(`JSON.stringify({p:DBG.G.player&&DBG.G.player.pos, hostile:DBG.G.actors.filter(a=>!a.dead&&a.team!=='ally'&&a.team!=='civ').slice(0,4).map(a=>[a.type,a.pos]), bosses:DBG.G.bosses.map(b=>[b.def.id,b.dead,b.hp,!!b.invulnerable]), mk:DBG.UI.markerList.map(m=>[m.label,m.getPos()])})`)); await snap(id + '_stall'); break; }
        if (Date.now() - t0 > 900000 || ((id === 'endless') && Date.now() - t0 > 150000)) { log(id, 'time limit reached'); break; }
        if (n === 1 && shot === 1 && !rep[id + 'door']) { rep[id + 'door'] = 1; for (const d of await js('DBG.probeDoors()')) if (/LEAK/.test(d)) log(id, d); }
      }
    } else { // fuzz
      await js(`DBG.start(${JSON.stringify(id)});0`);
      const keys = ['W', 'W', 'W', 'A', 'S', 'D', 'Space', 'Shift', 'Q', 'F', 'G', 'R', 'X', 'V', 'Tab', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Control']; const wc = w.webContents; const down = new Set();
      while (Date.now() - t0 < 45000) {
        const st = await js('DBG.G.state'); if (st === 'cutscene') { await js('DBG.skip();0'); await wait(200); continue; } if (st === 'paused') await js(`(document.querySelector('#b_res')||{click(){}}).click();0`); if (st === 'dead' || st === 'debrief' || st === 'menu') { const b = await js(`(()=>{const b=(Math.random()<.6&&document.querySelector('#b_up'))||document.querySelector('#b_retry')||document.querySelector('#b_next');if(b){b.click();return 1}return 0})()`); await wait(400); continue; }
        const k = keys[Math.random() * keys.length | 0]; if (down.has(k)) { wc.sendInputEvent({ type: 'keyUp', keyCode: k }); down.delete(k); } else { wc.sendInputEvent({ type: 'keyDown', keyCode: k }); down.add(k); }
        await js(`(()=>{const I=DBG.Input;I.mdx+=(Math.random()-.5)*500;I.mdy+=(Math.random()-.5)*90;for(const b of [0,2]){const d=Math.random()<(b?0.15:0.6);if(d&&!I.mouse[b])I.mousePressed[b]=true;I.mouse[b]=d;}const P=DBG.G.player;if(P&&DBG.G.state==='play'&&!DBG.G.mission.player){const c=DBG.G.world.pointInSolid({x:P.pos.x,y:P.pos.y+0.7,z:P.pos.z});P._in=c&&!c.terrain?(P._in||0)+1:0;if(P._in===12)AUD.note('stuck','player inside a wall at '+[P.pos.x,P.pos.y,P.pos.z].map(v=>v.toFixed(1)));}if(P&&P.pos.y<-5)AUD.note(${JSON.stringify(id)}
,'fell out of the world '+P.pos.x.toFixed(0)+','+P.pos.z.toFixed(0));})();0`);
        await wait(70);
      }
      for (const k of down) wc.sendInputEvent({ type: 'keyUp', keyCode: k }); await snap('fuzz_' + id);
    }
    const r = await js(`({iss: AUD.issues.concat(AUD.pend.filter(p => p.id === '${id}').map(p => p.k)), log: DBG.H.log.filter(l=>/ERR|END/.test(l)), f: AUD.fps.sort((a,b)=>b-a), info: {geo: DBG.G.renderer.info.memory.geometries, tex: DBG.G.renderer.info.memory.textures, calls: DBG.G.renderer.info.render.calls}})`);
    r.iss.forEach(i => log(id, i)); r.log.forEach(i => log(id, i)); const f = r.f; log(id, `took ${Math.round((Date.now() - t0) / 1000)}s, median frame ${f[f.length >> 1].toFixed(1)}ms, 99% ${f[Math.floor(f.length / 100)].toFixed(0)}ms, worst ${f[0].toFixed(0)}ms, ${JSON.stringify(r.info)}`);
  }
  for (const k in errs) if (errs[k] > 1) log('total', `${errs[k]}x ${k.slice(0, 120)}`);
  srv.close(); app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
