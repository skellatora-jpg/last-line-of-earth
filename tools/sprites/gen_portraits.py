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
  'kenji_g': ('1boy, young japanese soldier private, determined eyes, olive green military cap and uniform, radio headset with microphone, red ribbon patch on shoulder, short black hair', 71),
  'hollis_g': ('1boy, old army general, grey moustache, cold calculating eyes, green peaked officer cap with gold badge, decorated green uniform with medals, sinister', 81),
  'dot_g': ('1girl, young woman hacker, brown bob haircut, freckles, cheerful clever smile, teal jacket over white shirt, goggles on forehead', 91),
  'kesh_g': ('1boy, tall green-skinned alien with two antennae on forehead, pointed ears, calm stern eyes, white turban and purple martial arts gi, cape', 101),
  'zorvath_g': ('1boy, alien warlord admiral, pale violet skin, two long curved black horns, cold red eyes, black and gold armored cape with high collar, cruel smile, regal', 111),
  'zorvath2_g': ('1boy, alien warlord in rage, pale violet skin, broken black horns, cracked armor, glowing magenta energy veins across face, furious red eyes, magenta aura', 121),
  'nyx_g': ('1boy, alien fighter captain, sleek silver armored helmet with glowing cyan visor, teal energy lines, slim armor, cold expression, cyan aura', 131),
  'kragg_g': ('1boy, huge brutish alien bruiser, wild brown mane of hair, scarred grey skin, bare muscular shoulders with spiked pauldron, wide toothy grin', 141),
  'command_g': ('1girl, female army radio operator, brown hair in ponytail, headset with microphone, olive green uniform, focused calm expression, command center screens behind', 151),
  'radio_g': ('1boy, male army radio operator, headset with microphone, olive green uniform, tired eyes, radio equipment behind, static lines', 161),
  'okafor_g': ('1boy, black man, dark brown skin, human soldier corporal, strong jaw, confident grin, short black hair, olive green helmet, ammo belt over shoulder, muscular', 173),
  'sato_g': ('1boy, young japanese soldier medic, round glasses, kind worried eyes, olive green helmet with red cross armband, short hair', 181),
  'grell_g': ('1boy, lanky young soldier private, freckles, nervous lopsided grin, olive green helmet tilted, messy ginger hair, too big uniform', 191),
  'brandt_g': ('1boy, red ribbon security captain, black moustache, stern scowl, red beret, black uniform with red armband, intimidating', 201),
  'ffsoldier_g': ('1boy, alien foot soldier, green reptilian skin, yellow eyes, purple and white armor with shoulder pads, small green visor over one eye, sneer', 211),
  'civilian_g': ('1boy, middle aged farmer, straw hat, bushy moustache, worried eyes, red plaid shirt and blue overalls', 221),
  'scientist_g': ('1boy, male scientist, round glasses, messy dark hair, friendly smart smile, white lab coat with blue capsule badge', 231),
  'ninja_g': ('1boy, masked ninja infiltrator, black hood and face mask, glowing red goggles, black tactical suit with red ribbon emblem, silent', 241),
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
