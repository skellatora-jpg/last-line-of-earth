"""AI repaint of dialogue portraits: Blender 48x48 portrait -> 64x64 pixel-anime bust (local ComfyUI).
usage: python ai_portraits.py <blender_dir> <out_dir> [key,key,...]"""
import sys, os, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import ai_sprites as A

STYLE = ('pixel art, 16-bit fighting game character select portrait, 90s shonen anime style, head and shoulders, '
         'face closeup, sharp angular eyes, determined expression, bold black outlines, clean cel shading, flat colors, '
         'simple dark background')
OUT_PX = 56


def main():
    src, dst = sys.argv[1], sys.argv[2]
    keys = sys.argv[3].split(',') if len(sys.argv) > 3 else [os.path.basename(f)[9:-4] for f in sorted(glob.glob(os.path.join(src, 'portrait_*.png')))]
    os.makedirs(dst, exist_ok=True)
    for k in keys:
        if k not in A.CHARS: print('skip', k); continue
        desc, seed = A.CHARS[k]
        im = Image.open(os.path.join(src, f'portrait_{k}.png')).convert('RGBA')
        bg = Image.new('RGBA', im.size, (28, 24, 40, 255)); bg.alpha_composite(im)
        hi = bg.convert('RGB').resize((832, 832), Image.LANCZOS)
        name = A.upload(hi, f'por_{k}.png')
        neg = A.NEG.replace('cropped, ', '') + ', full body, legs, multiple characters' + (', breasts, female, 1girl, woman' if '1boy' in desc else '')
        wf = A.workflow(name, f'{desc}, {STYLE}', seed, neg, denoise=0.7, cn=0.55, w=832, h=832)
        wf['10']['inputs']['end_percent'] = 0.6
        g = A.run(wf)
        small = g.resize((OUT_PX, OUT_PX), Image.BOX)
        q = small.quantize(40, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGBA')
        q.save(os.path.join(dst, f'portrait_{k}.png')); pass
        print('ok', k, flush=True)


if __name__ == '__main__': main()
