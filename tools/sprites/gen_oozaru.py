"""Great Ape (Gorrath) full-body views painted with Animagine XL via the local ComfyUI.
Raw takes go to assets/oozaru_gen/<pose>_<take>.png; build_oozaru.py cuts them into the sprite atlas.
usage: python gen_oozaru.py [pose ...]"""
import sys, os, io
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'story'))
import gen_story as S
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'oozaru_gen')
APE = ('oozaru, great ape, dragon ball, kaiju, no humans, monster, giant gorilla monster, gorilla face, ape face, wide flat ape nose, '
       'big protruding ape muzzle, glowing red eyes, angry heavy brow ridge, huge fangs, entire body covered in thick shaggy dark brown fur, '
       'furry arms and furry legs, light tan skin only on face muzzle and bare chest, long thick monkey tail, hunched gorilla posture, '
       'long gorilla arms, knuckles, broken saiyan battle armor, white and gold shoulder pads, armor straps across furry chest, ')
STYLE = ('masterpiece, best quality, very detailed, dragon ball z, toei animation, 1990s anime screencap, cel shading, bold black outlines, '
         'full body, standing, whole body visible, feet visible, solo, plain white background, simple background, ')
NEG = ('lowres, worst quality, text, watermark, signature, logo, letters, frame, border, multiple monsters, cropped, out of frame, '
       'cut off feet, human, humanoid, man, muscular man, human face, bald, hairless skin, bodybuilder, girl, boy, pants, '
       'blurry, deformed, extra limbs, scenery, buildings, city, nsfw')
POSES = {
  'v2front': ('front view, facing viewer, symmetrical, arms hanging down, fists, menacing glare, closed mouth showing fangs', 601),
  'v2roar': ('front view, facing viewer, roaring with mouth wide open, huge fangs, arms spread wide, leaning forward', 651),
  'v2smash': ('front view, facing viewer, both fists raised high above head, roaring', 661),
}


def make(pose, take):
    desc, seed = POSES[pose]
    wf = S.workflow(desc, seed * 1000 + take * 77, f'dbape/{pose}_{take}')
    wf['2']['inputs']['text'] = STYLE + APE + desc; wf['3']['inputs']['text'] = NEG
    wf['4']['inputs'].update(width=896, height=1152)
    return Image.open(io.BytesIO(S.run(wf))).convert('RGB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    takes = 5
    for pose in (sys.argv[1:] or list(POSES)):
        for take in range(takes):
            p = os.path.join(OUT, f'{pose}_{take}.png')
            if not os.path.exists(p): make(pose, take).save(p)
            print('ok', pose, take, flush=True)
    print('DONE', flush=True)
