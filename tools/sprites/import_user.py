# Build game atlases (20 frames x 5 view rows, 240x272 px cells) from the hand-supplied sheets in
# assets/user_sheets. Output: assets/sprites_user/<key>.png (+ portrait_<key>.png); tools/build.js
# prefers these over the Blender / AI atlases.
#
# Atlas frames: 0 idle, 1-4 walk, 5 aim, 6 fire, 7 pain, 8-13 death, 14 leap, 15 kiThrow, 16 charge,
# 17 beam, 18 powerUp, 19 hover. Rows: 0 front, 1 front-3/4, 2 side, 3 back-3/4, 4 back, all turned
# to face screen-right (the runtime mirrors them for the other side).
# Sheet views run around the character: 0 front, 1 front-left, 2 left, 3 back-left, 4 back,
# 5 back-right, 6 right, 7 front-right.
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from slice_sheets import slice_sheet, GRIDS

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SHEETS = os.path.join(ROOT, 'assets', 'user_sheets')
OUT = os.path.join(ROOT, 'assets', 'sprites_user')
NF, ROWS = 20, 5
BASE_CW, BASE_CH, BASE_FOOT = 120, 136, 6   # logical cell; the runtime maps it by UV, so atlases may be 1x or 2x
HUMAN = 84         # standing height (logical px) of an ordinary person
CW = CH = FOOT = None
# sheets drawn small are kept at their native 1x; the large boss / civilian / unique art keeps 2x detail
RES = {'grunts_views': 1, 'soldiers': 1, 'bosses': 2, 'civilians': 2, 'uniques': 2}

_cache = {}
def sheet(name):
    if name not in _cache: _cache[name] = slice_sheet(os.path.join(SHEETS, name + '.png'), *GRIDS[name])
    return _cache[name]

# Frame recipes. Each slot: ('a', col) action frame, shown on every row that is not the back;
# ('A', col) action frame on all rows; ('v',) the view frame of that row; ('rot', col, deg) rotated
# action frame (synthesised fall).
GRUNT_ATTACK = dict(idle=('v',), aim=('a', 1), fire=('a', 6), pain=('A', 1),
                    death=[('A', 1), ('rot', 1, 25), ('rot', 1, 55), ('A', 7), ('A', 7), ('A', 7)],
                    leap=('v',), kiThrow=('a', 6), charge=('a', 3), beam=('a', 5), powerUp=('a', 4), hover=('v',))
GRUNT_HURT = dict(idle=('v',), aim=('a', 9), fire=('a', 9), pain=('A', 10),
                  death=[('A', 11), ('A', 12), ('A', 13), ('A', 14), ('A', 15), ('A', 15)],
                  leap=('v',), kiThrow=('a', 9), charge=('a', 9), beam=('a', 9), powerUp=('a', 8), hover=('v',))
BOSS = dict(idle=('v',), aim=('a', 8), fire=('a', 11), pain=('A', 13),
            death=[('A', 13), ('A', 14), ('A', 14), ('A', 15), ('A', 15), ('A', 15)],
            leap=('a', 8), kiThrow=('a', 10), charge=('a', 9), beam=('a', 11), powerUp=('a', 12), hover=('a', 7))
SOLDIER = dict(idle=('v',), aim=('a', 9), fire=('a', 10), pain=('A', 13),
               death=[('A', 12), ('A', 13), ('A', 14), ('A', 14), ('A', 15), ('A', 15)],
               leap=('v',), kiThrow=('a', 11), charge=('a', 9), beam=('a', 11), powerUp=('a', 8), hover=('v',),
               walk_front=[8, 9, 8, 9])
CIVILIAN = dict(idle=('v',), aim=('a', 12), fire=('a', 12), pain=('A', 12),
                death=[('A', 13), ('A', 14), ('A', 14), ('A', 15), ('A', 15), ('A', 15)],
                leap=('v',), kiThrow=('a', 12), charge=('a', 12), beam=('a', 12), powerUp=('a', 8), hover=('v',),
                walk_front=[9, 10, 11, 10])
UNIQUE = dict(idle=('v',), aim=('a', 9), fire=('a', 12), pain=('A', 13),
              death=[('A', 13), ('A', 14), ('A', 14), ('A', 15), ('A', 15), ('A', 15)],
              leap=('a', 9), kiThrow=('a', 11), charge=('a', 10), beam=('a', 12), powerUp=('a', 9), hover=('a', 8))

def R(base, **kw):
    d = dict(base); d.update(kw); return d

# key: (views sheet, row, col offset of the 8 views, actions sheet, row, action col offset, recipe, height px, view map)
# view map: atlas row -> (sheet view index, mirror)
V8 = {0: (0, False), 1: (7, False), 2: (6, False), 3: (5, False), 4: (4, False)}
V7 = {0: (0, False), 1: (1, True), 2: (6, False), 3: (5, False), 4: (4, False)}
CHARS = {
    # --- Saiyan-style elites (grunt sheet, left column = attack set, right column = hurt set)
    'ffElite':    ('grunts_views', 0, 0, 'grunts_actions', 0, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_2':  ('grunts_views', 1, 0, 'grunts_actions', 1, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_3':  ('grunts_views', 2, 0, 'grunts_actions', 2, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_4':  ('grunts_views', 3, 0, 'grunts_actions', 3, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_5':  ('grunts_views', 4, 0, 'grunts_actions', 4, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_6':  ('grunts_views', 5, 0, 'grunts_actions', 5, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffElite_7':  ('grunts_views', 0, 8, 'grunts_actions', 0, 0, GRUNT_HURT, HUMAN, V8),
    'ffElite_8':  ('grunts_views', 1, 8, 'grunts_actions', 1, 0, GRUNT_HURT, HUMAN, V8),
    'ffElite_9':  ('grunts_views', 2, 8, 'grunts_actions', 2, 0, GRUNT_HURT, HUMAN, V8),
    'saiyan':     ('grunts_views', 3, 8, 'grunts_actions', 3, 0, GRUNT_HURT, HUMAN * 0.96, V8),   # Tarra
    # --- Frieza Force rank and file
    'ffSoldier':   ('grunts_views', 4, 8, 'grunts_actions', 4, 0, GRUNT_HURT, HUMAN, V8),
    'ffSoldier_2': ('grunts_views', 5, 8, 'grunts_actions', 5, 0, GRUNT_HURT, HUMAN, V8),
    'ffSoldier_3': ('grunts_views', 6, 8, 'grunts_actions', 6, 0, GRUNT_HURT, HUMAN, V8),
    'ffSoldier_4': ('grunts_views', 7, 8, 'grunts_actions', 7, 0, GRUNT_HURT, HUMAN, V8),
    'ffSoldier_5': ('grunts_views', 8, 8, 'grunts_actions', 8, 0, GRUNT_HURT, HUMAN * 0.9, V8),
    'ffSoldier_6': ('grunts_views', 6, 0, 'grunts_actions', 6, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffSoldier_7': ('grunts_views', 7, 0, 'grunts_actions', 7, 0, GRUNT_ATTACK, HUMAN, V8),
    'ffHeavy':     ('grunts_views', 8, 0, 'grunts_actions', 8, 0, GRUNT_ATTACK, HUMAN * 1.05, V8),
    'ffHeavy_2':   ('uniques', 1, 0, 'uniques', 1, 0, UNIQUE, HUMAN * 1.05, V8),
    'ffHeavy_3':   ('uniques', 2, 0, 'uniques', 2, 0, UNIQUE, HUMAN * 1.05, V8),
    'ffElite_10':  ('bosses', 0, 0, 'bosses', 0, 0, BOSS, HUMAN * 1.05, V7),
    'ffElite_11':  ('bosses', 5, 0, 'bosses', 5, 0, BOSS, HUMAN * 1.05, V7),
    # --- bosses
    'zorvath':  ('bosses', 1, 0, 'bosses', 1, 0, R(BOSS, charge=('a', 9), powerUp=('a', 10), kiThrow=('a', 12)), HUMAN, V7),
    'kragg':    ('bosses', 2, 0, 'bosses', 2, 0, R(BOSS, charge=('a', 10), powerUp=('a', 12), fire=('a', 11), kiThrow=('a', 9)), HUMAN, V7),
    'nyx':      ('bosses', 3, 0, 'bosses', 3, 0, R(BOSS, kiThrow=('a', 12), charge=('a', 10), powerUp=('a', 9)), HUMAN, V7),
    'zorvath2': ('bosses', 4, 0, 'bosses', 4, 0, R(BOSS, kiThrow=('a', 12), powerUp=('a', 9), hover=('a', 8)), HUMAN, V7),
    # --- Red Ribbon army
    'rrTrooper':   ('soldiers', 0, 0, 'soldiers', 0, 0, SOLDIER, HUMAN, V8),
    'rrTrooper_2': ('soldiers', 2, 0, 'soldiers', 2, 0, SOLDIER, HUMAN, V8),
    'rrTrooper_3': ('soldiers', 3, 0, 'soldiers', 3, 0, SOLDIER, HUMAN, V8),
    'rrBazooka':   ('soldiers', 1, 0, 'soldiers', 1, 0, SOLDIER, HUMAN, V8),
    'voss':        ('soldiers', 4, 0, 'soldiers', 4, 0, SOLDIER, HUMAN * 0.97, V8),
    'hollis':      ('soldiers', 5, 0, 'soldiers', 5, 0, SOLDIER, HUMAN, V8),
    'rrRobot':     ('soldiers', 6, 0, 'soldiers', 6, 0, SOLDIER, HUMAN * 1.1, V8),
    'rrRobot_2':   ('soldiers', 7, 0, 'soldiers', 7, 0, SOLDIER, HUMAN * 1.1, V8),
    # resistance fighters: the trooper art re-dyed (olive -> slate blue, Red Ribbon red -> gold) so they never read as enemies
    'resistance':   ('soldiers', 0, 0, 'soldiers', 0, 0, SOLDIER, HUMAN, V8, (215, 0.55)),
    'resistance_2': ('soldiers', 2, 0, 'soldiers', 2, 0, SOLDIER, HUMAN, V8, (200, 0.35)),
    'resistance_3': ('soldiers', 5, 0, 'soldiers', 5, 0, SOLDIER, HUMAN, V8, (32, 0.5)),
    'rrTank':      ('uniques', 0, 0, 'uniques', 0, 0, R(UNIQUE, fire=('a', 9), aim=('a', 8), kiThrow=('a', 12), pain=('A', 13),
                    death=[('A', 13), ('A', 14), ('A', 14), ('A', 15), ('A', 15), ('A', 15)]), HUMAN * 0.62, V8),
    # --- civilians and allies
    'civilian':   ('civilians', 0, 0, 'civilians', 0, 0, CIVILIAN, HUMAN, V8),
    'dot':        ('civilians', 1, 0, 'civilians', 1, 0, CIVILIAN, HUMAN * 0.95, V8),   # Dot, resistance mechanic
    'civilian_3': ('civilians', 2, 0, 'civilians', 2, 0, CIVILIAN, HUMAN, V8),
    'civilian_4': ('civilians', 3, 0, 'civilians', 3, 0, CIVILIAN, HUMAN * 0.95, V8),
    'namekian':   ('uniques', 3, 0, 'uniques', 3, 0, R(UNIQUE, fire=('a', 10), beam=('a', 12), kiThrow=('a', 10), charge=('a', 9), leap=('a', 11)), HUMAN * 1.06, V8),
}
# Grunt action sheets put the attack set in the left half and the hurt set in the right half of each
# row; the right-hand character's columns are offset by 8.

def frame(name, row, col):
    f = sheet(name)[row][col]
    return f['img'] if f else None

def foot_x(im):
    a = np.asarray(im)[..., 3] > 100
    ys = np.where(a.any(1))[0]
    if len(ys) == 0: return im.width / 2
    h = ys[-1] - ys[0] + 1
    if im.width > h * 1.3:  # lying down: centre of the box
        xs = np.where(a.any(0))[0]; return (xs[0] + xs[-1]) / 2
    low = a[ys[-1] - int(h * 0.3):ys[-1] + 1]
    xs = np.nonzero(low)[1]
    return xs.mean() if len(xs) else im.width / 2

def harden(im):
    a = np.asarray(im).copy(); a[..., 3] = np.where(a[..., 3] > 110, 255, 0); return Image.fromarray(a)

def place(atlas, im, fcol, row, scale, anchor=None, dy=0, mirror=False):
    if im is None: return
    if mirror: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    im = harden(im.resize((w, h), Image.LANCZOS))
    ax = foot_x(im) if anchor is None else anchor * scale
    x = int(round(fcol * CW + CW / 2 - ax)); y = int(round((row + 1) * CH - FOOT - h - dy))
    cell = Image.new('RGBA', (CW, CH)); cell.paste(im, (x - fcol * CW, y - row * CH), im)
    atlas.alpha_composite(cell, (fcol * CW, row * CH))

def rotate(im, deg):
    big = Image.new('RGBA', (im.width * 2, im.height * 2)); big.paste(im, (im.width // 2, im.height // 2))
    r = big.rotate(deg, resample=Image.BICUBIC, center=(im.width, im.height * 1.5)); return r.crop(r.getbbox())

def redye(im, hue, sat):
    a = np.asarray(im).astype(np.float32) / 255; rgb, al = a[..., :3], a[..., 3:]
    hsv = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8)).convert('HSV')).astype(np.float32)
    h, s = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255
    green = (h > 50) & (h < 170) & (s > 0.12)
    red = ((h < 14) | (h > 340)) & (s > 0.45)
    hsv[..., 0] = np.where(green, hue * 255 / 360, np.where(red, 46 * 255 / 360, hsv[..., 0]))
    hsv[..., 1] = np.where(green, np.clip(s * sat / 0.5, 0, 1) * 255, hsv[..., 1])
    out = np.asarray(Image.fromarray(hsv.astype(np.uint8), 'HSV').convert('RGB')).astype(np.float32) / 255
    return Image.fromarray((np.concatenate([out, al], -1) * 255).astype(np.uint8), 'RGBA')

def build(key, spec):
    global CW, CH, FOOT
    vs, vrow, voff, as_, arow, aoff, recipe, height, vmap = spec[:9]; dye = spec[9] if len(spec) > 9 else None
    res = RES[vs]; CW, CH, FOOT = BASE_CW * res, BASE_CH * res, BASE_FOOT * res; height *= res
    if recipe is GRUNT_HURT: aoff = 0  # hurt set lives in cols 8-15 already (recipe uses 8+)
    views = {r: (frame(vs, vrow, voff + vi), mir) for r, (vi, mir) in vmap.items()}
    ref = views[0][0]
    a = np.asarray(ref)[..., 3] > 100; ys = np.where(a.any(1))[0]
    scale = height / (ys[-1] - ys[0] + 1)
    atlas = Image.new('RGBA', (CW * NF, CH * ROWS))
    act = lambda c: frame(as_, arow, aoff + c)
    def slot(fcol, item, dy=0):
        for r in range(ROWS):
            vim, mir = views[r]
            if item[0] == 'v': place(atlas, vim, fcol, r, scale, dy=dy, mirror=mir)
            elif item[0] == 'a': place(atlas, act(item[1]) if r < 3 else vim, fcol, r, scale, dy=dy, mirror=(mir if r >= 3 else False))
            elif item[0] == 'A': place(atlas, act(item[1]), fcol, r, scale)
            elif item[0] == 'rot': place(atlas, rotate(act(item[1]), item[2]), fcol, r, scale)
    slot(0, recipe['idle'])
    wf = recipe.get('walk_front')
    for i in range(4):
        bob = (0, 4, 0, 4)[i]
        for r in range(ROWS):
            vim, mir = views[r]
            if r == 0 and wf: place(atlas, act(wf[i]), 1 + i, r, scale)
            else: place(atlas, vim, 1 + i, r, scale, dy=bob, mirror=mir)
    slot(5, recipe['aim']); slot(6, recipe['fire']); slot(7, recipe['pain'])
    for i, it in enumerate(recipe['death']): slot(8 + i, it)
    for i, k in enumerate(['leap', 'kiThrow', 'charge', 'beam', 'powerUp', 'hover']): slot(14 + i, recipe[k])
    if dye: atlas = redye(atlas, *dye); ref = redye(ref, *dye)
    atlas.quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(OUT, key + '.png'), optimize=True)
    # dialogue portrait: head and shoulders from the front view
    bb = ref.getbbox(); hh = bb[3] - bb[1]
    top = bb[1]; side = int(hh * 0.36)
    cx = int(foot_x(ref)); half = side // 2
    head = Image.new('RGBA', (side, side), (24, 28, 40, 255))
    crop = ref.crop((cx - half, top - 2, cx - half + side, top - 2 + side)); head.alpha_composite(crop)
    head.resize((112, 112), Image.NEAREST if side < 60 else Image.LANCZOS).save(os.path.join(OUT, 'portrait_' + key + '.png'))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    for k, s in CHARS.items():
        if only and k not in only: continue
        build(k, s); print('built', k)
