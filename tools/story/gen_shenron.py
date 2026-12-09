"""The Eternal Dragon for the summoning scene, painted with Animagine XL via the local ComfyUI.
An original dragon design, not the show's. Raw takes go to assets/story/shenron_c<take>.png; the chosen one (take 4) is kept as
assets/story/dragon_src.png and cut out of its flat background into assets/story/final/dragon.webp.
usage: python gen_shenron.py [takes]"""
import sys, os, io
sys.path.insert(0, os.path.dirname(__file__))
import gen_story as S
from PIL import Image

POS = ('masterpiece, best quality, very aesthetic, 1990s anime, retro anime screencap, cel shading, bold black outlines, flat colors, '
       'dragon, eastern dragon, no humans, solo, full body, entire long serpentine body coiled in loops and spirals, tail visible, small clawed arms, '
       'dragon head with open mouth and sharp teeth, glowing golden eyes, long thin whiskers, branching horns, spiky dorsal fins, '
       'jade green scales, pale cream segmented belly, floating in the air, wide shot, simple background, plain dark blue background')
NEG = ('lowres, worst quality, bad quality, text, watermark, signature, logo, letters, speech bubble, frame, border, blurry, deformed, '
       'close-up, portrait, cropped, out of frame, clouds, scenery, lightning, electricity, energy beam, glowing mouth, breath weapon, deer, lion, cat, fur, feathers, human, 1boy, 1girl, person, wings, western dragon, legs, multiple heads, two heads, daylight, blue sky, nsfw')

if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 6
    for take in range(n):
        p = os.path.join(S.OUT, f'shenron_c{take}.png')
        if os.path.exists(p): continue
        wf = S.workflow('x', 770000 + take * 911, f'dbshen/{take}')
        wf['2']['inputs']['text'] = POS; wf['3']['inputs']['text'] = NEG
        wf['4']['inputs'].update(width=1024, height=1024)
        Image.open(io.BytesIO(S.run(wf))).convert('RGB').save(p)
        print('ok', take, flush=True)
    print('DONE', flush=True)
