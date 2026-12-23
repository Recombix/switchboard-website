# The robot operator. Each part is rigid and has its origin at its joint, so the page only sets a position and a turn.
# Sizes are in the web scene's axes and units: x right, y up, z toward the viewer. The robot faces the board (web -z).
from math import sin, cos, atan2, pi, radians
from mathutils import Vector, Matrix
from lib import *

AO_DISTANCE = .22
HIP = .62                        # the hip centre, above the point where the robot sits
HEAD = (0, 2.3, -.02)            # the head's centre, from the hip centre
SHOULDER = (.72, 1.5, -.03)      # the right shoulder, from the hip centre
UPPER, FORE = .95, .92           # shoulder to elbow; elbow to the middle of the grip, before the forearm extends
ROD_BASE, WRIST = .62, .2        # where the rod leaves the forearm; from the wrist joint to the middle of the grip
CAP_TILT, FINGER_OPEN = .55, .028
SX, SZ = 1.16, .8                # the chest is wider than it is deep
CHEST = ((.33, .66), (.42, .72), (.485, .9), (.56, 1.2), (.6, 1.42), (.56, 1.58), (.4, 1.72), (.2, 1.79), (.001, 1.8))
LABEL = (17.2, 47, .577, .709)   # the printed SB-01 OPERATOR label on the back: angles and outline positions

def capsule(r, length, n=6):
    """The outline of a bar with round ends, for a lathe."""
    q = [pi / 2 * i / n for i in range(n + 1)]
    return [(r * sin(a), r * (1 - cos(a))) for a in q] + [(r * sin(a), length - r * (1 - cos(a))) for a in reversed(q)]

def ring(name, R, r, mat, at, axis=(0, 1, 0), segs=40, n=10): return torus(name, R, r, mat, waxis(at, axis), segs=segs, n=n)


def stool():
    Z = .05
    wlathe('cushion', fillet([(0, .628), (.42, .624, .4), (.6, .59, .05), (.6, .5, .03), (.57, .47, .012), (0, .47)], .02, 5), 'leather', (0, 0, Z), axis=(0, 1, 0), segs=56)
    ring('piping', .588, .008, 'leather', (0, .556, Z), segs=56, n=8)
    wlathe('rim', fillet([(.5, .47), (.605, .47, .006), (.605, .432, .006), (.5, .432)], .004, 3), 'chrome', (0, 0, Z), axis=(0, 1, 0), segs=56)
    wlathe('mech', fillet([(.5, .436), (.3, .42, .02), (.12, .385, .02), (.1, .3)], .01, 3), 'graphite', (0, 0, Z), axis=(0, 1, 0), segs=40)
    wlathe('sleeve', fillet([(.065, -.3), (.088, -.29, .005), (.088, .34, .005), (.065, .35)], .004, 3), 'graphite', (0, 0, Z), axis=(0, 1, 0), segs=28)
    wlathe('column', [(.065, -1.25), (.065, .4)], 'chrome', (0, 0, Z), axis=(0, 1, 0), segs=28)
    ring('footring', .45, .022, 'chrome', (0, -.6, Z), segs=56)
    wlathe('hub', fillet([(.066, -.64), (.1, -.64, .006), (.1, -.56, .006), (.066, -.56)], .004, 3), 'steel', (0, 0, Z), axis=(0, 1, 0), segs=28)
    for i in range(4):
        a = i * pi / 2 + .6; wrod('spoke', (cos(a) * .08, -.6, Z + sin(a) * .08), (cos(a) * .45, -.6, Z + sin(a) * .45), .016, 'chrome', ends=False)
    wlathe('base', fillet([(0, -1.212), (.48, -1.222, .03), (.58, -1.285, .012), (.58, -1.3)], .01, 4), 'graphite', (0, 0, Z), axis=(0, 1, 0), segs=56)
    ring('basetrim', .5, .007, 'chrome', (0, -1.226, Z), segs=56, n=8)
    return part('Stool', take())


def legs():
    for s in (-1, 1):
        x = s * .27
        wlathe('thigh', capsule(.14, .9), 'cobalt', (x, HIP + .14, -.05), axis=(0, 0, -1), segs=32, sharp=0)
        ring('thighband', .141, .007, 'graphite', (x, HIP + .14, -.32), axis=(0, 0, 1), segs=32, n=8)
        wball('knee', .15, 'graphite', (x, HIP + .12, -.95), segs=28)
        wrod('kneepin', (x - .162, HIP + .12, -.95), (x + .162, HIP + .12, -.95), .062, 'steel', segs=24)
        wlathe('shin', capsule(.105, .99), 'white', (x, .675, -.97), axis=(0, -1, 0), segs=28, sharp=0)
        ring('shinband', .107, .012, 'cobalt', (x, -.12, -.97), segs=28, n=8)
        wrod('ankle', (x, -.3, -.97), (x, -.33, -.99), .06, 'graphite', segs=18)
        wbox('foot', .2, .1, .36, .03, 'graphite', x, -.36, -1.04)
        wbox('sole', .21, .028, .37, .008, 'rubber', x, -.418, -1.04)
    return part('Legs', take())


def pelvis():
    wlathe('core', fillet([(0, 0), (.46, 0, .02), (.4, .3, .02), (0, .3)], .02, 3), 'graphite', (0, HIP, 0), axis=(0, 1, 0), segs=48)
    skirt = fillet([(.475, .03, .008), (.505, .12, .06), (.495, .27, .06), (.43, .37, .006), (.416, .362, .006), (.481, .268, .06), (.491, .122, .06), (.463, .038, .006)], .006, 4)
    lathe('skirt', skirt, 'cobalt', segs=64, closed=True, M=waxis((0, HIP, 0), (0, 1, 0)))
    ring('belt', .432, .008, 'steel', (0, HIP + .372, 0), segs=64, n=8)
    for s in (-1, 1): wball('hipjoint', .1, 'graphite', (s * .27, HIP + .14, -.12), segs=20)
    return part('Pelvis', moved(take(), Matrix.Diagonal((1, .82, 1, 1))))


def torso():
    C = Turned(CHEST, SX, SZ)
    # the dark frame under the paint
    ts, n = [i / 60 for i in range(61)], 64
    fv = [C.P(360 * k / n, t, .955) for t in ts for k in range(n)]
    ff = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(60) for k in range(n)] + [tuple(range(n))]
    obj('frame', fv, ff, 'graphite', weld=True, sharp=0, outward=True)
    # painted shells: a lower and an upper ring of six, open along the spine. The back ones have finer faces.
    vents = [(-52, -24, t - .0075, t + .0075) for t in (.50, .535, .57, .605)]
    for s in (1, -1):
        for (a0, a1), fine in (((9, 62), True), ((63.6, 120), True), ((121.6, 171), False)):
            lo, hi = (a0, a1) if s > 0 else (-a1, -a0)
            for t0, t1 in ((.02, .40), (.415, .80)):
                holes = vents if (s < 0 and a0 == 9 and t0 > .4) else ()
                panel(C, 'shell', lo, hi, t0, t1, 'cobalt', r=.03, thick=.014, holes=holes, step_a=3.6 if fine else 7.5, step_x=.02 if fine else .04)
    panel(C, 'ventback', -56, -20, .47, .635, 'hole', r=.01, k=.965, thick=0, step_a=6, step_x=.04)
    for s in (1, -1):
        for a, t in ((14, .045), (57, .045), (14, .375), (57, .375), (14, .44), (57, .44), (14, .775), (57, .775), (68.5, .375), (115, .375), (68.5, .44), (115, .44)):
            screw(C.frame_at(s * a, t), 1.5)
    # the spine in the open channel: steel vertebrae and two cables
    back = lambda y: C.r_of(y) * SZ * .955
    y = .76
    while y < 1.7:
        tilt = -atan2(C.r_of(y + .05) - C.r_of(y - .05), .1) * SZ
        v = wbox('vertebra', .1, .08, .06, .014, 'steel', 0, 0, 0)
        moved([v], Matrix.Translation(W(0, y, back(y) - .005)) @ Matrix.Rotation(tilt, 4, 'X'))
        y += .112
    for s in (-1, 1):
        wsweep('cable', [(s * .068, .7 + .08 * i, back(.7 + .08 * i) + .004) for i in range(14)], circle(.013, 8), 'rubber', up=(1, 0, 0), sharp=0)
    # the waist: a rubber column with steel rings, and two actuators
    bel = [(.25, .3)]
    for i in range(5): y0 = .32 + i * .078; bel += [(.245 - i * .011, y0), (.262 - i * .011, y0 + .035, .012), (.236 - i * .011, y0 + .07)]
    wlathe('waist', fillet(bel + [(.2, .72)], .006, 3), 'rubber', (0, 0, 0), axis=(0, 1, 0), segs=40, sharp=0)
    for i in range(3): ring('waistring', .25 - i * .022, .011, 'steel', (0, .392 + i * .156, 0), segs=40)
    for s in (-1, 1):
        a, b = (s * .3, .3, .16), (s * .33, .76, .2); m = tuple(a[i] + (b[i] - a[i]) * .56 for i in range(3))
        wrod('actrod', a, b, .017, 'chrome'); wrod('actsleeve', a, m, .032, 'graphite'); wball('acteye', .03, 'steel', b, segs=14)
    # the collar that the neck stands on
    wlathe('collar', fillet([(.34, 1.742), (.3, 1.775, .02), (.26, 1.79, .01), (0, 1.79)], .008, 3), 'graphite', (0, 0, 0), axis=(0, 1, 0), segs=48)
    return part('Torso', take())


def label():
    """The patch that carries the printed lettering. The page gives it the lettering as a texture, so it keeps its own coordinates."""
    C = Turned(CHEST, SX, SZ); a0, a1, t0, t1 = LABEL; na, nt = 14, 7
    verts = [C.P(a0 + (a1 - a0) * i / (na - 1), t0 + (t1 - t0) * j / (nt - 1), 1.007) for j in range(nt) for i in range(na)]
    faces = [(j * na + i, j * na + i + 1, (j + 1) * na + i + 1, (j + 1) * na + i) for j in range(nt - 1) for i in range(na - 1)]
    o = obj('label', verts, faces, 'white', sharp=0, outward=True)
    uv = o.data.uv_layers.new(name='UVMap')
    for loop in o.data.loops: j, i = divmod(loop.vertex_index, na); uv.data[loop.index].uv = (i / (na - 1), j / (nt - 1))
    p = part('Label', take()); p['own_uv'] = True; p['no_bake'] = True
    return p


def head():
    H = Surface(.355, .385, .40, .80, .84)
    # the dark frame under the paint
    fv, ff, ths, phs = [], [], [i * 5 for i in range(72)], [-90 + i * 5 for i in range(37)]
    for ph in phs: fv += [H.S(th, ph, .93) for th in ths]
    for i in range(len(phs) - 1):
        for j in range(72): j2 = (j + 1) % 72; ff.append((i * 72 + j, i * 72 + j2, (i + 1) * 72 + j2, (i + 1) * 72 + j))
    obj('frame', fv, ff, 'graphite', weld=True, sharp=0)

    XS, XM0, XM1, XF0, XF1 = .042, .051, .32, .329, .349        # stripe half-width, main panels, side faces
    vents = [(c - 1.3, c + 1.3, .10, .245) for c in (195.5, 201, 206.5, 212)]
    for s in (1, -1):
        xa, xb = (XM0, XM1) if s > 0 else (-XM1, -XM0)
        panel(H, 'crown', 36, 128, xa, xb, 'cobalt')
        panel(H, 'back', 129.4, 232, xa, xb, 'cobalt', holes=[(v[0], v[1], v[2] if s > 0 else -v[3], v[3] if s > 0 else -v[2]) for v in vents])
        panel(H, 'ventback', 191, 216.5, .085 if s > 0 else -.26, .26 if s > 0 else -.085, 'hole', r=.01, k=.94, thick=0)
        xa, xb = (XF0, XF1) if s > 0 else (-XF1, -XF0)
        panel(H, 'side', -70, 232, xa, xb, 'white', r=.012, step_x=.007)
    panel(H, 'stripe', 38.5, 232, -XS, XS, 'white', r=.02)
    panel(H, 'jaw', -70, -25.4, -.292, .292, 'cobalt', r=.05)
    panel(H, 'visor', -24, 34.6, -.3, .3, 'visor', r=.085, k=.99, thick=.012, bevel=.004)
    for s in (1, -1): panel(H, 'eyes', 2.5, 10.5, s * .115 - .05, s * .115 + .05, 'eye', r=.03, k=.9905, thick=.003, bevel=.001, step_a=2, step_x=.012)

    # screws at the panel corners, a status lamp and a plate on the stripe
    def hscrew(a, x):
        prof = fillet([(0, .0010), (.0040, .0010), (.0046, .0042), (.0088, .0042, .003), (.0105, .0006), (.0105, -.002)], .0008, 2)
        lathe('screw', prof, 'steel', segs=10, M=H.frame_at(a, x))
    for s in (1, -1):
        for a, x in ((43, .075), (43, .285), (121, .075), (121, .285), (136.5, .075), (136.5, .285), (186, .075), (186, .285), (-32, .27), (-62, .25), (224, .075), (224, .285)):
            hscrew(a, s * x)
    lathe('lampring', fillet([(.0105, -.002), (.0105, .0035, .002), (.0165, .0035, .002), (.0165, -.002)], .002, 4), 'chrome', segs=28, M=H.frame_at(141, 0))
    lathe('lamp', fillet([(0, .0075), (.006, .0068), (.0102, .003), (.0102, -.002)], .003, 4), 'led', segs=20, M=H.frame_at(141, 0))
    pl = rrect(.058, .024, .005)
    pv = [Vector((u, v, h)) for h in (0, .0028) for (u, v) in pl]; n = len(pl)
    pf = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    plate = obj('plate', [H.frame_at(176, 0) @ v for v in pv], pf, 'steel')
    b = plate.modifiers.new('bevel', 'BEVEL'); b.width = .0009; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = radians(40)

    # headset: cushions, cups, a band over the top with a pad, pivots, a microphone and an aerial
    EZ = -.02
    for s in (1, -1):
        def X(prof): return [(p[0], s * p[1]) for p in prof]
        lathe('cushion', [(.098 + .031 * cos(a), s * (.352 + .031 * sin(a))) for a in [2 * pi * i / 14 for i in range(14)]], 'pad', segs=44, axis='X', loc=(0, 0, EZ), closed=True, sharp=0)
        lathe('cup', X(fillet([(.0, .372), (.118, .372, .006), (.141, .382, .01), (.141, .418, .03), (.104, .447, .006), (.092, .447, .003), (.092, .439, .002), (0, .439)], .004, 6)), 'red', segs=56, axis='X', loc=(0, 0, EZ))
        lathe('cupring', [(.086 + .0065 * cos(a), s * (.441 + .0065 * sin(a))) for a in [2 * pi * i / 12 for i in range(12)]], 'chrome', segs=44, axis='X', loc=(0, 0, EZ), closed=True, sharp=0)
        lathe('cupface', X(fillet([(0, .4405), (.05, .4405, .002), (.058, .4435, .002), (.081, .4435)], .002, 3)), 'graphite', segs=44, axis='X', loc=(0, 0, EZ))
        lathe('pivot', X(fillet([(0, .446), (.05, .446, .004), (.05, .484, .01), (.034, .484, .002), (.034, .4875)], .004, 5)), 'red', segs=48, axis='X', loc=(0, 0, EZ))
        lathe('pivotcap', X(fillet([(.031, .485), (.031, .4905, .003), (.008, .4915, .001), (.008, .488), (0, .488)], .001, 4)), 'chrome', segs=40, axis='X', loc=(0, 0, EZ))
    RX, RZ = .47, .458
    band = [Vector((RX * cos(radians(t)), 0, EZ + RZ * sin(radians(t)))) for t in range(0, 181, 4)]
    sweep('band', band, rrect(.07, .02, .008), 'red')
    sweep('bandtrim', [p * 1.0 + Vector((0, 0, 0)) for p in [Vector(((RX + .0105) * cos(radians(t)), 0, EZ + (RZ + .0105) * sin(radians(t)))) for t in range(24, 157, 3)]], rrect(.018, .004, .0018, 3), 'chrome')
    sweep('bandpad', [Vector(((RX - .024) * cos(radians(t)), 0, EZ + (RZ - .024) * sin(radians(t)))) for t in range(52, 129, 3)], rrect(.06, .03, .013), 'pad', sharp=0)
    boom = catmull([Vector(p) for p in ((.45, .04, -.08), (.47, .17, -.14), (.41, .27, -.175), (.30, .335, -.19), (.17, .385, -.2))])
    sweep('boom', boom, circle(.0105), 'graphite', up=(0, 0, 1), sharp=0)
    d0, d1 = boom[1] - boom[0], boom[-1] - boom[-2]
    lathe('boombase', fillet([(0, -.012), (.021, -.012, .003), (.021, .02, .006), (.0125, .034), (.0125, .04)], .003, 4), 'chrome', segs=28, M=along(d0, boom[0]))
    lathe('foam', [(.0, -.03)] + [(.031 * sin(a), -.008 - .03 * cos(a)) for a in [pi * i / 16 for i in range(1, 9)]] + [(.031 * sin(a), .03 - .03 * cos(a)) for a in [pi * i / 16 for i in range(8, 16)]] + [(0, .06)], 'rubber', segs=28, M=along(d1, boom[-1]), sharp=0)
    AXp = Vector((-.405, -.075, .085))
    lathe('aerialbase', fillet([(0, 0), (.019, 0, .002), (.019, .045, .004), (.011, .06, .003), (.011, .072), (0, .072)], .003, 4), 'graphite', segs=28, loc=AXp)
    lathe('aerialring', [(.0195 + .003 * cos(a), .03 + .003 * sin(a)) for a in [2 * pi * i / 10 for i in range(10)]], 'chrome', segs=28, loc=AXp, closed=True, sharp=0)
    lathe('aerial', [(0, .07), (.0055, .07), (.0038, .45), (0, .45)], 'chrome', segs=14, loc=AXp)
    lathe('aerialtip', [(.02 * sin(a), .455 - .02 * cos(a)) for a in [pi * i / 14 for i in range(15)]], 'red', segs=24, loc=AXp, sharp=0)
    return part('Head', take())


def neck():
    """Built round the head's centre, as in the head, then moved to its place above the hip centre."""
    H = Surface(.355, .385, .40, .80, .84)
    # a base, a rubber bellows with steel rings, two actuators at the back
    lathe('neckbase', fillet([(0, -.52), (.2, -.52, .008), (.195, -.468, .012), (.17, -.45, .008), (.17, -.44), (0, -.44)], .006, 4), 'graphite', segs=56)
    bel = [(.108, -.44)]
    for i in range(5):
        z0 = -.44 + i * .034; bel += [(.108, z0 + .004), (.132, z0 + .017, .008), (.108, z0 + .03)]
    bel += [(.108, -.26), (0, -.26)]
    lathe('bellows', fillet(bel, .004, 3), 'rubber', segs=44, sharp=0)
    for z in (-.438, -.268):
        lathe('neckring', [(.118 + .008 * cos(a), z + .008 * sin(a)) for a in [2 * pi * i / 12 for i in range(12)]], 'chrome', segs=56, closed=True, sharp=0)
    for s in (1, -1):
        a, bq = Vector((s * .15, -.1, -.445)), Vector((s * .125, -.135, -.3))
        sweep('rod', [a, bq], circle(.011, 16), 'chrome', up=(1, 0, 0), sharp=40)
        sweep('sleeve', [a, a.lerp(bq, .55)], circle(.021, 20), 'graphite', up=(1, 0, 0), sharp=40)
        lathe('rodeye', [(.016 * sin(t), .016 * -cos(t)) for t in [pi * i / 12 for i in range(13)]], 'steel', segs=20, loc=bq, sharp=0)
    return part('Neck', moved(take(), Matrix.Translation(W(*HEAD))))


def arm():
    """The parts of one arm. An arm part points along web +y from its joint; +z is the outside of the elbow."""
    out = []
    wball('ball', .165, 'graphite', (0, 0, 0), segs=36)
    arc = lambda r, n: [(r * sin(a), r * cos(a)) for a in [pi / 2 * i / n for i in range(n + 1)]]         # from the top to the rim
    rim = fillet([(.232, 0), (.232, -.012), (.219, -.012), (.219, 0)], .005, 3)
    lathe('cap', arc(.232, 12)[:-1] + rim + arc(.219, 10)[::-1][1:], 'cobalt', segs=40, M=waxis((0, 0, 0), (0, 1, 0)))
    wlathe('capbolt', fillet([(0, .238), (.03, .238, .004), (.036, .228)], .003, 3), 'steel', (0, 0, 0), axis=(0, 1, 0), segs=16)
    out.append(part('ShoulderCap', take()))

    wlathe('bone', [(.05, 0), (.05, UPPER)], 'graphite', (0, 0, 0), axis=(0, 1, 0), segs=20)
    ring('shoulderring', .17, .014, 'steel', (0, 0, 0), segs=40)
    wlathe('upper', fillet([(0, .127), (.085, .135, .03), (.118, .2, .06), (.118, .43, 0), (.112, .434, 0), (.112, .44, 0), (.118, .444, 0), (.118, .69, .06), (.085, .755, .03), (0, .763)], .02, 4), 'cobalt', (0, 0, 0), axis=(0, 1, 0), segs=32)
    wrod('piston', (0, .165, .135), (0, .905, .135), .014, 'chrome'); wrod('pistonsleeve', (0, .265, .135), (0, .685, .135), .03, 'graphite', segs=16)
    for y in (.165, .905): wball('pistoneye', .026, 'steel', (0, y, .135), segs=14); wrod('pistonlug', (0, y, .04), (0, y, .135), .016, 'graphite', segs=10)
    ring('elbowring', .066, .013, 'chrome', (0, .83, 0), segs=28)
    out.append(part('UpperArm', take()))

    wball('elbow', .108, 'graphite', (0, 0, 0), segs=28)
    wrod('pin', (-.135, 0, 0), (.135, 0, 0), .058, 'steel', segs=24)
    for s in (-1, 1): wlathe('pincap', fillet([(0, .143), (.04, .143, .004), (.046, .135)], .003, 3), 'chrome', (0, 0, 0), axis=(s, 0, 0), segs=20)
    out.append(part('Elbow', take()))

    wlathe('fore', fillet([(0, .016), (.085, .023, .03), (.118, .094, .06), (.116, .289, .2), (.096, .515, .2), (.08, .585, .02), (0, .597)], .02, 4), 'white', (0, 0, 0), axis=(0, 1, 0), segs=36)
    wlathe('foreband', fillet([(.117, .128), (.123, .13, .003), (.123, .168, .003), (.117, .17)], .002, 2), 'cobalt', (0, 0, 0), axis=(0, 1, 0), segs=36)
    wlathe('socket', fillet([(.05, .57), (.076, .585, .006), (.07, .7, .006), (.04, .7)], .004, 3), 'graphite', (0, 0, 0), axis=(0, 1, 0), segs=28)
    ring('socketring', .072, .009, 'chrome', (0, .7, 0), segs=28)
    for a in (40, 140): screw(along(W(sin(radians(a)), 0, cos(radians(a))), W(.117 * sin(radians(a)), .23, .117 * cos(radians(a)))), 1.4)
    out.append(part('Forearm', take()))

    wlathe('rod', [(.034, 0), (.034, 1)], 'chrome', (0, 0, 0), axis=(0, 1, 0), segs=20)
    out.append(part('Rod', take()))

    # the hand turns on a ball at the wrist; the plug lies along its z, 0.2 from the ball
    wball('wristball', .05, 'steel', (0, 0, 0), segs=20)
    wlathe('wristneck', [(.036, .03), (.036, .03 + .05)], 'graphite', (0, 0, 0), axis=(0, 1, 0), segs=16)
    wbox('palm', .17, .1, .15, .025, 'graphite', 0, .07, 0)
    wbox('rail', .22, .018, .05, .006, 'chrome', 0, .124, 0)
    for s in (-1, 1): screw(waxis((s * .05, .07, .075)), 1.3)
    out.append(part('Hand', take()))

    # one finger: the page places a second one, turned half round the hand's y, and slides both to open and close
    wbox('finger', .045, .24, .075, .016, 'graphite', .088, .2, 0)
    wbox('knuckle', .058, .034, .085, .008, 'steel', .088, .104, 0)
    wbox('fingerpad', .012, .13, .06, .004, 'rubber', .062, .23, 0)
    out.append(part('Finger', take()))
    return out


def build():
    return [head(), neck(), torso(), pelvis(), legs(), stool(), label()] + arm()


def rig():
    """What the page needs to put the parts together. Positions are from the hip centre unless said."""
    return {'head': list(HEAD), 'rodBase': ROD_BASE, 'wrist': WRIST, 'capTilt': CAP_TILT, 'fingerOpen': FINGER_OPEN}
