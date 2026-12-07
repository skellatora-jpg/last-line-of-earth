"""First-person 2D pixel weapon sprites (Boltgun / Doom style) via local ComfyUI txt2img.
Usage: ai_weapons.py <outdir> <weapon|all> [seed ...]
Writes <outdir>/<weapon>_<seed>.png (cleaned RGBA sprite) and <outdir>/<weapon>_<seed>_raw.png.
Requires ComfyUI on 127.0.0.1:8188 with animagine-xl-3.1 + pixel-art-xl LoRA (same as ai_sprites.py)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from collections import deque
sys.path.insert(0, os.path.dirname(__file__))
from ai_sprites import api, run, upload, workflow  # ComfyUI client helpers

STYLE = ('pixel art, retro fps game weapon sprite, 16-bit, anime cel shading, bold dark outlines, clean shapes, vibrant colors, '
         'detailed mechanical parts, gloved hand gripping the weapon, olive green sleeve, plain white background')
NEG = ('face, head, character, person, body, text, watermark, signature, blurry, photo, realistic, gradient background, scenery, '
       'lowres, deformed, extra fingers, multiple weapons, frame, border')
WEAPONS = {
    'blaster': 'white and purple armored wrist gauntlet with a glowing blue energy orb, sci-fi bracer worn on the forearm',
    'rifle': 'olive green and black military assault rifle with a red stripe, scope, curved magazine',
    'scatter': 'brutal double-barrel shotgun, gunmetal and brass bands, wooden grip and stock',
    'plasma': 'white and purple alien plasma launcher with glowing purple energy coils, bulky rounded casing',
    'rail': 'sleek black and white sci-fi rail rifle, long flat barrel with a glowing cyan energy strip, small scope',
    'cannon': 'large white mechanical arm cannon worn over the forearm, gold muzzle ring, red armor panels',
}

def clean(img, target_h=300, ncol=40, mask=None):
    g = np.array(img).astype(np.int32); mx, mn = g.max(2), g.min(2)
    bright = (mn > 200) & (mx - mn < 40)
    H, W = bright.shape; bg = np.zeros_like(bright); dq = deque()
    for x in range(W):
        for y in (0, H - 1):
            if bright[y, x]: bg[y, x] = True; dq.append((y, x))
    for y in range(H):
        for x in (0, W - 1):
            if bright[y, x] and not bg[y, x]: bg[y, x] = True; dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= yy < H and 0 <= xx < W and bright[yy, xx] and not bg[yy, xx]: bg[yy, xx] = True; dq.append((yy, xx))
    fg = ~bg
    if mask is not None: fg &= mask
    ys, xs = np.nonzero(fg); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = img.crop((x0, y0, x1, y1)); m = Image.fromarray(fg[y0:y1, x0:x1].astype(np.uint8) * 255)
    s = target_h / crop.height; W2, H2 = max(1, int(crop.width * s)), target_h
    small = crop.resize((W2, H2), Image.BOX); mm = np.array(m.resize((W2, H2), Image.BOX)) > 160
    pal = Image.fromarray(np.array(small)[mm].reshape(1, -1, 3).astype(np.uint8)).quantize(ncol, method=Image.MEDIANCUT, dither=Image.NONE)
    q = np.array(small.quantize(palette=pal, dither=Image.NONE).convert('RGB'))
    out = np.zeros((H2 + 2, W2 + 2, 4), np.uint8); out[1:-1, 1:-1, :3] = q; out[1:-1, 1:-1, 3] = mm * 255
    a = out[..., 3] > 0
    nb = sum(np.roll(np.roll(a, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - a
    out[a & (nb <= 2), 3] = 0; a = out[..., 3] > 0
    ring = (~a) & (np.roll(a, 1, 0) | np.roll(a, -1, 0) | np.roll(a, 1, 1) | np.roll(a, -1, 1))
    out[ring] = (14, 10, 18, 255)
    return Image.fromarray(out)


def main():
    out = sys.argv[1]; which = sys.argv[2]; seeds = [int(x) for x in sys.argv[3:]] or [11, 22, 33]
    den = float(os.environ.get('DEN', 0.62)); cn = float(os.environ.get('CN', 0.8))
    gdir = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'weapons_cand', 'guides')
    os.makedirs(out, exist_ok=True)
    for k in (WEAPONS if which == 'all' else which.split(',')):
        g = Image.open(os.path.join(gdir, f'{k}_guide.png')).convert('RGBA')
        flat = Image.new('RGB', g.size, (255, 255, 255)); flat.paste(g, (0, 0), g)
        name = upload(flat, f'wguide_{k}.png')
        alpha = Image.fromarray((np.array(g)[..., 3] > 40).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))
        for sd in seeds:
            raw = run(workflow(name, f'{STYLE}, {WEAPONS[k]}', sd, neg=NEG, denoise=den, cn=cn, w=g.width, h=g.height)).convert('RGB')
            raw.save(f'{out}/{k}_{sd}_raw.png'); clean(raw, mask=np.array(alpha) > 0).save(f'{out}/{k}_{sd}.png'); print(k, sd, 'ok', flush=True)


if __name__ == '__main__':
    main()
