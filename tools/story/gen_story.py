"""Painted story slides for the opening (Animagine XL 3.1 via the local ComfyUI API).
Output: assets/story/<name>_<take>.png   usage: python gen_story.py [name ...]
The legendary fighters are only ever shown as glowing silhouettes from behind: no recognisable characters."""
import sys, json, time, urllib.request, urllib.parse, os, random

HOST = 'http://127.0.0.1:8188'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'story')
STYLE = 'masterpiece, best quality, very aesthetic, 1990s anime, retro anime screencap, cel shading, hand painted background art, dramatic cinematic lighting, wide shot, '
NEG = 'lowres, worst quality, bad quality, text, watermark, signature, logo, speech bubble, letters, jpeg artifacts, blurry, bad anatomy, extra limbs, deformed, frame, border, nsfw, face, close-up face'
SLIDES = {
  'legends': 'five martial artist silhouettes floating in the sky seen from behind, glowing golden and white energy auras, capes of light, above a peaceful futuristic city with domed buildings at sunset, clouds, god rays, epic, heroic, no faces',
  'vanish': 'streaks of golden light shooting up into a pale empty sky and fading away, sparkles dissolving, small crowd of ordinary people on a city street looking up from behind, eerie silence, melancholy, domed buildings',
  'lab': 'secret military weapons laboratory, red emergency lights, rows of futuristic rifles with glowing blue energy cells on racks, scientists in lab coats from behind, red ribbon army style insignia banners, holographic monitors, industrial, ominous',
  'army': 'line of ordinary soldiers in green military uniforms and helmets seen from behind, holding futuristic rifles with glowing blue cells, standing on a barricade of sandbags, looking at a burning city skyline, smoke, determined, last stand',
  'invasion': 'violet purple sky over a futuristic city, huge alien spaceships and round attack pods falling like meteors with purple trails, explosions, panic, epic scale, apocalyptic, domed buildings',
  'lastline': 'lone young soldier in green uniform seen from behind on a ruined street, rifle in hand, red scarf blowing in the wind, burning city at night, violet sky, alien ships above, embers, cinematic, hope against despair',
  # mission preludes: two frames per story mission
  'm2a': '!1boy, close-up, young japanese soldier private with short black hair and olive green military cap and uniform, radio headset, nervous determined face, sitting in the back of a bumpy army truck with other soldiers, dawn light through canvas, dust',
  'm2b': 'massive alien army column marching through a red desert canyon, armored alien soldiers and hover tanks, purple energy lights, dust storm, ominous, seen from a distance on a cliff',
  'm3a': 'dark ruined old city quarter at night, power outage, broken street lamps, a single red distress beacon blinking on top of an apartment building, rain, flashlight beams, eerie',
  'm3b': '!1boy, close-up face, young japanese soldier private, olive green cap, rain dripping down his face, flashlight lighting from below, determined eyes, dark ruined alley at night behind him, tense',
  'm4a': '!1girl, adult woman army sergeant with short black hair and red scarf, olive green cap and uniform, pointing at a map on a table in a military tent, tough expression, soldiers gathered around, lamp light, medium shot',
  'm4b': 'red military dropship aircraft flying low over desert sand dunes at sunset, sand blowing, soldiers silhouettes at open hatch, motion, cinematic wide shot',
  'm5a': '!1boy, young japanese soldier private, olive green uniform, running toward the viewer, shocked face, red alarm lights, rain, searchlights behind him, dutch angle, motion blur, dramatic',
  'm5b': 'giant red military robot mech with glowing eye stomping through a rainy industrial rail yard at night, sparks, searchlights, menacing, low angle',
  'm6a': 'occupied futuristic city at night, tall purple alien pylons with glowing energy beams rising from the streets, alien patrol ships hovering, curfew, empty streets, oppressive',
  'm6b': '!1girl, young woman hacker, brown bob haircut, freckles, goggles on forehead, teal jacket, clever grin, wearing headphones, working on a makeshift radio in an underground subway hideout, candles, warm light, wires',
  'm7a': 'world war trench battlefield in a red desert wasteland, soldiers in green uniforms climbing over sandbags, explosions, barbed wire, smoke, mesas in the background, epic',
  'm7b': '!1girl, adult woman saiyan warrior, wild spiky black hair, fierce confident smirk, scar on cheek, dark navy and brown battle armor, monkey tail, golden energy aura, low angle, desert battlefield and explosions behind her, heroic',
  'm8a': 'crowded harbor at dusk with thousands of refugees waiting on the piers, evacuation shuttles on landing pads, cranes, ocean, giant dark alien battleship hovering over the bay',
  'm8b': '!1girl, little girl and her mother, refugees, faces looking up with hope and tears, orange sunset light, crowded harbor pier, evacuation shuttle rising in the sky behind, emotional, bittersweet',
  'm9a': '!1boy, old army general, grey moustache, cold calculating eyes, green peaked officer cap with gold badge, decorated green uniform with medals, sinister smile, standing in a dark office lit red by a holographic map of earth, ominous',
  'm9b': 'dark secret laboratory corridor with a huge glowing red sealed vault door, warning signs, steam, cables, sinister weapon project, industrial horror atmosphere',
  'm10a': 'city in the snowy north at night, crowds of people evacuating along a highway with lights, a menacing dark figure with a glowing purple aura descending from the sky above, terror, epic',
  'm10b': '!1boy, close-up, alien warlord admiral, pale violet skin, two long curved black horns, cold red eyes, black and gold armored cape with high collar, cruel smile, purple aura, burning snowy city behind him at night, menacing',
  'm11a': 'gigantic alien flagship in low orbit above earth, purple lights, small patrol cruiser approaching, stars, blue planet curve, space opera, epic scale',
  'm11b': '!1boy, alien police inspector, pale blue skin, long pointed ears, short white hair, calm wise eyes, white and black space police uniform with gold badge, side view, piloting a spaceship cockpit, blue planet earth through the window, glowing control panels',
  'm9xa': 'gigantic red armored flying battleship airship with cannon turrets hovering in the sky above a canyon airfield, mechanical warship, red rock canyon below, dusk, searchlights, flak explosions, epic low angle wide shot',
  'm9xb': 'military attack helicopter gunship flying low through a red rock canyon at dusk seen from behind, tracer fire, explosions and soldiers fighting on the canyon floor below, smoke, epic, cinematic',
  'm10xa': 'outer space, giant blue planet earth filling the lower half of the image seen from orbit, huge mechanical space cannon station with glowing purple energy core floating above the planet, alien warships, stars, space opera, epic',
  'm10xb': '!1boy, adult man saiyan warrior, wild spiky black hair, green scouter over one eye, scar, white and dark purple alien battle armor with shoulder pads, monkey tail, fierce grin, blue energy aura, floating in outer space, blue planet earth below, stars, upper body',
  'm12a': 'burning wreckage of a huge alien spaceship crashed in a red desert wasteland, giant crater, smoke columns, purple energy crackling, dusk, apocalyptic, epic wide shot',
  'm12b': '!1boy, close-up face, young japanese soldier private, dirty and bruised face, bandage on forehead, olive green uniform torn, fierce determined eyes, sunrise light, smoke and desert behind, wind in his hair, hope',
}
STYLE_C = 'masterpiece, best quality, very aesthetic, 1990s anime, retro anime screencap, cel shading, detailed face, expressive eyes, dramatic cinematic lighting, '
NEG_C = 'lowres, worst quality, bad quality, text, watermark, signature, logo, speech bubble, letters, jpeg artifacts, blurry, bad anatomy, extra limbs, deformed, bad hands, extra fingers, frame, border, nsfw'
W, H = 1344, 768


def api(path, data=None):
    req = urllib.request.Request(HOST + path, data=data, headers={'Content-Type': 'application/json'} if data else {})
    with urllib.request.urlopen(req, timeout=1200) as r: return r.read()


def workflow(pos, seed, prefix):
    return {
      '1': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'animagine-xl-3.1.safetensors'}},
      '2': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['1', 1], 'text': (STYLE_C + pos[1:]) if pos.startswith('!') else STYLE + pos}},
      '3': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['1', 1], 'text': NEG_C if pos.startswith('!') else NEG}},
      '4': {'class_type': 'EmptyLatentImage', 'inputs': {'width': W, 'height': H, 'batch_size': 1}},
      '5': {'class_type': 'KSampler', 'inputs': {'model': ['1', 0], 'seed': seed, 'steps': 28, 'cfg': 6.0, 'sampler_name': 'euler_ancestral', 'scheduler': 'normal', 'positive': ['2', 0], 'negative': ['3', 0], 'latent_image': ['4', 0], 'denoise': 1}},
      '6': {'class_type': 'VAEDecode', 'inputs': {'samples': ['5', 0], 'vae': ['1', 2]}},
      '7': {'class_type': 'SaveImage', 'inputs': {'images': ['6', 0], 'filename_prefix': prefix}},
    }


def run(wf):
    pid = json.loads(api('/prompt', json.dumps({'prompt': wf}).encode()))['prompt_id']
    while True:
        h = json.loads(api('/history/' + pid))
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error': raise RuntimeError(json.dumps(st)[:3000])
            for node in h[pid]['outputs'].values():
                for im in node.get('images', []):
                    q = urllib.parse.urlencode({'filename': im['filename'], 'subfolder': im['subfolder'], 'type': im['type']})
                    return api('/view?' + q)
        time.sleep(1)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    takes = 2
    for name in (sys.argv[1:] or list(SLIDES)):
        for take in range(takes):
            dst = os.path.join(OUT, f'{name}_{take}.png')
            if os.path.exists(dst): continue
            t0 = time.time(); data = run(workflow(SLIDES[name], 7000 + take * 991 + sum(map(ord, name)), f'dbstory/{name}_{take}'))
            open(dst, 'wb').write(data); print(f'{name} {take}: {time.time() - t0:.0f}s', flush=True)
    print('DONE', flush=True)
