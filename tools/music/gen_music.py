"""Generate the soundtrack with ACE-Step 1.5 (local, via ComfyUI API). Output: assets/music/<track>_<take>.mp3
usage: python gen_music.py [track ...]"""
import sys, json, time, urllib.request, urllib.parse, os

HOST = 'http://127.0.0.1:8188'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'music')
INST = '[Intro]\n[Instrumental]\n\n[Verse]\n[Instrumental]\n\n[Chorus]\n[Instrumental]\n\n[Guitar Solo]\n[Instrumental]\n\n[Chorus]\n[Instrumental]\n\n[Outro]\n[Instrumental]'
BASE = 'instrumental, no vocals, 90s anime soundtrack, japanese rock, high energy, professional mix, '
TRACKS = {
  'title': (BASE + 'epic heroic anime opening theme, soaring electric guitar lead melody, brass section, driving rock drums, bass guitar, uplifting, adventurous, shounen battle anime', 150, 'D major', 130),
  'war': (BASE + 'fast heavy metal battle music, aggressive chugging palm-muted riffs, shredding guitar solo, double bass drum, distorted bass, intense action, fighting game stage music', 172, 'E minor', 150),
  'boss': (BASE + 'intense symphonic metal boss battle, dramatic choir, orchestral strings and brass stabs, blast beats, heavy distorted guitars, menacing villain theme, epic showdown', 180, 'D minor', 150),
  'final': (BASE + 'epic power metal final battle theme, full orchestra and choir, virtuoso guitar shred, galloping drums, heroic and desperate, climactic last stand, transformation power up', 188, 'F# minor', 160),
  'tense': ('instrumental, no vocals, anime soundtrack, dark tense suspense music, low synth drones, taiko drums, ticking percussion, distorted guitar swells, stealth, danger approaching, cinematic', 96, 'C minor', 140),
  'hope': (BASE + 'triumphant uplifting anime rock, victory theme, melodic twin guitar harmonies, bright major key, hopeful, heroes rising, emotional but powerful', 138, 'G major', 120),
  'menu': ('instrumental, no vocals, 90s anime opening theme song, japanese heavy metal anthem, energetic power metal, fast distorted electric guitar riffs, heroic soaring guitar lead melody, brass stabs, pounding double bass drums, driving bass guitar, shounen martial arts battle anime opening, epic, exciting, professional mix', 152, 'E minor', 120),
  # more metal: extra battle and boss themes, rotated in by the game (audio.js VARIANTS)
  'war2': ('instrumental, no vocals, thrash metal battle music, fast down-picked galloping riffs, tremolo picking, pounding double kick drums, wah guitar solo, raw aggressive energy, video game combat stage, tight professional mix', 190, 'E minor', 130),
  'war3': ('instrumental, no vocals, modern groove metal, heavy syncopated low-tuned chugging riffs, pinch harmonics, breakdown, punchy snare, thick bass guitar, relentless marching momentum, military action game soundtrack, professional mix', 132, 'D minor', 130),
  'boss2': ('instrumental, no vocals, melodic death metal boss battle, harmonized twin lead guitars, fast tremolo riffs, blast beats, dark epic minor melodies, sweeping guitar solo, relentless, menacing final enemy, video game boss theme, professional mix', 184, 'B minor', 130),
  'boss3': ('instrumental, no vocals, power metal boss battle, neoclassical shred guitar, harpsichord and pipe organ, galloping double bass drums, dramatic diminished arpeggios, fast virtuoso solo, grand evil overlord theme, video game soundtrack, professional mix', 176, 'C# minor', 130),
  'boss4': ('instrumental, no vocals, industrial metal boss battle, down-tuned crushing staccato riffs, mechanical pounding drums, distorted synth bass, sirens, slow heavy stomping groove then fast double-time, giant war machine, video game boss theme, professional mix', 148, 'C minor', 130),
  'sad': ('instrumental, no vocals, anime soundtrack, melancholic sad theme, solo piano, emotional strings, gentle clean guitar, loss and sacrifice, tearful farewell', 68, 'A minor', 110),
}


def api(path, data=None):
    req = urllib.request.Request(HOST + path, data=data, headers={'Content-Type': 'application/json'} if data else {})
    with urllib.request.urlopen(req, timeout=1200) as r: return r.read()


def workflow(tags, bpm, key, dur, seed, prefix):
    return {
      '97': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'ace_step_1.5_turbo_aio.safetensors'}},
      '78': {'class_type': 'ModelSamplingAuraFlow', 'inputs': {'model': ['97', 0], 'shift': 3}},
      '94': {'class_type': 'TextEncodeAceStepAudio1.5', 'inputs': {'clip': ['97', 1], 'tags': tags, 'lyrics': INST, 'seed': seed, 'bpm': bpm, 'duration': dur, 'timesignature': '4', 'language': 'en', 'keyscale': key, 'generate_audio_codes': True, 'cfg_scale': 2.0, 'temperature': 0.85, 'top_p': 0.9, 'top_k': 0, 'min_p': 0.0}},
      '47': {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['94', 0]}},
      '98': {'class_type': 'EmptyAceStep1.5LatentAudio', 'inputs': {'seconds': dur, 'batch_size': 1}},
      '3': {'class_type': 'KSampler', 'inputs': {'model': ['78', 0], 'seed': seed, 'steps': 8, 'cfg': 1, 'sampler_name': 'euler', 'scheduler': 'simple', 'positive': ['94', 0], 'negative': ['47', 0], 'latent_image': ['98', 0], 'denoise': 1}},
      '18': {'class_type': 'VAEDecodeAudio', 'inputs': {'samples': ['3', 0], 'vae': ['97', 2]}},
      '106': {'class_type': 'SaveAudioMP3', 'inputs': {'audio': ['18', 0], 'filename_prefix': prefix, 'quality': 'V0'}},
    }


def run(wf):
    pid = json.loads(api('/prompt', json.dumps({'prompt': wf}).encode()))['prompt_id']
    while True:
        h = json.loads(api('/history/' + pid))
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error': raise RuntimeError(json.dumps(st)[:3000])
            for node in h[pid]['outputs'].values():
                for a in node.get('audio', []):
                    q = urllib.parse.urlencode({'filename': a['filename'], 'subfolder': a['subfolder'], 'type': a['type']})
                    return api('/view?' + q)
        time.sleep(1)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:] or list(TRACKS)
    for name in names:
        tags, bpm, key, dur = TRACKS[name]
        for take, seed in enumerate((101, 202)):
            dst = os.path.join(OUT, f'{name}_{take}.mp3')
            if os.path.exists(dst): continue
            t0 = time.time()
            data = run(workflow(tags, bpm, key, dur, seed + sum(map(ord, name)), f'dbmusic/{name}_{take}'))
            open(dst, 'wb').write(data)
            print(f'{name} take {take}: {len(data) // 1024} KB in {time.time() - t0:.0f}s', flush=True)
    print('DONE', flush=True)
