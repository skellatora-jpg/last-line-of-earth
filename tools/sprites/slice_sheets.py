# Slice the hand-supplied sprite sheets (assets/user_sheets/*.png, transparent RGBA) on a known grid.
# Each opaque blob goes to the cell holding its centre of mass, so effects that spill past a cell edge
# stay with their sprite; blobs wider than a cell are split on the cell boundaries.
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

GRIDS = {  # sheet: (cols, rows)
    'grunts_views': (16, 9), 'grunts_actions': (16, 9), 'bosses': (16, 6), 'soldiers': (16, 8),
    'civilians': (16, 4), 'uniques': (16, 4), 'guns_front': (8, 10), 'guns_side': (3, 10), 'guns_pickup': (8, 10),
}

def slice_sheet(path, cols, rows, x_edges=None):
    im = np.asarray(Image.open(path).convert('RGBA'))
    H, W = im.shape[:2]
    alpha = im[..., 3]
    xs = x_edges if x_edges is not None else np.linspace(0, W, cols + 1)
    ys = np.linspace(0, H, rows + 1)
    lab, n = ndimage.label(alpha > 24, structure=np.ones((3, 3)))
    owner = np.full((H, W), -1, np.int32)  # cell index r*cols+c
    objs = ndimage.find_objects(lab)
    for i, sl in enumerate(objs, 1):
        m = lab[sl] == i
        w = alpha[sl] * m
        if w.sum() < 60 * 255 * 0.3: continue  # dust
        cy, cx = ndimage.center_of_mass(w)
        cy += sl[0].start; cx += sl[1].start
        r = min(rows - 1, int(np.searchsorted(ys, cy) - 1)); c = min(cols - 1, int(np.searchsorted(xs, cx) - 1))
        yy, xx = np.nonzero(m); yy += sl[0].start; xx += sl[1].start
        if (sl[1].stop - sl[1].start) > (xs[1] - xs[0]) * 1.25:  # spans cells: split by column
            cc = np.clip(np.searchsorted(xs, xx, 'right') - 1, 0, cols - 1)
        else:
            cc = np.full(len(xx), c)
        if (sl[0].stop - sl[0].start) > (ys[1] - ys[0]) * 1.15:
            rr = np.clip(np.searchsorted(ys, yy, 'right') - 1, 0, rows - 1)
        else:
            rr = np.full(len(yy), r)
        owner[yy, xx] = rr * cols + cc
    cells = []
    for r in range(rows):
        row = []
        for c in range(cols):
            m = owner == r * cols + c
            if m.sum() < 30: row.append(None); continue
            yy, xx = np.nonzero(m)
            x0, x1, y0, y1 = xx.min(), xx.max() + 1, yy.min(), yy.max() + 1
            crop = im[y0:y1, x0:x1].copy(); crop[..., 3] = np.where(m[y0:y1, x0:x1], crop[..., 3], 0)
            row.append({'box': [int(x0), int(y0), int(x1), int(y1)], 'img': Image.fromarray(crop)})
        cells.append(row)
    return cells

def debug(path, cells, out):
    im = Image.open(path).convert('RGBA'); bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    d = ImageDraw.Draw(bg)
    for r, row in enumerate(cells):
        for c, f in enumerate(row):
            if f: d.rectangle(f['box'], outline=(255, 0, 0)); d.text((f['box'][0], f['box'][1]), f'{c}', fill=(0, 0, 255))
    bg.save(out)

if __name__ == '__main__':
    import sys, os
    for name, (c, r) in GRIDS.items():
        p = os.path.join(sys.argv[1], name + '.png')
        cells = slice_sheet(p, c, r)
        print(name, [sum(1 for f in row if f) for row in cells])
        if len(sys.argv) > 2: debug(p, cells, os.path.join(sys.argv[2], 'dbg_' + name + '.png'))
