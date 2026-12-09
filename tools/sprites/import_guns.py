# First-person weapon strips from assets/user_sheets/guns_front.png (10 guns x 8 frames:
# 0 idle straight ahead, 1 firing, 2 cycling / casing out, 3-6 reload, 7 back to idle).
# Output: assets/weapons_user/<id>.png (frames side by side, bottom-aligned) + weapons.json.
import os, sys, json
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from slice_sheets import slice_sheet, GRIDS

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'assets', 'weapons_user')
ROWS = ['rifle', 'smg', 'cannon', 'rocket', 'minigun', 'rail', 'blaster', 'plasma', 'scatter', 'flamer']
ORDER = {'blaster': [0, 1, 2, 3, 4, 5, 6, 0]}  # the gauntlet's last frame is a different glove

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    cells = slice_sheet(os.path.join(ROOT, 'assets', 'user_sheets', 'guns_front.png'), *GRIDS['guns_front'])
    meta = {}
    for r, wid in enumerate(ROWS):
        frames = [cells[r][c]['img'] for c in ORDER.get(wid, range(8))]
        frames = [f.crop(f.getbbox()) for f in frames]
        cw = max(f.width for f in frames) + 2; ch = max(f.height for f in frames) + 1
        strip = Image.new('RGBA', (cw * 8, ch))
        for i, f in enumerate(frames):
            strip.paste(f, (i * cw + (cw - f.width) // 2, ch - f.height), f)
        a = strip.getchannel('A').point(lambda v: 255 if v > 110 else 0); strip.putalpha(a)
        strip.save(os.path.join(OUT, wid + '.png'), optimize=True)
        f0 = frames[0]
        # barrel tip: the top eighth of the idle frame. The frame is centred on the whole picture (hands included), so the
        # barrel is usually a few pixels off the middle; the game slides the sprite so this point sits under the crosshair.
        al = strip.crop((0, 0, cw, ch)).getchannel('A'); top = al.getbbox()[1]; bh = max(2, int((ch - top) * 0.12))
        xs = [x for y in range(top, top + bh) for x in range(cw) if al.getpixel((x, y))]
        meta[wid] = {'cw': cw, 'ch': ch, 'n': 8, 'h0': f0.height, 'w0': f0.width, 'muzzle': [round(sum(xs) / len(xs) + 0.5, 1), ch - f0.height + 2]}
        print(wid, cw, ch)
    # floor pickups: 8 angles of each gun turning in place -> assets/ui_user/wpick_<id>.png (square cells)
    pk = slice_sheet(os.path.join(ROOT, 'assets', 'user_sheets', 'guns_pickup.png'), *GRIDS['guns_pickup'])
    ui = os.path.join(ROOT, 'assets', 'ui_user'); os.makedirs(ui, exist_ok=True)
    for r, wid in enumerate(ROWS):
        fr = [pk[r][c]['img'] for c in range(8)]; fr = [f.crop(f.getbbox()) for f in fr]
        s = max(max(f.width, f.height) for f in fr) + 2
        st = Image.new('RGBA', (s * 8, s))
        for i, f in enumerate(fr): st.paste(f, (i * s + (s - f.width) // 2, (s - f.height) // 2), f)
        st.putalpha(st.getchannel('A').point(lambda v: 255 if v > 110 else 0)); st.save(os.path.join(ui, 'wpick_' + wid + '.png'), optimize=True)
    # 3/4 side views (guns_side col 0) -> HUD weapon icon
    sd = slice_sheet(os.path.join(ROOT, 'assets', 'user_sheets', 'guns_side.png'), *GRIDS['guns_side'])
    for r, wid in enumerate(ROWS):
        f = sd[r][0]['img']; f = f.crop(f.getbbox()); f.putalpha(f.getchannel('A').point(lambda v: 255 if v > 110 else 0)); f.save(os.path.join(ui, 'wside_' + wid + '.png'))
    json.dump(meta, open(os.path.join(OUT, 'weapons.json'), 'w'), indent=1)
