# DRAGON BALL: LAST LINE OF EARTH — 3D -> pixel sprite pipeline (Blender 4.2, headless)
# Usage: blender -b -P build_sprites.py -- <outdir> [type1,type2,...] [--test]
# Builds anatomical metaball characters on an armature, poses each animation frame, renders 5 view angles
# with a cel shader + outline, then downsamples/quantizes into a pixel-art atlas PNG per character.
import bpy, math, sys, os, random
import numpy as np
from mathutils import Vector, Euler, Quaternion, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0]) if argv else os.path.join(os.path.dirname(__file__), 'out')
ONLY = argv[1].split(',') if len(argv) > 1 and argv[1] != 'all' else None
TEST = '--test' in argv
os.makedirs(OUT, exist_ok=True)

CW, CH = 120, 136          # final cell size (pixels)
SS = 2                     # supersample factor for rendering
PPM = 46                   # pixels per meter (must match sprites.js)
NROWS = 5
NFRAMES = 20
BLOBK = 1.4   # metaball influence radius gain (visible surface ~0.58 of influence)
HEADK = 1.1   # anime head size boost

# ---------------------------------------------------------------- utils
def srgb2lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def hexcol(h, k=1.0):
    h = h.lstrip('#'); r, g, b = int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255
    return (srgb2lin(min(1, r * k)), srgb2lin(min(1, g * k)), srgb2lin(min(1, b * k)), 1.0)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = CW * SS; sc.render.resolution_y = CH * SS; sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.render.filter_size = 0.8
    try: sc.eevee.taa_render_samples = 4
    except: pass
    # outline via Freestyle
    sc.render.use_freestyle = True; sc.render.line_thickness_mode = 'ABSOLUTE'; sc.render.line_thickness = 1.6
    vl = sc.view_layers[0]; fs = vl.freestyle_settings
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new('L')
    ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = True; ls.select_crease = True; ls.select_contour = True
    if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new('LS')
    ls.linestyle.color = (0.05, 0.03, 0.05); ls.linestyle.thickness = 1.6
    world = bpy.data.worlds.new('W'); sc.world = world; world.color = (0.16, 0.16, 0.18)
    # camera (orthographic, looking +Y, character faces -Y)
    cam = bpy.data.cameras.new('Cam'); cam.type = 'ORTHO'; cam.ortho_scale = CH / PPM
    co = bpy.data.objects.new('Cam', cam); sc.collection.objects.link(co); sc.camera = co
    h = CH / PPM; cz = h / 2 - 6 / PPM
    co.location = (0, -20, cz + 20 * math.tan(math.radians(5))); co.rotation_euler = (math.radians(85), 0, 0)
    # key light (fixed relative to camera so lighting is consistent across view angles)
    ld = bpy.data.lights.new('Sun', 'SUN'); ld.energy = 4.6; lo = bpy.data.objects.new('Sun', ld); sc.collection.objects.link(lo)
    lo.rotation_euler = (math.radians(50), math.radians(-35), math.radians(-25))
    return sc

MATS = {}
def toon(name, hexc, emis=False):
    key = name + hexc
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(key); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    if emis:
        em.inputs['Color'].default_value = hexcol(hexc); em.inputs['Strength'].default_value = 1.0
    else:
        d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (1, 1, 1, 1)
        s2r = nt.nodes.new('ShaderNodeShaderToRGB'); bw = nt.nodes.new('ShaderNodeRGBToBW')
        ramp = nt.nodes.new('ShaderNodeValToRGB'); cr = ramp.color_ramp; cr.interpolation = 'CONSTANT'
        cr.elements[0].position = 0.0; cr.elements[0].color = hexcol(hexc, 0.55)
        cr.elements[1].position = 0.3; cr.elements[1].color = hexcol(hexc, 1.0)
        e3 = cr.elements.new(0.72); e3.color = hexcol(hexc, 1.22)
        nt.links.new(d.outputs[0], s2r.inputs[0]); nt.links.new(s2r.outputs[0], bw.inputs[0]); nt.links.new(bw.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    MATS[key] = m; return m

# ---------------------------------------------------------------- armature
BONES = {
    # name: (head, tail, parent)
    'root': ((0, 0, 0), (0, 0.3, 0), None),
    'hips': ((0, 0, 0.96), (0, 0, 1.08), 'root'),
    'spine': ((0, 0, 1.08), (0, 0, 1.3), 'hips'),
    'chest': ((0, 0, 1.3), (0, 0, 1.55), 'spine'),
    'neck': ((0, 0, 1.55), (0, 0, 1.65), 'chest'),
    'head': ((0, 0, 1.65), (0, 0, 1.92), 'neck'),
}
for s, x in (('L', 1), ('R', -1)):
    BONES['upperarm.' + s] = ((0.2 * x, 0, 1.49), (0.27 * x, 0.0, 1.21), 'chest')
    BONES['forearm.' + s] = ((0.27 * x, 0.0, 1.21), (0.31 * x, -0.02, 0.97), 'upperarm.' + s)
    BONES['hand.' + s] = ((0.31 * x, -0.02, 0.97), (0.32 * x, -0.03, 0.87), 'forearm.' + s)
    BONES['thigh.' + s] = ((0.1 * x, 0, 0.96), (0.11 * x, 0.01, 0.52), 'hips')
    BONES['shin.' + s] = ((0.11 * x, 0.01, 0.52), (0.12 * x, 0.03, 0.09), 'thigh.' + s)
    BONES['foot.' + s] = ((0.12 * x, 0.03, 0.09), (0.12 * x, -0.13, 0.03), 'shin.' + s)

def make_armature(sc):
    ad = bpy.data.armatures.new('Rig'); ao = bpy.data.objects.new('Rig', ad); sc.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    for n, (h, t, p) in BONES.items():
        b = ad.edit_bones.new(n); b.head = h; b.tail = t
        if p: b.parent = ad.edit_bones[p]; b.use_connect = False
    # consistent roll: X axis points to world +X for every bone
    for b in ad.edit_bones: b.align_roll(Vector((0, -1, 0))) if n else None
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ao.pose.bones: pb.rotation_mode = 'XYZ'
    return ao

def parent_to_bone(obj, rig, bone):
    bpy.context.view_layer.update()  # matrix_world is stale right after setting loc/rot
    mw = obj.matrix_world.copy()
    obj.parent = rig; obj.parent_type = 'BONE'; obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = mw

# ---------------------------------------------------------------- metaball families -> skinned meshes
# blob() records ellipsoid "muscles" per material family; finalize_blobs() builds one metaball per family at
# rest pose, converts it to a mesh and skins it to the rig with weights derived from each blob's field.
BLOBS = {}
FAM = {}
def blob(sc, rig, fam, mat, bone, co, r, size=(1, 1, 1), rot=(0, 0, 0), stiff=2.0):
    BLOBS.setdefault(fam, {'mat': mat, 'els': []})['els'].append((bone, Vector(co), r, Vector(size), Euler([math.radians(a) for a in rot]), stiff))

def finalize_blobs(sc, rig):
    bone_names = [b.name for b in rig.data.bones]
    for fam, F in BLOBS.items():
        mb = bpy.data.metaballs.new(fam); mb.resolution = 0.02; mb.render_resolution = 0.02; mb.threshold = 0.6
        o = bpy.data.objects.new(fam, mb); sc.collection.objects.link(o)
        for (bone, co, r, size, rot, stiff) in F['els']:
            e = mb.elements.new(); e.type = 'ELLIPSOID'; e.co = co; e.radius = r * BLOBK
            e.size_x, e.size_y, e.size_z = size.x, size.y, size.z
            e.rotation = rot.to_quaternion(); e.stiffness = stiff
        bpy.context.view_layer.update()
        for ob in bpy.context.selected_objects: ob.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH')
        me = bpy.context.active_object; me.data.materials.clear(); me.data.materials.append(F['mat'])
        bpy.ops.object.shade_smooth()
        # weights from blob fields
        verts = np.array([v.co[:] for v in me.data.vertices], dtype=np.float64); print("FAMILY", fam, me.name, me.type, len(verts), flush=True)
        if len(verts) == 0: continue
        W = {}
        for (bone, co, r, size, rot, stiff) in F['els']:
            inv = np.array(rot.to_matrix().inverted())
            loc = (verts - np.array(co[:])) @ inv.T
            ax = np.array([size.x, size.y, size.z]) * r * BLOBK * 0.95
            d2 = ((loc / ax) ** 2).sum(axis=1)
            w = np.clip(1 - d2, 0, None) ** 2
            W[bone] = W.get(bone, 0) + w
        tot = sum(W.values()) + 1e-9
        for bone, w in W.items():
            vg = me.vertex_groups.new(name=bone); wn = w / tot
            idx = np.nonzero(wn > 0.02)[0]
            for i in idx: vg.add([int(i)], float(wn[i]), 'REPLACE')
        # vertices with no influence: bind to nearest blob's bone
        zero = np.nonzero(tot < 1e-6)[0]
        if len(zero):
            for i in zero:
                best = min(F['els'], key=lambda e: (Vector(verts[i]) - e[1]).length)
                me.vertex_groups[best[0]].add([int(i)], 1.0, 'REPLACE')
        mod = me.modifiers.new('rig', 'ARMATURE'); mod.object = rig
        me.parent = rig
    BLOBS.clear()

def mesh_obj(sc, rig, bone, mesh_fn, mat, loc, rot=(0, 0, 0), scale=(1, 1, 1)):
    mesh_fn(); o = bpy.context.active_object
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]; o.scale = scale
    o.data.materials.clear(); o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    parent_to_bone(o, rig, bone); return o

def cone(r1=0.05, depth=0.2, verts=6): return lambda: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=0.0, depth=depth)
def sphere(r=0.1, seg=12): return lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2 + 1, radius=r)
def cube(s=1.0): return lambda: bpy.ops.mesh.primitive_cube_add(size=s)
def cyl(r=0.05, d=0.2, v=12): return lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=v, radius=r, depth=d)
def torus(R=0.15, r=0.03): return lambda: bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=16, minor_segments=6)

# ---------------------------------------------------------------- body builder
def build_body(sc, rig, L):
    """L = look dict. Families: skin, suit, pants, armor, pads, boots, gloves, hair, etc."""
    bulk = L.get('bulk', 1.0); fem = L.get('female', False)
    m = {k: toon(k, v) for k, v in L['colors'].items()}
    def M(region): return L['regions'].get(region, 'skin')
    def F(region): return 'F_' + M(region)
    def mat(region): return m[M(region)]
    sh = 0.86 if fem else 1.0
    b = bulk
    # --- torso
    tf, tm = F('torso'), mat('torso')
    blob(sc, rig, tf, tm, 'hips', (0, 0.0, 1.0), 0.17 * b * (1.12 if fem else 1), (1.25, 0.85, 0.8))           # pelvis
    blob(sc, rig, tf, tm, 'spine', (0, 0.0, 1.17), 0.15 * b, (1.05 * (0.82 if fem else 1), 0.8, 0.9))          # waist/abs
    blob(sc, rig, tf, tm, 'chest', (0, 0.0, 1.38), 0.19 * b * sh, (1.38, 0.85, 0.9))                              # ribcage
    for x in (1, -1):
        blob(sc, rig, tf, tm, 'chest', (0.085 * x * b, -0.08, 1.4), 0.1 * b * sh, (1.1, 0.6, 0.8))               # pecs
        blob(sc, rig, tf, tm, 'chest', (0.14 * x * b * sh, 0.03, 1.32), 0.1 * b, (0.8, 0.9, 1.4))                 # lats
        blob(sc, rig, tf, tm, 'hips', (0.08 * x, 0.08, 0.95), 0.1 * b, (1, 0.9, 1))                              # glutes
        if fem: blob(sc, rig, tf, tm, 'chest', (0.07 * x, -0.07, 1.38), 0.07, (1, 0.9, 0.9))
    for z in (1.08, 1.17, 1.26):
        blob(sc, rig, tf, tm, 'spine' if z < 1.3 else 'chest', (0, -0.08 * b, z), 0.06 * b, (1.5, 0.6, 0.7))         # abs
    blob(sc, rig, tf, tm, 'chest', (0, 0.02, 1.52), 0.12 * b, (1.9 * sh, 0.85, 0.65))                             # traps
    # --- neck & head
    hm = mat('head'); hf = F('head')
    blob(sc, rig, hf, hm, 'neck', (0, 0.0, 1.6), 0.07 * (1 + (b - 1) * 0.6), (1, 1, 1.4))
    hs = L.get('headScale', 1.0) * HEADK
    blob(sc, rig, hf, hm, 'head', (0, 0.0, 1.76 * 1 + 0.0), 0.12 * hs, (0.95, 1.05, 1.15))                   # cranium
    blob(sc, rig, hf, hm, 'head', (0, -0.04 * hs, 1.70), 0.085 * hs, (0.85, 0.9, 0.9))                         # jaw
    blob(sc, rig, hf, hm, 'head', (0, -0.1 * hs, 1.735), 0.022 * hs, (1, 1, 1.2), stiff=3)                     # nose
    if not L.get('noEars'):
        for x in (1, -1): blob(sc, rig, hf, hm, 'head', (0.11 * x * hs, 0.0, 1.74), 0.03 * hs, (0.6, 1, 1.3))
    # --- arms
    for s, x in (('L', 1), ('R', -1)):
        af, am = F('arms') + s, mat('arms')
        blob(sc, rig, af, am, 'upperarm.' + s, (0.235 * x * sh * b ** 0.5, 0.0, 1.47), 0.122 * b, (1, 1, 1.05))  # deltoid
        blob(sc, rig, af, am, 'upperarm.' + s, (0.25 * x * sh * b ** 0.4, -0.03, 1.32), 0.097 * b, (0.95, 1, 1.35))  # bicep
        blob(sc, rig, af, am, 'upperarm.' + s, (0.255 * x * sh * b ** 0.4, 0.035, 1.3), 0.085 * b, (0.9, 0.9, 1.4))  # tricep
        ff, fm = F('forearms') + s, mat('forearms')
        blob(sc, rig, ff, fm, 'forearm.' + s, (0.285 * x * sh * b ** 0.4, -0.01, 1.14), 0.084 * b, (1, 1, 1.4))   # forearm
        blob(sc, rig, ff, fm, 'forearm.' + s, (0.3 * x * sh * b ** 0.4, -0.015, 1.02), 0.055 * b, (1, 1, 1.4))
        hf2, hm2 = F('hands') + s, mat('hands')
        blob(sc, rig, hf2, hm2, 'hand.' + s, (0.315 * x * sh * b ** 0.4, -0.025, 0.92), 0.06 * b, (0.85, 1.1, 1.0))  # fist
        # --- legs
        lf, lm = F('legs') + s, mat('legs')
        blob(sc, rig, lf, lm, 'thigh.' + s, (0.105 * x, -0.01, 0.82), 0.128 * b, (1, 1.05, 1.3))                   # quad
        blob(sc, rig, lf, lm, 'thigh.' + s, (0.108 * x, -0.02, 0.66), 0.095 * b, (1, 1, 1.3))
        blob(sc, rig, lf, lm, 'thigh.' + s, (0.11 * x, 0.04, 0.76), 0.09 * b, (0.9, 0.9, 1.4))                    # hamstring
        blob(sc, rig, lf, lm, 'shin.' + s, (0.112 * x, 0.0, 0.5), 0.07 * b, (1, 1, 1))                             # knee
        sf, sm = F('shins') + s, mat('shins')
        blob(sc, rig, sf, sm, 'shin.' + s, (0.115 * x, 0.05, 0.38), 0.092 * b, (0.95, 1, 1.45))                  # calf
        blob(sc, rig, sf, sm, 'shin.' + s, (0.118 * x, 0.02, 0.22), 0.06 * b, (1, 1, 1.5))
        ft, fmat = F('feet') + s, mat('feet')
        blob(sc, rig, ft, fmat, 'foot.' + s, (0.12 * x, -0.04, 0.06), 0.065 * b, (0.9, 1.7, 0.7))                  # foot
    return m

def add_boots(sc, rig, L, col):
    m = toon('boot', col)
    for s, x in (('L', 1), ('R', -1)):
        blob(sc, rig, 'F_boot' + s, m, 'shin.' + s, (0.117 * x, 0.02, 0.28), 0.078 * L.get('bulk', 1), (1, 1.05, 2.3))
        blob(sc, rig, 'F_boot' + s, m, 'foot.' + s, (0.12 * x, -0.05, 0.065), 0.066 * L.get('bulk', 1), (1, 1.8, 0.8))
        blob(sc, rig, 'F_boot' + s, m, 'shin.' + s, (0.117 * x, 0.0, 0.43), 0.075 * L.get('bulk', 1), (1.15, 1.15, 0.45))  # top cuff
def add_gloves(sc, rig, L, col, cuff=True):
    m = toon('glove', col); b = L.get('bulk', 1); sh = 0.86 if L.get('female') else 1
    for s, x in (('L', 1), ('R', -1)):
        blob(sc, rig, 'F_glove' + s, m, 'hand.' + s, (0.315 * x * sh * b ** 0.4, -0.025, 0.92), 0.068 * b, (0.9, 1.15, 1.05))
        if cuff: blob(sc, rig, 'F_glove' + s, m, 'forearm.' + s, (0.3 * x * sh * b ** 0.4, -0.015, 1.0), 0.065 * b, (1.1, 1.1, 0.9))
def add_wristbands(sc, rig, L, col):
    m = toon('wrist', col); b = L.get('bulk', 1); sh = 0.86 if L.get('female') else 1
    for s, x in (('L', 1), ('R', -1)): blob(sc, rig, 'F_wrist' + s, m, 'forearm.' + s, (0.3 * x * sh * b ** 0.4, -0.015, 1.03), 0.068 * b, (1.05, 1.05, 1.2))

def add_battle_armor(sc, rig, L, body, pads=None, flaps=True, strapless=False):
    """Frieza Force / Saiyan style battle armor: smooth chest plate + hip flaps + shoulder pads."""
    b = L.get('bulk', 1); sh = 0.86 if L.get('female') else 1; m = toon('armor', body)
    blob(sc, rig, 'F_armor', m, 'chest', (0, -0.03, 1.41), 0.19 * b * sh, (1.38, 0.82, 0.85))     # chest plate
    blob(sc, rig, 'F_armor', m, 'chest', (0, 0.0, 1.5), 0.14 * b * sh, (1.95, 0.9, 0.5))           # broad shoulder line
    blob(sc, rig, 'F_armor', m, 'spine', (0, -0.04, 1.25), 0.15 * b, (1.12, 0.88, 0.75))           # belly plate
    blob(sc, rig, 'F_armor', m, 'chest', (0, 0.06, 1.39), 0.17 * b * sh, (1.28, 0.78, 1.0))        # back plate
    if flaps:
        for x in (1, -1):
            blob(sc, rig, 'F_armorflap' + ('L' if x > 0 else 'R'), m, 'hips', (0.13 * x * b, -0.02, 0.98), 0.09 * b, (1.1, 1.2, 1.3), rot=(0, 15 * x, 0))
    if pads:
        pm = toon('pads', pads)
        for s, x in (('L', 1), ('R', -1)):
            blob(sc, rig, 'F_pads' + s, pm, 'chest', (0.27 * x * b * sh, 0.0, 1.54), 0.11 * b, (1.6, 1.35, 0.45), rot=(0, -28 * x, 0))
def add_scouter(sc, rig, col='#30ff70'):
    mesh_obj(sc, rig, 'head', cube(0.04), toon('scouterBody', '#d8d8d8'), (0.115, 0.0, 1.77), scale=(0.8, 1.6, 1.6))
    mesh_obj(sc, rig, 'head', cube(0.04), toon('scouterArm', '#d8d8d8'), (0.1, -0.07, 1.785), scale=(0.4, 2.8, 0.35))
    mesh_obj(sc, rig, 'head', cube(0.05), toon('scouterLens', col, emis=True), (0.065, -0.135, 1.78), scale=(1.0, 0.15, 0.8))
def add_face(sc, rig, L):
    hs = L.get('headScale', 1.0); eyecol = L.get('eyes', '#101010')
    white = toon('eyeW', '#f8f8f8', emis=True); pup = toon('eyeP' + eyecol, eyecol, emis=True); brow = toon('brow', L.get('browCol', '#1a1010'), emis=True)
    for x in (1, -1):
        if L.get('visor'): break
        mesh_obj(sc, rig, 'head', sphere(0.022, 10), white, (0.042 * x * hs, -0.105 * hs, 1.765), scale=(1.15, 0.35, 0.75))
        mesh_obj(sc, rig, 'head', sphere(0.012, 8), pup, (0.038 * x * hs, -0.113 * hs, 1.765), scale=(0.8, 0.35, 1.0))
        mesh_obj(sc, rig, 'head', cube(0.05), brow, (0.045 * x * hs, -0.108 * hs, 1.79), rot=(0, 18 * x if L.get('angry', True) else -5 * x, 0), scale=(0.9, 0.12, 0.18))
    mesh_obj(sc, rig, 'head', cube(0.04), toon('mouth', '#401818', emis=True), (0, -0.106 * hs, 1.692), scale=(0.7, 0.1, 0.12))

def add_hair(sc, rig, L):
    H = L.get('hair');
    if not H: return
    col = H['color']; m = toon('hair', col); style = H['style']; hs = L.get('headScale', 1.0)
    rnd = random.Random(H.get('seed', 7))
    c = Vector((0, 0.01, 1.79))
    # skull cap
    blob(sc, rig, 'F_hair', m, 'head', (0, 0.015, 1.8 * 1.0 + 0.012), 0.125 * hs, (1.0, 1.05, 0.95))
    if style == 'spiky' or style == 'long':
        n = 16 if style == 'spiky' else 22
        for i in range(n):
            # distribute over upper/back hemisphere, bias upward & back
            u = rnd.uniform(-1, 1); a = rnd.uniform(-2.3, 2.3)
            up = rnd.uniform(0.25, 1.0)
            d = Vector((math.sin(a) * 0.9, 0.35 + math.cos(a) * 0.55 * (1 if abs(a) > 1.3 else 0.4), up)).normalized()
            if style == 'long' and i > 9: d = Vector((rnd.uniform(-0.5, 0.5), 1.0, rnd.uniform(-1.6, -0.3))).normalized()
            if abs(a) < 0.6 and i < 4: d = Vector((rnd.uniform(-0.6, 0.6), -0.55, rnd.uniform(0.2, 0.8))).normalized()  # bangs
            length = rnd.uniform(0.22, 0.38) * H.get('len', 1.0) * (2.2 if style == 'long' and i > 9 else 1)
            base = c + d * 0.07 * hs
            q = Vector((0, 0, 1)).rotation_difference(d)
            o = mesh_obj(sc, rig, 'head', cone(rnd.uniform(0.055, 0.085) * hs, length, 5), m, base + d * length * 0.45)
            o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q
    elif style == 'short':
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.0, 1.835), 0.12 * hs, (1.05, 1.1, 0.7))
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.06, 1.77), 0.11 * hs, (1.0, 0.8, 1.0))
        for i in range(5):
            x = (i - 2) * 0.035; mesh_obj(sc, rig, 'head', cone(0.035, 0.08, 4), m, (x, -0.085, 1.84), rot=(-110, 0, 0))
    elif style == 'pony':
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.0, 1.835), 0.12 * hs, (1.05, 1.1, 0.75))
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.06, 1.75), 0.115 * hs, (1.05, 0.85, 1.1))
        for i in range(3): blob(sc, rig, 'F_hair', m, 'head', (0, 0.15 + i * 0.03, 1.74 - i * 0.09), 0.06, (0.9, 0.9, 1.4))
        for i in range(4): mesh_obj(sc, rig, 'head', cone(0.04, 0.1, 4), m, ((i - 1.5) * 0.045, -0.09, 1.82), rot=(-120, 0, (i - 1.5) * 8))
    elif style == 'mohawk':
        for i in range(6): mesh_obj(sc, rig, 'head', cone(0.035, 0.16, 4), m, (0, -0.06 + i * 0.035, 1.9), rot=(-30 + i * 14, 0, 0))
    elif style == 'topknot':
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.03, 1.82), 0.115 * hs, (1.0, 1.0, 0.8))
        blob(sc, rig, 'F_hair', m, 'head', (0, 0.04, 1.93), 0.05, (1, 1, 1))

def add_rifle(sc, rig):
    g = toon('gun', '#2a2a30'); g2 = toon('gun2', '#5a5a62'); r = toon('gunR', '#a02018')
    x = -0.315
    mesh_obj(sc, rig, 'hand.R', cube(1), g, (x, -0.04, 0.78), scale=(0.05, 0.085, 0.5))      # receiver
    mesh_obj(sc, rig, 'hand.R', cube(1), g2, (x, -0.04, 0.42), scale=(0.035, 0.035, 0.3))    # barrel
    mesh_obj(sc, rig, 'hand.R', cube(1), g, (x, -0.04, 1.08), scale=(0.045, 0.07, 0.16))     # stock
    mesh_obj(sc, rig, 'hand.R', cube(1), r, (x, -0.1, 0.72), scale=(0.03, 0.06, 0.1))        # magazine (red)
def add_blaster(sc, rig):
    mesh_obj(sc, rig, 'forearm.R', cyl(0.06, 0.2), toon('blaster', '#e0dce8'), (-0.3, -0.02, 1.02))
    mesh_obj(sc, rig, 'forearm.R', cyl(0.03, 0.05), toon('blasterG', '#40e0ff', emis=True), (-0.3, -0.03, 0.91))
def add_cannon(sc, rig):
    mesh_obj(sc, rig, 'forearm.R', cyl(0.1, 0.42), toon('cannon', '#4a4a55'), (-0.31, -0.03, 0.98))
    mesh_obj(sc, rig, 'forearm.R', cyl(0.06, 0.06), toon('cannonG', '#ff8030', emis=True), (-0.315, -0.035, 0.76))

# ---------------------------------------------------------------- character recipes
def R(torso='suit', arms='suit', forearms=None, hands='skin', legs='suit', shins=None, feet='suit', head='skin'):
    return {'torso': torso, 'arms': arms, 'forearms': forearms or arms, 'hands': hands, 'legs': legs, 'shins': shins or legs, 'feet': feet, 'head': head}

LOOKS = {
    'ffSoldier': dict(colors={'skin': '#9a86c0', 'suit': '#24161a'}, regions=R(arms='skin'), armor=('#3c3c48', '#e0622a'), boots='#3c3c48', gloves='#3c3c48', helmet='#3c3c48', visor='#ff9a30', weapon='blaster', hair=None, bulk=1.05),
    'ffHeavy': dict(colors={'skin': '#b8805a', 'suit': '#2a2420'}, regions=R(arms='skin'), armor=('#4a3c30', '#d0b040'), boots='#4a3c30', gloves='#4a3c30', weapon='cannon', bulk=1.55, horns=True, hair=None),
    'ffElite': dict(colors={'skin': '#5ad0d0', 'suit': '#14141e'}, regions=R(arms='suit'), armor=('#262632', '#40d0ff'), boots='#262632', gloves='#262632', visor='#40e0ff', weapon='none', hair={'style': 'mohawk', 'color': '#f0f0f0'}, cape='#1a3a5a', bulk=1.1),
    'saibaman': dict(colors={'skin': '#d88a3a'}, regions=R('skin', 'skin', hands='skin', legs='skin', feet='skin'), headScale=1.2, bulk=0.95, weapon='none', noEars=True, eyes='#fff040', spore=('#7a2a8a', '#f0e070')),
    'rrTrooper': dict(colors={'skin': '#f0c8a0', 'suit': '#5a6a3a'}, regions=R(), boots='#2a2a20', gloves='#3a3020', helmet='#4a5a2a', goggles=True, armband='#c01818', vest='#6a7a44', weapon='rifle', bulk=1.0),
    'rrRobot': dict(robot=True, weapon='cannon'),
    'gpOfficer': dict(colors={'skin': '#80c0f0', 'suit': '#18181e'}, regions=R(), chestPanel='#f4f4f4', boots='#f4f4f4', gloves='#f4f4f4', helmet='#f4f4f4', visor='#1a2a4a', weapon='blaster', bulk=1.0),
    'resistance': dict(colors={'skin': '#c89070', 'suit': '#3a4a6a', 'jacket': '#7a4a2a'}, regions=R(torso='jacket', arms='jacket', forearms='skin'), boots='#2a2018', bandana='#d04020', hair={'style': 'short', 'color': '#2a1a10'}, weapon='rifle', bulk=1.0),
    'saiyan': dict(colors={'skin': '#e8b890', 'suit': '#2a1a2a'}, regions=R(arms='skin'), armor=('#34343e', '#c8a060'), boots='#34343e', gloves='#c8a060', wrist='#c8a060', hair={'style': 'pony', 'color': '#c83030'}, weapon='none', female=True, bulk=1.05),
    'namekian': dict(colors={'skin': '#6a8ab8', 'suit': '#2a4a5a', 'shoe': '#5a3a2a'}, regions=R(arms='skin', feet='shoe'), sash='#c8a040', cape='#d8c8a0', fins='#3a5a8a', weapon='none', noEars=True, bulk=1.05),
    'civilian': dict(colors={'skin': '#f0c8a0', 'suit': '#c04040', 'pants': '#3a4a6a', 'shoe': '#3a3030'}, regions=R(arms='skin', forearms='skin', legs='pants', feet='shoe'), hair={'style': 'short', 'color': '#8a5a2a'}, weapon='none', angry=False, bulk=0.9),
    # bosses / heroes
    'kragg': dict(colors={'skin': '#9a5a3a', 'suit': '#2a2030'}, regions=R(arms='skin'), armor=('#4a3a30', '#c06020'), boots='#4a3a30', wrist='#c06020', horns=True, weapon='none', bulk=1.75, hair=None),
    'nyx': dict(colors={'skin': '#40d0c0', 'suit': '#1a1030'}, regions=R(arms='suit'), armor=('#2a2034', '#e02a80'), boots='#e02a80', gloves='#2a2034', hair={'style': 'pony', 'color': '#f0f0ff'}, weapon='none', female=True, eyes='#ff40a0', bulk=1.0),
    'zorvath': dict(colors={'skin': '#7a3aa0', 'suit': '#120818'}, regions=R(arms='skin'), armor=('#1a1a1a', '#a02020'), boots='#1a1a1a', gloves='#1a1a1a', horns=True, cape='#200a30', eyes='#ff2020', weapon='none', bulk=1.3, hair=None),
    'voss': dict(colors={'skin': '#f8d8b8', 'suit': '#5a6a3a'}, regions=R(), boots='#2a2a20', gloves='#3a3020', armband='#c01818', vest='#6a7a44', hair={'style': 'pony', 'color': '#b03018'}, eyes='#205030', weapon='rifle', female=True, bulk=1.0),
    'kenji': dict(colors={'skin': '#f0c8a0', 'suit': '#5a6a3a'}, regions=R(), boots='#2a2a20', gloves='#3a3020', armband='#c01818', vest='#6a7a44', hair={'style': 'spiky', 'color': '#2a2028', 'len': 0.6, 'seed': 3}, weapon='rifle', bulk=1.0),
    'hollis': dict(colors={'skin': '#e8b890', 'suit': '#3a4a2a'}, regions=R(), boots='#1a1a14', gloves='#1a1a14', cap='#3a4a2a', eyepatch=True, mustache='#c8c8c8', vest='#3a4a2a', medals=True, weapon='none', angry=True, bulk=1.15),
    'quarro': dict(colors={'skin': '#80c0f0', 'suit': '#18181e'}, regions=R(), chestPanel='#f4f4f4', boots='#f4f4f4', gloves='#f4f4f4', hair={'style': 'mohawk', 'color': '#f0f0f0'}, eyes='#c02020', weapon='blaster', bulk=1.0),
    'linshui': dict(colors={'skin': '#e8c0a0', 'suit': '#2a5aa0'}, regions=R(arms='suit', forearms='skin'), sash='#202020', boots='#202020', hair={'style': 'topknot', 'color': '#c8c8c8'}, mustache='#c8c8c8', weapon='none', bulk=0.95),
    'dot': dict(colors={'skin': '#f8d8b8', 'suit': '#d07030', 'pants': '#3a3a4a', 'shoe': '#c02020'}, regions=R(forearms='skin', legs='pants', feet='shoe'), hair={'style': 'pony', 'color': '#ff70a0'}, goggles=True, weapon='none', female=True, angry=False, bulk=0.85, headScale=1.08),
}

def build_robot(sc, rig):
    a = toon('rb', '#9a9aa0'); d = toon('rbd', '#4a4a52'); r = toon('rbr', '#b02020'); e = toon('rbe', '#ff2020', emis=True)
    mesh_obj(sc, rig, 'chest', cube(1), r, (0, 0, 1.36), scale=(0.62, 0.42, 0.48))
    mesh_obj(sc, rig, 'spine', cube(1), d, (0, 0, 1.12), scale=(0.4, 0.3, 0.24))
    mesh_obj(sc, rig, 'hips', cube(1), a, (0, 0, 0.98), scale=(0.44, 0.32, 0.16))
    mesh_obj(sc, rig, 'head', cube(1), a, (0, 0, 1.76), scale=(0.26, 0.26, 0.24))
    mesh_obj(sc, rig, 'head', cube(1), e, (0, -0.135, 1.77), scale=(0.2, 0.02, 0.05))
    mesh_obj(sc, rig, 'head', cyl(0.01, 0.15), d, (0.1, 0, 1.95))
    for s, x in (('L', 1), ('R', -1)):
        mesh_obj(sc, rig, 'chest', sphere(0.13), a, (0.34 * x, 0, 1.5))
        mesh_obj(sc, rig, 'upperarm.' + s, cyl(0.075, 0.28), d, (0.29 * x, 0, 1.33), rot=(0, 14 * x, 0))
        mesh_obj(sc, rig, 'forearm.' + s, cube(1), a, (0.31 * x, -0.01, 1.08), scale=(0.17, 0.17, 0.3))
        mesh_obj(sc, rig, 'hand.' + s, cube(1), d, (0.32 * x, -0.03, 0.9), scale=(0.11, 0.13, 0.11))
        mesh_obj(sc, rig, 'thigh.' + s, cube(1), d, (0.12 * x, 0, 0.75), scale=(0.15, 0.17, 0.4))
        mesh_obj(sc, rig, 'shin.' + s, cube(1), a, (0.12 * x, 0.02, 0.32), scale=(0.19, 0.21, 0.42))
        mesh_obj(sc, rig, 'foot.' + s, cube(1), r, (0.12 * x, -0.04, 0.05), scale=(0.18, 0.32, 0.1))
    mesh_obj(sc, rig, 'chest', cube(1), toon('rby', '#ffcc20', emis=True), (0, -0.215, 1.4), scale=(0.2, 0.01, 0.08))

def build_character(name):
    reset(); FAM.clear(); MATS.clear(); BLOBS.clear()
    sc = bpy.context.scene; rig = make_armature(sc)
    L = LOOKS[name]
    if L.get('robot'):
        build_robot(sc, rig); add_cannon(sc, rig); return sc, rig, L
    build_body(sc, rig, L)
    if L.get('armor'): add_battle_armor(sc, rig, L, L['armor'][0], L['armor'][1])
    if L.get('boots'): add_boots(sc, rig, L, L['boots'])
    if L.get('gloves'): add_gloves(sc, rig, L, L['gloves'])
    if L.get('wrist'): add_wristbands(sc, rig, L, L['wrist'])
    if L.get('scouter'): add_scouter(sc, rig, L['scouter'])
    if L.get('spore'):
        # original "sporeling": broad mushroom cap with spots, glowing slit eyes, tiny fanged mouth
        cap, dot = L['spore']; cm = toon('cap', cap); dm = toon('capDot', dot)
        mesh_obj(sc, rig, 'head', sphere(0.2, 16), cm, (0, 0.01, 1.86), scale=(1.25, 1.25, 0.55))
        for i in range(7):
            a = i / 7 * math.tau; mesh_obj(sc, rig, 'head', sphere(0.035, 8), dm, (math.cos(a) * 0.17, math.sin(a) * 0.17, 1.9), scale=(1, 1, 0.5))
        e = toon('sporeEye', L.get('eyes', '#fff040'), emis=True)
        for x in (1, -1): mesh_obj(sc, rig, 'head', sphere(0.03, 10), e, (0.05 * x, -0.12, 1.76), scale=(1.4, 0.4, 0.5), rot=(0, 20 * x, 0))
        mesh_obj(sc, rig, 'head', cube(0.04), toon('mouth', '#300a0a', emis=True), (0, -0.12, 1.7), scale=(1.0, 0.1, 0.3))
    elif not L.get('saiba'): add_face(sc, rig, L)
    else:
        e = toon('saibaEye', '#e02020', emis=True)
        for x in (1, -1): mesh_obj(sc, rig, 'head', sphere(0.035, 10), e, (0.06 * x, -0.14, 1.75), scale=(1.2, 0.4, 0.8))
        m = toon('skin', L['colors']['skin'])
        for i in range(5): mesh_obj(sc, rig, 'head', torus(0.06, 0.012), toon('vein', '#2a6a20'), ((i - 2) * 0.05, 0.0, 1.9), rot=(0, 90, 0))
    add_hair(sc, rig, L)
    b = L.get('bulk', 1)
    if L.get('horns'):
        hm = toon('horn', '#e8e0c8')
        for x in (1, -1): mesh_obj(sc, rig, 'head', cone(0.035, 0.22, 8), hm, (0.11 * x, 0.0, 1.9), rot=(0, 35 * x, 0))
    if L.get('helmet'):
        hm = toon('helmet', L['helmet']); mesh_obj(sc, rig, 'head', sphere(0.14, 16), hm, (0, 0.0, 1.8), scale=(1.0, 1.05, 0.85))
        mesh_obj(sc, rig, 'head', cyl(0.15, 0.03, 16), hm, (0, 0.0, 1.765))
    if L.get('visor'): mesh_obj(sc, rig, 'head', sphere(0.1, 12), toon('visor', L['visor']), (0, -0.06, 1.755), scale=(1.05, 0.65, 0.45))
    if L.get('goggles'):
        gm = toon('gog', '#202020'); lm = toon('gogL', '#80c0d0', emis=True)
        for x in (1, -1): mesh_obj(sc, rig, 'head', cyl(0.028, 0.03, 10), gm, (0.045 * x, -0.11, 1.8 if L.get('helmet') else 1.85), rot=(90, 0, 0)); mesh_obj(sc, rig, 'head', cyl(0.02, 0.01, 10), lm, (0.045 * x, -0.127, 1.8 if L.get('helmet') else 1.85), rot=(90, 0, 0))
    if L.get('cap'):
        cm = toon('cap', L['cap']); mesh_obj(sc, rig, 'head', cyl(0.135, 0.09, 16), cm, (0, 0, 1.87)); mesh_obj(sc, rig, 'head', cube(1), toon('visorB', '#101010'), (0, -0.12, 1.83), scale=(0.2, 0.1, 0.015)); mesh_obj(sc, rig, 'head', cube(0.03), toon('badge', '#e0c040', emis=True), (0, -0.135, 1.88))
    if L.get('eyepatch'): mesh_obj(sc, rig, 'head', sphere(0.025, 8), toon('patch', '#101010'), (-0.042, -0.112, 1.765), scale=(1.2, 0.4, 1.0))
    if L.get('mustache'): mesh_obj(sc, rig, 'head', cube(1), toon('must', L['mustache']), (0, -0.112, 1.715), scale=(0.08, 0.02, 0.02))
    if L.get('armband'): mesh_obj(sc, rig, 'upperarm.L', cyl(0.085 * b, 0.05, 12), toon('band', L['armband']), (0.255, 0, 1.33), rot=(0, 14, 0))
    if L.get('vest'):
        vm = toon('vest', L['vest']); blob(sc, rig, 'F_vest', vm, 'chest', (0, -0.02, 1.36), 0.2 * b, (1.3, 0.95, 0.95)); blob(sc, rig, 'F_vest', vm, 'spine', (0, -0.02, 1.18), 0.16 * b, (1.2, 0.9, 0.8))
        mesh_obj(sc, rig, 'hips', torus(0.17 * b, 0.025), toon('belt', '#3a2a18'), (0, 0, 1.06), scale=(1.1, 0.85, 1))
    if L.get('medals'):
        for i in range(3): mesh_obj(sc, rig, 'chest', cube(0.03), toon('medal' + str(i), ['#e0c040', '#c03030', '#4080e0'][i], emis=True), (0.06 + i * 0.035, -0.2, 1.42))
    if L.get('chestPanel'): blob(sc, rig, 'F_panel', toon('panel', L['chestPanel']), 'chest', (0, -0.04, 1.38), 0.19 * b, (1.25, 0.9, 0.95))
    if L.get('bandana'): mesh_obj(sc, rig, 'neck', torus(0.075, 0.03), toon('band2', L['bandana']), (0, -0.01, 1.58), scale=(1, 1, 0.8))
    if L.get('sash'): mesh_obj(sc, rig, 'hips', torus(0.18 * b, 0.035), toon('sash', L['sash']), (0, 0, 1.06), scale=(1.1, 0.85, 1))
    if L.get('turban'):
        tm = toon('turban', L['turban']); mesh_obj(sc, rig, 'head', sphere(0.135, 16), tm, (0, 0.01, 1.83), scale=(1.0, 1.05, 0.75)); mesh_obj(sc, rig, 'head', sphere(0.03, 8), toon('gem', '#c02020'), (0, -0.13, 1.84))
    if L.get('fins'):
        fm = toon('fin', L['fins'])
        for x in (1, -1): mesh_obj(sc, rig, 'head', cone(0.05, 0.26, 4), fm, (0.09 * x, 0.06, 1.86), rot=(-60, 25 * x, 0), scale=(0.4, 1.0, 1.0))
        mesh_obj(sc, rig, 'head', cone(0.05, 0.24, 4), fm, (0, 0.04, 1.93), rot=(-70, 0, 0), scale=(0.35, 1.0, 1.0))
    if L.get('antennae'):
        sm = toon('skin', L['colors']['skin'])
        for x in (1, -1): mesh_obj(sc, rig, 'head', cyl(0.01, 0.16, 6), sm, (0.035 * x, -0.07, 1.98), rot=(-20, 15 * x, 0)); mesh_obj(sc, rig, 'head', sphere(0.018, 8), sm, (0.055 * x, -0.1, 2.06))
    if L.get('pointEars'):
        sm = toon('skin', L['colors']['skin'])
        for x in (1, -1): mesh_obj(sc, rig, 'head', cone(0.03, 0.12, 6), sm, (0.13 * x, 0.01, 1.77), rot=(0, 75 * x, 0))
    if L.get('cape'):
        cm = toon('cape', L['cape'])
        bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.active_object; o.scale = (0.5 * b, 0.85, 1); o.rotation_euler = (math.radians(95), 0, 0); o.location = (0, 0.17, 1.12)
        o.data.materials.append(cm); mod = o.modifiers.new('s', 'SOLIDIFY'); mod.thickness = 0.02; parent_to_bone(o, rig, 'chest')
    if L.get('tail'):
        tm = toon('tail', L['tail'])
        for i in range(6): blob(sc, rig, 'F_tail', tm, 'hips', (0.04 * math.sin(i * 0.9), 0.14 + i * 0.05, 0.95 - i * 0.06 + (i * i) * 0.008), 0.045, (1, 1, 1))
    finalize_blobs(sc, rig)
    w = L.get('weapon')
    if w == 'rifle': add_rifle(sc, rig)
    elif w == 'blaster': add_blaster(sc, rig)
    elif w == 'cannon': add_cannon(sc, rig)
    return sc, rig, L

# ---------------------------------------------------------------- poses
# Each pose: dict bone -> (x, y, z) degrees, plus 'root_loc' / 'root_rot'. Bone local X points to world +X,
# so +X rotation pitches a hanging limb forward/back (sign verified in test renders).
def P(**kw): return kw
def lr(base, l, r): base['upperarm.L'], base['forearm.L'], base['upperarm.R'], base['forearm.R'] = l[0], l[1], r[0], r[1]; return base

def pose_table(L):
    w = L.get('weapon', 'none'); fighter = w == 'none'
    twohand = w == 'rifle'
    # arms (upperarm, forearm) rotations; negative X raises arm forward
    if twohand: aimA = {'upperarm.R': (-80, 0, -10), 'forearm.R': (-10, 0, 0), 'upperarm.L': (-70, 0, 30), 'forearm.L': (-50, 0, -25), 'hand.R': (0, 0, 0)}
    elif fighter: aimA = {'upperarm.R': (-85, 0, 0), 'forearm.R': (-5, 0, 0), 'upperarm.L': (-30, 0, 15), 'forearm.L': (-90, 0, 0)}
    else: aimA = {'upperarm.R': (-85, 0, -5), 'forearm.R': (-5, 0, 0), 'upperarm.L': (-15, 0, 15), 'forearm.L': (-60, 0, 0)}
    relax = {'upperarm.L': (5, 0, 12), 'forearm.L': (-25, 0, 0), 'upperarm.R': (5, 0, -12), 'forearm.R': (-25, 0, 0)}
    if twohand: relax = {'upperarm.R': (-30, 0, -10), 'forearm.R': (-60, 0, 0), 'upperarm.L': (-40, 0, 30), 'forearm.L': (-70, 0, -20)}
    if fighter: relax = {'upperarm.L': (-30, 0, 25), 'forearm.L': (-100, 0, 0), 'upperarm.R': (-20, 0, -25), 'forearm.R': (-110, 0, 0)}  # guard stance
    frames = []
    # 0 idle
    frames.append(dict(relax, **{'thigh.L': (-8, 0, 6), 'shin.L': (14, 0, 0), 'thigh.R': (8, 0, -6), 'shin.R': (10, 0, 0), 'spine': (4, 0, 0)}))
    # 1-4 walk/run
    for i in range(4):
        ph = i / 4 * math.pi * 2; s = math.sin(ph); c = math.cos(ph)
        f = dict(relax) if (twohand or fighter) else {'upperarm.L': (s * 35, 0, 10), 'forearm.L': (-35, 0, 0), 'upperarm.R': (-s * 35, 0, -10), 'forearm.R': (-35, 0, 0)}
        f.update({'thigh.L': (-s * 26 - max(0, c) * 16, 0, 3), 'shin.L': (max(0, c) * 36 + 6, 0, 0), 'thigh.R': (s * 26 - max(0, -c) * 16, 0, -3), 'shin.R': (max(0, -c) * 36 + 6, 0, 0), 'spine': (6, 0, 0), 'root_loc': (0, 0, -abs(s) * 0.03)})  # natural walk: modest stride, swing knee comes forward (no heel kick-back)
        frames.append(f)
    # 5 aim, 6 fire
    st = {'thigh.L': (-20, 0, 8), 'shin.L': (25, 0, 0), 'thigh.R': (15, 0, -8), 'shin.R': (15, 0, 0)}
    frames.append(dict(aimA, **st))
    fire = dict(aimA, **st); fire['spine'] = (-6, 0, 0); fire['upperarm.R'] = (aimA['upperarm.R'][0] + 6, 0, aimA['upperarm.R'][2]); frames.append(fire)
    # 7 pain
    frames.append({'upperarm.L': (-40, 0, 40), 'forearm.L': (-70, 0, 0), 'upperarm.R': (-40, 0, -40), 'forearm.R': (-70, 0, 0), 'spine': (-25, 0, 0), 'neck': (-15, 0, 0), 'thigh.L': (15, 0, 5), 'shin.L': (20, 0, 0), 'thigh.R': (-10, 0, -5), 'shin.R': (30, 0, 0)})
    # 8-13 death: thrown backwards onto the ground
    for i in range(6):
        k = i / 5.0; fall = min(1.0, k * 1.35)
        frames.append({'root_rot': (fall * -88, 0, 0), 'root_loc': (0, fall * 0.55, -fall * 0.86 + 0.12 * math.sin(fall * math.pi) * 0.5), 'upperarm.L': (-120 * min(1, k * 2), 0, 50), 'forearm.L': (-20, 0, 0), 'upperarm.R': (-140 * min(1, k * 2), 0, -45), 'forearm.R': (-30, 0, 0), 'thigh.L': (-30 * (1 - k), 0, 10), 'shin.L': (50 * (1 - k) + 10, 0, 0), 'thigh.R': (-10 * k, 0, -10), 'shin.R': (20, 0, 0), 'neck': (-25 * (1 - k), 0, 0), 'spine': (-15 * (1 - k), 0, 0)})
    # 14 leap / flying dash
    frames.append({'root_rot': (35, 0, 0), 'upperarm.L': (40, 0, 20), 'forearm.L': (-20, 0, 0), 'upperarm.R': (40, 0, -20), 'forearm.R': (-20, 0, 0), 'thigh.L': (-60, 0, 5), 'shin.L': (100, 0, 0), 'thigh.R': (-20, 0, -5), 'shin.R': (70, 0, 0)} if not L.get('saiba') else {'upperarm.L': (-150, 0, 30), 'forearm.L': (-20, 0, 0), 'upperarm.R': (-150, 0, -30), 'forearm.R': (-20, 0, 0), 'thigh.L': (-70, 0, 10), 'shin.L': (110, 0, 0), 'thigh.R': (-50, 0, -10), 'shin.R': (100, 0, 0)})
    # 15 ki throw (one palm thrust)
    frames.append({'upperarm.R': (-90, 0, 0), 'forearm.R': (0, 0, 0), 'hand.R': (-70, 0, 0), 'upperarm.L': (-20, 0, 20), 'forearm.L': (-100, 0, 0), 'spine': (8, 0, -15), 'chest': (0, 0, -15), 'thigh.L': (-30, 0, 8), 'shin.L': (30, 0, 0), 'thigh.R': (20, 0, -8), 'shin.R': (10, 0, 0)})
    # 16 beam charge (cupped hands at hip)
    frames.append({'upperarm.R': (10, 0, -10), 'forearm.R': (-80, 0, -40), 'upperarm.L': (5, 0, -5), 'forearm.L': (-85, 0, 30), 'spine': (5, 0, 35), 'chest': (0, 0, 20), 'thigh.L': (-35, 0, 12), 'shin.L': (40, 0, 0), 'thigh.R': (25, 0, -12), 'shin.R': (25, 0, 0), 'root_loc': (0, 0, -0.06)})
    # 17 beam fire (both palms forward)
    frames.append({'upperarm.R': (-85, 0, 8), 'forearm.R': (0, 0, 0), 'hand.R': (-60, 0, 0), 'upperarm.L': (-85, 0, -8), 'forearm.L': (0, 0, 0), 'hand.L': (-60, 0, 0), 'thigh.L': (-35, 0, 12), 'shin.L': (40, 0, 0), 'thigh.R': (25, 0, -12), 'shin.R': (25, 0, 0), 'root_loc': (0, 0, -0.06)})
    # 18 power-up (flexed, chest out)
    frames.append({'upperarm.L': (-10, 0, 35), 'forearm.L': (-110, 0, 30), 'upperarm.R': (-10, 0, -35), 'forearm.R': (-110, 0, -30), 'spine': (-12, 0, 0), 'neck': (-20, 0, 0), 'thigh.L': (-10, 0, 18), 'shin.L': (25, 0, 0), 'thigh.R': (-10, 0, -18), 'shin.R': (25, 0, 0), 'root_loc': (0, 0, -0.08)})
    # 19 hover idle
    frames.append(dict(relax, **{'thigh.L': (-35, 0, 6), 'shin.L': (70, 0, 0), 'thigh.R': (-10, 0, -6), 'shin.R': (40, 0, 0), 'foot.L': (30, 0, 0), 'foot.R': (30, 0, 0)}))
    return frames

def apply_pose(rig, pose, yaw_deg):
    for pb in rig.pose.bones: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
    for k, v in pose.items():
        if k in ('root_loc', 'root_rot'): continue
        pb = rig.pose.bones.get(k)
        if pb: pb.rotation_euler = [math.radians(a) for a in v]
    rig.location = (0, 0, 0)
    rr = pose.get('root_rot', (0, 0, 0)); rl = pose.get('root_loc', (0, 0, 0))
    # root_rot X: fall backwards (pitch about character X). Apply in character space, then yaw for the view.
    base = Matrix.Translation(Vector(rl)) @ Matrix.Translation(Vector((0, 0, 0.96))) @ Euler([math.radians(a) for a in rr]).to_matrix().to_4x4() @ Matrix.Translation(Vector((0, 0, -0.96)))
    rig.matrix_world = Euler((0, 0, math.radians(yaw_deg))).to_matrix().to_4x4() @ base
    bpy.context.view_layer.update()

# ---------------------------------------------------------------- render & pack
def render_to_array(sc, path):
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path, check_existing=False)
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)[::-1]
    bpy.data.images.remove(img); return a

def pixelize(a):
    """Downsample SSxSS -> 1, alpha threshold, posterize, 1px dark outline around silhouette."""
    h, w = a.shape[0] // SS, a.shape[1] // SS
    b = a[:h * SS, :w * SS].reshape(h, SS, w, SS, 4)
    alpha = b[..., 3].mean(axis=(1, 3))
    wsum = b[..., 3].sum(axis=(1, 3))[..., None] + 1e-6
    rgb = (b[..., :3] * b[..., 3:4]).sum(axis=(1, 3)) / wsum
    # linear -> sRGB (render output is already display-referred PNG 0..1, keep), posterize 5 bits
    rgb = np.floor(np.clip(rgb, 0, 1) * 31 + 0.5) / 31
    solid = alpha > 0.45
    out = np.zeros((h, w, 4), np.float32); out[..., :3] = rgb; out[..., 3] = solid
    # outline: transparent pixels adjacent to solid become dark outline
    pad = np.pad(solid, 1)
    nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    edge = nb & ~solid
    out[edge] = (0.06, 0.04, 0.06, 1)
    return out

def save_png(arr, path):
    h, w = arr.shape[:2]; img = bpy.data.images.new('out', w, h, alpha=True)
    img.pixels = arr[::-1].astype(np.float32).ravel(); img.filepath_raw = path; img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img)

def build_atlas(name, frames_sel=None, rows_sel=None):
    sc, rig, L = build_character(name)
    frames = pose_table(L)
    frames_sel = frames_sel or list(range(NFRAMES)); rows_sel = rows_sel or list(range(NROWS))
    atlas = np.zeros((CH * NROWS, CW * NFRAMES, 4), np.float32)
    tmp = os.path.join(OUT, '_tmp.png')
    for row in rows_sel:
        yaw = row * 45  # 0 = facing camera, 180 = back
        for fi in frames_sel:
            apply_pose(rig, frames[fi], yaw)
            px = pixelize(render_to_array(sc, tmp))
            atlas[row * CH:(row + 1) * CH, fi * CW:(fi + 1) * CW] = px
        print(f'[{name}] row {row} done', flush=True)
    save_png(atlas, os.path.join(OUT, f'{name}.png'))
    return sc, rig, L

def build_portrait(name):
    sc, rig, L = build_character(name)
    frames = pose_table(L); apply_pose(rig, frames[0], 18)
    cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.62
    cam.location = (0, -20, 1.68 + 20 * math.tan(math.radians(4))); cam.rotation_euler = (math.radians(86), 0, 0)
    sc.render.resolution_x = 48 * 3; sc.render.resolution_y = 48 * 3; sc.render.line_thickness = 2.2
    a = render_to_array(sc, os.path.join(OUT, '_tmp.png'))
    global SS; old = SS; SS = 3; px = pixelize(a); SS = old
    save_png(px, os.path.join(OUT, f'portrait_{name}.png'))

if __name__ == '__main__':
    if '--debug' in argv:
        n = ONLY[0]; sc, rig, L = build_character(n); fr = pose_table(L)
        fis = [int(x) for x in argv[argv.index('--debug') + 1].split(',')] if len(argv) > argv.index('--debug') + 1 else [0]
        yaws = (0, 45, 90, 180); tiles = []
        for fi in fis:
            row = []
            for yaw in yaws:
                apply_pose(rig, fr[fi], yaw); row.append(render_to_array(sc, os.path.join(OUT, '_dbg.png')))
            tiles.append(np.concatenate(row, axis=1))
        img = np.concatenate(tiles, axis=0); bg = np.ones_like(img); bg[..., :3] = (0.45, 0.5, 0.6)
        a = img[..., 3:4]; comp = img * a + bg * (1 - a); comp[..., 3] = 1
        save_png(comp, os.path.join(OUT, f'debug_{n}.png')); sys.exit(0)
    names = ONLY or list(LOOKS.keys())
    for n in names:
        if n.startswith('portrait:'): build_portrait(n.split(':')[1]); continue
        if TEST: build_atlas(n, frames_sel=[0, 2, 5, 7, 10, 13, 15, 17], rows_sel=[0, 1, 2, 4])
        else: build_atlas(n)
    print('DONE', flush=True)
