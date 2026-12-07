# Apply the cel clean-up (recolor.py) to every finished AI atlas that has not had it yet.
# Raw AI output is kept in assets/sprites_ai/raw/<k>.png; delete <k>.cel to redo one.
import os, shutil, subprocess, sys
D = 'assets/sprites_ai'; os.makedirs(D + '/raw', exist_ok=True)
for f in sorted(os.listdir(D)):
    if not f.endswith('.done'): continue
    k = f[:-5]; png = f'{D}/{k}.png'; raw = f'{D}/raw/{k}.png'; mark = f'{D}/{k}.cel'
    if os.path.exists(mark) and '--force' not in sys.argv: continue
    if not os.path.exists(mark): shutil.copyfile(png, raw)
    subprocess.check_call([sys.executable, '-I', 'tools/sprites/recolor.py', f'assets/sprites/{k}.png', raw, png])
    open(mark, 'w').close()
