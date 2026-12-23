# A Cycles picture of the models, put together as the page does it, to check the modelling by eye.
# Run: Blender -b -P models/preview.py -- <out.png> [wide|near|bay|socket|desk] [samples]
import bpy, sys, os
from math import radians, atan2, sin, cos
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib, board, room, robot
from lib import W

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, VIEW, SAMPLES = ARGS[0], (ARGS[1] if len(ARGS) > 1 else 'wide'), int(ARGS[2]) if len(ARGS) > 2 else 64
VIEWS = {'wide': ((1.9, 3.3, 13), (0, 3, 0), 30), 'near': ((1.5, 3.25, 6.2), (.3, 2.5, 0), 30), 'bay': ((1.2, 2.9, 5.2), (.5, 2.5, 0), 30),
         'socket': ((.9, 2.75, 1.5), (.42, 2.55, 0), 30), 'robot': ((1.6, 3.3, 7.4), (.1, 2.35, 1.2), 30), 'back': ((.5, 3.0, 5.2), (0, 2.15, 1.7), 30),
         'robotside': ((6.5, 2.6, 3.4), (0, 1.9, 1.3), 30), 'hand': ((1.75, 3.0, 1.75), (.55, 2.42, .45), 30), 'front': ((-2.2, 2.6, -1.2), (0, 2.2, 1.6), 40), 'desk': ((1.2, 2.6, 3.4), (2.4, 1.1, .2), 30), 'top': ((2.4, 7, .6), (2.4, 1, .3), 30), 'side': ((-7, 3, 7), (-3, 2.4, .6), 30)}

lib.reset()
sc = bpy.context.scene
parts = {p.name: p for p in board.build() + room.build() + robot.build()}
L = {**board.layout(), "rig": robot.rig()}
def put(name, p, ry=0, colour=None):
    o = parts[name].copy(); sc.collection.objects.link(o); o.matrix_world = Matrix.Translation(W(*p)) @ Matrix.Rotation(ry, 4, 'Z')
    return o
ry_of = {b['name']: b['ry'] for b in L['bays']}
for b in L['bays']: put(b['part'], b['p'], b['ry'])
for p in L['pillars']: put('Pillar', p)
for s in L['sockets']:
    ry = ry_of[s['bay']]
    for n in ('SocketRing', 'SocketSleeve'): put(n, s['p'], ry)
    lamp = (s['p'][0], s['p'][1] + L['lamp']['dy'], s['p'][2])
    for n in ('LampBezel', 'LampDome'): put(n, lamp, ry)
for k in L['keys']:
    ry = 2 * atan2(k['q'][1], k['q'][3]); put('DeskKey', k['p'], ry + (3.14159265 if k['away'] else 0))
by_id = {s['id']: s for s in L['sockets']}
for i, c in enumerate(L['cords']):
    put('Grommet', (c['base'][0], L['deskY'], c['base'][2]))
    s = by_id[c.get('line') or f"AGENTS-{(13, 21, 29, 37, 2, 54)[i]:02d}"]; ry = ry_of[s['bay']]
    put('Plug', (s['p'][0] + .04 * sin(ry), s['p'][1], s['p'][2] + .04 * cos(ry)), ry)

# the robot, seated, with its left hand at rest and its right hand on a plug. The page places the parts with the same maths.
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))            # web axes to Blender axes
def web(o, X, Y, Z, at, scale=(1, 1, 1)):
    m = Matrix((X, Y, Z)).transposed().to_4x4() @ Matrix.Diagonal((*scale, 1)); m.translation = at
    c = parts[o].copy(); sc.collection.objects.link(c); c.matrix_world = C @ m @ C.inverted(); return c
I, J, K = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
R = L['robot']; seat = Vector(R['seat']); hip = seat + Vector((0, R['hip'], 0))
for n in ('Stool', 'Legs', 'Pelvis'): web(n, I, J, K, seat)
for n in ('Torso', 'Neck', 'Label'): web(n, I, J, K, hip)
yaw = -.25; web('Head', Vector((cos(yaw), 0, -sin(yaw))), J, Vector((sin(yaw), 0, cos(yaw))), hip + Vector(L['rig']['head']))
def perp(v, d): return (v - d * v.dot(d)).normalized()
for i, grip in enumerate((Vector((-.95, 1.5, 1.0)), Vector((by_id['AGENTS-29']['p'])) + Vector((0, 0, .28)))):
    side = (-1, 1)[i]; root = hip + Vector(R['shoulders'][i]); d = grip - root; dist = d.length; d.normalize()
    ext = max(0, min(R['extend'], dist - (R['upper'] + R['fore'] - .04))); f = R['fore'] + ext; reach = min(dist, R['upper'] + f - .004)
    al = (R['upper'] ** 2 - f ** 2 + reach ** 2) / (2 * reach); out = max(0, R['upper'] ** 2 - al ** 2) ** .5
    pole = perp(Vector((side * .8, -.85, .25)), d); elbow = root + d * al + pole * out
    h = (grip - elbow); h.z = 0; h = (h + .35 * Vector((-side * .3, .95, 0)).normalized()).normalized(); wrist = grip - h * L['rig']['wrist']
    Yu = (elbow - root).normalized(); Zu = perp(pole, Yu); Yf = (wrist - elbow).normalized(); Zf = perp(pole, Yf)
    ct, st = cos(-side * L['rig']['capTilt']), sin(-side * L['rig']['capTilt'])
    web('ShoulderCap', Vector((ct, st, 0)), Vector((-st, ct, 0)), K, root)
    web('UpperArm', Yu.cross(Zu), Yu, Zu, root); web('Elbow', Yu.cross(Zu), Yu, Zu, elbow); web('Forearm', Yf.cross(Zf), Yf, Zf, elbow)
    web('Rod', Yf.cross(Zf), Yf, Zf, elbow + Yf * L['rig']['rodBase'], (1, max(.02, (wrist - elbow).length - L['rig']['rodBase']), 1))
    Xh = h.cross(K); web('Hand', Xh, h, K, wrist)
    open_ = L['rig']['fingerOpen'] if i == 0 else 0
    web('Finger', Xh, h, K, wrist + Xh * open_); web('Finger', -Xh, h, -K, wrist - Xh * open_)
for n in list(parts):
    if n != 'Sweep': parts[n].hide_render = True

sc.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = d.type == 'METAL'
sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1440, 900
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.9, .68, .2, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
def light(kind, at, to, power, size=1, col=(1, .96, .9)):
    l = bpy.data.lights.new(kind, kind); l.energy = power; l.color = col
    if kind == 'AREA': l.size = size
    else: l.angle = radians(6)
    o = bpy.data.objects.new(kind, l); sc.collection.objects.link(o); o.location = W(*at)
    o.rotation_euler = (W(*to) - W(*at)).to_track_quat('-Z', 'Y').to_euler()
light('SUN', (-6.5, 10.5, 9.5), (0, 1.8, 0), 2.2)
light('AREA', (-10, 12, 11), (0, 2, 0), 2500, 9)
light('AREA', (13, 6, 7), (0, 2, 0), 900, 6)
light('AREA', (9, 7, -2), (0, 2.4, 1.6), 500, 5, (1, .89, .72))
at, to, fov = VIEWS[VIEW]
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = radians(fov); cam.data.clip_start = .2; cam.data.clip_end = 200
cam.location = W(*at); cam.rotation_euler = (W(*to) - W(*at)).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
print('RENDERED', OUT)
