"""Makes the clothes for the browser: bake.py OUT NAME ...  cuts, hangs, trims, shades and packs each piece as OUT/NAME.bin.
A jacket hangs over another piece (`over`), so bake that one first.

NAME.bin is a gzip of: the length of the JSON (4 bytes), the JSON, then for n points, one after the other:
place x, y, z (y down, steps of head.step); place with gravity 14 degrees to the right minus place, and 14 degrees towards us minus place (steps of .01);
cloth place x, y (steps of .005); normal x, y (bytes, folded octahedron, y up); part; light on the outside, light on the inside; then 3 x t corners.
Numbers of two bytes are differences to the one before, zigzag, all low bytes and then all high bytes."""
import gzip
import json
import pickle
import sys
import time
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
import cut
from cut import PARTS, even, long
from hang import Cloth, Form, Skin
from trim import Make, inset, loop, unit

TILT = np.radians(14)


def tshirt(m, high=.6):
    rib = [(-.12, .02), (-.1, .07), (.05, .115), (high - .05, .115), (high + .08, .07), (high + .1, .02), (high, -.02), (-.05, -.03)]
    m.band(loop(m.g), rib, True, 'trim', lean=(0, .25, 0))
    for e in ('F.hem', 'B.hem', 'SR.cuff', 'SL.cuff'):
        m.hem(e)


def stand(m, high, gap=1, lean=(0, 1.6, 0), thick=.05):
    """A stand collar with round corners, open in front."""
    ids = loop(m.g); ids = ids[gap:len(ids) - gap]
    p = m.frame(ids, smooth=1.5)[0]
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    c = np.minimum(np.minimum(l, l[::-1]), .6)
    h = (high - .6 + np.sqrt(np.maximum(0, .36 - (.6 - c) ** 2))) / high
    ring = [(-.14, thick), (0, thick * 2.2), (high * .5, thick * 2), (high * .93, thick * 1.7), (high, thick * .4), (high * .93, -thick), (high * .5, -thick), (-.1, -thick)]
    m.band(ids, ring, False, 'collar', lean=lean, high=h)


def kurta(m):
    stand(m, 1.15)
    x = .62
    m.patch([(-x, 3.32), (x, 3.32), (x, 14.6), (0, 15.3), (-x, 14.6)], 'F', .085, h=.42, stitch=('one', .1))
    for y in (4.6, 7.4, 10.2, 13.):
        m.button((0, y), 'F', .2, lift=.16)
    for e in ('F.hem', 'B.hem', 'SR.cuff', 'SL.cuff', 'F.slitR', 'F.slitL', 'B.slitR', 'B.slitL'):
        m.hem(e, .7)


def hoodie(m):
    # The pocket: its slanted edges stand off a little.
    m.patch([(-4.2, 15.9), (4.2, 15.9), (6.7, 20.6), (6.7, 24.1), (-6.7, 24.1), (-6.7, 20.6)], 'F', lambda q: .1 + .12 * np.exp(-np.abs(np.abs(q[:, 0]) - 4.2 - (q[:, 1] - 15.9) * .53) / .8) * (q[:, 1] < 21), h=.5, stitch=('twin', .22))
    for s, y in ((1, 6.3), (-1, 5.9)):                         # short, so that they hang above the words
        m.cord([(s * .75, 3.9), (s * 1.05, 4.7), (s * 1.12, 5.4), (s * 1.1, y)], 'F')
        m.button((s * .75, 3.95), 'F', .17, 'metal', .05)
    ids = np.r_[m.g['edge']['HR.face'][::-1], m.g['edge']['HL.face'][1:]]
    rim = [(-.36, .02), (-.3, .09), (-.08, .16), (.1, .12), (.16, .02), (.1, -.08), (-.08, -.12), (-.3, -.06)]
    m.band(ids, rim, False, 'collar', smooth=.7, ends=1.5)
    m.F[-1] = np.concatenate([m.g['flat'][ids] + [max(0, -a), 0] for a, _ in rim])      # printed like the hood it lies on
    for e in ('RF.end', 'RB.end', 'CR.end', 'CL.end'):
        m.hem(e, .5, .13)


def denim(m):
    m.collar(loop(m.g), fall=2.7, point=1.2, tip=1.1, skin=Skin(m.x, m.g['who'][m.g['tri']]))
    for k, s in (('R', 1), ('L', -1)):
        f = 'F' + k
        m.strip(f + '.edge', 1.35, .06)
        m.strip(f + '.hem', 1.7, .11)
        m.strip(f'S{k}.cuff', 2., .09)
        m.patch([(s * x, y) for x, y in [(4.3, 7.7), (8.5, 7.7), (8.5, 9.3), (6.4, 10.2), (4.3, 9.3)]], f, .1, h=.42, stitch=('twin', .2))
        m.button((s * 6.4, 9.45), f, .27, 'metal', .19)
        m.button((1.2, m.g['flat'][m.g['edge'][f'S{k}.cuff'], 1].max() - 1), f'S{k}', .3, 'metal', .17)
        for e in (f + '.hem', f + '.edge', f'S{k}.cuff'):
            m.hem(e, .9, .13)
        # Flat seams: the yoke, and two that run down from the pocket.
        for q in ([(3.8, 7.6), (9.4, 7.6)], [(4.6, 9), (5.6, 22.6)], [(8.2, 9), (7.7, 22.2)]):
            m.drawn += [('front', kind, np.array(q) * [s, 1]) for kind in ('seam', 'twin')]
        m.drawn += [('back', kind, np.array([(s * 5., 6.6), (s * 3.4, 22)])) for kind in ('seam', 'twin')]
    m.drawn += [('back', kind, np.array([(-9.6, 6.2), (0, 6.8), (9.6, 6.2)])) for kind in ('seam', 'twin')]
    for y in (5.2, 9.2, 13.2, 17.2, 21.2):
        e = inset(m.g, 'FR.edge', .68)
        m.button((np.interp(y, e[::-1, 1], e[::-1, 0]), y), 'FR', .3, 'metal', .14)
        m.drawn.append(('front', 'one', np.array([(-np.interp(y, e[::-1, 1], e[::-1, 0]) + d, y) for d in (-.35, .35)])))
    m.strip('B.hem', 1.7, .11)
    m.hem('B.hem', .9, .13)


def oversized(m):
    tshirt(m, .85)


def closed(m, y, end, wide, at):
    """A placket down the front with buttons, below a collar."""
    m.patch([(-wide, y), (wide, y), (wide, end), (-wide, end)], 'F', .07, h=.45, stitch=('one', .12))
    for q in at:
        m.button((0, q), 'F', .19, lift=.13, k=12)


def polo(m):
    m.collar(loop(m.g), stand=.7, fall=2., point=.5, tip=-.3, skin=Skin(m.x, m.g['who'][m.g['tri']]), thick=.04)
    closed(m, 3.15, 9., .6, (4.7, 7.2))
    for e in ('F.hem', 'B.hem'):
        m.hem(e)
    for e in ('SR.cuff', 'SL.cuff'):
        m.band(m.g['edge'][e], [(-.05, .02), (0, .08), (.62, .08), (.7, .03), (.62, -.03), (0, -.03)], True, 'trim')


def shirt(m):
    m.collar(loop(m.g), stand=1.05, fall=2.1, point=.9, tip=-.2, skin=Skin(m.x, m.g['who'][m.g['tri']]), thick=.035)
    closed(m, 3.25, 29.2, .65, (4.6, 8., 11.4, 14.8, 18.2, 21.6, 25.))
    m.patch([(2.9, 7.4), (6.9, 7.4), (6.9, 11.7), (4.9, 12.4), (2.9, 11.7)], 'F', .06, h=.45, stitch=('one', .1))
    for k in 'RL':
        m.strip(f'S{k}.cuff', 2.4, .06)
        m.button((1.2, m.g['flat'][m.g['edge'][f'S{k}.cuff'], 1].max() - 1.2), f'S{k}', .19, lift=.13, k=12)
    for e in ('F.hem', 'B.hem', 'SR.cuff', 'SL.cuff'):
        m.hem(e, .4, .06)
    m.drawn += [('back', kind, np.array([(-9.4, 4.9), (9.4, 4.9)]) + [0, off]) for kind, off in (('seam', 0), ('one', -.12))]
    m.drawn += [('back', 'seam', np.array([(x, 5.), (x, 9.5)])) for x in (-.7, .7)]


def nehru(m):
    stand(m, 1.35, 0, thick=.06)
    for k, s in (('R', 1), ('L', -1)):
        f = 'F' + k
        m.patch([(s * x, y) for x, y in [(6., 18.7), (9.6, 18.5), (9.6, 19.4), (6., 19.6)]], f, .09, stitch=('one', .1))
        for e in (f + '.edge', f + '.hem', f + '.arm', 'B.arm' + k):
            m.hem(e, .8, .11)
    m.patch([(5.4, 9.4), (8.7, 9.1), (8.7, 9.9), (5.4, 10.2)], 'FR', .09, stitch=('one', .1))
    m.hem('B.hem', .8, .11)
    for y in (4.8, 8.6, 12.4, 16.2, 20.):
        e = inset(m.g, 'FR.edge', .75)
        x = np.interp(y, e[::-1, 1], e[::-1, 0])
        m.button((x, y), 'FR', .29, lift=.13)
        m.drawn.append(('front', 'one', np.array([(-x - .3, y), (-x + .3, y)])))
    m.drawn += [('back', 'seam', np.array([(s * 5.4, 9.), (s * 4.4, 26)])) for s in (1, -1)]


def bomber(m):
    ids = loop(m.g)
    rib = [(-.12, .02), (-.1, .1), (.1, .16), (1.5, .14), (1.68, .08), (1.72, 0), (1.62, -.06), (-.05, -.05)]
    l = np.linspace(0, 1, len(ids)); c = np.minimum(l, 1 - l) * 40
    m.band(ids, rib, False, 'trim', lean=(0, 1.3, 0), high=.55 + .45 * np.clip(c, 0, 1))
    for k, s in (('R', 1), ('L', -1)):
        f = 'F' + k
        m.patch([(s * x, y) for x, y in [(6., 13.6), (6.9, 13.3), (9.1, 18.3), (8.2, 18.7)]], f, .1, h=.45, stitch=('one', .1))
        m.hem(f + '.edge', .8, .1); m.hem(f'RF{k}.a', .4, .1)
        # The zip: its flat place lies far off, there the page draws teeth.
        m.band(np.r_[m.g['edge'][f + '.edge'][::-1], m.g['edge'][f'RF{k}.a'][1:]], [(-.02, .06), (.13, .06), (.16, 0), (.13, -.06), (-.02, -.06)], False, 'metal', smooth=.7)
        m.F[-1] = m.F[-1] + [10, 0]
    for e in ('RFR.end', 'RFL.end', 'RB.end', 'CR.end', 'CL.end'):
        m.hem(e, .5, .13)
    m.patch([(-1.7, 7.), (1.7, 7.), (1.7, 10.6), (-1.7, 10.6)], 'SR', .08, h=.45, stitch=('twin', .16))


NECK = {f'{p}.neck{k}': .93 for p in 'FB' for k in 'RL'} | {f'F{k}.neck': .95 for k in 'RL'}
# bend: how stiff; look: which cloth the page draws; area: places for a print, x, y, width, height in inches of that part ("under": what an open jacket shows of the T-shirt).
PIECES = {
    'tshirt': dict(trim=tshirt, bend=.015, look='jersey', arms=76, stitch=[('hem cuff', 'twin', .8)],
                   area={'chest': ['front', -5.46, 4.39, 11.32, 14.15], 'back': ['back', -5.92, 3.88, 11.63, 14.54], 'sleeve': ['left', -2, 3.6, 4, 4]}),
    'kurta': dict(trim=kurta, bend=.03, look='weave', stitch=[('hem cuff slitR slitL', 'one', .7)],
                  area={'chest': ['front', -5.49, 4.31, 10.38, 12.98], 'back': ['back', -5.62, 3.88, 11.63, 14.54], 'sleeve': ['left', -2, 7, 4, 5], 'border': {'hem': 4.5, 'cuff': 2.6}}),
    'hoodie': dict(trim=hoodie, bend=.05, stiff={'HR': 8, 'HL': 8, 'HR.face': 12, 'HL.face': 12}, pegs=.7, look='fleece', stitch=[('face', 'one', .95), ('hem', 'twin', .15)],
                   area={'chest': ['front', -3.96, 5.95, 8.31, 10.39], 'back': ['back', -5.62, 7.88, 11.84, 14.8], 'sleeve': ['left', -2, 8, 4, 6]}),
    'denim': dict(trim=denim, bend=.12, stiff={'FR.edge': 5, 'FL.edge': 5, 'FR.hem': 4, 'FL.hem': 4, 'B.hem': 4}, look='denim', over='tshirt', open=.5, stitch=[('hem', 'twin', 1.6), ('hem edge cuff', 'one', .12), ('cuff', 'twin', 1.9), ('edge', 'twin', 1.25)],
                  area={'under': ['front', -4.99, 4.42, 9.97, 12.46], 'back': ['back', -5.92, 3.68, 11.84, 14.8], 'sleeve': ['left', -2, 8, 4, 6]}),
    'oversized': dict(trim=oversized, bend=.03, look='jersey', arms=76, stitch=[('hem cuff', 'twin', .8)],
                      area={'chest': ['front', -4.68, 5.52, 9.55, 11.94], 'back': ['back', -5.4, 4.5, 10.8, 13.5], 'sleeve': ['left', -2.5, 4, 5, 4.6]}),
    'polo': dict(trim=polo, bend=.02, look='jersey', arms=76, stitch=[('hem', 'twin', .8)],
                 area={'chest': ['front', -5.09, 5.31, 10.38, 12.98], 'back': ['back', -6.03, 3.68, 12.05, 15.06], 'sleeve': ['left', -2, 3.4, 4, 4]}),
    'shirt': dict(trim=shirt, bend=.03, look='weave', stitch=[('hem', 'one', .3), ('cuff', 'one', 2.28), ('cuff', 'one', .14)],
                  area={'chest': ['front', -4.16, 4.34, 8.72, 10.9], 'back': ['back', -5.2, 4.9, 10.8, 13.5], 'sleeve': ['left', -2, 7, 4, 5]}),
    'nehru': dict(trim=nehru, bend=.1, stiff={'FR.edge': 5, 'FL.edge': 5}, look='weave', over='kurta', open=.1, stitch=[('hem edge arm armR armL', 'one', .22)],
                  area={'under': ['front', -4.67, 4.73, 9.35, 11.69], 'back': ['back', -5.83, 4.08, 12.05, 15.06]}),
    'bomber': dict(trim=bomber, bend=.06, stiff={'FR.edge': 5, 'FL.edge': 5}, look='weave', over='tshirt', open=.5, stitch=[('edge', 'one', .3)],
                   area={'under': ['front', -4.79, 4.81, 10.18, 12.72], 'back': ['back', -4.99, 4.91, 10.18, 12.72], 'sleeve': ['left', -2, 8, 4, 6]}),
}


def hang(name, spec, out):
    pattern = getattr(cut, name)()
    g = pattern.cut()
    under = pickle.load(open(f'{out}/{spec["over"]}.pkl', 'rb')) if 'over' in spec else None
    e = [k for k in NECK if k in g['edge']]
    c = Cloth(g, bend=spec['bend'], tight={k: NECK[k] for k in e}, stiff=spec.get('stiff', {}))
    form = Form(.1 if under else 0)
    hood = np.zeros((c.n, 1), np.float32)
    for q in ('HR', 'HL') if name == 'hoodie' else ():                         # the rim of the hood stays on its curve, the rest falls
        i = g['panel'] == g['names'].index(q)
        hood[g['who'][i]] = .6
        c.pull[g['who'][i], 1] = -2.5 * np.clip(g['flat'][i, 0] / 3, 0, 1) * np.clip(-g['flat'][i, 1] / 5, 0, 1)
        c.hold[g['who'][g['edge'][q + '.face'][:-4]]] = 0

    def calm(x):                                               # thick fleece has no small creases, and its neck seam is even
        for _ in range(5 if hood.any() else 0):
            i = g['who'][loop(g)[:-1]]
            x = x + hood * (c.mean @ x - x); x[i] = gaussian_filter1d(x[i], 1.5, axis=0, mode='wrap')
        return x
    c.fall(form, .5, gravity=(0, -.05, 0), drag=12, iron=.5 * (hood == 0))
    if under:
        c.under = Skin(*under[0]); c.touch = .3
        c.hold[g['who'][np.concatenate([g['edge'][k] for k in e])]] = 0
        k = np.isin(g['panel'], [g['names'].index(p) for p in ('FR', 'FL')])
        c.pull[g['who'][k], 0] = np.sign(g['flat'][k, 0]) * np.clip(1 - (np.abs(g['flat'][k, 0]) - 2) / 8, 0, 1) * spec['open']
    c.fall(form, .9, arms=(42, spec.get('arms', 80)))
    c.fall(form, 1.2, drag=4)
    s = np.abs(c.strain())
    assert np.percentile(s, 95) < .2 and np.isfinite(c.x).all(), f'{name} is torn or stretched'
    x, v, states = c.x, c.v, [calm(c.x)]
    if under:                                                  # a jacket swings with what it lies on, or that would come through
        body = np.unique(under[0][1])
        far, near = cKDTree(under[0][0][body]).query(x, k=40)
        w = 1 / (far + .6) ** 2; w /= w.sum(1, keepdims=True)
        return g, states + [x + ((q - under[0][0])[body][near] * w[..., None]).sum(1) for q, _ in under[1:]]
    top = np.clip((-1.5 - x[:, 1:2]) / 4.5, 0, 1); top = top * top * (3 - 2 * top)
    for way in (np.sin(TILT), -np.cos(TILT), 0), (0, -np.cos(TILT), np.sin(TILT)):
        c.x, c.v = x.copy(), v * 0
        c.fall(form, .9, gravity=way, drag=5, lean=np.tan(TILT) * .8 * np.array([way[0] > 0, 0, way[2] > 0]))
        states.append(states[0] + (calm(c.x) - states[0]) * top)
    return g, states


def light(p, n, tri, rays=110, cell=.22):
    """How much sky every point sees, outside and inside: pictures of the depth from many sides."""
    k = np.arange(rays) + .5
    z, a = 1 - 2 * k / rays, k * 2.399963
    ways = np.c_[np.sqrt(1 - z * z) * np.cos(a), z, np.sqrt(1 - z * z) * np.sin(a)]
    w = np.array([[i, j, 4 - i - j] for i in range(5) for j in range(5 - i)]) / 4
    dense = np.einsum('kc,tcd->ktd', w, p[tri]).reshape(-1, 3)
    out, full = np.zeros((2, len(p))), np.zeros((2, len(p)))
    for d in ways:
        u = unit(np.cross(d, [.3, .9, .2])); v = np.cross(d, u)
        q = np.stack([dense @ u, dense @ v], 1); lo = q.min(0) - 1
        size = ((q.max(0) - lo) / cell + 3).astype(int)
        i = ((q - lo) / cell).astype(int)
        far = np.full(size.prod(), -1e9)
        np.maximum.at(far, i[:, 0] * size[1] + i[:, 1], dense @ d)
        sky = .75 + .25 * d[1]
        for side, s in enumerate((1, -1)):
            at = p + n * s * .16
            j = ((np.stack([at @ u, at @ v], 1) - lo) / cell).astype(int)
            seen = far[np.clip(j[:, 0], 0, size[0] - 1) * size[1] + np.clip(j[:, 1], 0, size[1] - 1)] < at @ d + .2
            c = np.maximum(0, n @ d * s) * sky
            out[side] += seen * c; full[side] += c
    a = out / np.maximum(full, 1e-6)
    m = np.ones(len(p)); s = a.copy()                          # neighbours share, so that single rays do not show
    for i, j in ((0, 1), (1, 2), (2, 0)):
        for i, j in ((i, j), (j, i)):
            for side in (0, 1):
                np.add.at(s[side], tri[:, i], a[side][tri[:, j]])
            np.add.at(m, tri[:, i], 1)
    return s / m


def lines(g, spec, drawn):
    """What is drawn on the cloth: seams, and rows of stitches so far from an edge."""
    out = []
    flat, part = g['flat'], g['part']

    def add(kind, q, p):
        q = q[np.linspace(0, len(q) - 1, max(2, min(len(q), 24))).astype(int)] if len(q) > 24 and kind == 'seam' else q
        q = q * [-1, 1] if p in (1, 3) else q
        out.append([PARTS[p], kind, *np.round(q, 2).ravel().tolist()])
    for pair in g['seams']:
        for e in pair:
            add('seam', flat[g['edge'][e]], part[g['edge'][e][0]])
    for ends, kind, off in spec['stitch']:
        for e, ids in g['edge'].items():
            if e.split('.')[1] in ends.split() and part[ids[0]] < 4:
                add(kind, inset(g, e, off), part[ids[0]])
    for p, kind, q in drawn:
        add(kind, q, PARTS.index(p))
    return out


def outline(g):
    """The edge of every panel of the pattern by part, as closed polygons for the print file."""
    out = {}
    for p in g['names']:
        runs = [g['flat'][ids] for e, ids in g['edge'].items() if e.split('.')[0] == p]
        part = PARTS[g['part'][g['edge'][next(e for e in g['edge'] if e.split('.')[0] == p)][0]]]
        q = np.concatenate([even(r, 1 if long(r) < 1.001 * np.linalg.norm(r[-1] - r[0]) else 6)[:-1] for r in runs]) * [-1 if part in ('back', 'right') else 1, 1]
        assert len(q) <= 60
        out.setdefault(part, []).append(np.round(q, 2).tolist())
    return out


def pegs(g, x, at):
    """Where two clothes pegs bite: on both shoulder seams, so far from the neck to the arm."""
    ids = [g['who'][g['edge'][next(k for k in names if k in g['edge'])]] for names in (('F.shL', 'FL.sh'), ('F.shR', 'FR.sh'))]
    ids = [i if abs(x[i[0], 0]) < abs(x[i[-1], 0]) else i[::-1] for i in ids]
    return [np.round(x[i[round(at * (len(i) - 1))]], 2).tolist() for i in ids]


def pack(path, head, arrays):
    raw = []
    for kind, a in arrays:
        if kind == 2:
            d = np.diff(a.astype(np.int64), prepend=0)
            z = ((d << 1) ^ (d >> 63)).astype('<u2')
            raw += [(z & 255).astype(np.uint8).tobytes(), (z >> 8).astype(np.uint8).tobytes()]
        else:
            raw.append(a.tobytes())
    j = json.dumps(head, separators=(',', ':')).encode()
    data = gzip.compress(len(j).to_bytes(4, 'little') + j + b''.join(raw), 9, mtime=0)
    open(path, 'wb').write(data)
    return len(data)


def bake(name, out):
    t0, spec = time.time(), PIECES[name]
    g, states = hang(name, spec, out)
    body = g['who'][g['tri'][g['part'][g['tri'][:, 0]] < 2]]     # a jacket lies on the body only: sleeves below it are not shown, or hang outside
    pickle.dump([(x, body) for x in states], open(f'{out}/{name}.pkl', 'wb'))
    made = []
    for x in states:
        m = Make(g, x); spec['trim'](m); made.append(m.done()); drawn = m.drawn
    p, n, flat, part, tri = made[0]
    assert all(len(q[0]) == len(p) for q in made) and len(p) < 14000, f'{name}: {len(p)} points'
    shade = light(p, n, tri)
    flat = flat.copy()
    flat[(part == 1) | (part == 3)] *= [-1, 1]                 # as seen by somebody who looks at that side
    # Points in the order of the cloth, corners in the order of the points: small differences.
    order = np.lexsort((np.arange(len(p)), np.r_[np.lexsort((g['flat'][:, 0], np.round(g['flat'][:, 1] / g['h'] / .866), g['panel'])).argsort(), np.arange(len(g['flat']), len(p))]))
    back = order.argsort()
    tri = back[tri]; r = tri.argmin(1)
    tri = np.stack([tri[np.arange(len(tri)), (r + k) % 3] for k in range(3)], 1)
    tri = tri[np.lexsort((tri[:, 1], tri[:, 0]))]
    p, n, flat, part, shade = p[order], n[order], flat[order], part[order], shade[:, order]
    sway = [(q[0][order] - p) for q in made[1:]]
    n[np.abs(n).sum(1) < .1] = [0, 1, 0]
    o = n / np.abs(n).sum(1, keepdims=True)
    fold = (1 - np.abs(o[:, 1::-1])) * np.where(o[:, :2] >= 0, 1, -1)
    o = np.where(o[:, 2:] < 0, fold, o[:, :2])
    step = .002
    down = p * [1, -1, 1]
    ext = {PARTS[k]: [*np.floor(flat[part == k].min(0)).tolist(), *np.ceil(flat[part == k].max(0)).tolist()] for k in range(6) if (part == k).any()}
    hem = {e: round(float(g['flat'][g['edge'][k], 1].max()), 2) for e, k in (('front', 'F.hem'), ('back', 'B.hem'), ('sleeve', 'SR.cuff')) if k in g['edge']}
    span = np.concatenate([down] + [(q[0] * [1, -1, 1])[order] for q in made[1:]])
    head = dict(name=name, n=len(p), t=len(tri), step=step, look=spec['look'], over=spec.get('over'), box=[np.round(down.min(0), 2).tolist(), np.round(down.max(0), 2).tolist()],
                size=np.round(2 * np.abs(span[:, 0]).max(), 1).tolist(), low=round(float(span[:, 1].max()), 2), area=spec['area'], pegs=pegs(g, states[0], spec.get('pegs', .5)), hem=hem, ext=ext, outline=outline(g), lines=lines(g, spec, drawn))
    two = lambda a, s: [(2, np.round(a[:, k] / s).astype(int)) for k in range(a.shape[1])]
    arrays = two(down, step) + two(sway[0] * [1, -1, 1], .01) + two(sway[1] * [1, -1, 1], .01) + two(flat, .005)
    arrays += [(1, np.round(o[:, k] * 127).astype(np.int8)) for k in (0, 1)] + [(1, part.astype(np.uint8))] + [(1, np.round(np.clip(q, 0, 1) * 255).astype(np.uint8)) for q in shade]
    arrays += [(2, tri[:, k]) for k in range(3)]
    size = pack(f'{out}/{name}.bin', head, arrays)
    np.savez(f'{out}/{name}.npz', x=made[0][0], tri=made[0][4], part=made[0][3])
    print(f'{name}: {len(p)} points, {len(tri)} triangles, {size / 1024:.0f} KB, {time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    for name in sys.argv[2:]:
        bake(name, sys.argv[1])
