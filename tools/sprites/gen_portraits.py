"""Dialogue / boss-card portraits painted from text (Animagine XL via local ComfyUI), reduced to 112px pixel art.
Output: assets/portraits_gen/portrait_<key>.png (and _raw<take>.png for review).  usage: python gen_portraits.py [key ...]
Hand-drawn portraits in assets/sprites_user always win; these fill gaps and replace low-res placeholders under new keys."""
import sys, os, io
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'story'))
import gen_story as S
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'portraits_gen')
STYLE = ('masterpiece, best quality, 1990s anime, retro anime screencap, character select portrait, head and shoulders, '
         'facing viewer, bold black outlines, clean cel shading, flat colors, simple dark navy background, ')
NEG = ('lowres, worst quality, text, watermark, signature, logo, letters, frame, border, multiple people, full body, legs, '
       'blurry, deformed, extra eyes, nsfw')
CHARS = {
  'tarra': ('1girl, adult woman, saiyan warrior, wild spiky black hair, fierce confident smirk, scar on cheek, dark navy and brown battle armor with shoulder pads, monkey tail, muscular', 11),
  'voss2': ('1girl, adult woman, army sergeant, short black hair, red scarf around neck, olive green military cap and uniform, tough tired expression, small scar on chin', 21),
  'quarro2': ('1boy, alien police inspector, pale blue skin, long pointed ears, short white hair, calm wise eyes, white and black space police uniform with gold badge, middle aged', 31),
  'linshui2': ('1girl, elderly woman martial arts master, white hair in a tight bun, wrinkles, stern kind eyes, blue kung fu robe, wooden staff on shoulder', 41),
  'mom': ('1girl, middle aged mother, short brown hair, worried gentle expression, beige cardigan, holding a phone to her ear, warm lamp light', 51),
  'gorrath': ('giant great ape monster, brown fur, glowing red eyes, roaring open mouth with fangs, broken purple armor plates on shoulders, menacing, monster portrait', 61),
}


def make(key, take):
    desc, seed = CHARS[key]
    wf = S.workflow(desc, seed * 1000 + take * 77, f'dbpor/{key}_{take}')
    wf['2']['inputs']['text'] = STYLE + desc; wf['3']['inputs']['text'] = NEG
    wf['4']['inputs'].update(width=896, height=896)
    return Image.open(io.BytesIO(S.run(wf))).convert('RGB')


def pixel(im):
    small = im.resize((112, 112), Image.BOX)
    return small.quantize(48, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGBA')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for key in (sys.argv[1:] or list(CHARS)):
        for take in range(2):
            raw = os.path.join(OUT, f'_raw_{key}_{take}.png')
            if not os.path.exists(raw): make(key, take).save(raw)
        pixel(Image.open(os.path.join(OUT, f'_raw_{key}_0.png'))).save(os.path.join(OUT, f'portrait_{key}.png'))
        print('ok', key, flush=True)
    print('DONE', flush=True)
