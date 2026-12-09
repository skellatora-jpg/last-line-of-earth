# Third batch of hand-supplied sheets (JPG, labelled, free layout): the Frost Demon boss, the Red Ribbon
# battleship, first-person Saiyan hands and the Saiyan HUD portrait.
#   python import_user3.py [frost] [ship] [hands] [face] [debug]
# Sprites are cut from the dark backdrop by their difference from a large median of the sheet; backdrop is
# whatever backdrop-like region connects to the crop's open edges (the black outlines stop the fill).
import os, sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
import import_user as iu

ROOT = iu.ROOT
SRC = os.path.join(ROOT, 'assets', 'user_sheets', 'new')
OUT = iu.OUT
DEBUG = os.environ.get('SPRITE_DEBUG')

_bg = {}
def sheet(name):
    if name not in _bg:
        im = np.asarray(Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB')).astype(np.int16)
        H, W = im.shape[:2]
        small = np.asarray(Image.fromarray(im.astype(np.uint8)).resize((W // 4, H // 4), Image.BILINEAR)).astype(np.int16)
        bg = np.stack([ndimage.median_filter(small[..., c], size=25) for c in range(3)], -1)
        bg = np.asarray(Image.fromarray(bg.astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.int16)
        _bg[name] = (im, bg)
    return _bg[name]

def cut(name, box, thr=34, open_edges='tlrb', glow=True, min_blob=60, const_bg=False, deline=False, fill=False):
    """RGBA crop of box=(x0,y0,x1,y1). open_edges: crop sides where backdrop may enter (hands keep the
    bottom closed so sleeves cut by the frame stay solid). const_bg: the cell is a flat colour (framed
    cells): use the median of its open edges instead of the sheet median, which big glows brighten."""
    im, bg = sheet(name); x0, y0, x1, y1 = box
    c = im[y0:y1, x0:x1]; b = bg[y0:y1, x0:x1]
    if const_bg:
        e = np.concatenate([c[0], c[:, 0], c[:, -1]] + ([c[-1]] if 'b' in open_edges else []))
        b = np.broadcast_to(np.median(e, 0).astype(np.int16), c.shape)
    d = np.abs(c - b).max(-1); lum = c.mean(-1); chroma = c.max(-1) - c.min(-1)
    cand = d < thr
    lab, n = ndimage.label(cand)
    seeds = []
    if 't' in open_edges: seeds.append(lab[0])
    if 'b' in open_edges: seeds.append(lab[-1])
    if 'l' in open_edges: seeds.append(lab[:, 0])
    if 'r' in open_edges: seeds.append(lab[:, -1])
    s = np.unique(np.concatenate(seeds)); bgm = np.isin(lab, s[s > 0])
    # enclosed pockets that are plainly backdrop (between arm and body)
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None: continue
        m = (lab[sl] == i) & ~bgm[sl]
        if m.sum() > 30 and d[sl][m].mean() < thr * 0.45: bgm[sl][m] = True
    full = ~bgm
    full = ndimage.binary_opening(full, np.ones((2, 2)))
    if deline:  # drop the sheet's thin grid lines, keep everything thicker
        core = ndimage.binary_opening(full, np.ones((4, 4))); full &= ndimage.binary_dilation(core, np.ones((5, 5)))
    if fill: full = ndimage.binary_fill_holes(full)
    lab2, n2 = ndimage.label(full, np.ones((3, 3)))
    if n2:
        sizes = ndimage.sum(full, lab2, range(1, n2 + 1)); full = np.isin(lab2, np.nonzero(sizes >= min_blob)[0] + 1)
    a = (full * 255).astype(np.uint8)
    if glow:  # soft glow halo around bright ki: keep bright-ish backdrop-adjacent pixels at partial alpha
        bright = (lum - b.mean(-1) > 18) & ~full
        a = np.where(bright, np.clip((lum - b.mean(-1) - 18) * 6, 0, 200), a).astype(np.uint8)
    out = np.concatenate([c.astype(np.uint8), a[..., None]], -1)
    return Image.fromarray(out, 'RGBA')

def trim(im, pad=0):
    bb = Image.fromarray((np.asarray(im)[..., 3] > 110).astype(np.uint8) * 255).getbbox()
    if not bb: return im
    return im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))

def blobs(name, band, gap=10, min_area=900, thr=34, deline=False):
    """Separate figures in a free-layout band (x0,y0,x1,y1): cut it, merge pieces closer than gap px,
    return trimmed crops sorted left to right. deline drops the sheet's 1-2 px grid lines."""
    im = cut(name, band, thr=thr); a = np.asarray(im)[..., 3] > 110
    if deline:
        core = ndimage.binary_opening(a, np.ones((4, 4))); a = a & ndimage.binary_dilation(core, np.ones((5, 5)))
        arr = np.asarray(im).copy(); arr[..., 3] = np.where(a, arr[..., 3], 0); im = Image.fromarray(arr)
    grown = ndimage.binary_dilation(a, np.ones((gap, gap)))
    lab, n = ndimage.label(grown)
    res = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        m = (lab[sl] == i) & a[sl]
        if m.sum() < min_area: continue
        crop = np.asarray(im)[sl].copy(); crop[..., 3] = np.where(m, crop[..., 3], 0)
        res.append((sl[1].start, Image.fromarray(crop)))
    res.sort(key=lambda t: t[0]); return [trim(r[1]) for r in res]

def contact(ims, path, h=120):
    if not DEBUG: return
    W = sum(max(1, int(i.width * h / max(1, i.height))) + 8 for i in ims) + 8
    sheet_ = Image.new('RGBA', (W, h + 30), (255, 0, 255, 255)); x = 8
    from PIL import ImageDraw
    dr = ImageDraw.Draw(sheet_)
    for k, i in enumerate(ims):
        w = max(1, int(i.width * h / max(1, i.height))); r = i.resize((w, h)); sheet_.alpha_composite(r, (x, 22)); dr.text((x, 4), str(k), fill=(0, 0, 0, 255)); x += w + 8
    sheet_.save(path)

# ---------------------------------------------------------------- Frost Demon (boss sprite atlas)
def grid8(name, rows, x0=24, xm=670, x1=1318, label_h=30, thr=34):
    """frost_8dir style: two halves of 4 figures per row band; returns [band][0..7] trimmed crops."""
    out = []
    for (ya, yb) in rows:
        L = blobs(name, (x0, ya + label_h, xm - 2, yb - 3), gap=6, thr=thr, deline=True)
        R = blobs(name, (xm + 4, ya + label_h, x1, yb - 3), gap=6, thr=thr, deline=True)
        if len(L) != 4 or len(R) != 4: print('WARN band', ya, len(L), len(R))
        out.append(L[:4] + R[:4])
    return out

def place_fit(atlas, im, fcol, row, scale, mirror=False, dy=0, clip=False, anchor='foot'):
    if im is None: return
    if mirror: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    CW, CH, FOOT = iu.CW, iu.CH, iu.FOOT
    s = min(scale, (CH - FOOT - 2) / im.height) if clip else min(scale, (CW - 2) / im.width, (CH - FOOT - 2) / im.height)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    im = iu.harden(im.resize((w, h), Image.LANCZOS))
    ax = iu.foot_x(im) if anchor == 'foot' else w / 2
    if clip and w > CW:
        x0 = int(max(0, min(w - CW, ax - CW / 2))); im = im.crop((x0, 0, x0 + CW, h)); ax -= x0; w = CW
    x = int(round(fcol * CW + CW / 2 - ax)); x = max(fcol * CW, min(x, (fcol + 1) * CW - w))
    y = int(round((row + 1) * CH - FOOT - h - dy))
    cell = Image.new('RGBA', (CW, CH)); cell.paste(im, (x - fcol * CW, y - row * CH), im)
    atlas.alpha_composite(cell, (fcol * CW, row * CH))

def save_atlas(atlas, key):
    atlas.quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(OUT, key + '.png'), optimize=True)

def portrait(ref, key, frac=0.36, bgc=(24, 28, 40, 255)):
    bb = ref.getbbox(); hh = bb[3] - bb[1]; side = int(hh * frac); cx = int(iu.foot_x(ref)); half = side // 2
    head = Image.new('RGBA', (side, side), bgc)
    head.alpha_composite(ref.crop((cx - half, bb[1] - 2, cx - half + side, bb[1] - 2 + side)))
    head.resize((112, 112), Image.LANCZOS).save(os.path.join(OUT, 'portrait_' + key + '.png'))

def frost():
    iu.CW, iu.CH, iu.FOOT = iu.BASE_CW * 2, iu.BASE_CH * 2, iu.BASE_FOOT * 2
    D = grid8('frost_8dir', [(85, 250), (250, 412), (412, 578), (578, 736)])
    # directions: band0 N | NE, band1 E | SE, band2 S | SW, band3 W | NW
    N, NE = D[0][:4], D[0][4:]; E, SE = D[1][:4], D[1][4:]; S = D[2][:4]
    bands = {'idle': (30, 50, 650, 175), 'move': (660, 50, 1320, 175), 'ki': (25, 205, 1320, 312), 'super': (25, 338, 1320, 470),
             'melee': (25, 500, 1000, 605), 'hit': (25, 635, 690, 740), 'defeat': (695, 635, 1200, 740)}
    A = {k: blobs('frost_actions', b, gap=8) for k, b in bands.items()}
    for k, v in A.items(): print(k, len(v), [i.size for i in v])
    if DEBUG:
        for k, v in A.items(): contact(v, os.path.join(DEBUG, f'frost_{k}.png'))
        for i, row in enumerate(D): contact(row, os.path.join(DEBUG, f'frost_dir{i}.png'))
    return D, A

def build_frost(D, A):
    iu.CW, iu.CH, iu.FOOT = iu.BASE_CW * 2, iu.BASE_CH * 2, iu.BASE_FOOT * 2
    N, NE = D[0][:4], D[0][4:]; E, SE = D[1][:4], D[1][4:]; S = D[2][:4]
    views = {0: S, 1: SE, 2: E, 3: NE, 4: N}
    ref = A['idle'][0]
    scale = (iu.CH - iu.FOOT - 10) / max(i.height for i in [ref] + S + N)
    atlas = Image.new('RGBA', (iu.CW * iu.NF, iu.CH * iu.ROWS))
    ki, sup, mel, hit, dft = A['ki'], A['super'], A['melee'], A['hit'], A['defeat']
    front = lambda r, im: im if r < 3 else views[r][0]
    for r in range(5):
        idle = A['idle'][0] if r == 0 else views[r][0]
        place_fit(atlas, idle, 0, r, scale)
        for i in range(4): place_fit(atlas, views[r][i], 1 + i, r, scale)
        place_fit(atlas, front(r, ki[1]), 5, r, scale, clip=True)          # aim: finger raised
        place_fit(atlas, front(r, ki[3]), 6, r, scale, clip=True)          # fire: death beam
        place_fit(atlas, hit[1] if r < 3 else hit[4], 7, r, scale)          # pain
        for i, f in enumerate([hit[2], dft[0], dft[1], dft[2], dft[3], dft[3]]): place_fit(atlas, f, 8 + i, r, scale)
        place_fit(atlas, front(r, mel[2]), 14, r, scale)                    # leap / dash strike
        place_fit(atlas, front(r, ki[8]), 15, r, scale)                     # kiThrow: orb overhead
        place_fit(atlas, front(r, sup[3]), 16, r, scale)                    # charge: death ball growing
        place_fit(atlas, front(r, sup[6]), 17, r, scale, clip=True)         # beam: hurl
        place_fit(atlas, front(r, A['idle'][5]), 18, r, scale)              # powerUp
        place_fit(atlas, views[r][0] if r else A['idle'][2], 19, r, scale)  # hover
    save_atlas(atlas, 'frostDemon'); portrait(ref, 'frostDemon', 0.34)
    print('built frostDemon')

# ---------------------------------------------------------------- Red Ribbon battleship
def ship():
    iu.CW, iu.CH, iu.FOOT = iu.BASE_CW * 2, iu.BASE_CH * 2, iu.BASE_FOOT * 2
    # 8-dir: two halves, 4 bands of 3 frames
    def dirs(x0, x1):
        res = []
        for (ya, yb) in [(45, 190), (230, 372), (415, 555), (598, 740)]:
            cw = (x1 - x0) / 3
            res.append([trim(cut('rr_battleship_8dir', (int(x0 + i * cw) + 2, ya, int(x0 + (i + 1) * cw) - 2, yb), thr=20, deline=True, fill=True, min_blob=400)) for i in range(3)])
        return res
    L, R = dirs(10, 668), dirs(680, 1330)
    Nn, E, S, W = L; NE, SE, SW, NW = R
    # states: 6 columns x 5 rows of framed cells
    xs = [10, 231, 452, 673, 893, 1114, 1334]; ys = [30, 155, 180, 303, 329, 452, 478, 601, 627, 750]
    St = []
    for r in range(5):
        St.append([trim(cut('rr_battleship_states', (xs[c] + 4, ys[2 * r] + 3, xs[c + 1] - 4, ys[2 * r + 1] - 3), thr=30, glow=True, const_bg=True)) for c in range(6)])
    if DEBUG:
        for k, v in zip(['N', 'E', 'S', 'W', 'NE', 'SE', 'SW', 'NW'], L + R): contact(v, os.path.join(DEBUG, f'ship_{k}.png'))
        for i, v in enumerate(St): contact(v, os.path.join(DEBUG, f'ship_st{i}.png'))
    views = {0: S, 1: SE, 2: E, 3: NE, 4: Nn}
    wide = max(i.width for v in views.values() for i in v); tall = max(i.height for v in views.values() for i in v)
    scale = min((iu.CW - 4) / wide, (iu.CH - iu.FOOT - 6) / tall)
    atlas = Image.new('RGBA', (iu.CW * iu.NF, iu.CH * iu.ROWS))
    side = lambda r, im: im if r == 2 else views[r][0]
    for r in range(5):
        v = views[r]
        place_fit(atlas, v[0], 0, r, scale, anchor='c')
        for i, k in enumerate([0, 1, 2, 1]): place_fit(atlas, v[k], 1 + i, r, scale, anchor='c')
        place_fit(atlas, side(r, St[1][1]), 5, r, scale, anchor='c')
        place_fit(atlas, side(r, St[1][3]), 6, r, scale, anchor='c')
        place_fit(atlas, side(r, St[3][1]), 7, r, scale, anchor='c')
        for i, c in enumerate([0, 1, 2, 3, 4, 5]): place_fit(atlas, St[4][c] if r == 2 else (v[0] if c < 2 else St[4][c]), 8 + i, r, scale, anchor='c')
        place_fit(atlas, side(r, St[2][1]), 14, r, scale, anchor='c')   # leap: shield up
        place_fit(atlas, side(r, St[1][4]), 15, r, scale, anchor='c')   # kiThrow: missiles
        place_fit(atlas, side(r, St[2][3]), 16, r, scale, anchor='c')   # charge: shield charging
        place_fit(atlas, side(r, St[2][4]), 17, r, scale, anchor='c')   # beam: main gun
        place_fit(atlas, side(r, St[3][3]), 18, r, scale, anchor='c')   # powerUp: burning hull (phase 2)
        place_fit(atlas, v[1], 19, r, scale, anchor='c')
    save_atlas(atlas, 'rrBattleship')
    print('built rrBattleship')

# ---------------------------------------------------------------- first-person Saiyan hands
def hands():
    # 4 rows of 8 framed cells; strips go to assets/weapons_user/<key>.png like the gun viewmodels
    xs = [22 + i * 162.25 for i in range(9)]
    rows = {'kiHands': (45, 190), 'kameHands': (233, 378), 'bombHands': (421, 566), 'punchHands': (609, 754)}
    counts = {'kiHands': 8, 'kameHands': 8, 'bombHands': 8, 'punchHands': 6}
    wdir = os.path.join(ROOT, 'assets', 'weapons_user'); meta = json.load(open(os.path.join(wdir, 'weapons.json')))
    hmeta = {}
    for key, (ya, yb) in rows.items():
        n = counts[key]; frames = []
        for i in range(n):
            x0, x1 = int(xs[i]) + 3, int(xs[i + 1]) - 3
            frames.append(cut('saiyan_hands', (x0, ya + 3, x1, yb - 10), thr=30, open_edges='tlr', min_blob=40, const_bg=True))
        cw, ch = frames[0].size
        strip = Image.new('RGBA', (cw * n, ch))
        for i, f in enumerate(frames): strip.paste(f.resize((cw, ch)), (i * cw, 0))
        strip.save(os.path.join(wdir, key + '.png'), optimize=True)
        hmeta[key] = meta[key] = {'cw': cw, 'ch': ch, 'n': n, 'muzzle': [cw / 2, ch * 0.3]}
        if DEBUG: contact(frames, os.path.join(DEBUG, key + '.png'))
    json.dump(meta, open(os.path.join(wdir, 'weapons.json'), 'w'), indent=1)
    print('built hands', hmeta)

def saiyan2_clean(x, y):
    # paint the cell's frame number (top-left corner) with the cell's backdrop colour before cutting
    im, _ = sheet('saiyan_hands2')
    patch = im[y + 1:y + 22, x + 2:x + 22]
    ring = np.concatenate([im[y + 24, x + 2:x + 30], im[y + 2:y + 24, x + 26]])
    patch[:] = np.median(ring, 0).astype(np.int16)

def hands2():
    # second hands sheet (168x155 cells, no margin): replaces the Kamehameha (arms reach the frame bottom)
    # and the punch (frames 1-3 right hand, 4-6 left hand: punches alternate).
    xs = [i * 168 for i in range(9)]
    # the ki-blast row too: every frame shows both hands apart, one of them firing (1,3,5,7 left hand; 2,4,6,8 right)
    rows = {'kiHands': (33, 188), 'kameHands': (222, 377), 'punchHands': (600, 755)}
    counts = {'kiHands': 8, 'kameHands': 8, 'punchHands': 6}
    wdir = os.path.join(ROOT, 'assets', 'weapons_user'); meta = json.load(open(os.path.join(wdir, 'weapons.json')))
    cw, ch = meta['kiHands']['cw'], meta['kiHands']['ch']
    for key, (ya, yb) in rows.items():
        n = counts[key]; frames = []
        for i in range(n):
            x0, x1 = xs[i] + 4, xs[i + 1] - 4
            saiyan2_clean(xs[i], ya)
            f = cut('saiyan_hands2', (x0, ya + 3, x1, yb), thr=30, open_edges='tlr', min_blob=40, const_bg=True).resize((cw, ch), Image.LANCZOS)
            frames.append(f)
        if key == 'kiHands':  # this row's backdrop grid leaves a faint haze: keep soft edges only next to the solid drawing
            for i, f in enumerate(frames):
                px = np.asarray(f).copy(); lab, nl = ndimage.label(px[..., 3] > 90); big = np.isin(lab, [j + 1 for j, c in enumerate(ndimage.sum(np.ones_like(lab), lab, range(1, nl + 1))) if c >= 60])
                near = ndimage.binary_dilation(big, iterations=4)
                px[..., 3] = np.where(near, px[..., 3], 0); px[..., 3][px[..., 3] < 28] = 0; frames[i] = Image.fromarray(px)
        strip = Image.new('RGBA', (cw * n, ch))
        for i, f in enumerate(frames): strip.paste(f, (i * cw, 0))
        strip.save(os.path.join(wdir, key + '.png'), optimize=True)
        meta[key] = {'cw': cw, 'ch': ch, 'n': n, 'muzzle': [cw / 2, ch * 0.3]}
        if DEBUG: contact(frames, os.path.join(DEBUG, key + '2.png'))
    json.dump(meta, open(os.path.join(wdir, 'weapons.json'), 'w'), indent=1)
    print('built hands2')

def faces2():
    # second soldier portrait sheet for the HUD: 6 rows (healthy, light, heavy, critical, firing, K.O.) of up to 5 faces in framed cells.
    # Each face becomes assets/ui_user/face_r<row><col>.png, a square cut from the middle of its cell.
    im = Image.open(os.path.join(ROOT, 'assets', 'user_sheets', 'new', 'soldier_faces2.jpg')).convert('RGB')
    out = os.path.join(ROOT, 'assets', 'ui_user'); S = 112; frames = []
    for r, n in enumerate([5, 5, 5, 5, 4, 4]):
        for c in range(n):
            cx, cy = 343.5 + 170 * c, 100 + 136 * r
            f = im.crop((int(cx - S / 2), int(cy - S / 2), int(cx - S / 2) + S, int(cy - S / 2) + S)).resize((161, 161), Image.LANCZOS).convert('RGBA')
            f.save(os.path.join(out, 'face_r%d%d.png' % (r, c)), optimize=True); frames.append(f)
    if DEBUG: contact(frames, os.path.join(DEBUG, 'faces2.png'))
    print('built faces2', len(frames))


def hands4():
    # fourth hands sheet (same grid as the third): its first row replaces the ki-blast frames
    hands3('saiyan_hands4', {'kiHands': [84]})


def hands3(sheet='saiyan_hands3', rows=None):
    # third hands sheet (8 framed cells per row, 152x154 inside the frames): the ki blasts (one hand throws at a time),
    # the Kamehameha charge and the Kamehameha itself. kameHands = charge (frames 0-7) then the beam (8-15).
    xs = [25 + i * 163 for i in range(8)]; W, H = 152, 154
    rows = rows or {'restHands': [84], 'kameHands': [330, 576]}  # row 1 is kept only for its open-hands and smoking-hands frames: the ki blasts themselves use sheet 2 (hands apart, the shots stay visible)
    wdir = os.path.join(ROOT, 'assets', 'weapons_user'); meta = json.load(open(os.path.join(wdir, 'weapons.json')))
    for key, tops in rows.items():
        frames = []
        for y in tops:
            for x in xs:
                f = cut(sheet, (x + 2, y + 2, x + W - 1, y + H), thr=30, open_edges='tlr', min_blob=40, const_bg=True).resize((W, H), Image.LANCZOS)
                px = np.asarray(f).copy(); lab, nl = ndimage.label(px[..., 3] > 90)  # the cells' grid leaves a faint haze: keep soft edges only near the drawing
                big = np.isin(lab, [j + 1 for j, c in enumerate(ndimage.sum(np.ones_like(lab), lab, range(1, nl + 1))) if c >= 60])
                near = ndimage.binary_dilation(big, iterations=5)
                px[..., 3] = np.where(near, px[..., 3], 0); px[..., 3][px[..., 3] < 28] = 0; frames.append(Image.fromarray(px))
        n = len(frames); strip = Image.new('RGBA', (W * n, H))
        for i, f in enumerate(frames): strip.paste(f, (i * W, 0))
        strip.save(os.path.join(wdir, key + '.png'), optimize=True)
        meta[key] = {'cw': W, 'ch': H, 'n': n, 'muzzle': [W / 2, H * 0.3]}
        if DEBUG: contact(frames, os.path.join(DEBUG, key + sheet[-1] + '.png'))
    json.dump(meta, open(os.path.join(wdir, 'weapons.json'), 'w'), indent=1)
    print('built hands3')

# ---------------------------------------------------------------- Saiyan HUD portrait
FACES = {  # sface_<i>: (row, col) on the 7x7 portrait sheet
    0: (0, 0), 1: (0, 2), 2: (0, 4), 3: (4, 3), 4: (1, 2), 5: (2, 2), 6: (3, 3), 7: (6, 3),
    8: (5, 2), 9: (5, 5), 10: (4, 6)}
def face():
    im = Image.open(os.path.join(SRC, 'saiyan_portrait.jpg')).convert('RGBA')
    x0, cw, ch = 145, (1152 - 145) / 7, 864 / 7
    ref = Image.open(os.path.join(ROOT, 'assets', 'ui_user', 'face_0.png')); S = ref.size[0]
    for k, (r, c) in FACES.items():
        bx0, by0 = x0 + c * cw + 3, r * ch + 3; bx1, by1 = x0 + (c + 1) * cw - 3, (r + 1) * ch - 3
        w, h = bx1 - bx0, by1 - by0; side = min(w, h); cx = (bx0 + bx1) / 2
        crop = im.crop((int(cx - side / 2), int(by0), int(cx + side / 2), int(by0 + side)))
        crop.resize((S, S), Image.LANCZOS).save(os.path.join(ROOT, 'assets', 'ui_user', f'sface_{k}.png'), optimize=True)
    # dialogue portrait for the Saiyan's radio lines
    r, c = FACES[0]; bx0 = x0 + c * cw + 3
    im.crop((int(bx0), 3, int(bx0 + ch - 6), int(ch - 3))).resize((112, 112), Image.LANCZOS).save(os.path.join(OUT, 'portrait_okran.png'))
    print('built faces')

if __name__ == '__main__':
    args = set(sys.argv[1:]) or {'frost', 'ship', 'hands', 'face'}
    if 'frost' in args: build_frost(*frost())
    if 'ship' in args: ship()
    if 'hands' in args: hands()
    if 'hands' in args or 'hands2' in args: hands2()
    if 'hands3' in args: hands3()
    if 'hands4' in args: hands4()
    if 'faces2' in args: faces2()
    if 'face' in args: face()
