# HUD frame: assets/user_sheets/hud.png with its sample read-outs painted out, so the game can draw live
# values on top (positions are mirrored in index.html #hudframe, in 1344x756 sheet pixels).
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
im = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'user_sheets', 'hud.png')).convert('RGBA')).astype(np.int32)

def fill(x0, y0, x1, y1, ref=None):
    """Paint a box with the panel colour found just inside its left edge (keeps the box's scanline shading)."""
    rx, ry = ref or (x0, (y0 + y1) // 2)
    col = np.median(im[y0:y1, max(0, rx - 2):rx + 1].reshape(-1, 4), axis=0)
    im[y0:y1, x0:x1] = col

def clear(x0, y0, x1, y1): im[y0:y1, x0:x1, 3] = 0

# top-left STAGE / SCORE and top-right TARGET POWER / THREAT text (keep the glowing frames)
fill(66, 62, 314, 116, (64, 88))
fill(1030, 62, 1280, 116, (1029, 88))
# bottom read-outs
fill(288, 639, 403, 684, (286, 660))        # KI digits
fill(617, 650, 795, 699, (614, 674))        # POWER LEVEL digits
fill(670, 723, 797, 735, (668, 729))        # RAGE fill
fill(905, 638, 1002, 674, (903, 656))       # HEALTH digits
fill(905, 706, 1002, 742, (903, 724))       # ARMOR digits
fill(1134, 620, 1234, 647, (1133, 633))     # ammo numbers after "AMMO:"
clear(452, 612, 580, 752)                   # portrait window -> live face
clear(624, 290, 722, 382)                   # baked crosshair
out = Image.fromarray(im.clip(0, 255).astype(np.uint8))
# radar screen -> transparent disc so the live minimap shows through
a = np.asarray(out).copy(); yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
a[((xx - 100) ** 2 + (yy - 657) ** 2) < 57 ** 2, 3] = 0
out = Image.fromarray(a)
os.makedirs(os.path.join(ROOT, 'assets', 'ui_user'), exist_ok=True)
out.save(os.path.join(ROOT, 'assets', 'ui_user', 'hud_frame.png'), optimize=True)
print('hud_frame.png written')
