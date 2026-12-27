"""Everything that is put on after hanging: rolled hems, rib and stand collars, plackets, pockets, buttons, cords."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from cut import PARTS, fill, even, long


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def normals(x, tri, n=None):
    n = np.zeros((n or len(x), 3))
    f = np.cross(x[tri[:, 1]] - x[tri[:, 0]], x[tri[:, 2]] - x[tri[:, 0]])
    for k in range(3):
        np.add.at(n, tri[:, k], f)
    return unit(n)


def inset(g, edge, off):
    """An edge of the pattern moved into the cloth, flat."""
    ids = g['edge'][edge]
    q = g['flat'][ids]
    d = unit(np.gradient(q, axis=0)) @ np.array([[0, -1], [1, 0]])
    mid = g['flat'][g['panel'] == g['panel'][ids[0]]].mean(0)
    return q + d * off * np.sign(((mid - q) * d).sum())


def loop(g):
    """Round the neck from the middle of the front by the right."""
    split = 'FR.neck' in g['edge']
    a, d, b, c = [g['edge'][q] for q in (('FR.neck', 'FL.neck') if split else ('F.neckR', 'F.neckL')) + ('B.neckR', 'B.neckL')]
    return np.r_[a, b[::-1][1:], c[::-1][1:], (d[::-1] if split else d)[1:]]


class Make:
    """A piece in one state of hanging. The same calls in another state give the same points in the same order."""
    def __init__(s, g, x):
        s.g, s.x = g, x
        w = g['who']
        s.drawn = []                                           # stitches to draw on the flat cloth: part, kind, line
        s.n = normals(x, w[g['tri']])
        own = normals(x[w], g['tri'])                          # a seam is smooth, but not where the cloth turns sharply there
        round_ = (own * s.n[w]).sum(1, keepdims=True) > .85
        s.P, s.N, s.F, s.A, s.T, s.count = [x[w]], [np.where(round_, s.n[w], own)], [g['flat']], [g['part']], [g['tri']], len(w)

    def add(s, p, n, flat, part, tri):
        s.P.append(p); s.N.append(n); s.F.append(flat); s.A.append(np.full(len(p), PARTS.index(part)) if isinstance(part, str) else part)
        s.T.append(tri + s.count); s.count += len(p)

    def grid(s, rows, flat, part, around=False, ring=False, n=None):
        """Rows of points as a sheet. around: the end of each row meets its start; ring: the last row meets the first; n: its normals, or else worked out."""
        r, k, _ = rows.shape
        i, j = np.meshgrid(np.arange(r if ring else r - 1), np.arange(k if around else k - 1), indexing='ij')
        a, b, c, d = i * k + j, i * k + (j + 1) % k, (i + 1) % r * k + j, (i + 1) % r * k + (j + 1) % k
        tri = np.stack([a, b, c, b, d, c], -1).reshape(-1, 3)
        p = rows.reshape(-1, 3)
        m = normals(p, tri)
        if n is None:
            n = m
        elif (m * n.reshape(-1, 3)).sum() < 0:
            tri = tri[:, ::-1]
        s.add(p, n.reshape(-1, 3), np.asarray(flat).reshape(-1, 2), part, tri)

    def frame(s, ids, closed=False, smooth=0.):
        """Along an edge of the cloth: place, direction along, normal, and the way off the cloth."""
        w = s.g['who']
        i = w[ids]
        near = np.zeros((len(s.x), 3)); num = np.zeros(len(s.x))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            for a, b in ((a, b), (b, a)):
                np.add.at(near, w[s.g['tri'][:, a]], s.x[w[s.g['tri'][:, b]]]); np.add.at(num, w[s.g['tri'][:, a]], 1)
        p, n, o = s.x[i], s.n[i], s.x[i] - near[i] / num[i][:, None]
        if smooth:
            pad = lambda q: q if closed else np.r_[2 * q[0] - q[6:0:-1], q, 2 * q[-1] - q[-2:-8:-1]]      # so that the ends stay where they are
            p, n, o = [gaussian_filter1d(pad(q), smooth, axis=0, mode='wrap')[0 if closed else 6:][:len(q)] for q in (p, n, o)]
        t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else unit(np.gradient(p, axis=0))
        n = unit(n - (n * t).sum(1, keepdims=True) * t)
        o = o - (o * t).sum(1, keepdims=True) * t
        return p, t, n, unit(o - (o * n).sum(1, keepdims=True) * n)

    def hem(s, edge, deep=.8, thick=.075):
        """The edge folded in: round, then a band on the inside."""
        ids = s.g['edge'][edge]
        p, _, n, o = s.frame(ids)
        k = np.ones(len(p)); k[[0, -1]] = .4
        f = s.g['flat'][ids]
        s.grid(np.stack([p, p + o * thick * .5 - n * thick * .5, p - n * thick]), np.stack([f] * 3), PARTS[s.g['part'][ids[0]]], n=np.stack([n, unit(o + .3 * n), -n]))
        s.grid(np.stack([p - n * thick, p - n * thick * 1.2 - o * deep * k[:, None]]), np.stack([f] * 2), 'inside', n=np.stack([-n, -n]))

    def band(s, ids, profile, closed, part, lean=(0, 0, 0), smooth=1.5, high=None, ends=0.):
        """A thick band along an edge. profile: a ring of (off the cloth, out of the cloth); lean: pulls the way off the cloth towards a direction; ends: over so many inches it grows from nothing."""
        p, t, n, o = s.frame(ids[:-1] if closed else ids, closed, smooth)
        if closed:                                             # the seam of the band is a double row
            p, t, n, o = [np.r_[q, q[:1]] for q in (p, t, n, o)]
        o = unit(o + np.array(lean)); n = unit(np.cross(t, o)) * np.sign((np.cross(t, o) * n).sum(1, keepdims=True))
        h = np.ones(len(p)) if high is None else high
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        k = np.clip(np.minimum(l, l[-1] - l) / ends, .05, 1)[:, None] if ends else 1
        rows = np.stack([p + (o * (a * h if a > 0 else 0 * h + a)[:, None] + n * b) * k for a, b in profile])
        l *= round(l[-1] * 7) / 7 / l[-1] if closed else 1     # whole ribs, 7 an inch
        flat = np.stack([np.c_[l, np.full(len(p), -a)] for a, _ in profile])
        c = rows.mean(0)
        s.grid(rows, flat, part, ring=True)
        if closed:
            q = s.N[-1].reshape(*rows.shape); q[:, 0] = q[:, -1] = unit(q[:, 0] + q[:, -1])
        # The ring may run either way: look which way its normals point.
        if (s.N[-1] * (rows - c).reshape(-1, 3)).sum() < 0:
            s.N[-1] = -s.N[-1]; s.T[-1] = s.T[-1][:, ::-1]

    def thick(s, sheet, flat, part, t=.045):
        """A sheet of rows with a second one behind it, closed at the rim."""
        r, k, _ = sheet.shape
        i, j = np.meshgrid(np.arange(r - 1), np.arange(k - 1), indexing='ij')
        a = i * k + j
        n = normals(sheet.reshape(-1, 3), np.stack([a, a + 1, a + k, a + 1, a + k + 1, a + k], -1).reshape(-1, 3)).reshape(r, k, 3)
        pad = lambda q: np.concatenate([q[:, :1], q, q[:, -1:]], 1)
        w = np.r_[0, np.ones(k), 0][:, None] * t
        front, back = pad(sheet) + pad(n) * w, pad(sheet) - pad(n) * w
        rows = np.concatenate([front, sheet[-1:][:, np.r_[0, 0:k, k - 1]], back[::-1]])
        f = pad(flat)
        s.grid(rows, np.concatenate([f, f[-1:], f[::-1]]), part)
        return n

    def collar(s, ids, stand=.9, fall=2.3, point=.8, tip=.9, skin=None, thick=.045):
        """A collar with a stand and a leaf that falls outside. point: how much longer the leaf is in front; tip: how far its corner reaches forward."""
        p, t, n, o = s.frame(ids, smooth=1.6)
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        u = np.minimum(l, l[-1] - l) / l[-1] * 2                # 0 at the front ends, 1 at the middle of the back
        near, way = np.exp(-(u / .16) ** 2)[:, None], np.sign(l - l[-1] / 2)[:, None]
        up = unit(o * .5 + [0, 1.1, 0])
        e = unit((p - [0, 0, -.4]) * [1, 0, 1] + 1e-6)
        rows, high, w = [p - up * .1 + n * .02, p + up * stand * .5 + e * .03, p + up * stand], [-.1, stand * .5, stand], fall + point * near
        q = p + up * stand
        rows += [q + up * .1 + e * .1, q + up * .06 + e * .26]; high += [stand + .12, stand + .3]
        down = unit(e * (.62 + .1 * near) - np.array([0, 1, 0]))
        for v in (.2, .4, .6, .8, 1.):
            rows.append(q + e * .3 + down * w * v + t * way * tip * near * v ** 1.3); high.append(stand + .3 + fall * v)
        rows = np.stack(rows)
        for _ in range(4):
            leaf = rows[5:].reshape(-1, 3)
            d, m = skin.out(leaf)
            leaf = leaf + m * np.maximum(0, .16 - d)[:, None]
            rows[5:] = gaussian_filter1d(leaf.reshape(5, -1, 3), .8, axis=1, mode='nearest')
        s.thick(rows, np.stack([np.c_[l, np.full(len(l), h)] for h in high]), 'collar', thick)
        s.drawn.append(('collar', 'twin' if thick > .04 else 'one', np.c_[l, np.full(len(l), high[-1] - .22)]))

    def on(s, q, panel):
        """Places and normals of cloth points of one panel, between its points."""
        g = s.g
        if panel not in g.setdefault('finder', {}):
            t = g['tri'][g['panel'][g['tri'][:, 0]] == g['names'].index(panel)]
            g['finder'][panel] = t, cKDTree(g['flat'][t].mean(1))
        t, tree = g['finder'][panel]
        near = tree.query(q, k=8)[1]
        a, b, c = [g['flat'][t[near, k]] for k in range(3)]
        det = (b[..., 1] - c[..., 1]) * (a[..., 0] - c[..., 0]) + (c[..., 0] - b[..., 0]) * (a[..., 1] - c[..., 1])
        d = q[:, None] - c
        u = ((b[..., 1] - c[..., 1]) * d[..., 0] + (c[..., 0] - b[..., 0]) * d[..., 1]) / det
        v = ((c[..., 1] - a[..., 1]) * d[..., 0] + (a[..., 0] - c[..., 0]) * d[..., 1]) / det
        w = np.stack([u, v, 1 - u - v], -1)
        best = w.min(-1).argmax(1); r = np.arange(len(q))
        w, i = w[r, best], g['who'][t[near[r, best]]]
        return (s.x[i] * w[..., None]).sum(1), unit((s.n[i] * w[..., None]).sum(1))

    def strip(s, edge, wide, lift=.07, h=.5):
        """A band sewn on along an edge."""
        p = s.g['names'][s.g['panel'][s.g['edge'][edge][0]]]
        a, b = inset(s.g, edge, .03), inset(s.g, edge, wide)
        a, b = [q[np.linspace(0, len(q) - 1, 9).astype(int)] for q in (a, b)]
        s.patch([*map(tuple, a), *map(tuple, b[::-1])], p, lift, PARTS[s.g['part'][s.g['edge'][edge][0]]], h)

    def patch(s, outline, panel, lift=.07, part='front', h=.5, shift=(0, 0), stitch=None):
        """A second piece of cloth on top: a placket, a pocket, a flap. lift may be a function of the cloth points; stitch: kind and distance from its edge."""
        line = np.concatenate([even(np.array(e, float), max(1, round(long(np.array(e, float)) / h)))[:-1] for e in zip(outline, outline[1:] + outline[:1])])
        q, tri = fill(line, h)
        m = len(line)
        mid = q - [0, 0]
        d = np.roll(line, -1, 0) - np.roll(line, 1, 0)
        off = unit(np.c_[d[:, 1], -d[:, 0]])
        if ((line - line.mean(0)) * off).sum() < 0:
            off = -off
        if stitch:
            s.drawn.append((part, stitch[0], np.r_[line, line[:1]] - np.r_[off, off[:1]] * stitch[1]))
        up = lift(q) if callable(lift) else np.full(len(q), lift)
        p, n = s.on(q, panel)
        e, en = s.on(line + off * .02, panel)
        shape = np.r_[p + n * up[:, None], e + en * (up[:m] * .55)[:, None], e - en * .02]
        side = unit((e - p[:m]) + en * .001)
        t = np.r_[tri, s.skirt(m, len(q), off, line)]
        s.add(shape, np.r_[np.r_[unit(n[:m] + side * .35), n[m:]], unit(side + en * .4), side], np.r_[q, line, line] + shift, part, t if s.g['out'][s.g['names'].index(panel)] > 0 else t[:, ::-1])

    @staticmethod
    def skirt(m, n, off, line):
        i = np.arange(m); j = (i + 1) % m
        a, b = [np.r_[i, n + i], np.r_[j, n + j]], [np.r_[n + i, n + m + i], np.r_[n + j, n + m + j]]
        t = np.stack([a[0], a[1], b[0], a[1], b[1], b[0]], 1).reshape(-1, 3)
        x, y = line.T                                          # turning like the triangles of the cloth itself
        return t if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() > 0 else t[:, ::-1]

    def button(s, at, panel, r=.23, part='button', lift=.1, k=14):
        """A disc with a rounded rim; its cloth place is the place on the button."""
        (p,), (n,) = s.on(np.array([at], float), panel)
        u = unit(np.cross(n, [0, 1., .01])); v = np.cross(n, u)
        a = np.linspace(0, 2 * np.pi, k, endpoint=False)
        ring = lambda q, h: p + n * h + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * q
        rows = np.stack([ring(.001, lift), ring(r * .62, lift), ring(r * .9, lift + .025), ring(r, lift - .01), ring(r * .92, lift - .07)])
        flat = np.stack([np.c_[np.cos(a), np.sin(a)] * q for q in (0, .62, .9, 1, 1)])
        s.grid(rows, flat, part, around=True, n=np.stack([np.tile(n, (k, 1))] * 2 + [unit(ring(1, 1.) - p)] + [unit(ring(1, .1) - p)] * 2))

    def cord(s, path, panel, r=.085, lift=.12, start=None, tip=.55):
        """A round cord that lies on the cloth along a line, with a metal end."""
        q = even(np.array(path, float), 22)
        p, n = s.on(q, panel)
        p = gaussian_filter1d(p + n * lift, 1., axis=0, mode='nearest')
        if start is not None:
            p[0] = start
        k = 7
        a = np.linspace(0, 2 * np.pi, k, endpoint=False)
        t = unit(np.gradient(p, axis=0)); b = unit(np.cross(t, n)); c = np.cross(b, t)
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]

        def tube(p, b, c, l, r, part):
            n = np.cos(a)[None, :, None] * b[:, None] + np.sin(a)[None, :, None] * c[:, None]
            s.grid(p[:, None] + n * np.asarray(r)[:, None, None], np.stack([np.c_[a * 0, np.full(k, q)] for q in l]), part, around=True, n=n)
        tube(p, b, c, l, np.full(len(p), r), 'trim')
        e, z = p[-1], t[-1]
        tube(np.stack([e - z * .02, e, e + z * tip, e + z * (tip + .02)]), b[[-1] * 4], c[[-1] * 4], [0, 0, tip, tip], [r * 1.1, r * 1.25, r * 1.1, .01], 'metal')

    def done(s):
        return [np.concatenate(q) for q in (s.P, s.N, s.F, s.A, s.T)]
