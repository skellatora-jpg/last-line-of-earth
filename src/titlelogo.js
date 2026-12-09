// The animated title: the letters of DRAGON BALL slam in one after another over a turning sunburst and keep a travelling
// shine; a three-star ball rests in front of the foot of the title, and a one-star ball rolls in from the edge of the
// screen, knocks into it and sends it rolling a little way. The balls are drawn here in the game's chunky pixel style
// (the star face is its own layer, so it really turns as the ball rolls).
const PX = 32, SIZE = 80; // drawn at 32 px, shown at 64

function ballLayers(stars) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = PX; return c; };
  const body = mk(), face = mk(), b = body.getContext('2d'), f = face.getContext('2d'), R = PX / 2 - 1.5, C = PX / 2;
  const img = b.createImageData(PX, PX);
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const dx = x + 0.5 - C, dy = y + 0.5 - C, r = Math.hypot(dx, dy); let c = null;
    if (r <= R) { const t = (dx * -0.6 + dy * -0.7) / R; c = t > 0.5 ? [255, 206, 70] : t > -0.1 ? [255, 152, 28] : t > -0.55 ? [228, 100, 12] : [172, 62, 6]; }
    else if (r <= R + 1.3) c = [42, 14, 0];
    if (c) { const i = (y * PX + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
  }
  b.putImageData(img, 0, 0);
  b.fillStyle = '#fff3c0'; b.fillRect(9, 7, 4, 1); b.fillRect(7, 9, 1, 4); b.fillRect(8, 8, 2, 2); // glint (stays put while the ball turns)
  const star = (cx, cy, r) => { f.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; f.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } f.closePath(); f.fillStyle = '#c8201a'; f.fill(); };
  const sr = stars > 5 ? 2.9 : stars > 3 ? 3.5 : 4.2;
  if (stars === 1) star(C, C + 0.5, 6.2);
  else if (stars === 7) { star(C, C + 0.5, sr); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; star(C + Math.cos(a) * 7, C + 0.5 + Math.sin(a) * 7, sr); } }
  else for (let i = 0; i < stars; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / stars; star(C + Math.cos(a) * (stars > 3 ? 6.6 : 5.6), C + 0.5 + Math.sin(a) * (stars > 3 ? 6.6 : 5.6), sr); }
  return [body, face];
}

// one flat picture of an n-star ball (menus, the dragon ball tracker)
const urls = {};
export function ballURL(n) {
  if (!urls[n]) { const [body, face] = ballLayers(n); body.getContext('2d').drawImage(face, 0, 0); urls[n] = body.toDataURL(); }
  return urls[n];
}

const CSS = `
.tl { position:relative; text-align:center; min-height:210px; --ball:${SIZE}px; }
.tl-rays { position:absolute; left:50%; top:46%; width:150vmin; height:150vmin; margin:-75vmin 0 0 -75vmin; pointer-events:none; opacity:0; animation:tl-fade 1.6s .2s forwards, tl-spin 90s linear infinite;
  background:repeating-conic-gradient(from 0deg, rgba(255,150,30,.20) 0 6deg, transparent 6deg 15deg); -webkit-mask-image:radial-gradient(closest-side, #000 8%, transparent 62%); mask-image:radial-gradient(closest-side, #000 8%, transparent 62%); }
.tl-glow { position:absolute; left:50%; top:42%; width:760px; max-width:96vw; height:210px; transform:translate(-50%,-50%); pointer-events:none; background:radial-gradient(closest-side, rgba(255,120,20,.55), rgba(255,60,10,.18) 55%, transparent); animation:tl-pulse 2.6s ease-in-out infinite alternate; }
.tl-word { position:relative; display:inline-block; white-space:nowrap; filter:drop-shadow(5px 6px 0 #5a1000) drop-shadow(0 0 26px rgba(255,140,20,.65)); }
.tl-word.hit { animation:tl-shake .32s linear; }
.tl-l { display:inline-block; font:104px var(--fh); letter-spacing:6px; color:var(--gold); -webkit-text-stroke:2px #7a2400;
  background:linear-gradient(112deg, transparent 42%, rgba(255,255,255,.95) 50%, transparent 58%) 160% 0 / 320% 100% no-repeat, linear-gradient(#fffbd0, #ffd24a 42%, #ff7a12 78%, #d84a00);
  -webkit-background-clip:text; background-clip:text; -webkit-text-fill-color:transparent;
  opacity:0; animation:tl-drop .5s cubic-bezier(.2,1.5,.4,1) forwards, tl-shine 4.5s linear infinite; }
.tl-l.sp { width:.32em; }
.tl-sub { position:relative; display:inline-flex; align-items:center; gap:18px; margin-top:56px; font:40px var(--fh); letter-spacing:12px; color:#fff; text-shadow:3px 3px 0 #b01010, 0 0 20px rgba(255,60,30,.7); opacity:0; animation:tl-sub .7s .95s cubic-bezier(.2,.9,.3,1) forwards; }
.tl-sub::before, .tl-sub::after { content:''; width:70px; height:4px; background:linear-gradient(90deg, transparent, #ffc83a); box-shadow:0 0 10px #ff7a1a; } .tl-sub::after { transform:scaleX(-1); }
.tl-balls { position:absolute; left:0; right:0; bottom:-50px; height:var(--ball); pointer-events:none; }
.tl-ball { position:absolute; left:58%; top:0; width:var(--ball); height:var(--ball); filter:drop-shadow(0 0 12px rgba(255,150,20,.75)); }
.tl-ball canvas { position:absolute; inset:0; width:100%; height:100%; image-rendering:pixelated; }
.tl-ball::after { content:''; position:absolute; left:8%; right:8%; bottom:-7px; height:9px; border-radius:50%; background:rgba(0,0,0,.5); filter:blur(3px); z-index:-1; }
.tl-b3 { animation:tl-nudge .9s cubic-bezier(.1,.7,.3,1) var(--hit) forwards; } .tl-b3 .face { animation:tl-nudge-r .9s cubic-bezier(.1,.7,.3,1) var(--hit) forwards; }
.tl-b1 { margin-left:calc(2px - var(--ball)); transform:translateX(calc(-1 * var(--d))); animation:tl-roll var(--rollT) cubic-bezier(.25,.6,.5,1) var(--roll0) forwards, tl-recoil .6s ease-out var(--hit) forwards; }
.tl-b1 .face { transform:rotate(calc(-1 * var(--r))); animation:tl-roll-r var(--rollT) cubic-bezier(.25,.6,.5,1) var(--roll0) forwards, tl-recoil-r .6s ease-out var(--hit) forwards; }
.tl-spark { position:absolute; left:58%; top:50%; width:90px; height:90px; margin:-45px 0 0 -45px; opacity:0; transform:scale(.2); animation:tl-spark .4s ease-out var(--hit) forwards;
  background:radial-gradient(closest-side, #fff, #ffe070 30%, transparent 62%), repeating-conic-gradient(#fff3a0 0 8deg, transparent 8deg 30deg); -webkit-mask-image:radial-gradient(closest-side, #000 55%, transparent); mask-image:radial-gradient(closest-side, #000 55%, transparent); }
@keyframes tl-fade { to { opacity:1; } } @keyframes tl-spin { to { transform:rotate(360deg); } } @keyframes tl-pulse { from { opacity:.55; } to { opacity:1; } }
@keyframes tl-drop { from { opacity:0; transform:translateY(-70%) scale(1.9); } 60% { opacity:1; } to { opacity:1; transform:none; } }
@keyframes tl-shine { 0%, 55% { background-position:160% 0, 0 0; } 100% { background-position:-60% 0, 0 0; } }
@keyframes tl-sub { from { opacity:0; letter-spacing:40px; } to { opacity:1; letter-spacing:12px; } }
@keyframes tl-roll { to { transform:translateX(0); } } @keyframes tl-roll-r { to { transform:rotate(0deg); } }
@keyframes tl-recoil { 0% { transform:translateX(0); } 45% { transform:translateX(-14px); } 100% { transform:translateX(-9px); } } @keyframes tl-recoil-r { 0% { transform:rotate(0deg); } 45% { transform:rotate(-25deg); } 100% { transform:rotate(-16deg); } }
@keyframes tl-nudge { to { transform:translateX(70px); } } @keyframes tl-nudge-r { to { transform:rotate(100deg); } }
@keyframes tl-spark { 0% { opacity:1; transform:scale(.2) rotate(0deg); } 100% { opacity:0; transform:scale(1.5) rotate(40deg); } }
@keyframes tl-shake { 0%, 100% { transform:none; } 25% { transform:translate(5px, 1px); } 50% { transform:translate(-3px, -1px); } 75% { transform:translate(2px, 0); } }
@media (max-width:820px), (max-height:520px) { .tl { zoom:.6; } .title .press { margin-top:12px; font-size:18px; } .title .fanfic { font-size:10px; line-height:1.3; padding:4px 10px; bottom:5px; } }
@media (max-width:520px) { .tl { zoom:.4; } }
`;
let styled = false;

export function titleLogoHTML() { return '<div class="tl"></div>'; }
function inner() {
  const word = [...'DRAGON BALL'].map((ch, i) => ch === ' ' ? '<span class="tl-l sp"></span>' : `<span class="tl-l" style="animation-delay:${(0.1 + i * 0.06).toFixed(2)}s, ${(1.6 + i * 0.07).toFixed(2)}s">${ch}</span>`).join('');
  return `<div class="tl-rays"></div><div class="tl-glow"></div>
    <div class="tl-word">${word}<div class="tl-balls"><div class="tl-ball tl-b3"></div><div class="tl-ball tl-b1"></div><div class="tl-spark"></div></div></div>
    <br><div class="tl-sub">LAST LINE OF EARTH</div>`;
}
// call once the markup above is in the page
export function startTitleLogo(root) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const tl = root.querySelector('.tl'); if (!tl) return;
  // wait for the loading screen to clear, so the entrance is actually seen
  const ld = document.getElementById('loading'); if (ld && getComputedStyle(ld).display !== 'none') { setTimeout(() => tl.isConnected && startTitleLogo(root), 100); return; }
  tl.innerHTML = inner();
  for (const [sel, n] of [['.tl-b3', 3], ['.tl-b1', 1]]) { const [body, face] = ballLayers(n); face.className = 'face'; tl.querySelector(sel).append(body, face); }
  // the one-star ball starts off the left edge of the screen; it turns exactly as far as it travels
  const zoom = parseFloat(getComputedStyle(tl).zoom) || 1, d = Math.round(innerWidth * 0.75 / zoom), roll0 = 1.1, rollT = 2.3;
  tl.style.setProperty('--d', d + 'px'); tl.style.setProperty('--r', Math.round(d / (Math.PI * SIZE) * 360) + 'deg');
  tl.style.setProperty('--roll0', roll0 + 's'); tl.style.setProperty('--rollT', rollT + 's'); tl.style.setProperty('--hit', (roll0 + rollT - 0.03).toFixed(2) + 's');
  setTimeout(() => { const w = tl.querySelector('.tl-word'); if (w && w.isConnected) w.classList.add('hit'); }, (roll0 + rollT) * 1000);
}
