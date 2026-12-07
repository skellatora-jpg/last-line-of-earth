// Generates the HUD skin: pixel icons as SVG data URIs + CSS, injected into index.html between markers.
const fs = require('fs');
const PAL = { k: '#0b0a12', w: '#ffffff', r: '#e8322a', R: '#8a1410', p: '#ff8a7a', b: '#4ab0ff', B: '#1a5ab0', c: '#bfeaff',
  y: '#ffe060', o: '#ff9a1a', O: '#c8500a', g: '#5ae07a', G: '#1a8040', s: '#c9ccd6', S: '#6a6e80', d: '#ffc83a', D: '#9a5a08' };
const ICONS = {
  hp: ['............', '.kkk....kkk.', 'kprrk..krrrk', 'kpwrrkkrrrRk', 'krwrrrrrrrRk', 'krrrrrrrrrRk', '.krrrrrrrRk.', '..krrrrrRk..', '...krrrRk...', '....krRk....', '.....kk.....', '............'],
  sh: ['............', '.kkkkkkkkkk.', '.kcbbbbbbBk.', '.kcbbwwbbBk.', '.kcbwbbwbBk.', '.kcbbbbbbBk.', '.kcbbbbbbBk.', '..kbbbbbBk..', '..kcbbbbBk..', '...kbbbBk...', '....kBBk....', '.....kk.....'],
  ki: ['.....kk.....', '....kyok....', '....kyook...', '...kyyook.k.', '.k.kywyookok', 'kokkywwyoook', 'kookywwyyook', 'koyywwwwyook', 'koyywwwwyoOk', '.kooywwyoOk.', '..kkoooOkk..', '....kkkk....'],
  fuel: ['....kkkk....', '...kscsSk...', '...kscsSk...', '..kkscsSkk..', '.krkscsSkrk.', '.kRkscsSkRk.', '.kkkssSSkkk.', '...kkkkkk...', '....kook....', '...kyyook...', '....kyok....', '.....kk.....'],
  ammo: ['............', '.kk..kk..kk.', 'kddkkddkkddk', 'kdDkkdDkkdDk', 'kdDkkdDkkdDk', 'kkkkkkkkkkkk', 'ksSkksSkksSk', 'ksSkksSkksSk', 'ksSkksSkksSk', 'ksSkksSkksSk', 'kkkkkkkkkkkk', '............'],
  star: ['....kkkk....', '..kkooookk..', '.koyyooooOk.', '.kyyorrooOk.', 'koyorrrroOOk', 'kooorrrroOOk', 'koooorrooOOk', 'kooooooooOOk', '.koooooOOOk.', '.kOooOOOOOk.', '..kkOOOOkk..', '....kkkk....'],
  lock: ['............', '....kkkk....', '...kssssk...', '..ksk..ksk..', '..ksk..ksk..', '.kkkkkkkkkk.', '.kddddddddk.', '.kdddkkdddk.', '.kdddkkdDDk.', '.kdDDDDDDDk.', '.kkkkkkkkkk.', '............'],
  obj: ['.....kk.....', '....kdDk....', '...kdyDDk...', '..kdyddDDk..', '.kdyddddDDk.', 'kdyddkkddDDk', 'kdDddkkddDDk', '.kDDddddDDk.', '..kDDddDDk..', '...kDDDDk...', '....kDDk....', '.....kk.....'],
};
function svg(rows) {
  let r = ''; rows.forEach((row, y) => { let x = 0; while (x < row.length) { const c = row[x]; let n = 1; while (row[x + n] === c) n++; if (c !== '.') r += `<rect x='${x}' y='${y}' width='${n}' height='1' fill='${PAL[c]}'/>`; x += n; } });
  return `url("data:image/svg+xml,` + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' shape-rendering='crispEdges'>${r}</svg>`) + `")`;
}
let vars = ':root {' + Object.entries(ICONS).map(([k, v]) => `--ic-${k}:${svg(v)};`).join('') + '}';
const css = fs.readFileSync(__dirname + '/ui_skin.css', 'utf8');
let html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const block = `/*SKIN*/\n${vars}\n${css}\n/*ENDSKIN*/`;
html = html.includes('/*SKIN*/') ? html.replace(/\/\*SKIN\*\/[\s\S]*\/\*ENDSKIN\*\//, () => block) : html.replace('</style>', () => block + '\n</style>');
fs.writeFileSync(__dirname + '/../index.html', html); console.log('skin injected', block.length);
