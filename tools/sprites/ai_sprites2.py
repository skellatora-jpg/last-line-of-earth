"""AI repaint pass v2: reference-sheet consistency.

Frame 0 (front, standing) is painted first as the character's "hero" design. Every later frame is painted
in a two-panel canvas [hero | frame] where only the right panel is denoised, so the model copies the hero's
design, palette and shading onto the new pose (side-by-side reference trick; core ComfyUI nodes only).

usage: python ai_sprites2.py <atlas.png> <out.png> <character_key> [--frames r:c,...] [--test outdir]
"""
import sys, json, time
import numpy as np
from PIL import Image
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
import ai_sprites as A

STYLE = ('pixel art, 16-bit fighting game character sprite, 90s shonen anime style, muscular build, defined muscles, '
         'broad shoulder pad armor, clean cel shading, flat colors, sharp angular eyes, bold black outlines, '
         'full body, solo, simple white background, vibrant colors')
NEG = A.NEG + ', noisy, speckles, color blotches, chibi, mannequin, doll, inconsistent colors'


def wf_sheet(img_name, mask_name, pos, seed, neg, w, h, denoise=0.9, cn=0.5):
    return {
      '1': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'animagine-xl-3.1.safetensors'}},
      '2': {'class_type': 'LoraLoader', 'inputs': {'model': ['1', 0], 'clip': ['1', 1], 'lora_name': 'pixel-art-xl.safetensors', 'strength_model': 0.85, 'strength_clip': 0.85}},
      '3': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 1], 'text': pos}},
      '4': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 1], 'text': neg}},
      '5': {'class_type': 'LoadImage', 'inputs': {'image': img_name}},
      '6': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['5', 0], 'vae': ['1', 2]}},
      '7': {'class_type': 'ControlNetLoader', 'inputs': {'control_net_name': 'cn-union-promax.safetensors'}},
      '8': {'class_type': 'SetUnionControlNetType', 'inputs': {'control_net': ['7', 0], 'type': 'canny/lineart/anime_lineart/mlsd'}},
      '9': {'class_type': 'Canny', 'inputs': {'image': ['5', 0], 'low_threshold': 0.2, 'high_threshold': 0.5}},
      '10': {'class_type': 'ControlNetApplyAdvanced', 'inputs': {'positive': ['3', 0], 'negative': ['4', 0], 'control_net': ['8', 0], 'image': ['9', 0], 'strength': cn, 'start_percent': 0.0, 'end_percent': 0.5, 'vae': ['1', 2]}},
      '14': {'class_type': 'LoadImageMask', 'inputs': {'image': mask_name, 'channel': 'red'}},
      '15': {'class_type': 'SetLatentNoiseMask', 'inputs': {'samples': ['6', 0], 'mask': ['14', 0]}},
      '11': {'class_type': 'KSampler', 'inputs': {'model': ['2', 0], 'seed': seed, 'steps': 24, 'cfg': 6.0, 'sampler_name': 'dpmpp_2m', 'scheduler': 'karras', 'positive': ['10', 0], 'negative': ['10', 1], 'latent_image': ['15', 0], 'denoise': denoise}},
      '12': {'class_type': 'VAEDecode', 'inputs': {'samples': ['11', 0], 'vae': ['1', 2]}},
      '13': {'class_type': 'SaveImage', 'inputs': {'images': ['12', 0], 'filename_prefix': 'dbsheet'}},
    }


def main():
    args = sys.argv[1:]
    src, dst, key = args[0], args[1], args[2]
    frames = test = None
    if '--frames' in args: frames = [tuple(map(int, s.split(':'))) for s in args[args.index('--frames') + 1].split(',')]
    if '--test' in args: test = args[args.index('--test') + 1]
    desc, seed = A.CHARS[key]
    atlas = Image.open(src).convert('RGBA')
    out = None if test else Image.new('RGBA', (atlas.width * A.OS, atlas.height * A.OS), (0, 0, 0, 0))
    cells = frames or [(r, c) for r in range(A.ROWS) for c in range(A.NF)]
    if (0, 0) in cells: cells.remove((0, 0))
    cells = [(0, 0)] + cells
    neg = NEG + (', breasts, female, 1girl, woman, feminine' if ('1boy' in desc or 'no humans' in desc) else '')
    palette = hero = None; t0 = time.time()
    for i, (r, c) in enumerate(cells):
        cell = atlas.crop((c * A.CW, r * A.CH, (c + 1) * A.CW, (r + 1) * A.CH))
        if cell.getbbox() is None: continue
        hi, alpha, box = A.prep(cell)
        W, H = hi.size
        if hero is None:  # hero pass: plain img2img of the front idle frame
            name = A.upload(hi, f's2_{key}_hero.png')
            pos = f'{desc}, standing, front view, {STYLE}'
            wf = A.workflow(name, pos, seed, neg, denoise=0.9, cn=0.5, w=W, h=H); wf['10']['inputs']['end_percent'] = 0.5
            gen = A.run(wf)
            hero = gen
        else:
            ref = hero.resize((round(hero.width * H / hero.height), H), Image.LANCZOS)
            sheet = Image.new('RGB', (ref.width + W, H), (255, 255, 255)); sheet.paste(ref, (0, 0)); sheet.paste(hi, (ref.width, 0))
            mask = Image.new('L', sheet.size, 0); mask.paste(255, (ref.width, 0, sheet.width, H))
            sw = (sheet.width // 8) * 8; sheet = sheet.crop((0, 0, sw, H)); mask = mask.crop((0, 0, sw, H))
            iname = A.upload(sheet, f's2_{key}_sheet.png'); mname = A.upload(mask.convert('RGB'), f's2_{key}_mask.png')
            pos = f'character sheet, the same character twice, identical outfit and colors, left: standing front view, right: {A.POSE.get(c, "standing")}, {A.VIEW[r]}, {desc}, {STYLE}'
            g = A.run(wf_sheet(iname, mname, pos, seed + r * 31 + c, neg, sw, H))
            gen = Image.new('RGB', (W, H), (255, 255, 255)); gen.paste(g.crop((ref.width, 0, sw, H)), (0, 0))
        spr, palette = A.post(gen, alpha, box, palette)
        if test:
            gen.save(f'{test}/{key}_{r}_{c}_hi.png'); spr.resize((A.CW * 3, A.CH * 3), Image.NEAREST).save(f'{test}/{key}_{r}_{c}_px.png')
        else:
            out.paste(spr, (c * A.CW * A.OS, r * A.CH * A.OS))
            if (i + 1) % 10 == 0: out.save(dst)
        print(f'[{key}] {i + 1}/{len(cells)} r{r} c{c}  {time.time() - t0:.0f}s', flush=True)
    if out: out.save(dst)
    print('DONE', flush=True)


if __name__ == '__main__': main()
