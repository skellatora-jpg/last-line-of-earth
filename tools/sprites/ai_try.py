"""Tuning harness: paint a few frames of one character with several (denoise, cn, end) settings.
usage: python ai_try.py <atlas.png> <key> <outdir> r:c,r:c ...  settings are hard-coded below."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import ai_sprites as A

STYLE = ('pixel art, 16-bit fighting game character sprite, 90s shonen anime style, muscular build, defined muscles, '
         'broad shoulder pad armor, clean cel shading, flat colors, sharp angular eyes, bold black outlines, '
         'full body, solo, simple white background, vibrant colors')
SETS = [(0.72, 0.75, 0.8), (0.9, 0.5, 0.5), (0.95, 0.4, 0.35)]

def main():
    src, key, out = sys.argv[1], sys.argv[2], sys.argv[3]
    cells = [tuple(map(int, s.split(':'))) for s in sys.argv[4].split(',')]
    desc, seed = A.CHARS[key]; atlas = Image.open(src).convert('RGBA'); os.makedirs(out, exist_ok=True)
    neg = A.NEG + ', chibi, mannequin, doll, blob, noisy' + (', breasts, female, 1girl' if '1boy' in desc else '')
    rows = []
    for (dn, cn, end) in SETS:
        row = []
        for (r, c) in cells:
            cell = atlas.crop((c * A.CW, r * A.CH, (c + 1) * A.CW, (r + 1) * A.CH))
            hi, alpha, box = A.prep(cell); name = A.upload(hi, f'try_{key}.png')
            wf = A.workflow(name, f'{desc}, {A.POSE.get(c, "standing")}, {A.VIEW[r]}, {STYLE}', seed, neg, denoise=dn, cn=cn, w=hi.width, h=hi.height)
            wf['10']['inputs']['end_percent'] = end
            g = A.run(wf); row.append(g.resize((int(g.width * 420 / g.height), 420))); print(dn, cn, end, r, c, flush=True)
        rows.append(row)
    W = max(sum(i.width for i in row) for row in rows); sheet = Image.new('RGB', (W, 420 * len(rows)), (255, 255, 255))
    for j, row in enumerate(rows):
        x = 0
        for i in row: sheet.paste(i, (x, j * 420)); x += i.width
    sheet.save(os.path.join(out, f'try_{key}.png'))

main()
