# assets/user_sheets/misc.png: Red Ribbon scout drone, pickup icons, projectile / explosion art, the
# player's HUD face (8 damage states) and small dialogue portraits.
# Writes the drone atlas + portraits into assets/sprites_user and UI art into assets/ui_user.
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import import_user as U

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SHEET = Image.open(os.path.join(ROOT, 'assets', 'user_sheets', 'misc.png')).convert('RGBA')
UI = os.path.join(ROOT, 'assets', 'ui_user')
SPR = os.path.join(ROOT, 'assets', 'sprites_user')

def runs(on, gap, ml):
    out, st, g = [], None, 0
    for i, v in enumerate(on):
        if v:
            if st is None: st = i
            g = 0; e = i
        elif st is not None:
            g += 1
            if g >= gap:
                if e - st + 1 >= ml: out.append((st, e + 1))
                st = None
    if st is not None: out.append((st, e + 1))
    return out

A = np.asarray(SHEET)[..., 3] > 100
ROWS = runs(A.sum(1) > 3, 3, 10)  # drone, pickups, fx, faces, portraits

def items(r):
    y0, y1 = ROWS[r]
    out = []
    for x0, x1 in runs(A[y0:y1].sum(0) > 0, 3, 5):
        im = SHEET.crop((x0, y0, x1, y1)); out.append(im.crop(im.getbbox()))
    return out

def hard(im):
    a = np.asarray(im).copy(); a[..., 3] = np.where(a[..., 3] > 110, 255, 0); return Image.fromarray(a)

if __name__ == '__main__':
    os.makedirs(UI, exist_ok=True)
    # --- drone atlas (views 0-8 run around the drone; 9 thrusters, 10 laser, 11 damaged, 12 exploding)
    d = items(0)
    U.CW, U.CH, U.FOOT = U.BASE_CW, U.BASE_CH, 30   # hovers: lifted off the ground line
    atlas = Image.new('RGBA', (U.CW * U.NF, U.CH * U.ROWS))
    views = {0: d[0], 1: d[1], 2: d[2], 3: d[4], 4: d[5]}
    sc = 34 / d[0].height
    def put(col, im, r, dy=0): U.place(atlas, im, col, r, sc, anchor=im.width / 2, dy=dy)
    for r in range(5):
        for c in range(20): put(c, views[r], r, dy=(0, 2, 0, -2)[c % 4] if 1 <= c <= 4 else 0)
        for c in (5, 14, 19): put(c, d[9], r)
        for c in (6, 15, 17): put(c, d[10] if r < 3 else views[r], r)
        put(7, d[11], r)
        for c, im in zip(range(8, 14), [d[11], d[12], d[12], d[12], d[12], d[12]]): put(c, im, r)
    atlas.quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(SPR, 'rrDrone.png'), optimize=True)
    # --- pickups
    p = items(1)
    names = ['health', 'bigHealth', 'luckybag', 'senzu', 'armor', 'armor2', 'armor3', 'shieldcc', 'bullets', 'ammo', 'cell', 'crate', 'ki', 'radar']
    for n, im in zip(names, p): hard(im).save(os.path.join(UI, 'pickup_' + n + '.png'))
    # --- projectiles and explosions
    f = items(2)
    fnames = ['fireball', 'kiBlue', 'laser', 'rocket', 'orb', 'spark', 'burst', 'sparkRed', 'boom1', 'boom2', 'boom3', 'smokeRing', 'boom4', 'chip', 'dust']
    for n, im in zip(fnames, f): im.save(os.path.join(UI, 'fx_' + n + '.png'))
    # --- HUD face: 0 calm, 1 glance left, 2 glance right, 3 shouting, 4 hit, 5 hurt, 6 badly hurt, 7 down
    for i, im in enumerate(items(3)):
        side = max(im.size); sq = Image.new('RGBA', (side, side)); sq.paste(im, ((side - im.width) // 2, side - im.height)); sq.save(os.path.join(UI, 'face_%d.png' % i))
    items(3)[0].resize((112, int(112 * items(3)[0].height / items(3)[0].width)), Image.LANCZOS).save(os.path.join(SPR, 'portrait_kenji.png'))
    # --- small portraits: six groups of three 65 px tiles (empty tiles are static noise)
    y0, y1 = ROWS[4]
    groups = [(25, 'hollis', 'hollis2', None), (244, 'radio', 'command', 'radio3'), (463, 'okafor', 'sato', None),
              (682, 'grell', 'brandt', None), (900, 'scientist', 'scientist2', 'scientist3'), (1120, 'ninja', 'ninja2', 'ninja3')]
    for x, *ks in groups:
        tw = 66.5
        for i, k in enumerate(ks):
            if not k: continue
            t = SHEET.crop((int(x + i * tw), y0, int(x + i * tw + 65), y1))
            t.resize((112, 112), Image.LANCZOS).save(os.path.join(SPR, 'portrait_' + k + '.png'))
    print('drone, %d pickups, %d fx, faces, portraits' % (len(p), len(f)))
