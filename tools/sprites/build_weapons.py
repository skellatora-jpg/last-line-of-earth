# Blender: first-person weapon guide renders (camera = player's eye). These are repainted by ai_weapons.py into
# 2D pixel-art viewmodel sprites. Usage: blender -b -P build_weapons.py -- <outdir> [weapon,...|all]
import bpy, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'out'); ONLY = argv[1].split(',') if len(argv) > 1 and argv[1] != 'all' else None
os.makedirs(OUT, exist_ok=True)
W, H = 1600, 832  # wider than 16:9 so the frame edge never shows on screen

def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def col(h): h = h.lstrip('#'); return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
    sc.render.use_freestyle = True; sc.render.line_thickness_mode = 'ABSOLUTE'; sc.render.line_thickness = 3
    fs = sc.view_layers[0].freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new('L'); ls.select_silhouette = ls.select_border = ls.select_crease = ls.select_contour = True
    ls.linestyle = ls.linestyle or bpy.data.linestyles.new('LS'); ls.linestyle.color = (0.04, 0.03, 0.05); ls.linestyle.thickness = 3
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.6, 0.6, 0.65, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    cam = bpy.data.cameras.new('C'); cam.lens = 24; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; co = bpy.data.objects.new('C', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (0, 0, 0); co.rotation_euler = (math.radians(90), 0, 0)  # the player's eye, looking down the sights axis  # looks +Y
    for rot, e in (((math.radians(55), 0, math.radians(-100)), 3.0), ((math.radians(130), 0, math.radians(80)), 0.5)):
        l = bpy.data.lights.new('S', 'SUN'); l.energy = e; lo = bpy.data.objects.new('S', l); sc.collection.objects.link(lo); lo.rotation_euler = rot
    return sc

MATS = {}
def M(hexc, emis=0, metal=0.2, rough=0.45):
    """toon material: diffuse light quantized into 4 bands, plus a hard specular band for shiny parts"""
    k = (hexc, emis, metal)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(hexc); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs[0])
    base = col(hexc)
    if emis:
        em.inputs[0].default_value = tuple(min(1, c * 1.6 + 0.15) for c in base[:3]) + (1,); MATS[k] = m; return m
    d = N.new('ShaderNodeBsdfDiffuse'); s2r = N.new('ShaderNodeShaderToRGB'); L.new(d.outputs[0], s2r.inputs[0])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'; L.new(s2r.outputs[0], ramp.inputs[0])
    es = ramp.color_ramp.elements; es[0].position = 0; es[0].color = (0.22, 0.2, 0.32, 1); es[1].position = 0.1; es[1].color = (0.5, 0.48, 0.6, 1)
    for pos, v in ((0.3, 0.8), (0.55, 1.0), (0.82, 1.18)): e = es.new(pos); e.color = (v, v, v, 1)
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1
    mul.inputs[6].default_value = base; L.new(ramp.outputs[0], mul.inputs[7])
    if metal >= 0.5:  # hard specular streaks: glossy lobe thresholded and added on top
        gl = N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.28; g2r = N.new('ShaderNodeShaderToRGB'); L.new(gl.outputs[0], g2r.inputs[0])
        gr = N.new('ShaderNodeValToRGB'); gr.color_ramp.interpolation = 'CONSTANT'; L.new(g2r.outputs[0], gr.inputs[0])
        ge = gr.color_ramp.elements; ge[0].position = 0; ge[0].color = (0, 0, 0, 1); ge[1].position = 0.55; ge[1].color = (0.55, 0.52, 0.46, 1)
        add = N.new('ShaderNodeMix'); add.data_type = 'RGBA'; add.blend_type = 'ADD'; add.inputs['Factor'].default_value = 1
        L.new(mul.outputs[2], add.inputs[6]); L.new(gr.outputs[0], add.inputs[7]); mul = add
    # surface wear: posterized noise darkens/lightens small clusters so big areas aren't flat fills
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 34; nz.inputs['Detail'].default_value = 3
    wr = N.new('ShaderNodeValToRGB'); wr.color_ramp.interpolation = 'CONSTANT'; L.new(nz.outputs[0], wr.inputs[0])
    we = wr.color_ramp.elements; we[0].position = 0; we[0].color = (0.84, 0.84, 0.88, 1); we[1].position = 0.36; we[1].color = (1, 1, 1, 1)
    hi = we.new(0.66); hi.color = (1.08, 1.07, 1.03, 1)
    wm = N.new('ShaderNodeMix'); wm.data_type = 'RGBA'; wm.blend_type = 'MULTIPLY'; wm.inputs['Factor'].default_value = 1
    L.new(mul.outputs[2], wm.inputs[6]); L.new(wr.outputs[0], wm.inputs[7]); L.new(wm.outputs[2], em.inputs[0])
    MATS[k] = m; return m

GROUP = []
def put(o, mat, bevel=0.0):
    o.data.materials.append(mat)
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = 3
    bpy.ops.object.shade_smooth() if False else None
    for p in o.data.polygons: p.use_smooth = bevel > 0 or o.get('smooth', False)
    GROUP.append(o); return o
def box(sx, sy, sz, loc, mat, bevel=0.006, rot=(0, 0, 0)):
    if bevel: bevel = max(bevel, min(sx, sy, sz) * 0.16)
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(scale=True); return put(o, mat, bevel)
def cyl(r, l, loc, mat, axis='y', verts=24, bevel=0.003, r2=None):
    rot = {'y': (math.radians(90), 0, 0), 'x': (0, math.radians(90), 0), 'z': (0, 0, 0)}[axis]
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=l, vertices=verts, location=loc, rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=l, vertices=verts, location=loc, rotation=rot)
    o = bpy.context.object; o['smooth'] = True; return put(o, mat, bevel)
def ball(r, loc, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=12); o = bpy.context.object; o.scale = scale; bpy.ops.object.transform_apply(scale=True); o['smooth'] = True; return put(o, mat)
def torus(R, r, loc, mat, axis='y'):
    rot = {'y': (math.radians(90), 0, 0), 'x': (0, math.radians(90), 0), 'z': (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot); o = bpy.context.object; o['smooth'] = True; return put(o, mat)

SLEEVE, GLOVE, SKIN = '#5a6a38', '#2a2420', '#e0a878'
def arm(hand_at, closed=True, sleeve=True):
    """gloved right hand gripping at hand_at, forearm running back to the lower-right edge of the view"""
    hx, hy, hz = hand_at
    elbow = Vector((hx + 0.16, hy - 0.38, hz - 0.22)); wrist = Vector((hx + 0.02, hy - 0.06, hz - 0.03))
    d = wrist - elbow; mid = (wrist + elbow) / 2
    bpy.ops.mesh.primitive_cylinder_add(radius=0.072, depth=d.length, location=mid, vertices=24); o = bpy.context.object
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized()); o['smooth'] = True; put(o, M(SLEEVE if sleeve else GLOVE, rough=0.9))
    cyl(0.078, 0.05, tuple(wrist), M('#3a4a28', rough=0.9), axis='y')  # cuff
    box(0.085, 0.10, 0.085, (hx, hy, hz - 0.01), M(GLOVE, rough=0.8), bevel=0.02)  # palm
    for i in range(4): cyl(0.016, 0.075, (hx - 0.038, hy + 0.035 - i * 0.022, hz - 0.01 - 0.005 * i), M(GLOVE, rough=0.8), axis='x', verts=12)  # fingers wrapped
    cyl(0.017, 0.07, (hx - 0.03, hy + 0.04, hz + 0.035), M(GLOVE, rough=0.8), axis='y', verts=12)  # thumb

# ---- detail greebles (the things a pixel artist draws: seams, rivets, vents, grooves)
SEAM = '#121016'
def seam_top(x, y0, y1, zt, w=0.006):   box(w, y1 - y0, 0.004, (x, (y0 + y1) / 2, zt + 0.001), M(SEAM), 0)
def seam_left(xl, y0, y1, z, h=0.006):  box(0.004, y1 - y0, h, (xl - 0.001, (y0 + y1) / 2, z), M(SEAM), 0)
def ring_left(xl, y, z0, z1):            box(0.004, 0.006, z1 - z0, (xl - 0.001, y, (z0 + z1) / 2), M(SEAM), 0)
def rivet(x, y, z, col='#b8b8c0'):       ball(0.0075, (x, y, z), M(col, metal=0.8))
def vents_left(xl, y0, z, n=4, step=0.03, h=0.03):
    for i in range(n): box(0.006, 0.012, h, (xl - 0.002, y0 + i * step, z), M('#060608'), 0)

def support(at):
    """left (support) hand cupping the fore-end at `at`; forearm runs back to the lower centre of the view"""
    hx, hy, hz = at
    elbow = Vector((hx - 0.06, hy - 0.3, hz - 0.5)); wrist = Vector((hx - 0.02, hy - 0.04, hz - 0.08))
    d = wrist - elbow; mid = (wrist + elbow) / 2
    bpy.ops.mesh.primitive_cylinder_add(radius=0.07, depth=d.length, location=mid, vertices=24); o = bpy.context.object
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized()); o['smooth'] = True; put(o, M(SLEEVE, rough=0.9))
    cyl(0.076, 0.05, tuple(wrist), M('#3a4a28', rough=0.9), axis='y')
    box(0.09, 0.1, 0.06, (hx - 0.01, hy, hz - 0.035), M(GLOVE, rough=0.8), bevel=0.02)          # palm under the fore-end
    for i in range(4): cyl(0.016, 0.06, (hx + 0.035, hy + 0.035 - i * 0.022, hz - 0.005), M(GLOVE, rough=0.8), axis='z', verts=12)  # fingers up the far side
    cyl(0.017, 0.07, (hx - 0.045, hy + 0.02, hz), M(GLOVE, rough=0.8), axis='y', verts=12)       # thumb along the near side
    box(0.05, 0.05, 0.02, (hx - 0.01, hy - 0.01, hz - 0.068), M('#34343c', metal=0.6), 0.006)   # knuckle plate

def rifle():
    O, B, R, Mt = M('#5d6b3a', rough=0.7), M('#4a5060', metal=0.6), M('#b4201c'), M('#8a8c96', metal=0.8, rough=0.3)
    x, z = 0.17, -0.17
    box(0.07, 0.30, 0.11, (x, 0.30, z), O, 0.012)                      # stock
    box(0.075, 0.40, 0.10, (x, 0.62, z + 0.01), B, 0.01)                # receiver
    box(0.012, 0.30, 0.02, (x - 0.038, 0.62, z + 0.03), R, 0.002)       # red stripe
    box(0.07, 0.34, 0.085, (x, 0.98, z + 0.01), O, 0.012)               # handguard
    for i in range(5): box(0.072, 0.03, 0.012, (x, 0.86 + i * 0.06, z + 0.055), B, 0.002)
    cyl(0.017, 0.42, (x, 1.33, z + 0.02), Mt); cyl(0.026, 0.07, (x, 1.55, z + 0.02), B)     # barrel + muzzle brake
    box(0.05, 0.08, 0.20, (x, 0.70, z - 0.12), B, 0.01, rot=(math.radians(-14), 0, 0))       # magazine
    cyl(0.028, 0.24, (x, 0.60, z + 0.10), B); cyl(0.034, 0.03, (x, 0.47, z + 0.10), Mt); cyl(0.034, 0.03, (x, 0.73, z + 0.10), Mt)  # scope
    ball(0.02, (x, 0.48, z + 0.10), M('#40c0ff', emis=2))
    box(0.01, 0.02, 0.04, (x, 1.30, z + 0.06), B)
    # detail: stock grooves + butt pad + rivets, receiver ejection port, handguard seams, mag ribs
    xl = x - 0.035
    for zz in (z - 0.02, z + 0.02): seam_left(xl, 0.2, 0.42, zz)
    box(0.074, 0.03, 0.114, (x, 0.15, z), M('#1a1a1c'), 0.004)
    for yy in (0.22, 0.4): rivet(xl - 0.002, yy, z + 0.035)
    box(0.006, 0.08, 0.03, (x - 0.039, 0.66, z + 0.02), M('#060608'), 0); box(0.004, 0.08, 0.004, (x - 0.04, 0.66, z + 0.036), M('#9a9aa2', metal=0.9), 0)
    seam_left(x - 0.0375, 0.44, 0.82, z - 0.025); seam_top(x, 0.82, 1.14, z + 0.053)
    for yy in (0.86, 0.94, 1.02, 1.1): ring_left(x - 0.035, yy, z - 0.03, z + 0.05)
    for i in range(3): box(0.054, 0.012, 0.012, (x, 0.705 - i * 0.008, z - 0.07 - i * 0.05), M('#3a3a40'), 0, rot=(math.radians(-14), 0, 0))
    support((x, 0.98, z - 0.05))
    arm((x + 0.005, 0.52, z - 0.07))
    return (x, 1.6, z + 0.02)

def scatter():
    D, Br, Wd = M('#4a4e5a', metal=0.6, rough=0.35), M('#c8a050', metal=0.8, rough=0.3), M('#7a4a26', rough=0.8)
    x, z = 0.16, -0.18
    box(0.13, 0.42, 0.14, (x, 0.48, z), D, 0.02)
    for s in (-1, 1): cyl(0.042, 0.62, (x + s * 0.045, 1.0, z + 0.03), D, bevel=0.004); cyl(0.034, 0.02, (x + s * 0.045, 1.315, z + 0.03), M('#0a0a0a'))
    for yb in (0.78, 1.05, 1.27): box(0.19, 0.03, 0.1, (x, yb, z + 0.03), Br, 0.006)
    box(0.09, 0.26, 0.07, (x, 0.95, z - 0.07), Wd, 0.02)
    box(0.07, 0.22, 0.12, (x, 0.22, z - 0.02), Wd, 0.02)
    box(0.03, 0.06, 0.05, (x, 0.40, z + 0.1), Br)
    # detail: brass rivet rows on the receiver, engraved panel, shell loops on the stock, barrel rib
    xl = x - 0.065
    for yy in (0.32, 0.42, 0.52, 0.62): rivet(xl - 0.002, yy, z + 0.045, '#d8a848'); rivet(xl - 0.002, yy, z - 0.045, '#d8a848')
    box(0.004, 0.3, 0.05, (xl - 0.001, 0.47, z), M('#3e3e46', metal=0.6), 0); seam_left(xl - 0.002, 0.32, 0.62, z + 0.026); seam_left(xl - 0.002, 0.32, 0.62, z - 0.026)
    for i in range(4): cyl(0.012, 0.03, (x - 0.037, 0.13 + i * 0.045, z + 0.04), M('#c03020'), axis='z', verts=10)
    box(0.012, 0.5, 0.008, (x, 1.04, z + 0.075), M('#4a4a52', metal=0.7), 0.002)
    for yy in (0.82, 0.9): box(0.092, 0.012, 0.072, (x, yy, z - 0.07), M('#3a2010'), 0)
    support((x, 0.95, z - 0.1))
    arm((x, 0.40, z - 0.09))
    return (x, 1.34, z + 0.03)

def plasma():
    Wh, P, Pg = M('#e4e0d8', rough=0.35, metal=0.5), M('#7a3ab0'), M('#c060ff', emis=6)
    x, z = 0.16, -0.18
    box(0.16, 0.55, 0.17, (x, 0.55, z), Wh, 0.04)
    box(0.20, 0.32, 0.06, (x, 0.52, z + 0.11), P, 0.02)
    cyl(0.085, 0.36, (x, 0.98, z + 0.02), M('#4a2a70', emis=0.6))
    for i in range(3): torus(0.09, 0.016, (x, 0.88 + i * 0.1, z + 0.02), Pg)
    cyl(0.1, 0.12, (x, 1.22, z + 0.02), Wh, r2=0.06); ball(0.045, (x, 1.29, z + 0.02), Pg)
    box(0.05, 0.18, 0.02, (x - 0.085, 0.55, z), Pg, 0.004)
    # detail: casing panel seams, vent slits, rivets, a warning stripe, glowing charge window
    xl = x - 0.08
    for zz in (z - 0.04, z + 0.045): seam_left(xl, 0.3, 0.82, zz)
    ring_left(xl, 0.45, z - 0.085, z + 0.085); ring_left(xl, 0.7, z - 0.085, z + 0.085)
    vents_left(xl, 0.32, z - 0.02, n=4, step=0.028, h=0.045)
    box(0.004, 0.1, 0.03, (xl - 0.002, 0.6, z - 0.055), M('#ffcc20'), 0); 
    for i in range(4): box(0.005, 0.012, 0.03, (xl - 0.003, 0.56 + i * 0.026, z - 0.055), M('#141010'), 0)
    for yy in (0.33, 0.78): rivet(xl - 0.002, yy, z + 0.07, '#9090a0'); rivet(xl - 0.002, yy, z - 0.07, '#9090a0')
    seam_top(x, 0.38, 0.68, z + 0.141); seam_top(x - 0.06, 0.38, 0.68, z + 0.141); seam_top(x + 0.06, 0.38, 0.68, z + 0.141)
    support((x, 0.88, z - 0.08))
    arm((x, 0.42, z - 0.11))
    return (x, 1.3, z + 0.02)

def rail():
    K, Wh, Cy = M('#363a46', metal=0.8, rough=0.2), M('#e8e6e0'), M('#40e0ff', emis=6)
    x, z = 0.16, -0.16
    box(0.06, 0.95, 0.09, (x, 0.80, z), K, 0.01)
    for s in (-1, 1): box(0.014, 0.75, 0.11, (x + s * 0.044, 0.92, z), Wh, 0.004)
    box(0.02, 0.72, 0.022, (x, 0.92, z + 0.058), Cy, 0.003)
    cyl(0.022, 0.26, (x, 0.52, z + 0.09), K); ball(0.02, (x, 0.40, z + 0.09), Cy)
    box(0.07, 0.22, 0.11, (x, 0.28, z - 0.01), K, 0.02)
    cyl(0.026, 0.06, (x, 1.31, z), Wh)
    # detail: segmented rails, rivets, heat-sink fins, grip tape
    for yy in (0.62, 0.78, 0.94, 1.1, 1.24): ring_left(x - 0.052, yy, z - 0.055, z + 0.055)
    for yy in (0.66, 0.86, 1.06): rivet(x - 0.054, yy, z + 0.04, '#40e0ff')
    for i in range(5): box(0.07, 0.008, 0.02, (x, 0.36 + i * 0.022, z - 0.055), M('#2e2e36', metal=0.8), 0)
    for i in range(4): box(0.074, 0.01, 0.114, (x, 0.2 + i * 0.04, z - 0.01), M('#26262c'), 0)
    seam_left(x - 0.03, 0.4, 0.72, z + 0.02)
    support((x, 0.95, z - 0.06))
    arm((x, 0.45, z - 0.08))
    return (x, 1.34, z)

def cannon():
    Wh, G, Rd, Y = M('#e4e0d8', rough=0.35, metal=0.5), M('#c8a030', metal=0.8, rough=0.25), M('#a82a20'), M('#ffd040', emis=5)
    x, z = 0.17, -0.2
    cyl(0.13, 0.58, (x, 0.62, z), Wh, bevel=0.01)
    cyl(0.11, 0.1, (x, 0.95, z), G, bevel=0.006); cyl(0.07, 0.06, (x, 1.0, z), M('#1a1410'))
    ball(0.05, (x, 0.98, z), Y)
    for s in (-1, 1): box(0.03, 0.34, 0.12, (x + s * 0.125, 0.60, z + 0.04), Rd, 0.01)
    box(0.12, 0.24, 0.05, (x, 0.58, z + 0.13), Rd, 0.012)
    # detail: segment rings, rivet ring, vent grille, panel seams on the red plates
    for yy in (0.42, 0.56, 0.72, 0.84): torus(0.131, 0.006, (x, yy, z), M(SEAM))
    for i in range(10):
        a = math.radians(100 + i * 16); rivet(x + math.cos(a) * 0.132, 0.36, z + math.sin(a) * 0.132, '#c8a030')
    for i in range(5): box(0.006, 0.012, 0.07, (x - 0.13, 0.64 + i * 0.025, z - 0.02), M('#060608'), 0)
    seam_left(x - 0.141, 0.45, 0.75, z + 0.04); seam_top(x, 0.48, 0.68, z + 0.156)
    for yy in (0.5, 0.66): rivet(x - 0.142, yy, z + 0.08, '#e8e0d0')
    arm((x + 0.02, 0.3, z - 0.02), sleeve=True)
    return (x, 1.02, z)

def blaster():
    Wh, P, Bl = M('#e4e0d8', rough=0.35, metal=0.5), M('#7a3ab0'), M('#50c8ff', emis=6)
    x, z = 0.16, -0.16
    arm((x, 0.62, z), sleeve=True)
    cyl(0.07, 0.24, (x + 0.01, 0.48, z - 0.02), Wh, bevel=0.01)
    box(0.15, 0.18, 0.04, (x + 0.01, 0.48, z + 0.06), P, 0.012)
    cyl(0.03, 0.03, (x, 0.64, z + 0.05), Wh, axis='z'); ball(0.03, (x, 0.64, z + 0.07), Bl)
    for i in range(2): torus(0.072, 0.01, (x + 0.01, 0.40 + i * 0.16, z - 0.02), Bl)
    # detail: plate seams, rivets, vent slits on the gauntlet
    for yy in (0.44, 0.52): torus(0.0705, 0.004, (x + 0.01, yy, z - 0.02), M(SEAM))
    for yy in (0.42, 0.54): rivet(x - 0.062, yy, z + 0.0, '#c8c0d8'); rivet(x - 0.05, yy, z + 0.03, '#c8c0d8')
    for i in range(3): box(0.006, 0.01, 0.03, (x - 0.064, 0.46 + i * 0.02, z - 0.04), M('#060608'), 0)
    seam_top(x + 0.01, 0.4, 0.56, z + 0.081)
    return (x, 0.7, z + 0.06)

def fit(sc):
    co = sc.camera; bpy.context.view_layer.update()
    R = co.matrix_world.to_3x3().normalized(); Ri = R.transposed()
    pts = [Ri @ (o.matrix_world @ v.co) for o in GROUP for v in o.data.vertices]
    xs = [p.x for p in pts]; ys = [p.y for p in pts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; ew, eh = max(xs) - min(xs), max(ys) - min(ys)
    co.data.ortho_scale = max(ew, eh * W / H) * 1.06
    co.location = R @ Vector((cx, cy, 5)); bpy.context.view_layer.update()

TOE = {}  # approved orientation: straight ahead from the eye, barrels converge on the crosshair. Do not yaw.
OFFS = {}
CHUNK = 1.1  # thicker cross-sections (x/z) for a heavy, chunky silhouette
ALL = {'rifle': rifle, 'scatter': scatter, 'plasma': plasma, 'rail': rail, 'cannon': cannon, 'blaster': blaster}
import json
muzzles = {}
for k, fn in ALL.items():
    if ONLY and k not in ONLY: continue
    sc = reset(); MATS.clear(); GROUP.clear()
    mz = fn()
    bpy.context.view_layer.update()
    from mathutils import Matrix
    grip = Vector((mz[0], 0.5, mz[2] - 0.1))
    Sx = Matrix.Translation(grip) @ Matrix.Diagonal((CHUNK, 1.0, CHUNK, 1.0)) @ Matrix.Translation(-grip)
    for o in GROUP: o.matrix_world = Sx @ o.matrix_world
    mz = tuple(Sx @ Vector(mz))
    off = Vector(OFFS.get(k, (0, 0, 0)))
    for o in GROUP: o.location += off
    mz = Vector(mz) + off
    # toe-in: yaw the muzzle toward the aim line and lift it a touch, pivoting at the grip, so the side of the weapon shows
    from mathutils import Matrix
    piv = Vector(mz); yaw = math.radians(TOE.get(k, 0))
    Mx = Matrix.Translation(piv) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(0), 4, 'X') @ Matrix.Translation(-piv)
    bpy.context.view_layer.update()
    for o in GROUP: o.matrix_world = Mx @ o.matrix_world
    mz = tuple(Mx @ mz)
    # muzzle position in normalized image coords (0..1, y down) for the game's flash sprite
    cam = sc.camera; from bpy_extras.object_utils import world_to_camera_view
    p = world_to_camera_view(sc, cam, Vector(mz)); muzzles[k] = [round(p.x, 4), round(1 - p.y, 4)]
    sc.render.filepath = os.path.join(OUT, f'{k}_guide.png'); bpy.ops.render.render(write_still=True); print('rendered', k, muzzles[k], flush=True)
mf = os.path.join(OUT, 'muzzles.json'); old = json.load(open(mf)) if os.path.exists(mf) else {}
old.update(muzzles); json.dump(old, open(mf, 'w'), indent=1)
