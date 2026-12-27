"""The patterns: flat panels with named edges, sewn along pairs of edges.
Inches. On the cloth x goes to the right and y down from the top of the shoulder; a sleeve has x = 0 on its middle line (front is plus) and y along the arm.
In the room x goes to the right on the screen, y up, z towards us; 0 is the middle of the neck at the height of the shoulders."""
import numpy as np
from scipy.spatial import Delaunay

PARTS = ['front', 'back', 'left', 'right', 'trim', 'collar', 'button', 'metal', 'inside']      # left and right as on the screen


def curve(*p, n=60):
    """A Bezier curve through its control points."""
    p, t = np.array(p, float)[:, None], np.linspace(0, 1, n)[None, :, None]
    while len(p) > 1:
        p = p[:-1] * (1 - t) + p[1:] * t
    return p[0]


def long(line):
    return np.linalg.norm(np.diff(line, axis=0), axis=1).sum()


def even(line, n):
    """The same line as n + 1 points at even distances."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    q = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(q, s, c) for c in line.T], 1)


def flip(line):
    return line[::-1] * [-1, 1]


def fill(outline, h):
    """Points inside a closed outline, and triangles that turn from x to y."""
    lo, hi = outline.min(0), outline.max(0)
    m = np.ceil(max(-lo[0], hi[0]) / h) + 1
    grid = np.array([(x + (j % 2) * h / 2, y) for j, y in enumerate(np.arange(lo[1], hi[1], h * .866)) for x in np.arange(-m, m) * h])
    a, b = outline, np.roll(outline, -1, 0)

    def within(q):
        hit = (a[:, 1] > q[:, 1, None]) != (b[:, 1] > q[:, 1, None])
        x = (b[:, 0] - a[:, 0]) * (q[:, 1, None] - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0]
        return (hit & (q[:, 0, None] < x)).sum(1) % 2 == 1

    grid = grid[within(grid)]
    d = b - a
    t = np.clip(((grid[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
    grid = grid[np.linalg.norm(grid[:, None] - a - t[..., None] * d, axis=2).min(1) > h * .6]
    pts = np.r_[outline, grid]
    tri = Delaunay(pts).simplices
    e, f = pts[tri[:, 1]] - pts[tri[:, 0]], pts[tri[:, 2]] - pts[tri[:, 0]]
    turn = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
    tri[turn < 0] = tri[turn < 0][:, ::-1]
    return pts, tri[(np.abs(turn) > .02 * h * h) & within(pts[tri].mean(1))]


class Pattern:
    def __init__(s, h):
        s.h, s.panels, s.seams = h, {}, []

    def panel(s, name, part, runs, place, out):
        """runs: the outline, edge after edge; place: cloth to room at the start; out: 1 if turning from x to y looks outwards."""
        s.panels[name] = dict(part=part, runs=runs, place=place, out=out)

    def sew(s, *pairs):
        s.seams += [tuple(q.split('.') for q in p.split('=')) for p in pairs]

    def cut(s):
        num = {(p, r): max(2, round(long(l) / s.h)) for p, v in s.panels.items() for r, l in v['runs'].items()}
        for a, b in s.seams:
            num[tuple(a)] = num[tuple(b)] = max(num[tuple(a)], num[tuple(b)])
        flat, part, start, tris, edge, base, panel = [], [], [], [], {}, 0, []
        for k, (p, v) in enumerate(s.panels.items()):
            lines, at = [], base
            for r, l in v['runs'].items():
                lines.append(even(l, num[p, r])[:-1])
                edge[p, r] = np.arange(at, at + num[p, r] + 1); at += num[p, r]
            edge[p, r][-1] = base
            pts, tri = fill(np.concatenate(lines), s.h)
            tris.append((tri if v['out'] > 0 else tri[:, ::-1]) + base)
            flat.append(pts); part.append(np.full(len(pts), PARTS.index(v['part']))); start.append(v['place'](pts)); panel.append(np.full(len(pts), k))
            base += len(pts)
        flat, start = np.concatenate(flat), np.concatenate(start)
        up = np.arange(base)

        def root(i):
            while up[i] != i:
                i = up[i]
            return i
        for a, b in s.seams:
            i, j = edge[tuple(a)], edge[tuple(b)]
            if np.linalg.norm(start[i] - start[j], axis=1).sum() > np.linalg.norm(start[i] - start[j[::-1]], axis=1).sum():
                j = j[::-1]
            for q, w in zip(i, j):
                q, w = root(q), root(w)
                up[max(q, w)] = min(q, w)
        _, who = np.unique([root(i) for i in range(base)], return_inverse=True)
        n = who.max() + 1
        first = np.stack([np.bincount(who, start[:, k], n) / np.bincount(who, minlength=n) for k in range(3)], 1)
        return dict(h=s.h, seams=[('.'.join(a), '.'.join(b)) for a, b in s.seams], flat=flat, part=np.concatenate(part), panel=np.concatenate(panel), who=who, tri=np.concatenate(tris), start=first, edge={f'{p}.{r}': e for (p, r), e in edge.items()}, names=list(s.panels), out=[v['out'] for v in s.panels.values()])


# ---- drafts

def half(neck, drop, shoulder, pit, hem, hollow=(8.2, 8.4), waist=0., curved=0., slit=None, wide=None):
    """The right half of a front or back, from the middle of the neck to the middle of the hem."""
    (sx, sy), (px, py), (hx, hy) = shoulder, pit, hem
    side = curve((px, py), (px + waist, (py + hy) / 2), (hx, hy))
    out = {'neck': curve((0, drop), (neck * .62, drop), (neck * .98, drop * .5), (neck, 0)), 'sh': curve((neck, 0), (sx, sy)),
           'arm': curve((sx, sy), (hollow[0], sy + (py - sy) * .55), (hollow[1], py - .1), (px, py)), 'side': side}
    if slit:
        k = np.searchsorted(side[:, 1], slit)
        out['side'], out['slit'] = side[:k + 1], side[k:]
    out['hem'] = curve((hx, hy), (hx * .55, hy + curved), (0, hy + curved))
    return out


def whole(q):
    """Both halves as one outline."""
    ks = [k for k in q if k != 'hem']
    o = {k + 'R': q[k] for k in ks}
    o['hem'] = np.r_[q['hem'], flip(q['hem'])[1:]]
    return o | {k + 'L': flip(q[k]) for k in ks[::-1]}


def sleeve(arm, wide, length, cuff, bend=0.):
    """arm: length of one armhole edge; wide and cuff: half of the way round. The cap is as high as the armhole asks for."""
    lo, hi = .5, 9.
    for _ in range(40):
        c = (lo + hi) / 2
        cap = curve((0, 0), (wide * .52, 0), (wide * .5, c), (wide, c))
        lo, hi = (c, hi) if long(cap) < arm * 1.01 else (lo, c)
    under = curve((wide, c), (wide * .5 + cuff * .5 + bend, (c + length) / 2), (cuff, length))
    return {'capF': cap, 'underF': under, 'cuff': curve((cuff, length), (-cuff, length)), 'underB': flip(under), 'capB': flip(cap)}


def round_body(q, side):
    """Puts a flat front (side 1) or back (-1) round a torso, open towards the shoulders."""
    (nx, _), (sx, sy), (px, py) = q['sh'][0], q['sh'][-1], q['arm'][-1]
    ys, xs = np.concatenate([q[k][k != 'arm':] for k in ('arm', 'side', 'slit') if k in q]).T[::-1]

    def place(p):
        x, y = p.T
        w = np.interp(y, ys, np.maximum(xs, sx * .98))
        top = np.interp(np.abs(x), [nx, sx], [0, sy])
        s = np.clip((y - top) / 7.5, 0, 1)
        deep, a = np.sqrt(1 - (1 - s) ** 2), np.clip(x / w, -1, 1) * np.pi / 2
        return np.c_[x * (1 - s) + .765 * w * np.sin(a) * s, -y, side * (.35 + .47 * w * np.cos(a)) * deep]
    return place


def round_arm(q, tip, side, down):
    """Rolls a sleeve round an arm that points down by so many degrees."""
    ys, xs = np.r_[0, q['underF'][:, 1], 99], np.r_[q['underF'][0, 0], q['underF'][:, 0], q['underF'][-1, 0]]
    a = np.radians(down)
    along, out = np.array([side * np.cos(a), -np.sin(a), 0]), np.array([side * np.sin(a), np.cos(a), 0])

    def place(p):
        w = np.interp(p[:, 1], ys, xs)
        t, r = p[:, 0] / w * np.pi, w / np.pi
        return np.array([side * tip[0], -tip[1], 0]) + p[:, 1:] * along + (r * np.cos(t) - xs[0] / np.pi)[:, None] * out + (r * np.sin(t))[:, None] * [0, 0, 1]
    return place


ANGLE = 42


def shell(h, front, back, arm=None, open_=False):
    """Front, back and sleeves, sewn."""
    g = Pattern(h)
    if open_:
        for s, k in ((1, 'R'), (-1, 'L')):
            g.panel('F' + k, 'front', {a: b * [s, 1] for a, b in front.items()}, round_body(front, 1), -1)
    else:
        g.panel('F', 'front', whole(front), round_body(front, 1), -1)
    g.panel('B', 'back', whole(back), round_body(back, -1), 1)
    fr = lambda run, k: f'FR.{run}' if open_ and k == 'R' else f'FL.{run}' if open_ else f'F.{run}{k}'
    for k, s in (('R', 1), ('L', -1)):
        g.sew(f'{fr("sh", k)}=B.sh{k}', f'{fr("side", k)}=B.side{k}')
        if arm:
            g.panel('S' + k, 'right' if s > 0 else 'left', arm, round_arm(arm, front['sh'][-1], s, ANGLE), s)
            g.sew(f'{fr("arm", k)}=S{k}.capF', f'B.arm{k}=S{k}.capB', f'S{k}.underF=S{k}.underB')
    return g


def away(f, neck, hem, edge):
    """Cuts a front away from the middle, so that it hangs open: hem and edge are control points, down from the side and up to the neck."""
    f['neck'] = f['neck'][f['neck'][:, 0] > neck]
    f['hem'] = curve(f['hem'][0], *hem)
    f['edge'] = curve(hem[-1], *edge, f['neck'][0])


def ribbing(g, y, body, wide, high, arm=None, cuff=0., deep=0.):
    """Bands of rib, cut shorter than the edge they are sewn to: round the hem at y, and round the wrists."""
    def band(w, d):
        return {'top': curve((w, 0), (-w, 0)), 'a': curve((-w, 0), (-w, d)), 'end': curve((-w, d), (w, d)), 'b': curve((w, d), (w, 0))}
    full, e = body['hem'][[0, -1], 0]
    split = 'FR' in g.panels
    for n, side in (('F', 1), ('B', -1)):
        put = round_body(body, side)
        for k, s in (('R', 1), ('L', -1)) if split and side > 0 else ():
            w, by = e + (full - e) * wide / full, full / wide
            runs = {'top': curve((w, 0), (e, 0)), 'a': curve((e, 0), (e, high)), 'end': curve((e, high), (w, high)), 'b': curve((w, high), (w, 0))}
            g.panel('RF' + k, 'trim', {a: b * [s, 1] for a, b in runs.items()}, lambda p, s=s, put=put: put(np.c_[s * (e + (np.abs(p[:, 0]) - e) * by), p[:, 1] + y]), -1)
            g.sew(f'RF{k}.top=F{k}.hem')
        if split and side > 0:
            continue
        g.panel('R' + n, 'trim', band(wide, high), (lambda put: lambda p: put(p * [full / wide, 1] + [0, y]))(put), -side)
        g.sew(f'R{n}.top={n}.hem')
    g.sew(*(('RFL.b=RB.a', 'RFR.b=RB.b') if split else ('RF.a=RB.a', 'RF.b=RB.b')))
    for k, s in (('R', 1), ('L', -1)) if arm else ():
        end, put = arm['cuff'][0], round_arm(arm, body['sh'][-1], s, ANGLE)
        g.panel('C' + k, 'trim', band(cuff, deep), (lambda put: lambda p: put(p * [end[0] / cuff, 1] + [0, end[1]]))(put), s)
        g.sew(f'C{k}.top=S{k}.cuff', f'C{k}.a=C{k}.b')


def tshirt(h=.38):
    f = half(3.75, 3.7, (9.1, 1.7), (10.4, 10.4), (10.5, 28), waist=-.35, curved=.7)
    b = half(3.75, 1., (9.1, 1.7), (10.4, 10.4), (10.5, 28), hollow=(8.6, 8.7), waist=-.35)
    return shell(h, f, b, sleeve(long(f['arm']), 7.5, 8.8, 6.7))


def kurta(h=.48):
    f = half(3.05, 3.3, (8.7, 1.8), (10.5, 10.6), (12.2, 41), hollow=(7.9, 8.2), waist=-.7, slit=27, curved=.7)
    b = half(3.05, .8, (8.7, 1.8), (10.5, 10.6), (12.2, 41), hollow=(8.3, 8.4), waist=-.7, slit=27)
    return shell(h, f, b, sleeve(long(f['arm']), 7.2, 23.5, 5.1))


def hoodie(h=.48):
    f = half(3.7, 3.4, (10.4, 2.3), (12., 12.), (12., 24.3), hollow=(10., 10.2), curved=1.1)
    b = half(3.7, .9, (10.4, 2.3), (12., 12.), (12., 24.3), hollow=(10.2, 10.4))
    arm = sleeve(long(f['arm']), 8.4, 20.5, 5.8)
    g = shell(h, f, b, arm)
    ribbing(g, 24.3, f, 9.8, 2.5, arm, 3.9, 2.6)
    # The hood: two halves, x from its opening to the back, sewn over the crown and to the neck. Of double cloth, like a collar.
    nf, nb, tall = long(f['neck']), long(b['neck']), 13.4
    base = curve((0, 0), (nf, .5), (nf + nb, -.6))
    k = np.searchsorted(base[:, 0], nf)
    q = {'nf': base[:k + 1], 'nb': base[k:], 'crown': curve(base[-1], (nf + nb + 3.6, -5), (nf + nb + 5., -tall - 3), (6., -tall - 1.6), (0, -tall)), 'face': curve((0, -tall), (0, 0))}
    # It starts as it will lie, a bag on the back with the opening on top. Seen from the front corner of the neck: r goes round the neck, a from the seam (0) to the rim (1).
    polar = lambda p: (np.hypot(*p.T), np.clip(np.arctan2(-p[:, 1], p[:, 0]) / np.pi * 2, 0, 1))
    far, turn = polar(q['crown'])
    t = np.linspace(0, 1, 90)
    ring = lambda wide, z0, z1, y: even(np.c_[wide * np.sin(np.pi * t), np.interp(t, [0, .25, .5, .75, 1], y), (z0 + z1) / 2 + (z0 - z1) / 2 * np.cos(np.pi * t)], 89)
    seam, rim = ring(3.5, 3.3, -2.8, [-3.2, -1.5, 0, 0, -.2]), ring(3.5, 3.4, -4.2, [-3.1, -1., 1.2, 2.3, 2.7])
    way = np.array([(.2, .2, 1), (.7, .1, .5), (.6, -.1, -.6), (.35, -.8, -.6), (0, -1, -.3)])
    for n, s in (('R', 1), ('L', -1)):
        def place(p, s=s):
            r, a = polar(p)
            r = np.clip(r / np.interp(a, turn, far), 0, 1)
            at = lambda line: np.stack([np.interp(r, np.linspace(0, 1, len(line)), c) for c in line.T], 1)
            m, e, d = at(seam), at(rim), at(way)
            deep = np.maximum(0, r * long(q['crown']) - np.linalg.norm(e - m, axis=1)) * .47
            return (m + (e - m) * a[:, None] + d / np.linalg.norm(d, axis=1, keepdims=True) * (deep * np.sin(np.pi * a))[:, None]) * [s, 1, 1]
        g.panel('H' + n, 'collar', q, place, -s)
        g.sew(f'H{n}.nf=F.neck{n}', f'H{n}.nb=B.neck{n}')
    g.sew('HR.crown=HL.crown')
    return g


def denim(h=.46):
    f = half(3.3, 3.5, (10., 2.1), (11.6, 11.2), (11.4, 23.6), hollow=(9.2, 9.6), waist=-.2)
    b = half(3.3, .8, (10., 2.1), (11.6, 11.2), (11.4, 23.6), hollow=(9.6, 9.8), waist=-.2)
    away(f, 2.3, [(8.2, 24.2), (6.3, 24.8)], [(5.7, 14)])
    return shell(h, f, b, sleeve(long(f['arm']), 8.1, 23.6, 5.3), open_=True)


def oversized(h=.42):
    f = half(3.9, 3.6, (11.4, 2.5), (13., 13.), (13., 29), hollow=(10.9, 11.1), curved=.6)
    b = half(3.9, 1., (11.4, 2.5), (13., 13.), (13., 29), hollow=(11.1, 11.2))
    return shell(h, f, b, sleeve(long(f['arm']), 9., 9.6, 8.4))


def polo(h=.39):
    f = half(3.3, 3.1, (9.1, 1.7), (10.5, 10.5), (10.5, 27.5), waist=-.35, curved=.6)
    b = half(3.3, .8, (9.1, 1.7), (10.5, 10.5), (10.5, 27.5), hollow=(8.6, 8.7), waist=-.35)
    return shell(h, f, b, sleeve(long(f['arm']), 7.4, 8.4, 6.2))


def shirt(h=.45):
    f = half(3.2, 3.2, (9.3, 1.8), (11., 11.), (10.8, 26.5), hollow=(8.5, 8.7), waist=-.4, curved=2.8)
    b = half(3.2, .8, (9.3, 1.8), (11., 11.), (10.8, 26.5), hollow=(8.9, 9.), waist=-.4, curved=2.8)
    return shell(h, f, b, sleeve(long(f['arm']), 7.7, 23.4, 4.7))


def nehru(h=.44):
    f = half(3.3, 3.5, (7.7, 1.5), (11.1, 11.6), (11.2, 26.3), hollow=(7.2, 7.6), waist=-.5)
    b = half(3.3, .8, (7.7, 1.5), (11.1, 11.6), (11.2, 26.3), hollow=(7.5, 7.9), waist=-.5)
    away(f, 2.3, [(8.9, 27.2), (7., 27.2)], [(5.6, 27.2), (5.7, 24.), (5.2, 14)])
    return shell(h, f, b, open_=True)


def bomber(h=.46):
    f = half(3.4, 3.4, (10.3, 2.2), (12.2, 12.), (12., 22.), hollow=(9.7, 10.))
    b = half(3.4, .8, (10.3, 2.2), (12.2, 12.), (12., 22.), hollow=(10., 10.2))
    arm = sleeve(long(f['arm']), 8.5, 20.8, 5.9)
    away(f, 2.3, [(6.1, 22.)], [(5.5, 13)])
    g = shell(h, f, b, arm, open_=True)
    ribbing(g, 22., f, 10., 2.5, arm, 3.9, 2.4)
    return g
