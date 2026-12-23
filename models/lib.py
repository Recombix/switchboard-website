# Modelling helpers for The Exchange. Blender runs these scripts with no window (see build.py).
# Blender axes: X right, Y front, Z up. The exporter turns them into the web's axes (Y up, -Z front).
import bpy, bmesh
from math import sin, cos, tan, atan2, asin, acos, radians, degrees, pi, copysign, hypot, sqrt
from bisect import bisect
from mathutils import Vector, Matrix


def W(x, y, z):
    """A point or a direction given in the web scene's axes, in Blender's axes."""
    return Vector((x, -z, y))


class Surface:
    """A soft box (superellipsoid) with its poles on the X axis. Panels are cut from it."""
    def __init__(self, ax, ay, az, e1=.8, e2=.84): self.ax, self.ay, self.az, self.e1, self.e2 = ax, ay, az, e1, e2
    def S(self, th, ph, k=1.0):
        t, p = radians(th), radians(ph); rho = sp(cos(p), self.e1)
        return Vector((self.ax * sp(sin(p), self.e1), self.ay * rho * sp(cos(t), self.e2), self.az * rho * sp(sin(t), self.e2))) * k
    def th_of(self, a):          # a: the real angle round the X axis, 0 front, 90 top, 180 back
        r = radians(a); t = degrees(atan2(sp(sin(r) / self.az, 1 / self.e2), sp(cos(r) / self.ay, 1 / self.e2)))
        while t < a - 180: t += 360
        while t > a + 180: t -= 360
        return t
    def ph_of(self, x): return degrees(asin(max(-1, min(1, sp(x / self.ax, 1 / self.e1)))))
    def P(self, a, x, k=1.0): return self.S(self.th_of(a), self.ph_of(x), k)
    def N(self, a, x):
        n = (self.P(a + .2, x) - self.P(a - .2, x)).cross(self.P(a, x + .001) - self.P(a, x - .001)).normalized()
        return n if n.dot(self.P(a, x)) > 0 else -n
    def frame_at(self, a, x, k=1.0):   # a matrix that puts local +Z along the surface normal
        n = self.N(a, x); t = (self.P(a + .2, x) - self.P(a - .2, x)).normalized(); b = n.cross(t).normalized(); t = b.cross(n)
        m = Matrix((t, b, n)).transposed().to_4x4(); m.translation = self.P(a, x, k); return m


def sp(w, e): return copysign(abs(w) ** e, w)


class Turned:
    """A surface turned round the web's y axis from an (r, y) outline, and stretched by sx and sz. Panels are cut from it.
    a is the angle in degrees from the back (web +z) toward web +x. t runs from 0 to 1 along the outline."""
    def __init__(self, prof, sx=1.0, sz=1.0, n=30):
        pts = catmull([Vector((p[0], p[1], 0)) for p in prof], n); run = [0]
        for a, b in zip(pts, pts[1:]): run.append(run[-1] + (b - a).length)
        self.pts, self.run, self.sx, self.sz = pts, [r / run[-1] for r in run], sx, sz
    def at(self, t):
        t = max(0, min(1, t)); i = max(0, min(len(self.pts) - 2, bisect(self.run, t) - 1))
        p = self.pts[i].lerp(self.pts[i + 1], (t - self.run[i]) / max(1e-9, self.run[i + 1] - self.run[i])); return p.x, p.y
    def t_of(self, y):            # for an outline that only rises
        i = max(0, min(len(self.pts) - 2, bisect([p.y for p in self.pts], y) - 1)); a, b = self.pts[i], self.pts[i + 1]
        return self.run[i] + (self.run[i + 1] - self.run[i]) * (y - a.y) / max(1e-9, b.y - a.y)
    def r_of(self, y): return self.at(self.t_of(y))[0]
    def P(self, a, t, k=1.0):
        r, y = self.at(t); a = radians(a); return W(self.sx * r * k * sin(a), y, self.sz * r * k * cos(a))
    def N(self, a, t):
        n = (self.P(a + .5, t) - self.P(a - .5, t)).cross(self.P(a, t + .002) - self.P(a, t - .002)).normalized(); c = self.P(a, t)
        return n if n.dot(Vector((c.x, c.y, 0))) > 0 else -n
    def frame_at(self, a, t, k=1.0):
        n = self.N(a, t); u = (self.P(a + .5, t) - self.P(a - .5, t)).normalized(); b = n.cross(u).normalized(); u = b.cross(n)
        m = Matrix((u, b, n)).transposed().to_4x4(); m.translation = self.P(a, t, k); return m

# ---------- materials (the web page replaces these by name; values here are for previews) ----------
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
MAT = {}
def material(name, hexc, rough=.5, metal=0, coat=0, emit=0):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    b.inputs['Base Color'].default_value = (*lin(hexc), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if emit: b.inputs['Emission Color'].default_value = (*lin(hexc), 1); b.inputs['Emission Strength'].default_value = emit
    MAT[name] = m
PAINT = (
    ('cobalt', '#0a30a8', .38, 0, 1, 0), ('white', '#ece6d8', .4, 0, 1, 0), ('red', '#d3200f', .4, 0, 1, 0),
    ('yellow', '#f4b400', .46, 0, 1, 0), ('yellow2', '#e39a00', .46, 0, 1, 0), ('face', '#f6ba0a', .46, 0, 1, 0),
    ('ivory', '#efe5cf', .42, 0, .5, 0), ('paper', '#f7c41c', .93, 0, 0, 0), ('leather', '#b81b10', .58, 0, 0, 0),
    ('graphite', '#1d1e21', .5, .7, 0, 0), ('rubber', '#0d0d0e', .92, 0, 0, 0), ('pad', '#141211', .6, 0, 0, 0),
    ('chrome', '#ffffff', .07, 1, 0, 0), ('steel', '#cfd0cf', .28, 1, 0, 0), ('brass', '#d0a244', .3, 1, 0, 0),
    ('visor', '#050608', .06, 0, 1, 0), ('glass', '#6b2c00', .08, 0, 1, 0), ('hole', '#050404', .9, 0, 0, 0),
    ('eye', '#cfe4ff', .5, 0, 0, 6), ('led', '#22ff77', .5, 0, 0, 6))

def reset():
    """An empty scene with the material list. Call it before each model file is built."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT.clear(); objs.clear()
    for row in PAINT: material(*row)

# ---------- mesh helpers ----------
objs = []
def obj(name, verts, faces, mat, weld=False, sharp=35, outward=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new(); bm.from_mesh(me)
    if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free(); me.update()
    if outward and sum(p.normal.dot(p.center) for p in me.polygons) < 0: me.flip_normals()
    me.materials.append(MAT[mat]); me.shade_smooth()
    if sharp: me.set_sharp_from_angle(angle=radians(sharp))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); objs.append(o); return o

def fillet(pts, r=.004, n=5):
    """Round the inner corners of a polyline. A point may carry its own radius as a third value."""
    out = [Vector(pts[0][:2])]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = Vector(pts[i - 1][:2]), Vector(pts[i][:2]), Vector(pts[i + 1][:2])
        rr = pts[i][2] if len(pts[i]) > 2 else r
        d0, d1 = p0 - p1, p2 - p1; l0, l1 = d0.length, d1.length
        if rr <= 0 or l0 < 1e-9 or l1 < 1e-9: out.append(p1); continue
        d0 /= l0; d1 /= l1; ang = acos(max(-1, min(1, d0.dot(d1))))
        if ang > pi - 1e-3 or ang < 1e-3: out.append(p1); continue
        t = min(rr / tan(ang / 2), l0 * .49, l1 * .49); rad = t * tan(ang / 2)
        c = p1 + (d0 + d1).normalized() * (rad / sin(ang / 2)); va, vb = p1 + d0 * t - c, p1 + d1 * t - c; om = pi - ang
        for k in range(n + 1):
            s = k / n; out.append(c + (va * sin((1 - s) * om) + vb * sin(s * om)) / sin(om))
    out.append(Vector(pts[-1][:2])); return out

def lathe(name, prof, mat, segs=48, axis='Z', loc=(0, 0, 0), closed=False, sharp=35, M=None):
    verts, faces, n = [], [], len(prof)
    for p in prof:
        r, h = p[0], p[1]
        for k in range(segs):
            a = 2 * pi * k / segs
            verts.append(Vector((r * cos(a), r * sin(a), h) if axis == 'Z' else (h, r * cos(a), r * sin(a))))
    for i in range(n if closed else n - 1):
        i2 = (i + 1) % n
        for k in range(segs):
            k2 = (k + 1) % segs; faces.append((i * segs + k, i * segs + k2, i2 * segs + k2, i2 * segs + k))
    T = M if M is not None else Matrix.Translation(loc)
    return obj(name, [T @ v for v in verts], faces, mat, weld=True, sharp=sharp)

def sweep(name, path, section, mat, up=(0, 1, 0), caps=True, sharp=35):
    n, m = len(path), len(section); verts, faces = [], []
    nrm = Vector(up)
    for i in range(n):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        nrm = (nrm - t * nrm.dot(t)).normalized(); b = t.cross(nrm)
        verts += [path[i] + nrm * u + b * v for (u, v) in section]
    for i in range(n - 1):
        for j in range(m):
            j2 = (j + 1) % m; faces.append((i * m + j, i * m + j2, (i + 1) * m + j2, (i + 1) * m + j))
    if caps: faces += [tuple(range(m)), tuple((n - 1) * m + j for j in range(m))]
    return obj(name, verts, faces, mat, sharp=sharp)

def rrect(w, h, r, n=5):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1):
            a = radians(a0 + 90 * k / n); pts.append((cx + r * cos(a), cy + r * sin(a)))
    return pts
def circle(r, n=14): return [(r * cos(2 * pi * k / n), r * sin(2 * pi * k / n)) for k in range(n)]
def catmull(pts, n=10):
    out = []; q = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]
    for i in range(1, len(q) - 2):
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(.5 * ((2 * q[i]) + (-q[i - 1] + q[i + 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t2 + (-q[i - 1] + 3 * q[i] - 3 * q[i + 1] + q[i + 2]) * t3))
    out.append(pts[-1]); return out
def along(d, at):    # local +Z turned to direction d, moved to at
    m = Vector((0, 0, 1)).rotation_difference(Vector(d).normalized()).to_matrix().to_4x4(); m.translation = Vector(at); return m

# ---------- a painted panel: a piece of the surface with round corners, real thickness and bevelled edges ----------
def grid(lo, hi, step, extra=()):
    n = max(2, round((hi - lo) / step)); v = {round(lo + (hi - lo) * i / n, 6) for i in range(n + 1)}
    v |= {round(e, 6) for e in extra if lo < e < hi}
    return sorted(v)
def panel(surf, name, a0, a1, x0, x1, mat, r=.022, k=1.0, thick=.014, holes=(), bevel=.0028, step_a=3.6, step_x=.02):
    corners = []
    for ca, sa in ((a0, 1), (a1, -1)):
        for cx, sx in ((x0, 1), (x1, -1)):
            La = (surf.P(ca + sa * .5, cx + sx * .004) - surf.P(ca, cx + sx * .004)).length / .5
            Lx = (surf.P(ca + sa * .5, cx + sx * .004) - surf.P(ca + sa * .5, cx)).length / .004
            corners.append((ca, sa, cx, sx, min(r / La, (a1 - a0) * .5), min(r / Lx, (x1 - x0) * .5)))
    ea, ex = [], []
    for ca, sa, cx, sx, ra, rx in corners:
        ea += [ca + sa * ra * i / 5 for i in range(1, 6)]; ex += [cx + sx * rx * i / 5 for i in range(1, 6)]
    for h in holes: ea += [h[0], h[1]]; ex += [h[2], h[3]]
    As, Xs = grid(a0, a1, step_a, ea), grid(x0, x1, step_x, ex)
    def warp(a, x):
        for ca, sa, cx, sx, ra, rx in corners:
            pa, px = 1 - abs(a - ca) / ra, 1 - abs(x - cx) / rx
            if pa > 0 and px > 0:
                f = max(pa, px) / hypot(pa, px); return ca + sa * ra * (1 - pa * f), cx + sx * rx * (1 - px * f)
        return a, x
    idx, verts, faces = {}, [], []
    def vid(i, j):
        if (i, j) not in idx: idx[(i, j)] = len(verts); verts.append(surf.P(*warp(As[i], Xs[j]), k))
        return idx[(i, j)]
    for i in range(len(As) - 1):
        for j in range(len(Xs) - 1):
            ca, cx = (As[i] + As[i + 1]) / 2, (Xs[j] + Xs[j + 1]) / 2
            if any(h[0] < ca < h[1] and h[2] < cx < h[3] for h in holes): continue
            faces.append((vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)))
    o = obj(name, verts, faces, mat, sharp=0, outward=True)
    if thick:
        s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = thick; s.offset = -1; s.use_even_offset = True; s.use_rim = True; s.use_rim_only = True
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = radians(40); b.harden_normals = True
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = False; w.weight = 60
    return o


# ---------- web-axis shortcuts, parts ----------
def wextrude(name, prof, x0, x1, mat, bevel=.004):
    """A (z, y) outline in the web's axes, pushed along x from x0 to x1. An end may be a function of z, for a mitred end."""
    f0, f1 = (x0 if callable(x0) else lambda z: x0), (x1 if callable(x1) else lambda z: x1)
    n = len(prof); verts = [W(f(p[0]), p[1], p[0]) for f in (f0, f1) for p in prof]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    o = obj(name, verts, faces, mat, sharp=0)
    return bevelled(o, bevel, 2) if bevel else o

def sheet(name, x0, x1, y0, y1, holes, mat, z, thick=.008, bevel=.0016, n=24):
    """A flat plate that faces the viewer (web +z), with a real round hole for each (x, y, radius)."""
    half = max((h[2] for h in holes), default=0) + .012
    xs = sorted({x0, x1} | {round(h[0] + s * half, 6) for h in holes for s in (-1, 1)})
    ys = sorted({y0, y1} | {round(h[1] + s * half, 6) for h in holes for s in (-1, 1)})
    verts, index, faces, q = [], {}, [], n // 4
    def v(x, y):
        k = (round(x, 6), round(y, 6))
        if k not in index: index[k] = len(verts); verts.append(W(x, y, z))
        return index[k]
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            c = [v(xs[i + 1], ys[j + 1]), v(xs[i], ys[j + 1]), v(xs[i], ys[j]), v(xs[i + 1], ys[j])]      # NE, NW, SW, SE
            hole = next((h for h in holes if abs(h[0] - cx) < 1e-4 and abs(h[1] - cy) < 1e-4), None)
            if not hole: faces.append((c[2], c[3], c[0], c[1])); continue
            ring = [v(hole[0] + hole[2] * cos(2 * pi * k / n), hole[1] + hole[2] * sin(2 * pi * k / n)) for k in range(n)]
            for k in range(n): faces.append((c[k // q], ring[(k + 1) % n], ring[k]))
            for k in range(4): faces.append((c[k], c[(k - 1) % 4], ring[k * q]))
    o = obj(name, verts, faces, mat, sharp=0)
    if sum(p.normal.dot(W(0, 0, 1)) * p.area for p in o.data.polygons) < 0: o.data.flip_normals()
    if thick:
        s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = thick; s.offset = -1; s.use_rim = True; s.use_rim_only = True
        bevelled(o, bevel, 2)
    return o

def screw(M, size=1.0, mat='steel'):
    """A domed screw head. M puts local +Z along the direction the head faces."""
    prof = fillet([(0, .0010), (.0040, .0010), (.0046, .0042), (.0088, .0042, .003), (.0105, .0006), (.0105, -.002)], .0008, 2)
    return lathe('screw', [(p[0] * size, p[1] * size) for p in prof], mat, segs=10, M=M)

def torus(name, R, r, mat, M, segs=32, n=10):
    return lathe(name, [(R + r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n)], mat, segs=segs, closed=True, sharp=0, M=M)

def waxis(at, axis=(0, 0, 1)):
    """A matrix that puts local +Z along a direction and the origin at a point, both in the web's axes."""
    return along(W(*axis), W(*at))

def wsweep(name, path, section, mat, up=(0, 1, 0), caps=True, sharp=35):
    """A section pushed along a path of points given in the web's axes."""
    return sweep(name, [W(*p) for p in path], section, mat, up=tuple(W(*up)), caps=caps, sharp=sharp)

def wrod(name, a, b, r, mat, segs=14, ends=True):
    """A round bar between two points given in the web's axes."""
    d = W(*b) - W(*a); prof = [(0, 0), (r, 0), (r, d.length), (0, d.length)] if ends else [(r, 0), (r, d.length)]
    return lathe(name, prof, mat, segs=segs, M=along(d, W(*a)))

def wball(name, r, mat, at, segs=24, squash=1.0):
    n = max(6, segs // 2)
    return wlathe(name, [(r * sin(pi * i / n), -r * squash * cos(pi * i / n)) for i in range(n + 1)], mat, at, axis=(0, 1, 0), segs=segs, sharp=0)

def moved(objects, M):
    """Moves meshes that were built at the origin."""
    for o in objects: o.data.transform(M)
    return objects

def take():
    """The objects made since the last take."""
    got = objs[:]; objs.clear(); return got

def bevelled(o, width, segments=3):
    b = o.modifiers.new('bevel', 'BEVEL'); b.width = width; b.segments = segments; b.limit_method = 'ANGLE'; b.angle_limit = radians(40); b.harden_normals = True
    w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = False; w.weight = 60
    return o

def wbox(name, w, h, d, r, mat, x, y, z):
    """A box with rounded edges. Sizes and centre in the web's axes: w along x, h up, d toward the viewer."""
    c = W(x, y, z); hx, hy, hz = w / 2, d / 2, h / 2
    v = [c + Vector((sx * hx, sy * hy, sz * hz)) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return bevelled(obj(name, v, f, mat, sharp=0), min(r, w / 2.2, h / 2.2, d / 2.2))

def wlathe(name, prof, mat, at, axis=(0, 0, 1), segs=32, closed=False, sharp=35):
    """A lathe whose axis and position are given in the web's axes."""
    return lathe(name, prof, mat, segs=segs, closed=closed, sharp=sharp, M=along(W(*axis), W(*at)))

def part(name, objects, pivot=None):
    """Applies the modifiers, joins the objects into one part, and puts the part's origin at its joint."""
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objects:
        if len(o.modifiers):
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            o.modifiers.clear(); o.data = me
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1: bpy.ops.object.join()
    p = bpy.context.view_layer.objects.active; p.name = name; p.data.name = name
    if pivot is not None: p.data.transform(Matrix.Translation(-Vector(pivot)))
    p.select_set(False); p.data.calc_loop_triangles()
    return p

def tris(o):
    o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
