import { getAtlas, LOOKS, portrait, CAST } from '../src/sprites.js';
document.body.style.background = '#556';
for (const t of Object.keys(LOOKS)) { const a = getAtlas(t, 0); a.canvas.style.width = (a.canvas.width/2)+'px'; a.canvas.style.imageRendering='pixelated'; document.body.appendChild(a.canvas); document.body.appendChild(document.createElement('br')); }
for (const id of Object.keys(CAST)) { const u = portrait(id); if (u) { const i = new Image(); i.src = u; document.body.appendChild(i); } }
