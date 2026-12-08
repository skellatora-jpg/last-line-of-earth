# Game atlases from the second batch of hand-supplied sheets (8 columns, 5-6 rows, one character per
# sheet or per 3-row block). Run tools/sprites/cutout.py first: it turns assets/user_sheets/new/*.png
# into transparent assets/user_sheets/<name>.png. Output goes to assets/sprites_user like import_user.
#
# Every frame is addressed as (sheet row, column, mirror). Atlas rows face screen-right:
# 0 front, 1 front-3/4, 2 side, 3 back-3/4, 4 back (see import_user.py for the frame columns).
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from slice_sheets import slice_sheet
import import_user as iu

SHEETS = os.path.join(iu.ROOT, 'assets', 'user_sheets')
OUT = iu.OUT
HUMAN = iu.HUMAN

def F(r, c, m=False): return ('F', r, c, m)

def rr_block(base):
    """Red Ribbon soldier/officer block: base = first sheet row (views), +1 walk, +2 actions."""
    V, W, A = base, base + 1, base + 2
    return dict(
        view={0: F(V, 0), 1: F(V, 7), 2: F(V, 6), 3: F(V, 3, True), 4: F(V, 4)},
        walk={0: [F(V, 0), F(W, 1), F(V, 0), F(W, 1, True)],
              1: [F(V, 7), F(W, 7), F(V, 7), F(W, 5)],
              2: [F(W, 6), F(V, 6), F(W, 6), F(V, 6)],
              3: [F(V, 3, True), F(W, 3, True), F(V, 3, True), F(W, 3, True)],
              4: [F(W, 2), F(W, 4), F(W, 2), F(W, 4)]},
        idle=('v',), aim=('a', A, 1), fire=('a', A, 2), pain=('A', A, 4),
        death=[('A', A, 4), ('A', A, 5), ('A', A, 5), ('A', A, 6), ('A', A, 7), ('A', A, 7)],
        leap=('v',), kiThrow=('a', A, 3), charge=('a', A, 0), beam=('a', A, 2), powerUp=('a', A, 3), hover=('v',))

SAIYAN = dict(
    view={0: F(0, 0), 1: F(0, 7), 2: F(0, 6), 3: F(0, 5), 4: F(0, 4)},
    walk={0: [F(1, 0), F(1, 1), F(1, 2), F(1, 1)],
          1: [F(0, 7), F(1, 3), F(0, 7), F(1, 3)],
          2: [F(1, 4), F(0, 6), F(1, 5), F(0, 6)],
          3: [F(0, 5)] * 4,
          4: [F(1, 6), F(0, 4), F(1, 7), F(0, 4)]},
    idle=('v',), aim=('a', 2, 0), fire=('a', 2, 3), pain=('A', 3, 1),
    death=[('A', 4, 1), ('A', 4, 2), ('A', 4, 3), ('A', 4, 5), ('A', 4, 6), ('A', 4, 7)],
    leap=('a', 3, 6), kiThrow=('a', 2, 3), charge=('a', 2, 1), beam=('a', 2, 2), powerUp=('a', 2, 0), hover=('v',))

BC = {0: 0, 1: 7, 2: 6, 3: 5, 4: 4}  # brute: column of each atlas row's view (all drawn facing right)
BRUTE = dict(
    view={r: F(0, c) for r, c in BC.items()},
    walk={r: [F(1, c), F(0, c), F(2, c), F(0, c)] for r, c in BC.items()},
    idle=('v',), aim=('v',), fire=('P', 3), pain=('P', 4),
    death=[('A', 5, 1), ('A', 5, 2), ('A', 5, 3), ('A', 5, 5), ('A', 5, 6), ('A', 5, 7)],
    leap=('v',), kiThrow=('P', 3), charge=('P', 3), beam=('P', 3), powerUp=('v',), hover=('v',))

SAIBAMAN = dict(
    view={0: F(0, 0), 1: F(0, 7), 2: F(0, 6), 3: F(0, 5), 4: F(0, 4)},
    walk={0: [F(0, 0), F(1, 0), F(0, 0), F(1, 0, True)],
          1: [F(0, 7), F(1, 6), F(0, 7), F(1, 7)],
          2: [F(1, 5), F(0, 6), F(1, 3, True), F(0, 6)],
          3: [F(0, 5)] * 4,
          4: [F(0, 4), F(1, 4), F(0, 4), F(1, 4, True)]},
    idle=('v',), aim=('a', 2, 0), fire=('a', 2, 3), pain=('A', 4, 1),
    # killed saibamen go up like their self-destruct: glow, blast, debris, scorch
    death=[('A', 4, 2), ('A', 5, 1), ('A', 5, 3), ('A', 5, 4), ('A', 5, 5), ('A', 5, 6)],
    leap=('a', 2, 2), kiThrow=('a', 3, 3), charge=('a', 3, 1), beam=('a', 3, 3), powerUp=('A', 5, 1), hover=('v',))

# Resistance sheets (one fighter each, 8x5): views, walk pairs per view, attacks, hits, death run
RES = dict(
    view={0: F(0, 0), 1: F(0, 7), 2: F(0, 6), 3: F(0, 5), 4: F(0, 4)},
    walk={0: [F(1, 0), F(0, 0), F(1, 1), F(0, 0)],
          1: [F(1, 2), F(0, 7), F(1, 3), F(0, 7)],
          2: [F(1, 4), F(0, 6), F(1, 5), F(0, 6)],
          3: [F(0, 5)] * 4,
          4: [F(1, 6), F(0, 4), F(1, 7), F(0, 4)]},
    idle=('v',), aim=('a', 2, 0), fire=('a', 2, 2), pain=('A', 3, 1),
    death=[('A', 4, 1), ('A', 4, 2), ('A', 4, 3), ('A', 4, 4), ('A', 4, 5), ('A', 4, 7)],
    leap=('v',), kiThrow=('a', 2, 5), charge=('a', 2, 0), beam=('a', 2, 3), powerUp=('a', 2, 7), hover=('v',))

# Galactic Patrol sheet: two officers, 3 rows each (views, one walk frame per view, gun / hit / fall)
def gp_block(b):
    V, W, A = b, b + 1, b + 2
    return dict(
        view={0: F(V, 0), 1: F(V, 7), 2: F(V, 6), 3: F(V, 5), 4: F(V, 4)},
        walk={0: [F(W, 0), F(V, 0), F(W, 0, True), F(V, 0)],
              1: [F(W, 7), F(V, 7), F(W, 1, True), F(V, 7)],
              2: [F(W, 6), F(V, 6), F(W, 2, True), F(V, 6)],
              3: [F(W, 5), F(V, 5), F(W, 3, True), F(V, 5)],
              4: [F(W, 4), F(V, 4), F(W, 4, True), F(V, 4)]},
        idle=('v',), aim=('a', A, 0), fire=('a', A, 1), pain=('A', A, 4),
        death=[('A', A, 4), ('A', A, 5), ('A', A, 5), ('A', A, 6), ('A', A, 7), ('A', A, 7)],
        leap=('v',), kiThrow=('a', A, 2), charge=('a', A, 0), beam=('a', A, 1), powerUp=('a', A, 3), hover=('v',))

# Inspector Quarro (8x5): views, walk pairs, blaster run, hits, long fall
QUARRO = dict(RES, aim=('a', 2, 0), fire=('a', 2, 3), pain=('A', 3, 1),
              death=[('A', 4, 1), ('A', 4, 2), ('A', 4, 3), ('A', 4, 4), ('A', 4, 5), ('A', 4, 7)],
              kiThrow=('a', 2, 2), charge=('a', 2, 1), beam=('a', 2, 3), powerUp=('a', 2, 7))

# Great Ape (8x9, every row drawn in all 8 views): idle, two strides, ground stomp, roar, mouth charge,
# mouth beam, hurt, then a front-view collapse. Beam frames keep the ape's size and clip the beam at the cell.
OZ = BRUTE['view']
OOZARU = dict(
    view={r: F(0, c) for r, c in BC.items()},
    walk={r: [F(1, c), F(0, c), F(2, c), F(0, c)] for r, c in BC.items()},
    idle=('v',), aim=('P', 5), fire=('P', 6), pain=('P', 7),
    death=[('A', 8, 1), ('A', 8, 2), ('A', 8, 3), ('A', 8, 4), ('A', 8, 5), ('A', 8, 7)],
    leap=('P', 3), kiThrow=('P', 3), charge=('P', 5), beam=('P', 6), powerUp=('P', 4), hover=('v',),
    clip={'fire', 'beam'})

# Red Ribbon attack helicopter (8x4): still rotor, blurred rotor, rocket/gun salvo, crash and burn.
# Walking alternates the two rotor rows so the blades spin.
HELI = dict(
    view={r: F(0, c) for r, c in BC.items()},
    walk={r: [F(1, c), F(0, c), F(1, c), F(0, c)] for r, c in BC.items()},
    idle=('P', 1), aim=('P', 1), fire=('P', 2), pain=('P', 0),
    death=[('A', 3, 0), ('A', 3, 1), ('A', 3, 3), ('A', 3, 4), ('A', 3, 5), ('A', 3, 6)],
    leap=('v',), kiThrow=('P', 2), charge=('P', 1), beam=('P', 2), powerUp=('P', 1), hover=('P', 1))

# key: (sheet, rows, recipe, height)
CHARS = {
    'rrTrooper':   ('rr2', 6, rr_block(0), HUMAN),
    'rrTrooper_2': ('rr2', 6, rr_block(3), HUMAN * 1.02),
    'ffSoldier_8': ('ff_saiyan', 5, SAIYAN, HUMAN * 1.0),
    'ffHeavy_4':   ('ff_brute', 6, BRUTE, HUMAN * 1.0),
    'saibaman':    ('saibaman', 6, SAIBAMAN, HUMAN * 0.98),
    'resistance':   ('res_rifle', 5, RES, HUMAN),
    'resistance_2': ('res_hood', 5, RES, HUMAN),
    'resistance_3': ('res_officer', 5, RES, HUMAN * 1.02),
    'resistance_4': ('res_bazooka', 5, RES, HUMAN),
    'gpOfficer':    ('gp_patrol', 6, gp_block(0), HUMAN),
    'gpOfficer_2':  ('gp_patrol', 6, gp_block(3), HUMAN * 0.97),
    'quarro':       ('gp_quarro', 5, QUARRO, HUMAN * 1.03),
    'oozaru':       ('oozaru', 9, OOZARU, 0),
    'rrHeli':       ('rr_heli', 4, HELI, 0),
}

def despeck(im):
    """Drop loose dark smudges left from the painted backdrop (small, dark, colourless blobs);
    muzzle flashes, ki and hit puffs are bright or coloured and stay."""
    from scipy import ndimage
    a = np.asarray(im).copy(); al = a[..., 3] > 100
    lab, n = ndimage.label(al, np.ones((3, 3)))
    if n < 2: return im
    sizes = ndimage.sum(al, lab, range(1, n + 1)); big = sizes.max()
    rgb = a[..., :3].astype(int); lum = rgb.mean(-1); chroma = rgb.max(-1) - rgb.min(-1)
    for i in range(1, n + 1):
        m = lab == i
        if sizes[i - 1] < big * 0.15 and lum[m].mean() < 75 and chroma[m].mean() < 28: a[m, 3] = 0
    return Image.fromarray(a)

_cache = {}
def cells(name, rows):
    if name not in _cache:
        C = slice_sheet(os.path.join(SHEETS, name + '.png'), 8, rows)
        for row in C:
            for f in row:
                if f: f['img'] = despeck(f['img'])
        _cache[name] = C
    return _cache[name]

def place(atlas, im, fcol, row, scale, mirror=False, dy=0, clip=False):
    if im is None: return
    if mirror: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    s = min(scale, (iu.CH - iu.FOOT - 2) / im.height) if clip else min(scale, (iu.CW - 2) / im.width, (iu.CH - iu.FOOT - 2) / im.height)  # wide falls / blasts shrink to fit
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    im = iu.harden(im.resize((w, h), Image.LANCZOS))
    ax = iu.foot_x(im)
    if clip and w > iu.CW:  # keep the body's size, cut what sticks out of the cell (a long beam)
        x0 = int(max(0, min(w - iu.CW, ax - iu.CW / 2))); im = im.crop((x0, 0, x0 + iu.CW, h)); ax -= x0; w = iu.CW
    x = int(round(fcol * iu.CW + iu.CW / 2 - ax)); x = max(fcol * iu.CW, min(x, (fcol + 1) * iu.CW - w))
    y = int(round((row + 1) * iu.CH - iu.FOOT - h - dy))
    cell = Image.new('RGBA', (iu.CW, iu.CH)); cell.paste(im, (x - fcol * iu.CW, y - row * iu.CH), im)
    atlas.alpha_composite(cell, (fcol * iu.CW, row * iu.CH))

def build(key, spec):
    name, rows, R, height = spec
    iu.CW, iu.CH, iu.FOOT = iu.BASE_CW, iu.BASE_CH, iu.BASE_FOOT
    C = cells(name, rows)
    def get(f):
        _, r, c, m = f; cell = C[r][c]
        if cell is None: raise SystemExit(f'{key}: empty cell {r},{c}')
        return cell['img'], m
    ref = get(R['view'][0])[0]
    a = np.asarray(ref)[..., 3] > 100; ys = np.where(a.any(1))[0]; xs = np.where(a.any(0))[0]
    # height 0 = fill the cell: the tallest/widest view fits with a small margin (bosses and vehicles)
    if not height:
        tall = max(np.ptp(np.where((np.asarray(get(R['view'][r])[0])[..., 3] > 100).any(1))[0]) + 1 for r in range(5))
        wide = max(np.ptp(np.where((np.asarray(get(R['view'][r])[0])[..., 3] > 100).any(0))[0]) + 1 for r in range(5))
        scale = min((iu.CH - iu.FOOT - 6) / tall, (iu.CW - 4) / wide)
    else: scale = height / (ys[-1] - ys[0] + 1)
    atlas = Image.new('RGBA', (iu.CW * iu.NF, iu.CH * iu.ROWS))
    vcol = {r: R['view'][r][2] for r in range(5)}
    def frame_for(item, r):
        k = item[0]
        if k == 'v' or (k == 'a' and r >= 3): return get(R['view'][r])
        if k in ('a', 'A'): return get(F(item[1], item[2]))
        if k == 'P': return get(F(item[1], vcol[r], R['view'][r][3]))
        if k == 'F': return get(item)
    clip = R.get('clip', set())
    def slot(fcol, item, name=''):
        for r in range(5):
            im, m = frame_for(item, r); place(atlas, im, fcol, r, scale, m, clip=name in clip)
    slot(0, R['idle'])
    for r in range(5):
        for i, f in enumerate(R['walk'][r]):
            im, m = get(f); place(atlas, im, 1 + i, r, scale, m, dy=(0, 3, 0, 3)[i] if f == R['view'][r] else 0)
    slot(5, R['aim'], 'aim'); slot(6, R['fire'], 'fire'); slot(7, R['pain'], 'pain')
    for i, it in enumerate(R['death']): slot(8 + i, it)
    for i, k in enumerate(['leap', 'kiThrow', 'charge', 'beam', 'powerUp', 'hover']): slot(14 + i, R[k], k)
    atlas.quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(OUT, key + '.png'), optimize=True)
    # dialogue portrait: head and shoulders from the front view
    bb = ref.getbbox(); hh = bb[3] - bb[1]; side = int(hh * 0.36); cx = int(iu.foot_x(ref)); half = side // 2
    head = Image.new('RGBA', (side, side), (24, 28, 40, 255))
    head.alpha_composite(ref.crop((cx - half, bb[1] - 2, cx - half + side, bb[1] - 2 + side)))
    head.resize((112, 112), Image.LANCZOS).save(os.path.join(OUT, 'portrait_' + key + '.png'))

if __name__ == '__main__':
    only = sys.argv[1:]
    for k, s in CHARS.items():
        if only and k not in only: continue
        build(k, s); print('built', k)
