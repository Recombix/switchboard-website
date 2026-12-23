# The room: one sheet of paper that is the floor and curves up into the wall.
from math import sin, cos, pi, hypot
import bpy
from lib import *
import board

FLOOR, WALL_Z, CURVE, HALF = -1.3, -4.2, 1.8, 34
AO_DISTANCE = 2.6
UNWRAP = False                         # the sweep makes its own texture coordinates
# The baked shadow covers only the middle of the sheet: x from -12 to 12, from z = 7 on the floor to y = 9 on the wall.
# Outside it the texture's edge repeats, and the edge is far enough from the board to hold no shadow.
SHADOW_X, SHADOW_FROM, SHADOW_TO = 12, 1, -2

def build():
    prof = [(18, FLOOR), (7, FLOOR), (2.4, FLOOR), (WALL_Z + CURVE, FLOOR)]
    prof += [(WALL_Z + CURVE - sin(a) * CURVE, FLOOR + CURVE - cos(a) * CURVE) for a in [pi / 2 * i / 24 for i in range(1, 25)]]
    prof += [(WALL_Z, 4.5), (WALL_Z, 9), (WALL_Z, 18)]
    run = [0]
    for a, b in zip(prof, prof[1:]): run.append(run[-1] + hypot(b[0] - a[0], b[1] - a[1]))
    s0, s1 = run[SHADOW_FROM], run[SHADOW_TO]
    xs = (-HALF, -SHADOW_X, SHADOW_X, HALF); n = len(xs)
    verts = [W(x, y, z) for (z, y) in prof for x in xs]
    faces = [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n - 1)]
    o = obj('sweep', verts, faces, 'paper', sharp=0)
    me = o.data
    if sum(p.normal.dot(W(0, 1, 1)) * p.area for p in me.polygons) < 0: me.flip_normals()
    uv = me.uv_layers.new(name='UVMap')
    for loop in me.loops:
        i, k = divmod(loop.vertex_index, n)
        uv.data[loop.index].uv = ((xs[k] + SHADOW_X) / (2 * SHADOW_X), (run[i] - s0) / (s1 - s0))
    return [part('Sweep', take())]

def occluders():
    """The cabinets, where the page puts them, so that they shade the paper in the baked texture."""
    return board.placed(board.build())
