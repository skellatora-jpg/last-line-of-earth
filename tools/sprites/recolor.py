# Cel-shade clean-up for AI-repainted atlases.
# The AI frame supplies linework and where light/shadow falls; the Blender guide supplies WHICH colour each part is.
# Result: every frame of a character uses the same flat design colours in 4 tone bands with a solid dark outline,
# so the outfit no longer changes colour or flickers from frame to frame.
#   python recolor.py <guide.png> <ai_raw.png> <out.png>
import sys, colorsys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

CW, CH, OS = 120, 136, 2
OUTLINE = np.array([20, 16, 30], np.float32)
BANDS = [(0.52, 0.10), (0.76, 0.04), (1.0, 0.0), (1.32, -0.05)]  # (value multiplier, saturation tweak) shadow2, shadow1, base, light


def classes(guide):
    """Assign every opaque guide pixel a material class; return class map (-1 = none) and base colour per class."""
    rgb = guide[..., :3].astype(np.float32) / 255; a = guide[..., 3] > 128
    mx = rgb.max(-1); mn = rgb.min(-1); v = mx; s = np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0)
    d = np.maximum(mx - mn, 1e-5); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    grey = s < 0.16
    cid = np.where(grey, 1000 + np.minimum((v * 3).astype(int), 2), (np.round(h * 18).astype(int) % 18) * 3 + np.minimum((s * 3).astype(int), 2))
    cid = np.where(a, cid, -1)
    ids, counts = np.unique(cid[cid >= 0], return_counts=True)
    keep = ids[counts > max(30, counts.sum() * 0.004)]
    base = {}
    for i in keep:
        m = cid == i; px = rgb[m]; vv = px.max(-1); top = px[vv >= np.percentile(vv, 70)]
        base[int(i)] = np.median(top, 0)
    # fold rare classes into the nearest kept one (by colour)
    lut = {}
    for i in ids:
        if int(i) in base: lut[int(i)] = int(i); continue
        c = np.median(rgb[cid == i], 0); lut[int(i)] = min(base, key=lambda k: float(((base[k] - c) ** 2).sum()))
    out = np.full(cid.shape, -1, int)
    for i, j in lut.items(): out[cid == i] = j
    return out, base


def tone(col, mult, ds):
    h, s, v = colorsys.rgb_to_hsv(*[float(x) for x in col])
    if v < 0.46: v = 0.46 + v * 0.3; h, s = (0.68, max(s, 0.22)) if s < 0.2 else (h, s)  # near-black cloth reads as dark blue-violet, never a black blob
    if mult < 1: h = (h + (0.03 if 0.1 < h < 0.6 else -0.02) * (1 - mult) * 2) % 1  # shadows lean cool, the anime way
    return np.array(colorsys.hsv_to_rgb(h, min(1, max(0, s + ds + (0.08 if mult < 1 else 0))), min(1, v * mult)), np.float32) * 255


def main(gp, ap, op):
    G = np.array(Image.open(gp).convert('RGBA')); A = np.array(Image.open(ap).convert('RGBA'))
    cmap, base = classes(G)
    pal = {k: [tone(c, m, ds) for m, ds in BANDS] for k, c in base.items()}
    out = np.zeros_like(A); rows, cols = G.shape[0] // CH, G.shape[1] // CW
    for r in range(rows):
        for c in range(cols):
            g = cmap[r * CH:(r + 1) * CH, c * CW:(c + 1) * CW]
            a = A[r * CH * OS:(r + 1) * CH * OS:OS, c * CW * OS:(c + 1) * CW * OS:OS]  # atlas is 2x nearest: take the base grid
            op_ = a[..., 3] > 128
            if not op_.any() or not (g >= 0).any(): continue
            lab, n = ndi.label(op_, np.ones((3, 3), bool))  # drop stray islands (AI flecks floating off hands/edges)
            if n > 1:
                sz = ndi.sum(op_, lab, range(1, n + 1)); keep = np.zeros(n + 1, bool); keep[1:] = sz >= max(10, sz.max() * 0.02); op_ = keep[lab]
            # fill pinholes inside the body
            op_ = op_ | (ndi.binary_fill_holes(op_) & ~op_ & (ndi.uniform_filter(op_.astype(float), 3) > 0.7))
            # material for every sprite pixel = nearest guide pixel's material
            idx = ndi.distance_transform_edt(g < 0, return_distances=False, return_indices=True)
            mat = g[idx[0], idx[1]]
            lum = (a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114) / 255.0
            res = np.zeros((CH, CW, 4), np.uint8)
            edge = op_ & ~ndi.binary_erosion(op_, np.ones((3, 3), bool))
            loc = ndi.uniform_filter(lum, 7)
            line = op_ & ((lum < 0.09) | edge | ((lum < 0.55 * loc) & (lum < 0.3)))  # relative darkness: dark outfits keep their interior, real crease lines stay
            fill = op_ & ~line
            for k in np.unique(mat[fill]):
                m = fill & (mat == k); L = lum[m]
                if L.size < 4: t = np.full(L.shape, 2)
                else:
                    q = np.percentile(L, [12, 38, 86]); t = np.digitize(L, q)  # rank-based bands: shading shape from the AI, tones from the palette
                    if q[2] - q[0] < 0.06: t = np.full(L.shape, 2)
                tones = np.stack(pal[int(k)]); px = np.zeros((L.size, 4), np.uint8); px[:, :3] = tones[t].astype(np.uint8); px[:, 3] = 255; res[m] = px
            # band clean-up: a fill pixel whose 4 neighbours all share one other colour takes that colour
            for _ in range(1):
                rgb = res[..., :3].astype(np.int32); key = (rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]
                up, dn = np.roll(key, 1, 0), np.roll(key, -1, 0); lf, rt = np.roll(key, 1, 1), np.roll(key, -1, 1)
                lone = fill & (up == dn) & (dn == lf) & (lf == rt) & (up != key) & np.roll(fill, 1, 0) & np.roll(fill, -1, 0) & np.roll(fill, 1, 1) & np.roll(fill, -1, 1)
                res[lone] = np.roll(res, 1, 0)[lone]
            res[line, :3] = OUTLINE; res[line, 3] = 255
            # despeckle the band map a little: single stray pixels take the majority tone around them
            out[r * CH * OS:(r + 1) * CH * OS, c * CW * OS:(c + 1) * CW * OS] = np.repeat(np.repeat(res, OS, 0), OS, 1)
    Image.fromarray(out).save(op); print('recolored', op, 'classes', len(base))


if __name__ == '__main__':
    main(*sys.argv[1:4])
