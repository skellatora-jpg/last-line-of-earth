"""AI repaint pass: Blender toon atlas frames -> anime-style pixel-art frames via local ComfyUI.

usage: python ai_sprites.py <atlas.png> <out.png> <character_key> [--frames r:c,r:c] [--test outdir]
Requires ComfyUI on 127.0.0.1:8188 with animagine-xl-3.1, pixel-art-xl LoRA, xinsir union promax ControlNet.
"""
import sys, json, time, io, uuid, urllib.request, urllib.parse
import numpy as np
from PIL import Image, ImageFilter

HOST = 'http://127.0.0.1:8188'
CW, CH, ROWS, NF = 120, 136, 5, 20
UP = 7
OS = 2  # output scale: sprite cells are 240x272
VIEW = ['front view', 'three-quarter front view', 'side view, profile', 'three-quarter back view', 'back view']

STYLE = 'pixel art, 90s anime style, 16-bit fighting game sprite, cel shading, bold thick black outlines, black lineart, full body, solo, simple white background, vibrant colors, high contrast'
STYLE_FREE = ('pixel art, 16-bit fighting game character sprite, 90s shonen anime style, muscular build, defined muscles, '
              'broad shoulder pad armor, clean cel shading, flat colors, sharp angular eyes, bold black outlines, '
              'full body, solo, simple white background, vibrant colors')
NEG = 'purple outline, light outline, glow, lowres, blurry, 3d, realistic, photo, bad anatomy, extra limbs, extra arms, missing limbs, deformed, mutated hands, text, watermark, signature, cropped, multiple characters, background scenery, shadow on ground, gradient, scouter, monkey tail, antennae'

# Original character designs (descriptions match the Blender models in build_sprites.py LOOKS).
CHARS = {
  'ffSoldier': ('1boy, alien invader trooper, lilac skin, gunmetal grey armored chestplate with orange trim, gunmetal helmet with glowing orange visor, dark maroon bodysuit, grey boots and gloves, wrist blaster', 1101),
  'ffHeavy': ('1boy, huge muscular alien brute, tan skin, short horns, bronze-brown heavy armor with gold trim, dark bodysuit, heavy arm cannon', 1102),
  'ffElite': ('1boy, alien elite officer, cyan skin, white mohawk, black armor with glowing cyan trim, cyan visor, black bodysuit, dark blue cape', 1103),
  'saibaman': ('no humans, monster, small orange imp creature with a broad purple mushroom cap head with yellow spots, glowing yellow slit eyes, lanky limbs, claws, hunched', 1104),
  'rrTrooper': ('1boy, human soldier, plain olive green steel helmet, plain solid olive green fatigues, dark olive tactical vest, red armband on left arm, black boots, black gloves, holding black rifle, flat solid colors, no camouflage, no pattern', 1105),
  'rrRobot': ('bulky grey and red battle robot, red visor eye, yellow chest light, arm cannon, mecha', 1106),
  'gpOfficer': ('1boy, space police officer, light blue alien skin, white helmet with dark visor, black bodysuit, white chest panel, white boots, white gloves, ray gun', 1107),
  'resistance': ('1boy, resistance fighter, tan skin, short black hair, red bandana, brown leather jacket, blue pants, dark boots, holding rifle', 1108),
  'saiyan': ('1girl, alien warrior woman, crimson red ponytail, dark grey armored chestplate with gold trim, gold gauntlets, dark plum bodysuit, grey boots, fierce', 1109),
  'namekian': ('1boy, alien monk healer, slate blue skin, swept-back dark blue head fins, sand-colored cape, teal tunic, gold sash, brown shoes, calm', 1110),
  'civilian': ('1boy, civilian, short brown hair, red t-shirt, blue jeans, dark shoes, scared', 1111),
  'kragg': ('1boy, giant muscular alien brute captain, brown skin, horns, bronze armor with orange trim, dark bodysuit, scarred', 1112),
  'nyx': ('1girl, alien female assassin captain, teal skin, white ponytail, dark violet armor with magenta trim, dark bodysuit, magenta boots, pink eyes', 1113),
  'zorvath': ('1boy, alien tyrant admiral, purple skin, horns, red eyes, black armor with red trim, black bodysuit, dark purple cape, menacing', 1114),
  'voss': ('1girl, female soldier sergeant, red hair ponytail, olive military vest, olive uniform, red armband, dark boots, holding rifle', 1115),
  'kenji': ('1boy, young soldier, spiky black hair, olive military vest, olive uniform, red armband, dark boots, holding rifle', 1116),
  'hollis': ('1boy, old general, eyepatch, grey mustache, olive military cap, olive general uniform with medals, black boots, stern', 1117),
  'quarro': ('1boy, space police inspector, light blue alien skin, white mohawk, red eyes, black bodysuit, white chest panel, white boots, white gloves, ray gun', 1118),
  'linshui': ('1boy, old martial arts master, grey topknot hair, grey mustache, blue gi, black sash, black shoes, wise', 1119),
  'dot': ('1girl, young mechanic girl, pink ponytail hair, goggles on head, orange jacket, dark grey pants, red shoes, cheerful', 1120),
}

POSE = {0: 'standing', 1: 'walking', 2: 'walking', 3: 'walking', 4: 'walking', 5: 'aiming', 6: 'shooting', 7: 'hurt, recoiling', 8: 'falling', 9: 'falling', 10: 'falling down', 11: 'lying on ground', 12: 'lying on ground, defeated', 13: 'lying on ground, defeated', 14: 'leaping', 15: 'throwing energy blast', 16: 'charging energy', 17: 'firing energy beam', 18: 'powering up, aura', 19: 'flying'}


def api(path, data=None, ctype='application/json'):
    req = urllib.request.Request(HOST + path, data=data, headers={'Content-Type': ctype} if data else {})
    with urllib.request.urlopen(req, timeout=600) as r: return r.read()


def upload(img, name):
    b = io.BytesIO(); img.save(b, 'PNG'); bnd = uuid.uuid4().hex
    body = (f'--{bnd}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n').encode() + b.getvalue() + \
           (f'\r\n--{bnd}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{bnd}--\r\n').encode()
    return json.loads(api('/upload/image', body, f'multipart/form-data; boundary={bnd}'))['name']


def workflow(img_name, pos, seed, neg=NEG, denoise=0.72, cn=0.75, w=CW * UP, h=CH * UP):
    return {
      '1': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'animagine-xl-3.1.safetensors'}},
      '2': {'class_type': 'LoraLoader', 'inputs': {'model': ['1', 0], 'clip': ['1', 1], 'lora_name': 'pixel-art-xl.safetensors', 'strength_model': 0.9, 'strength_clip': 0.9}},
      '3': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 1], 'text': pos}},
      '4': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 1], 'text': neg}},
      '5': {'class_type': 'LoadImage', 'inputs': {'image': img_name}},
      '6': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['5', 0], 'vae': ['1', 2]}},
      '7': {'class_type': 'ControlNetLoader', 'inputs': {'control_net_name': 'cn-union-promax.safetensors'}},
      '8': {'class_type': 'SetUnionControlNetType', 'inputs': {'control_net': ['7', 0], 'type': 'canny/lineart/anime_lineart/mlsd'}},
      '9': {'class_type': 'Canny', 'inputs': {'image': ['5', 0], 'low_threshold': 0.2, 'high_threshold': 0.5}},
      '10': {'class_type': 'ControlNetApplyAdvanced', 'inputs': {'positive': ['3', 0], 'negative': ['4', 0], 'control_net': ['8', 0], 'image': ['9', 0], 'strength': cn, 'start_percent': 0.0, 'end_percent': 0.8, 'vae': ['1', 2]}},
      '11': {'class_type': 'KSampler', 'inputs': {'model': ['2', 0], 'seed': seed, 'steps': 20, 'cfg': 6.5, 'sampler_name': 'euler_ancestral', 'scheduler': 'normal', 'positive': ['10', 0], 'negative': ['10', 1], 'latent_image': ['6', 0], 'denoise': denoise}},
      '12': {'class_type': 'VAEDecode', 'inputs': {'samples': ['11', 0], 'vae': ['1', 2]}},
      '13': {'class_type': 'SaveImage', 'inputs': {'images': ['12', 0], 'filename_prefix': 'dbsprite'}},
    }


def run(wf):
    pid = json.loads(api('/prompt', json.dumps({'prompt': wf}).encode()))['prompt_id']
    while True:
        h = json.loads(api('/history/' + pid))
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error': raise RuntimeError(json.dumps(st)[:2000])
            for node in h[pid]['outputs'].values():
                for im in node.get('images', []):
                    q = urllib.parse.urlencode({'filename': im['filename'], 'subfolder': im['subfolder'], 'type': im['type']})
                    return Image.open(io.BytesIO(api('/view?' + q))).convert('RGB')
        time.sleep(0.25)


def prep(cell):
    """RGBA cell -> tight crop upscaled to ~1024 tall on white. Returns (img, alpha, box, scale)."""
    a = np.array(cell); al = a[..., 3]
    ys, xs = np.nonzero(al > 20)
    pad = 8
    x0, x1 = max(0, xs.min() - pad), min(CW, xs.max() + 1 + pad); y0, y1 = max(0, ys.min() - pad), min(CH, ys.max() + 1 + pad)
    w, h = x1 - x0, y1 - y0
    s = min(960 / h, 960 / w)
    W = max(640, int(round(w * s / 8)) * 8); H = max(640, int(round(h * s / 8)) * 8)
    rgb = a[y0:y1, x0:x1, :3].astype(np.float32); aa = al[y0:y1, x0:x1, None].astype(np.float32) / 255
    comp = Image.fromarray((rgb * aa + 255 * (1 - aa)).astype(np.uint8)).resize((int(w * s), int(h * s)), Image.LANCZOS)
    canvas = Image.new('RGB', (W, H), (255, 255, 255)); ox, oy = (W - comp.width) // 2, (H - comp.height) // 2
    canvas.paste(comp, (ox, oy))
    return canvas, al, (x0, y0, w, h, ox, oy, s)


def post(gen, alpha, box, palette=None, ncol=32, free=False, alpha0=None):
    x0, y0, w, h, ox, oy, s = box
    crop = gen.crop((ox, oy, ox + int(w * s), oy + int(h * s)))
    # background removal at hi-res: flood fill from border through bright low-saturation pixels
    g = np.array(crop).astype(np.int32)
    mx, mn = g.max(2), g.min(2)
    brightish = ((mn > 185) & (mx - mn < 70)) | ((mn > 140) & (mx + mn > 360) & (g[..., 2] >= g[..., 1]))
    from collections import deque
    Hh, Ww = brightish.shape; bg = np.zeros_like(brightish); dq = deque()
    for x in range(Ww):
        for y in (0, Hh - 1):
            if brightish[y, x] and not bg[y, x]: bg[y, x] = True; dq.append((y, x))
    for y in range(Hh):
        for x in (0, Ww - 1):
            if brightish[y, x] and not bg[y, x]: bg[y, x] = True; dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= yy < Hh and 0 <= xx < Ww and brightish[yy, xx] and not bg[yy, xx]: bg[yy, xx] = True; dq.append((yy, xx))
    if free:  # enclosed background pockets (between legs, under arms): only large, pure-white blobs, never armour highlights
        from scipy import ndimage
        wh = (mn > 232) & (mx - mn < 20) & ~bg
        lab, nl = ndimage.label(wh)
        if nl:
            sz = ndimage.sum(wh, lab, range(1, nl + 1)); big = np.zeros(nl + 1, bool); big[1:] = sz > wh.size * 0.0007
            bg |= big[lab]
    fgm = Image.fromarray((~bg).astype(np.uint8) * 255)
    # downscale to sprite resolution
    W2, H2 = w * OS, h * OS
    if free:  # snap to the model's own pixel grid (one art pixel = one base texel), then double it: crisp chunky pixels
        small = crop.resize((w, h), Image.BOX).resize((W2, H2), Image.NEAREST); m = np.array(fgm.resize((w, h), Image.BOX).resize((W2, H2), Image.NEAREST)) > 150
    else:
        small = crop.resize((W2, H2), Image.BOX); m = np.array(fgm.resize((W2, H2), Image.BOX)) > 190
    src = np.array(Image.fromarray((alpha[y0:y0 + h, x0:x0 + w] > 40).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).resize((W2, H2), Image.NEAREST)) > 0
    if free:  # loose clip to the pose guide's silhouette (3 base px of slack for bulkier anatomy)
        src = np.array(Image.fromarray((alpha0[y0:y0 + h, x0:x0 + w] > 40).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7)).resize((W2, H2), Image.NEAREST)) > 0
    m &= src
    from PIL import ImageEnhance
    small = ImageEnhance.Color(small).enhance(1.08 if free else 1.25)
    if palette is None:
        fgpix = np.array(small)[m].reshape(1, -1, 3)
        palette = Image.fromarray(fgpix.astype(np.uint8)).quantize(ncol, method=Image.MEDIANCUT, dither=Image.NONE)
    q = np.array(small.quantize(palette=palette, dither=Image.NONE).convert('RGB'))
    out = np.zeros((CH * OS, CW * OS, 4), np.uint8)
    Y0, X0 = y0 * OS, x0 * OS
    out[Y0:Y0 + H2, X0:X0 + W2, :3] = q; out[Y0:Y0 + H2, X0:X0 + W2, 3] = m * 255
    # peel light/lavender fringe pixels from the silhouette edge
    for _ in range(3):
        mm = out[..., 3] > 0; rgbi = out[..., :3].astype(np.int32)
        edge = mm & ~(np.roll(mm, 1, 0) & np.roll(mm, -1, 0) & np.roll(mm, 1, 1) & np.roll(mm, -1, 1))
        light = (rgbi.sum(2) > 330) & (rgbi[..., 2] + 10 >= rgbi[..., 0])
        out[edge & light, 3] = 0
    mm = out[..., 3] > 0
    nb = sum(np.roll(np.roll(mm, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - mm
    out[mm & (nb <= 2), 3] = 0
    mm = out[..., 3] > 0
    ring = (~mm) & (np.roll(mm, 1, 0) | np.roll(mm, -1, 0) | np.roll(mm, 1, 1) | np.roll(mm, -1, 1))
    out[ring] = (16, 10, 20, 255)
    return Image.fromarray(out), palette


def main():
    args = sys.argv[1:]
    src, dst, key = args[0], args[1], args[2]
    frames = None; test = None
    if '--frames' in args: frames = [tuple(map(int, s.split(':'))) for s in args[args.index('--frames') + 1].split(',')]
    if '--test' in args: test = args[args.index('--test') + 1]
    desc, seed = CHARS[key]; free = '--free' in args
    atlas = Image.open(src).convert('RGBA')
    out = Image.new('RGBA', (atlas.width * OS, atlas.height * OS), (0, 0, 0, 0)) if not test else None
    cells = frames or [(r, c) for r in range(ROWS) for c in range(NF)]
    palette = None; t0 = time.time()
    for i, (r, c) in enumerate(cells):
        cell = atlas.crop((c * CW, r * CH, (c + 1) * CW, (r + 1) * CH))
        if cell.getbbox() is None: continue
        hi, alpha, box = prep(cell)
        name = upload(hi, f'src_{key}_{r}_{c}.png')
        neg = NEG + (', breasts, female, 1girl, woman, feminine' if ('1boy' in desc or 'no humans' in desc) else '')
        if free:  # the model draws the anatomy itself; the Blender frame only suggests pose and colours
            pos = f'{desc}, {POSE.get(c, "standing")}, {VIEW[r]}, {STYLE_FREE}'
            hard = c in (8, 9, 10, 11, 12, 13)  # falling / lying frames: hold the pose tightly or the model stands the figure back up
            wf = workflow(name, pos, seed, neg + ', chibi, mannequin, doll, blob, noisy' + (', standing, portrait, bust' if hard else ''), denoise=0.82 if hard else 0.9, cn=0.8 if hard else 0.5, w=hi.width, h=hi.height); wf['10']['inputs']['end_percent'] = 0.8 if hard else 0.5
            gen = run(wf); alpha0 = alpha; alpha = np.full_like(alpha, 255)
        else:
            pos = f'{desc}, {POSE.get(c, "standing")}, {VIEW[r]}, {STYLE}'
            gen = run(workflow(name, pos, seed, neg, w=hi.width, h=hi.height))
        spr, palette = post(gen, alpha, box, palette, 40 if free else 32, free, alpha0 if free else None)
        if test:
            gen.save(f'{test}/{key}_{r}_{c}_hi.png'); spr.resize((CW * 3, CH * 3), Image.NEAREST).save(f'{test}/{key}_{r}_{c}_px.png')
        else:
            out.paste(spr, (c * CW * OS, r * CH * OS))
            if (i + 1) % 10 == 0: out.save(dst)
        print(f'[{key}] {i + 1}/{len(cells)} r{r} c{c}  {time.time() - t0:.0f}s', flush=True)
    if out: out.save(dst)
    print('DONE', flush=True)


if __name__ == '__main__': main()
