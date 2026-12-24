# The switchboard: two bay cabinets and the small parts that the page places many times.
# All sizes are in the web scene's axes and units: x right, y up, z toward the viewer. A bay's front is at z = 0.
from math import sin, cos, tan, pi
from lib import *

ROWS = 5
BAYS = (('PROJECTS', 3.3, 7, (-3.86, 0, .74), .47), ('AGENTS', 4.7, 11, (0, 0, 0), 0), ('PULL REQUESTS', 3.3, 7, (3.86, 0, .74), -.47))   # name, width, columns, position, turn
FACE_Z = .015           # the front of the socket panel
LAMP_DY = .185          # a lamp sits this far above its socket
DESK_Y = 1.08           # the top of the desk
TITLE_Y = 3.716
CORD_COLOURS = ('#c81e10', '#0f3fbd', '#0f6a3a', '#efe6d0', '#d93f74', '#17130c')
# The side bays turn toward the robot. Two desks meet on the line that halves the angle between them, so that they do not overlap.
SIDE_AT, SIDE_RY = (3.86, 0, .74), .47
MITRE = tan(SIDE_RY / 2)
SIDE_MEET = SIDE_AT[2] / sin(SIDE_RY)                       # where the fronts of two bays meet, along the side bay
MAIN_MEET = SIDE_AT[0] - SIDE_MEET * cos(SIDE_RY)           # and along the AGENTS bay
PILLARS = ((-MAIN_MEET, .945, -.09), (MAIN_MEET, .945, -.09))
KEY_PITCH = .93                                             # keys stand a little closer together than the sockets, to clear the mitres
AO_DISTANCE = .45

def row_y(r): return 1.62 + r * .44
def pitch(w, cols): return (w - .5) / (cols - 1)
def col_x(w, cols, c): return (c - (cols - 1) / 2) * pitch(w, cols)
def face_half(w): return w / 2 - .124            # half the width of the socket panel
def to_world(at, ry, lx, y, lz): return [at[0] + lx * cos(ry) + lz * sin(ry), y, at[2] - lx * sin(ry) + lz * cos(ry)]
def r5(v): return [round(x, 5) for x in v]


def bay(name, w, cols, meet):
    hw = face_half(w)
    # cabinet: carcass, the frame round the socket panel, cornice, plinth and its dark kick
    wbox('carcass', w, 2.9, .46, .03, 'yellow', 0, 2.4, -.27)
    for s in (-1, 1): wbox('stile', .11, 2.74, .09, .012, 'yellow', s * (w / 2 - .055), 2.45, -.015)
    wbox('rail', w - .22, .11, .09, .012, 'yellow', 0, 1.135, -.015)
    wbox('cornice', w + .12, .22, .68, .035, 'yellow2', 0, 3.93, -.2)
    wbox('cornicetrim', w + .13, .014, .012, .004, 'steel', 0, 3.862, .142)
    wbox('plinth', w - .1, 2.09, .72, .03, 'yellow2', 0, -.095, .05)
    wbox('kick', w - .16, .2, .66, .01, 'graphite', 0, -1.22, .05)
    # the desk: a slab with a rounded front edge and a chrome strip along it
    left, right = (lambda z: -meet + z * MITRE), (lambda z: meet - z * MITRE)
    wextrude('desk', fillet([(-.15, .92), (1.15, .92, .02), (1.15, DESK_Y, .05), (-.15, DESK_Y)], .02, 5), left, right, 'ivory')
    wextrude('deskstrip', [(1.146, .975), (1.158, .975), (1.158, 1.015), (1.146, 1.015)], left, right, 'chrome', bevel=.003)
    # a steel bead round the socket panel. The thin trim is satin steel and not chrome: a mirror that is thinner than a
    # pixel of the screen shows as a row of sparks
    for s in (-1, 1): wbox('bead', .012, 2.63, .018, .004, 'steel', s * (w / 2 - .116), 2.505, .019)
    for y in (1.196, 3.814): wbox('bead', w - .244, .012, .018, .004, 'steel', 0, y, .019)
    # the socket panel: one strip for each row, with a real hole behind each socket, and a blank strip below and above
    G = .0015
    holes = [[(col_x(w, cols, c), row_y(r), .066) for c in range(cols)] for r in range(ROWS)]
    sheet('backing', -hw - .004, hw + .004, 1.2, 3.81, [h for row in holes for h in row], 'hole', z=.005, thick=0)
    sheet('strip', -hw, hw, 1.203, row_y(0) - .196 - G, [], 'face', FACE_Z)
    for r in range(ROWS): sheet('strip', -hw, hw, row_y(r) - .196 + G, row_y(r) + .244 - G, holes[r], 'face', FACE_Z)
    sheet('strip', -hw, hw, row_y(ROWS - 1) + .244 + G, 3.807, [], 'face', FACE_Z)
    # the holder of each printed number strip, the brass title frame and four screws
    for r in range(ROWS):
        for s in (-1, 1): wbox('holder', 2 * hw - .024, .006, .006, .002, 'steel', 0, row_y(r) - .152 + s * .038, FACE_Z + .003)
    wbox('titleplate', 1.16, .15, .01, .004, 'brass', 0, TITLE_Y, FACE_Z + .005)
    for s in (-1, 1):
        wbox('titlerim', 1.16, .012, .016, .004, 'brass', 0, TITLE_Y + s * .069, FACE_Z + .008)
        wbox('titlerim', .012, .15, .016, .004, 'brass', s * .574, TITLE_Y, FACE_Z + .008)
    for sx in (-1, 1):
        for y in (1.262, TITLE_Y): screw(waxis((sx * (w / 2 - .19), y, FACE_Z)), 2.1)
    return part(name, take())


def units():
    """The small parts, each at the origin. Socket parts and the plug point toward the viewer (web +z)."""
    out = []
    wlathe('ring', fillet([(.0615, -.006), (.0615, .016, .005), (.074, .022, .006), (.09, .014, .006), (.102, .005, .003), (.102, 0)], .004, 2), 'brass', (0, 0, 0), segs=24)
    out.append(part('SocketRing', take()))
    wlathe('sleeve', [(.0605, -.004), (.0605, -.05), (0, -.05)], 'hole', (0, 0, 0), segs=20)
    out.append(part('SocketSleeve', take()))
    wlathe('bezel', fillet([(.033, .003), (.036, .012, .003), (.046, .012, .004), (.05, 0)], .003, 2), 'chrome', (0, 0, 0), segs=18)
    out.append(part('LampBezel', take()))
    wlathe('dome', [(.034, 0)] + [(.034 * sin(a), .004 + .031 * cos(a)) for a in [pi / 2 * (1 - i / 5) for i in range(6)]], 'glass', (0, 0, 0), segs=16, sharp=0)
    out.append(part('LampDome', take()))
    # the plug: the origin is 0.09 behind its nose, and the cord leaves it at z = 0.43
    wlathe('tip', fillet([(0, -.092), (.017, -.092, .012), (.027, -.07, .01), (.027, -.045, 0), (.022, -.04, 0), (.022, -.032, 0), (.027, -.027, 0),
                          (.027, .055, 0), (.052, .055, .004), (.052, .085, .004), (.03, .085)], .002, 2), 'brass', (0, 0, 0), segs=18)
    shell = [(.03, .078), (.045, .078, .012), (.06, .1, .02), (.06, .145, 0)]
    for h in (.15, .185, .22): shell += [(.0565, h + .004, 0), (.0565, h + .012, 0), (.06, h + .016, 0)]
    shell += [(.06, .3, .03), (.046, .36, .01), (.03, .36)]
    wlathe('shell', fillet(shell, .004, 3), 'white', (0, 0, 0), segs=20)
    wlathe('relief', fillet([(.028, .352), (.05, .352, .004), (.049, .372), (.044, .376), (.046, .392), (.041, .396), (.043, .412), (.038, .416),
                             (.039, .44, .004), (.032, .446), (.03, .446)], .002, 1), 'rubber', (0, 0, 0), segs=16, sharp=0)
    out.append(part('Plug', take()))
    # a key on the desk: the origin is on the desk, and the lever leans toward the viewer
    A, B = (0, .006, -.043), (0, .115, .008); d = [b - a for a, b in zip(A, B)]; L = sum(x * x for x in d) ** .5
    wlathe('keybase', fillet([(0, .014), (.02, .014, .002), (.026, .011, .002), (.048, .011, .003), (.052, 0)], .002, 2), 'steel', (0, 0, 0), axis=(0, 1, 0), segs=20)
    wlathe('lever', [(.018, 0), (.014, L)], 'chrome', A, axis=d, segs=12)
    wlathe('ball', [(.03 * sin(a), -.03 * cos(a)) for a in [pi * i / 8 for i in range(9)]], 'red', B, axis=d, segs=14, sharp=0)
    out.append(part('DeskKey', take()))
    wlathe('grommet', fillet([(.036, -.004), (.036, .008, .004), (.05, .012, .005), (.064, .006, .004), (.066, 0)], .004, 2), 'brass', (0, 0, 0), axis=(0, 1, 0), segs=24)
    out.append(part('Grommet', take()))
    # a pillar between two bays: the origin is at its foot
    wlathe('pillar', fillet([(.19, 0), (.19, .1, .01), (.17, .12, .01), (.17, 2.9, .01), (.19, 2.93, .008), (.19, 3.03, .012), (.16, 3.05, .004), (0, 3.05)], .006, 3), 'yellow2', (0, 0, 0), axis=(0, 1, 0), segs=48)
    for h in (.145, 2.875): torus('band', .172, .009, 'chrome', waxis((0, h, 0), (0, 1, 0)), segs=48)
    out.append(part('Pillar', take()))
    return out


def build():
    return [bay('BayAgents', 4.7, 11, MAIN_MEET), bay('BaySide', 3.3, 7, SIDE_MEET)] + units()


def layout():
    """Where the page puts everything, from the same numbers that place the holes. Web axes."""
    bays, sockets, cords, keys = [], [], [], []
    for name, w, cols, at, ry in BAYS:
        q = [0, round(sin(ry / 2), 6), 0, round(cos(ry / 2), 6)]
        bays.append({'name': name, 'part': 'BayAgents' if name == 'AGENTS' else 'BaySide', 'p': list(at), 'ry': ry, 'width': w, 'cols': cols, 'pitch': round(pitch(w, cols), 6),
                     'title': {'p': [0, TITLE_Y, FACE_Z + .0112], 'w': 1.13, 'h': .12},
                     'strips': [{'p': [0, round(row_y(r) - .152, 4), FACE_Z + .0012], 'w': round(2 * face_half(w) - .03, 4), 'h': .068} for r in range(ROWS)]})
        for r in range(ROWS):
            for c in range(cols):
                sockets.append({'id': f'{name}-{r * cols + c + 1:02d}', 'bay': name, 'row': r, 'col': c, 'p': r5(to_world(at, ry, col_x(w, cols, c), row_y(r), FACE_Z)), 'q': q})
        for c in range(cols):
            keys.append({'p': r5(to_world(at, ry, col_x(w, cols, c) * KEY_PITCH, DESK_Y, .97)), 'q': q, 'away': c % 4 == 0, 'red': c % 3 == 0})
    for i in range(6):
        s = 1 if i % 2 else -1
        cords.append({'id': f'c{i + 1}', 'bay': 'AGENTS', 'side': s, 'base': [s * (.35 + (i // 2) * .62), 1.07, .78], 'colour': CORD_COLOURS[i % 6]})
    for name, w, cols, at, ry in BAYS:
        if name == 'AGENTS': continue
        for k, (lx, row, col) in enumerate(((-1.05, 3, 1), (-.35, 1, 2), (.35, 4, 4), (1.05, 2, 5))):
            cords.append({'id': f'c{len(cords) + 1}', 'bay': name, 'side': -1 if lx < 0 else 1, 'base': r5(to_world(at, ry, lx, 1.07, .78)),
                          'colour': CORD_COLOURS[(len(cords) + 2) % 6], 'line': f'{name}-{row * cols + col + 1:02d}'})
    return {'bays': bays, 'sockets': sockets, 'cords': cords, 'keys': keys, 'pillars': [list(p) for p in PILLARS],
            'lamp': {'dy': LAMP_DY, 'z': 0}, 'plug': {'seat': .04, 'tail': .43}, 'deskY': DESK_Y, 'floor': -1.3, 'wallZ': -4.2,
            'robot': {'seat': [0, 0, 1.72], 'hip': .62, 'shoulders': [[-.72, 1.5, -.03], [.72, 1.5, -.03]], 'upper': .95, 'fore': .92, 'extend': .9, 'grip': [0, 0, .24]}}


def placed(parts):
    """Copies of the cabinets and pillars where the page puts them, to cast shadows on the room when it is baked."""
    import bpy
    from mathutils import Matrix
    by = {p.name: p for p in parts}; out = []
    for name, w, cols, at, ry in BAYS:
        o = by['BayAgents' if name == 'AGENTS' else 'BaySide'].copy(); bpy.context.scene.collection.objects.link(o)
        o.matrix_world = Matrix.Translation(W(*at)) @ Matrix.Rotation(ry, 4, 'Z'); out.append(o)
    for p in PILLARS:
        o = by['Pillar'].copy(); bpy.context.scene.collection.objects.link(o); o.matrix_world = Matrix.Translation(W(*p)); out.append(o)
    return out
