# Builds the model files of The Exchange.
# Run: Blender -b -P models/build.py -- <out dir> [board] [room] [robot]
# For each file: build the parts, unwrap them into one atlas, bake ambient occlusion one part at a time,
# write <file>_ao.webp and <file>.glb. It always writes layout.json.
import bpy, sys, os, json, time, importlib
from math import radians
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib, board, robot

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, FILES = ARGS[0], [a for a in ARGS[1:] if not a.startswith('--')] or ['board', 'room', 'robot']
SIZE = {'board': 2048, 'robot': 2048, 'room': 1024}
SAMPLES, QUALITY = int(os.environ.get('AO_SAMPLES', 256)), int(os.environ.get('AO_QUALITY', 80))

def cycles():
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES
    return sc

def only(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

def unwrap(parts):
    only(parts)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=radians(66), island_margin=.003)
    bpy.ops.object.mode_set(mode='OBJECT')

def bake(name, parts, occluders, distance):
    sc = cycles()
    world = bpy.data.worlds.new('w'); sc.world = world; world.light_settings.distance = distance
    img = bpy.data.images.new(name + '_ao', SIZE[name], SIZE[name], alpha=False); img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (1, 1, 1, 1)
    nodes = []
    for m in {m for p in parts for m in p.data.materials}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; nodes.append((m, n))
    for p in parts:                                    # one part at a time: the others must not shade it
        for o in parts: o.hide_render = o is not p
        only([p]); bpy.ops.object.bake(type='AO', margin=3, use_clear=False)
    for o in parts: o.hide_render = False
    img.file_format = 'WEBP'; img.save(filepath=os.path.join(OUT, name + '_ao.webp'), quality=QUALITY)
    if os.environ.get('AO_PNG'): img.file_format = 'PNG'; img.save(filepath=os.path.join(OUT, name + '_ao.png'))
    for m, n in nodes: m.node_tree.nodes.remove(n)

def export(name, parts):
    only(parts); f = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=False)
    return os.path.getsize(f)

os.makedirs(OUT, exist_ok=True)
for name in FILES:
    t = time.time(); lib.reset()
    mod = importlib.import_module(name)
    parts = mod.build()
    occluders = mod.occluders() if hasattr(mod, 'occluders') else []
    flat = [p for p in parts if not p.get('own_uv')]                 # a part with its own texture coordinates keeps them
    if flat: unwrap(flat)
    lit = [p for p in parts if not p.get('no_bake')]
    unlit = [p for p in parts if p.get('no_bake')]                   # a part that takes no baked shadow gives none either
    if lit and '--no-bake' not in ARGS:
        for p in unlit: p.hide_render = True
        bake(name, lit, occluders, mod.AO_DISTANCE)
        for p in unlit: p.hide_render = False
    for o in occluders: bpy.data.objects.remove(o)
    size = export(name, parts)
    for p in parts: print('PART', p.name, lib.tris(p))
    print('FILE', name, sum(lib.tris(p) for p in parts), 'triangles', size, 'bytes', round(time.time() - t, 1), 's')
with open(os.path.join(OUT, 'layout.json'), 'w') as f: json.dump({**board.layout(), 'rig': robot.rig()}, f, separators=(',', ':'))
print('LAYOUT written')
