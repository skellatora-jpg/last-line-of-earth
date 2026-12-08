# Cut sprites out of sheets painted on a textured grey backdrop (assets/user_sheets/new/*.png) and
# write transparent copies to assets/user_sheets/<name>.png for slice_sheets / import_user.
# Backdrop = large median of the sheet; a pixel is sprite if it differs clearly from it. Enclosed
# pockets are filled unless they look like backdrop again (gaps between arm and body).
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = os.path.join(ROOT, 'assets', 'user_sheets', 'new')
DST = os.path.join(ROOT, 'assets', 'user_sheets')

# hand-picked smudges joined to a figure, cleared after the automatic pass: sheet -> [(x0, y0, x1, y1)]
ERASE = {'rr2': [(516, 500, 570, 515), (508, 529, 529, 552)]}

def cutout(path, thr=46, edge=20):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    H, W = im.shape[:2]
    small = np.asarray(Image.fromarray(im.astype(np.uint8)).resize((W // 4, H // 4), Image.BILINEAR)).astype(np.int16)
    bg = np.stack([ndimage.median_filter(small[..., c], size=31) for c in range(3)], -1)
    bg = np.asarray(Image.fromarray(bg.astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.int16)
    d = np.abs(im - bg).max(-1)
    lum = im.mean(-1); blum = bg.mean(-1)
    chroma = im.max(-1) - im.min(-1)
    # soft drop-shadow smudges: grey, mid-dark and smooth (sprites are crisp, outlined and coloured)
    g = lum.astype(np.float32); std = np.sqrt(np.maximum(ndimage.uniform_filter(g * g, 5) - ndimage.uniform_filter(g, 5) ** 2, 0))
    smudge = (chroma < 26) & (lum > 46) & (lum < blum + 4) & (std < 9)
    bgl = (d < thr * 0.7) | smudge
    bgl[:, :edge] = True  # the sheets carry a strip of colour noise down the left edge
    # backdrop = the backdrop-like pixels connected to the sheet border; the black outlines stop the fill
    lab, n = ndimage.label(bgl)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bgm = np.isin(lab, border[border > 0])
    # enclosed pockets that look exactly like backdrop (gap between arm and body) are backdrop too
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None: continue
        m = (lab[sl] == i) & ~bgm[sl]
        if m.sum() > 40 and d[sl][m].mean() < 18 and chroma[sl][m].mean() < 20: bgm[sl][m] = True
    full = ndimage.binary_opening(~bgm, np.ones((2, 2)))
    # peel the light grey glow off the outside of each figure (a few px wide), then soft dark smudges,
    # layer by layer until the black outline; white boots and gloves are brighter than the glow
    glow = (chroma < 18) & (lum > 72) & (lum < 182)
    smear = (chroma < 12) & (lum > 36) & (lum < blum + 6) & (std < 10)
    for it in range(16):
        edge_px = full & ~ndimage.binary_erosion(full, np.ones((3, 3)))
        rm = edge_px & (smear | (glow if it < 5 else False))
        if not rm.any(): break
        full &= ~rm
    # shadowed backdrop trapped between limbs: smooth grey pockets inside the figure
    pk, n = ndimage.label(full & (chroma < 14) & (lum > 55) & (std < 12) & (lum < blum + 6))
    for i, sl in enumerate(ndimage.find_objects(pk), 1):
        m = pk[sl] == i
        if m.sum() > 30: full[sl][m] = False
    # loose smudges: blobs that are smooth and colourless (real sprite parts carry colour and detail)
    lab2, n = ndimage.label(full, np.ones((3, 3)))
    for i, sl in enumerate(ndimage.find_objects(lab2), 1):
        m = lab2[sl] == i
        if m.sum() < 1500 and chroma[sl][m].mean() < 22 and std[sl][m].mean() < 14: full[sl][m] = False
    lab, n = ndimage.label(full, np.ones((3, 3)))
    sizes = ndimage.sum(full, lab, range(1, n + 1))
    keep = np.isin(lab, np.nonzero(sizes >= 40)[0] + 1)
    for x0, y0, x1, y1 in ERASE.get(os.path.basename(path)[:-4], []): keep[y0:y1, x0:x1] = False
    out = np.concatenate([im.astype(np.uint8), (keep * 255).astype(np.uint8)[..., None]], -1)
    return Image.fromarray(out, 'RGBA')

if __name__ == '__main__':
    names = sys.argv[1:] or [f[:-4] for f in os.listdir(SRC) if f.endswith('.png')]
    for n in names:
        cutout(os.path.join(SRC, n + '.png')).save(os.path.join(DST, n + '.png')); print('cut', n)
