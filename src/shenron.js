// The Dragon Balls on the main menu, and the summoning of the Eternal Dragon.
//  - trackerHTML(): a ring of the seven balls (grey until found) around the dragon's seal; with all seven the seal lights
//    up and can be pressed.
//  - summon(done): the sky goes dark, the balls flare, the dragon (the user's own drawing) rises out of
//    them in a storm of lightning, speaks, and grants one of three wishes.
import { G } from './core.js';
import { UI } from './ui.js';
import { SFX, Music, Audio } from './audio.js';
import { Progress, WISHES } from './progress.js';
import { ballURL } from './titlelogo.js';

const CSS = `
.mm { display:flex; gap:26px; align-items:center; } .mm > .col { flex:1; min-width:0; }
.dbt { flex:none; width:232px; text-align:center; }
.dbt h4 { margin:0 0 6px; font:15px var(--fh); letter-spacing:3px; color:var(--gold); }
.dbt .ring { position:relative; width:220px; height:220px; margin:0 auto; }
.dbt .ring img { position:absolute; width:48px; height:48px; margin:-24px 0 0 -24px; image-rendering:pixelated; }
.dbt .ring img.off { filter:grayscale(1) brightness(.42); opacity:.75; }
.dbt .ring img.on { filter:drop-shadow(0 0 7px rgba(255,160,30,.9)); }
.dbt.ready .ring img.on { animation:db-beat 1.1s ease-in-out infinite alternate; }
#menu button.seal { position:absolute; left:50%; top:50%; width:96px; height:96px; min-height:0; margin:-48px 0 0 -48px; padding:0; border-radius:50%; clip-path:none; background:radial-gradient(#141a16, #07090a); border:2px solid #2a3a30; box-shadow:none; }
#menu button.seal img { position:absolute; left:50%; top:50%; width:78px; height:78px; margin:0; transform:translate(-50%,-50%); object-fit:contain; image-rendering:pixelated; filter:grayscale(1) brightness(.5); pointer-events:none; }
#menu button.seal::before, #menu button.seal::after { display:none; }
.dbt.ready button.seal { cursor:pointer; background:radial-gradient(#1c5a2c, #06180c); border-color:#6aff8a; box-shadow:0 0 22px #2fdc6a, inset 0 0 16px rgba(80,255,140,.5); animation:db-seal 1.4s ease-in-out infinite alternate; }
#menu .dbt.ready button.seal img { filter:drop-shadow(0 0 5px #ffd860); }
.dbt .st { margin-top:8px; font:13px var(--fh); letter-spacing:2px; color:#9a9486; min-height:34px; line-height:1.3; } .dbt.ready .st { color:#8dffa6; text-shadow:0 0 10px #2f8; } .dbt .st b { color:var(--gold); }
@keyframes db-beat { to { filter:drop-shadow(0 0 14px #ffd040) brightness(1.25); } } @keyframes db-seal { to { box-shadow:0 0 40px #5aff8a, inset 0 0 22px rgba(120,255,160,.8); } }
body.touch .mm { gap:16px; } body.touch .dbt { zoom:.82; }
.shs { position:fixed; inset:0; overflow:hidden; background:radial-gradient(ellipse at 50% 110%, rgba(30,120,50,.55), rgba(2,10,6,.86) 60%, rgba(0,0,0,.94)); animation:sh-in 1.4s both; font-family:var(--fh); }
.shs::before { content:''; position:absolute; inset:-20%; background:radial-gradient(ellipse at 30% 30%, rgba(60,70,90,.5), transparent 45%), radial-gradient(ellipse at 70% 20%, rgba(40,60,60,.5), transparent 40%), radial-gradient(ellipse at 50% 60%, rgba(30,50,40,.45), transparent 50%); animation:sh-cloud 26s linear infinite alternate; }
.shs canvas.drg { position:absolute; inset:0; width:100%; height:100%; opacity:0; pointer-events:none; }
.shs canvas.drg.go { animation:sh-fade .55s ease-out; }
.shs .beam { position:absolute; left:30%; bottom:0; width:10vmin; height:100%; margin-left:-5vmin; background:linear-gradient(0deg, rgba(255,235,140,.95), rgba(140,255,160,.35) 55%, transparent); transform-origin:50% 100%; transform:scaleY(0); filter:blur(6px); }
.shs.rise .beam { animation:sh-beam 3.4s ease-out forwards; }
.shs .dw { position:absolute; left:30%; bottom:11vh; width:min(51vh, 36vw); aspect-ratio:2/3; transform:translateX(-50%); clip-path:inset(100% -20% -20% -20%); }
.shs.rise .dw { animation:sh-rise 3.2s cubic-bezier(.2,.7,.2,1) forwards; }
.shs .dw img { width:100%; height:100%; object-fit:contain; image-rendering:pixelated; filter:drop-shadow(0 0 22px rgba(255,205,80,.6)) drop-shadow(0 0 3px #fff3c0); animation:sh-float 5s ease-in-out infinite alternate; }
.shs.grant .dw img { animation:sh-float 5s ease-in-out infinite alternate, sh-glow .35s linear infinite alternate; }
.shs.gone .dw { transition:opacity 1.1s, transform 1.1s, filter 1.1s; opacity:0; filter:brightness(4) saturate(0); transform:translateX(-50%) scale(1.12); }
.shs .bolt { position:absolute; inset:0; background:#eaffea; opacity:0; pointer-events:none; }
.shs .bolt.go { animation:sh-bolt .9s ease-out; }
.shs .balls { position:absolute; left:30%; bottom:9vh; width:0; height:0; }
.shs .balls img { position:absolute; width:46px; height:46px; margin:-23px; image-rendering:pixelated; filter:drop-shadow(0 0 10px #ffb020); animation:db-beat .5s ease-in-out infinite alternate; will-change:transform; }
.shs.up .beam { opacity:0; transition:opacity .5s; }
.shs canvas.sky { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
.shs .balls img { z-index:3; }
.shs .say { position:absolute; left:50%; top:5%; transform:translateX(-50%); width:min(860px,92vw); text-align:center; font-size:22px; letter-spacing:3px; line-height:1.35; color:#c8ffd2; text-shadow:0 0 14px #2f8, 2px 2px 0 #021; min-height:2.7em; }
.shs .wishes { position:absolute; right:3%; top:50%; transform:translateY(-46%); width:min(400px,44vw); display:flex; flex-direction:column; gap:9px; opacity:0; pointer-events:none; transition:opacity .8s; }
.shs.ask .wishes { opacity:1; pointer-events:auto; }
.shs .wishes button { text-align:left; display:block; width:100%; }
.shs .wishes button b { display:block; font-size:19px; letter-spacing:2px; } .shs .wishes button i { display:block; font:11px var(--fh); letter-spacing:2px; color:#ffd24a; font-style:normal; margin:1px 0 3px; } .shs .wishes button span { display:block; font:12.5px var(--fb); letter-spacing:0; color:#d6d6d6; line-height:1.3; text-transform:none; }
.shs .wishes button.cur { box-shadow:inset 0 0 0 2px #6aff8a; } .shs .wishes .low { display:flex; gap:9px; } .shs .wishes .low button { text-align:center; }
@keyframes sh-in { from { opacity:0; } } @keyframes sh-fade { 0% { opacity:1; } 100% { opacity:0; } } @keyframes sh-cloud { to { transform:translate(6%, 3%) scale(1.12); } }
@keyframes sh-up { 0% { transform:scaleY(0) scaleX(1.6); opacity:1; } 30% { transform:scaleY(1) scaleX(1.6); opacity:1; } 75% { transform:scaleY(1) scaleX(1.2); opacity:1; } 100% { transform:scaleY(1) scaleX(.1); opacity:0; } }
@keyframes sh-beam { 0% { transform:scaleY(0); opacity:1; } 35% { transform:scaleY(1); opacity:1; } 100% { transform:scaleY(1) scaleX(.25); opacity:.35; } }
@keyframes sh-rise { 0% { clip-path:inset(100% -20% -20% -20%); transform:translateX(-50%) translateY(26vh) scale(.6) rotate(-10deg); filter:brightness(4) saturate(0); } 55% { filter:brightness(2.2) saturate(.4); } 80% { transform:translateX(-50%) translateY(-2vh) scale(1.05) rotate(2deg); } 100% { clip-path:inset(-20% -20% -20% -20%); transform:translateX(-50%) translateY(0) scale(1) rotate(0); filter:none; } }
@keyframes sh-float { from { transform:translateY(-1.2vh) rotate(-1.2deg); } to { transform:translateY(1.2vh) rotate(1.2deg); } }
@keyframes sh-glow { to { filter:drop-shadow(0 0 46px #fff7b0) drop-shadow(0 0 10px #fff) brightness(1.35); } } @keyframes sh-bolt { 0% { opacity:.95; } 12% { opacity:.15; } 20% { opacity:.8; } 100% { opacity:0; } }
@media (max-height:520px) { .shs .say { font-size:15px; top:3%; } .shs .wishes { gap:5px; width:46vw; } .shs .wishes button { padding:5px 12px; min-height:0 !important; } .shs .wishes button b { font-size:14px; } .shs .wishes button span { font-size:11px; } .shs .balls img { width:30px; height:30px; margin:-15px; } }
`;
let styled = false;
const style = () => { if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } };
const have = () => (G.save.dragonBalls || []).length;

const DRAGON = 'story/dragon.webp'; // the user's own golden dragon (assets/user_sheets/new/dragon_user.webp), cut out of its black background
// forked lightning on the scene's canvas
function bolt(c, W, H) {
  c.clearRect(0, 0, W, H); c.strokeStyle = '#e8ffe0'; c.shadowColor = '#7dff9a'; c.shadowBlur = 18; c.lineCap = 'round';
  const fork = (x, y, len, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(x, y); let n = 0;
    while (y < len && n++ < 60) { x += (Math.random() - 0.5) * W * 0.07; y += H * (0.03 + Math.random() * 0.05); c.lineTo(x, y); if (w > 1.5 && Math.random() < 0.18) { c.stroke(); fork(x, y, y + H * 0.25, w * 0.5); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); } }
    c.stroke(); };
  fork(W * (0.08 + Math.random() * 0.84), 0, H * (0.5 + Math.random() * 0.4), 3.5);
}

// ------------------------------------------------------------------ main menu tracker
export function trackerHTML() {
  style(); const n = have(), all = n >= 7, w = WISHES.find(x => x.id === G.save.wish);
  const balls = [1, 2, 3, 4, 5, 6, 7].map(i => { const a = -Math.PI / 2 + (i - 1) * Math.PI * 2 / 7; return `<img src="${ballURL(i)}" class="${G.save.dragonBalls.includes(i) ? 'on' : 'off'}" style="left:${(110 + Math.cos(a) * 84).toFixed(1)}px;top:${(110 + Math.sin(a) * 84).toFixed(1)}px" alt="${i}-star ball">`; }).join('');
  return `<div class="dbt${all ? ' ready' : ''}"><h4>DRAGON BALLS ${n} / 7</h4><div class="ring">${balls}<button class="seal" id="b_shen" ${all ? '' : 'disabled'} aria-label="Summon Shenron"></button></div>
    <div class="st">${all ? 'PRESS THE DRAGON TO SUMMON SHENRON' : 'Find all seven, hidden through the missions, to summon Shenron'}${w ? `<br>Wish in force: <b>${w.name}</b>` : ''}</div></div>`;
}
export function trackerBind(root) { const b = root.querySelector('#b_shen'); if (b) { const im = new Image(); im.src = DRAGON; im.alt = ''; b.append(im); } }

// ------------------------------------------------------------------ the summoning
export function summon(done) {
  if (have() < 7) return; style(); Audio.init();
  Music.play('final', 0.3); document.body.classList.add('shenron');
  const cur = G.save.wish;
  UI.openMenu(`<div class="shs"><div class="beam"></div><div class="dw"><img src="${DRAGON}" alt=""></div><canvas class="sky"></canvas><canvas class="drg" width="640" height="360"></canvas><div class="bolt"></div>
    <div class="balls">${[1, 2, 3, 4, 5, 6, 7].map(i => `<img src="${ballURL(i)}">`).join('')}</div>
    <div class="say"></div>
    <div class="wishes">${WISHES.map(w => `<button class="wish${cur === w.id ? ' cur' : ''}" data-id="${w.id}"><b>${w.name}</b><i>${w.tag}${cur === w.id ? ' · IN FORCE NOW' : ''}</i><span>${w.desc}</span></button>`).join('')}
      <div class="low">${cur ? '<button class="wish" data-id="">TAKE BACK MY WISH</button>' : ''}<button id="b_leave">NOT YET</button></div></div></div>`,
    el => {
      const root = el.querySelector('.shs'), cv = root.querySelector('canvas'), c = cv.getContext('2d'), say = root.querySelector('.say'), white = root.querySelector('.bolt');
      const ballEls = [...root.querySelectorAll('.balls img')]; let spin = 0, endT = 0, burst = false;
      let t0 = performance.now(), last = t0, phase = 0, riseT = 0, typed = '', target = '', tt = 0, closed = false;
      const speak = s => { target = s; typed = ''; tt = 0; };
      const flash = () => { white.classList.remove('go'); void white.offsetWidth; white.classList.add('go'); };
      const sky = root.querySelector('canvas.sky'), k2 = sky.getContext('2d');
      const strike = (loud) => { if (loud) SFX.play('thunder', null, loud); bolt(c, 640, 360); cv.classList.remove('go'); void cv.offsetWidth; cv.classList.add('go'); };
      const later2 = (ms, fn) => setTimeout(() => root.isConnected && fn(), ms);
      const leave = wished => { if (closed) return; closed = true; document.body.classList.remove('shenron'); done(wished); };
      SFX.play('ballsSwirl'); speak('The seven Dragon Balls answer one another…');
      const frame = now => {
        if (!root.isConnected) return; requestAnimationFrame(frame);
        const t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (phase === 0 && t > 2.2) { phase = 1; flash(); strike(1); SFX.play('dragonRise'); speak(''); root.classList.add('rise'); }
        if (phase === 1) { riseT += dt; if (Math.random() < dt * 1.6) strike(Math.random() < 0.4 ? 0.5 : 0); if (riseT >= 3.3) { phase = 2; flash(); strike(0.8); SFX.play('dragonVoice'); speak('I AM THE ETERNAL DRAGON. YOU HAVE GATHERED THE SEVEN DRAGON BALLS. SPEAK YOUR WISH — I SHALL GRANT ONE.'); setTimeout(() => root.isConnected && phase === 2 && root.classList.add('ask'), 2600); } }
        if (phase >= 2 && phase < 4 && Math.random() < dt * 0.35) strike(Math.random() < 0.5 ? 0.35 : 0);
        // the seven balls: they swirl faster and tighter until the dragon comes, circle slowly while it speaks, then
        // gather, climb the sky in a beam of light and burst apart in seven directions at once
        const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), H = innerHeight;
        let rx = 96, ry = 24, cy = 0, out = 0;
        if (phase === 0) { const k = sm(t / 2.2); spin += dt * (1.5 + k * 13); rx = 150 - 110 * k; ry = 46 - 34 * k; }
        else if (phase < 4) { const k = sm(riseT / 1.2); spin += dt * (14.5 - 13.7 * k); rx = 40 + 56 * k; ry = 12 + 12 * k; }
        // the ending, seen from the ground: the balls gather, then climb far into the sky inside a beam of light, shrinking
        // with distance (the beam narrows to a point with them), and from that height burst apart in seven directions
        let scale = 1, cx = 0;
        const W = innerWidth, bx = W * 0.30, by = H * 0.91, vy = H * 0.07;   // where the balls rest, and the point far above
        if (phase === 4) { endT += dt; const g = sm(endT / 0.7), k = Math.min(1, Math.max(0, (endT - 0.7) / 2.4)), dist = k * k * (3 - 2 * k) * 13; // distance flown
          scale = 1 / (1 + dist); cy = (vy - by) * (1 - scale) / (1 - 1 / 14); spin += dt * (0.8 + g * 12); rx = (96 - 70 * g) * scale; ry = (24 - 12 * g) * scale;
          if (endT > 0.6 && !root.classList.contains('up')) { root.classList.add('up'); SFX.play('ballsRise'); }
          if (endT > 3.3) { if (!burst) { burst = true; flash(); strike(0.6); SFX.play('ballsScatter'); } out = (endT - 3.3) * Math.max(W, H) * 1.25; } }
        // the sky canvas: the beam (behind the balls, never brighter than they are) and the streaks of the scattering balls
        if (sky.width !== W || sky.height !== H) { sky.width = W; sky.height = H; }
        k2.clearRect(0, 0, W, H);
        if (phase === 4 && endT > 0.6) {
          const topY = by + cy, grow = sm((endT - 0.6) / 0.5), fade = 1 - sm((endT - 3.3) / 0.7), w0 = Math.min(W, H) * 0.075 * grow * (0.6 + 0.4 * fade), w1 = Math.max(1, w0 * scale);
          if (fade > 0) { const gr = k2.createLinearGradient(0, H, 0, topY); gr.addColorStop(0, `rgba(255,236,150,${0.42 * fade})`); gr.addColorStop(0.6, `rgba(170,255,180,${0.3 * fade})`); gr.addColorStop(1, `rgba(235,255,235,${0.55 * fade})`);
            k2.fillStyle = gr; k2.beginPath(); k2.moveTo(bx - w0, H); k2.lineTo(bx + w0, H); k2.lineTo(bx + w1, topY); k2.lineTo(bx - w1, topY); k2.fill();
            k2.fillStyle = `rgba(255,255,255,${0.35 * fade})`; k2.beginPath(); k2.moveTo(bx - w0 * 0.25, H); k2.lineTo(bx + w0 * 0.25, H); k2.lineTo(bx + w1 * 0.25, topY); k2.lineTo(bx - w1 * 0.25, topY); k2.fill(); }
          if (out) { const al = Math.max(0, 1 - (endT - 3.3) / 0.9); k2.lineCap = 'round'; k2.lineWidth = 2.5; k2.shadowColor = '#ffc040'; k2.shadowBlur = 10;
            for (let i = 0; i < 7; i++) { const d = -Math.PI / 2 + i * Math.PI * 2 / 7; const gs = k2.createLinearGradient(bx + Math.cos(d) * out * 0.45, topY + Math.sin(d) * out * 0.45, bx + Math.cos(d) * out, topY + Math.sin(d) * out); gs.addColorStop(0, 'rgba(255,200,80,0)'); gs.addColorStop(1, `rgba(255,225,130,${al})`);
              k2.strokeStyle = gs; k2.beginPath(); k2.moveTo(bx + Math.cos(d) * out * 0.45, topY + Math.sin(d) * out * 0.45); k2.lineTo(bx + Math.cos(d) * out, topY + Math.sin(d) * out); k2.stroke(); }
            k2.shadowBlur = 0; scale = Math.min(0.3, scale + (endT - 3.3) * 0.25); }
        }
        ballEls.forEach((im, i) => { const a = spin + i * Math.PI * 2 / 7, d = -Math.PI / 2 + i * Math.PI * 2 / 7;
          const x = out ? Math.cos(d) * out : Math.cos(a) * rx, y = cy + (out ? Math.sin(d) * out : Math.sin(a) * ry);
          im.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`; im.style.zIndex = Math.sin(a) > 0 ? 4 : 3; });
        if (typed.length < target.length) { tt += dt; while (tt > 0.028 && typed.length < target.length) { tt -= 0.028; typed += target[typed.length]; } say.textContent = typed; } else if (say.textContent !== target) say.textContent = target;
      };
      requestAnimationFrame(frame);
      const grant = id => {
        if (phase !== 2) return; phase = 3; root.classList.remove('ask'); root.classList.add('grant'); flash(); strike(0.7); SFX.play('wishGranted'); later2(700, () => SFX.play('dragonVoice'));
        const w = WISHES.find(x => x.id === id); Progress.makeWish(id);
        speak(w ? `${w.name}. IT IS DONE. YOUR WISH HAS BEEN GRANTED. FAREWELL.` : 'THEN IT IS UNDONE. FAREWELL.');
        setTimeout(() => { phase = 4; root.classList.add('gone'); speak(''); }, 3000); // the dragon fades, then the balls leave
        setTimeout(() => leave(w || null), 7400);
      };
      el.querySelectorAll('.wish').forEach(b => b.onclick = () => grant(b.dataset.id));
      el.querySelector('#b_leave').onclick = () => leave(undefined);
    });
}
