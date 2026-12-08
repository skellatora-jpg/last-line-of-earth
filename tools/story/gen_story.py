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
  'm2a': 'military convoy of green army trucks and tanks driving along a desert canyon highway at dawn, dust clouds, soldiers riding in the back seen from behind, red rock cliffs, smoke on the horizon',
  'm2b': 'massive alien army column marching through a red desert canyon, armored alien soldiers and hover tanks, purple energy lights, dust storm, ominous, seen from a distance on a cliff',
  'm3a': 'dark ruined old city quarter at night, power outage, broken street lamps, a single red distress beacon blinking on top of an apartment building, rain, flashlight beams, eerie',
  'm3b': 'squad of soldiers in green uniforms with flashlights seen from behind walking down a dark flooded alley at night, ruined shrine gate in the distance, rain, tense, cinematic',
  'm4a': 'remote military radio relay base with tall antenna tower alone in vast golden desert sand dunes at sunset, red roofed bunkers, walls, long shadows, epic wide landscape',
  'm4b': 'red military dropship aircraft flying low over desert sand dunes at sunset, sand blowing, soldiers silhouettes at open hatch, motion, cinematic wide shot',
  'm5a': 'military base at night under lockdown, red alarm lights, searchlights sweeping, soldiers running, rain storm, lone figure fleeing into a storm drain, tense, from behind',
  'm5b': 'giant red military robot mech with glowing eye stomping through a rainy industrial rail yard at night, sparks, searchlights, menacing, low angle',
  'm6a': 'occupied futuristic city at night, tall purple alien pylons with glowing energy beams rising from the streets, alien patrol ships hovering, curfew, empty streets, oppressive',
  'm6b': 'resistance fighters hiding in an underground subway tunnel, candles and lamps, maps on the wall, makeshift radios, mixed group of people seen from behind, hopeful, warm light',
  'm7a': 'world war trench battlefield in a red desert wasteland, soldiers in green uniforms climbing over sandbags, explosions, barbed wire, smoke, mesas in the background, epic',
  'm7b': 'woman warrior with long spiky black hair and a monkey tail in battle armor seen from behind standing on a mesa, golden energy aura, desert battlefield below, sunset, heroic, no face',
  'm8a': 'crowded harbor at dusk with thousands of refugees waiting on the piers, evacuation shuttles on landing pads, cranes, ocean, giant dark alien battleship hovering over the bay',
  'm8b': 'evacuation shuttle launching into an orange sunset sky over a burning harbor, engine trails, people watching from the docks seen from behind, bittersweet, cinematic',
  'm9a': 'secret military base built into a mountain at night, red ribbon style banners, searchlights, high fences, snow, ominous fortress, lone figure crouching in the foreground from behind',
  'm9b': 'dark secret laboratory corridor with a huge glowing red sealed vault door, warning signs, steam, cables, sinister weapon project, industrial horror atmosphere',
  'm10a': 'city in the snowy north at night, crowds of people evacuating along a highway with lights, a menacing dark figure with a glowing purple aura descending from the sky above, terror, epic',
  'm10b': 'collapsing skyscrapers in a snowy city, purple energy explosions, a few soldiers seen from behind firing rifles up at the sky, desperate last stand, sparks, embers',
  'm11a': 'gigantic alien flagship in low orbit above earth, purple lights, small patrol cruiser approaching, stars, blue planet curve, space opera, epic scale',
  'm11b': 'interior of an alien spaceship hangar, purple neon, boarding party of three silhouettes seen from behind with weapons drawn, alarms, smoke, cinematic',
  'm12a': 'burning wreckage of a huge alien spaceship crashed in a red desert wasteland, giant crater, smoke columns, purple energy crackling, dusk, apocalyptic, epic wide shot',
  'm12b': 'young soldier in green uniform seen from behind walking toward a smoking crater in the desert, rifle in hand, sunrise behind the clouds, wind, determination, hope',
}
W, H = 1344, 768


def api(path, data=None):
    req = urllib.request.Request(HOST + path, data=data, headers={'Content-Type': 'application/json'} if data else {})
    with urllib.request.urlopen(req, timeout=1200) as r: return r.read()


def workflow(pos, seed, prefix):
    return {
      '1': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'animagine-xl-3.1.safetensors'}},
      '2': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['1', 1], 'text': STYLE + pos}},
      '3': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['1', 1], 'text': NEG}},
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
