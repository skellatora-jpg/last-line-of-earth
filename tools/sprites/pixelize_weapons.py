"""Turn the Blender toon renders into hand-pixelled-looking first-person weapon sprites.
Usage: pixelize_weapons.py <guides dir> <out dir> [frame_texels]
The render frame (the player's view) maps to the game screen; we keep each sprite's place in that frame.
Pixel-art treatment: chunky texels, hue-shifted ramps (cool shadows / warm lights), 4x4 ordered dither between
bands, a limited palette, coloured inner contour lines, a top-left rim light and a dark outer outline.
Writes <out>/<weapon>.png and <out>/weapons.json."""
import sys, os, json
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]; FH = int(sys.argv[3]) if len(sys.argv) > 3 else 200
os.makedirs(dst, exist_ok=True)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16 - 0.47
SHADOW, LIGHT = np.array([52, 36, 96], np.float32), np.array([255, 236, 196], np.float32)

def lum(c): return (c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11) / 255

mz = json.load(open(os.path.join(src, 'muzzles.json'))); meta = {}
for k in mz:
    im = Image.open(os.path.join(src, f'{k}_guide.png')).convert('RGBA'); A = np.array(im)
    ys, xs = np.nonzero(A[..., 3] > 30); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    s = FH / im.height
    # snap the crop to the texel grid so sprites keep their exact place in the frame
    tx0, ty0 = int(x0 * s), int(y0 * s); tx1, ty1 = int(np.ceil(x1 * s)), int(np.ceil(y1 * s))
    W2, TH = tx1 - tx0, ty1 - ty0
    crop = im.crop((round(tx0 / s), round(ty0 / s), round(tx1 / s), round(ty1 / s)))
    c = np.array(crop).astype(np.float32); c[..., :3] *= c[..., 3:4] / 255
    sm = np.array(Image.fromarray(c.clip(0, 255).astype(np.uint8)).resize((W2, TH), Image.BOX)).astype(np.float32)
    a = sm[..., 3]; rgb = np.where(a[..., None] > 0, sm[..., :3] * 255 / np.maximum(a[..., None], 1), 0).clip(0, 255)
    keep = a > 100
    # hue-shifted ramp
    L = lum(rgb)[..., None]
    sh = np.clip((0.5 - L) / 0.5, 0, 1) * 0.32; li = np.clip((L - 0.72) / 0.28, 0, 1) * 0.28
    sat = rgb.max(2, keepdims=True) - rgb.min(2, keepdims=True); glow = (sat > 150) & (L > 0.6)  # emissive bits stay pure
    rgb = np.where(glow, rgb, rgb * (1 - sh) + (rgb * SHADOW / 255) * sh)
    rgb = np.where(glow, rgb, rgb * (1 - li) + LIGHT * li)
    # ordered dither, then limited palette
    yy, xx = np.mgrid[0:TH, 0:W2]; d = BAYER[yy % 4, xx % 4][..., None] * 22
    dith = np.where(glow, rgb, rgb + d).clip(0, 255)
    pal = Image.fromarray(rgb[keep].reshape(1, -1, 3).astype(np.uint8)).quantize(24, method=Image.MEDIANCUT, dither=Image.NONE)
    q = np.array(Image.fromarray(dith.astype(np.uint8)).quantize(palette=pal, dither=Image.NONE).convert('RGB')).astype(np.float32)
    # coloured inner contours: the darker side of a strong luminance step gets a tinted dark line
    Lq = lum(q); inner = np.zeros_like(keep)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        n = np.roll(np.roll(Lq, dy, 0), dx, 1); nk = np.roll(np.roll(keep, dy, 0), dx, 1)
        inner |= keep & nk & (n - Lq > 0.3)
    q[inner] = q[inner] * 0.45 + SHADOW * 0.2
    # rim light on the top-left silhouette edge
    up = np.roll(keep, 1, 0); left = np.roll(keep, 1, 1); up[0] = False; left[:, 0] = False
    rim = keep & ~inner & (~up | ~left) & ~glow[..., 0]
    q[rim] = q[rim] * 0.7 + LIGHT * 0.3
    out = np.zeros((TH + 2, W2 + 2, 4), np.uint8); out[1:-1, 1:-1, :3] = q.clip(0, 255); out[1:-1, 1:-1, 3] = keep * 255
    m = out[..., 3] > 0
    ring = (~m) & (np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1))
    out[ring] = (18, 10, 26, 255)
    Image.fromarray(out).save(os.path.join(dst, f'{k}.png'))
    u, v = mz[k]
    meta[k] = {'w': W2 + 2, 'h': TH + 2, 'muzzle': [round(u * im.width * s) - tx0 + 1, round(v * im.height * s) - ty0 + 1],
               'frame': [round(im.width * s), FH], 'at': [tx0 - 1, ty0 - 1]}
    print(k, meta[k])
json.dump(meta, open(os.path.join(dst, 'weapons.json'), 'w'), indent=1)
