"""Hangs a cut piece on a form and lets it fall: position based dynamics in small steps (one pass over all threads a step).
The form is a torso with arms that go down from the angle the sleeves were cut at."""
import numpy as np
from scipy import sparse
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

G = 386.
CELL = .2
LOW = np.array([-13., -46., -9.])


def torso(fat=0.):
    """Distance to the torso on a grid, with its slope: value, x, y, z."""
    n = np.array([130, 270, 90])
    x, y, z = [LOW[k] + np.arange(n[k]) * CELL for k in range(3)]
    at = -np.array([-4.5, -1.6, -.2, .7, 1.7, 3.2, 6, 10, 16, 22, 27, 34, 46])
    w = np.array([2.35, 2.4, 2.9, 4.9, 6.9, 7.5, 7.2, 6.8, 6.2, 6.7, 7., 6.8, 6.2])
    e = np.array([2.2, 2.3, 2.5, 2.7, 3., 3.5, 4.2, 4.3, 3.9, 4., 4.2, 4., 3.6])
    f = np.array([.2, .1, 0, 0, 0, .1, .4, .5, .3, .1, 0, 0, 0])
    W, E, F = [np.interp(-y, -at, q)[None, :, None] for q in (w, e, f)]
    X, Z = np.abs(x)[:, None, None], np.abs(z[None, None] - F)
    solid = ((X / (W + fat)) ** 2.4 + (Z / (E + fat)) ** 2.4 < 1) & (y < 1.5)[None, :, None]
    d = gaussian_filter((distance_transform_edt(~solid) - distance_transform_edt(solid)) * CELL, 1.6)
    return np.stack([d, *np.gradient(d, CELL)], -1).astype(np.float32)


class Form:
    def __init__(s, fat=0., arms=True):
        s.grid, s.fat, s.arms, s.lean = torso(fat), fat, arms, np.zeros(3)
        s.pose(42)

    def pose(s, down):
        """Upper arm so many degrees down; the forearm a little more, and forward."""
        a, b = np.radians(down), np.radians(down + 8 * (down - 42) / 38)
        up, fore = np.array([np.cos(a), -np.sin(a), 0]), np.array([np.cos(b), -np.sin(b), .25 * (down - 42) / 38])
        j = np.array([7.1, -3.7, 0])
        s.bones = [(j, j + up * 11, 2.15, 1.75), (j + up * 11, j + up * 11 + fore * 11.5, 1.75, 1.15)] if s.arms else []

    def out(s, p):
        """Distance and direction out of the form for every point."""
        off = s.lean * np.maximum(0, -4 - p[:, 1:2])
        q = p - off
        i = np.clip(((q - LOW) / CELL + .5).astype(np.int32), 0, np.array(s.grid.shape[:3]) - 1)
        g = s.grid[i[:, 0], i[:, 1], i[:, 2]]
        n = g[:, 1:]
        d = g[:, 0] + ((q - LOW - i * CELL) * n).sum(1)
        n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-6)
        side = np.sign(q[:, :1]) + (q[:, :1] == 0)
        m = q * np.c_[side, np.ones((len(q), 2))]
        for a, b, r, t in s.bones:
            ab = (b - a).astype(np.float32)
            k = np.clip(((m - a.astype(np.float32)) @ ab) / (ab @ ab), 0, 1)
            v = m - a.astype(np.float32) - k[:, None] * ab
            l = np.linalg.norm(v, axis=1)
            e = l - (r + (t - r) * k) - s.fat
            near = e < d
            d = np.where(near, e, d)
            n = np.where(near[:, None], v / (l[:, None] + 1e-6) * np.c_[side, np.ones((len(q), 2))], n)
        return d.astype(np.float32), n.astype(np.float32)


def colours(pairs, n):
    """Groups of threads that share no point."""
    used, out = [0] * n, np.empty(len(pairs), int)
    for k, (a, b) in enumerate(pairs.tolist()):
        free = ~(used[a] | used[b])
        bit = free & -free
        used[a] |= bit; used[b] |= bit
        out[k] = bit.bit_length() - 1
    return [np.flatnonzero(out == c) for c in range(out.max() + 1)]


class Cloth:
    """hold: 0 for points that stay where they are; pull: a steady pull on each point, in weights. bend: 0 to 1; tight: edges (as 'F.neck') sewn shorter; stiff: edges or whole panels that bend less."""
    def __init__(s, g, bend=.1, tight={}, stiff={}, touch=.29):
        s.g, w = g, g['who']
        s.n, s.x = len(g['start']), g['start'].astype(np.float32)
        s.v = np.zeros_like(s.x); s.touch = touch; s.hold = np.ones(s.n, np.float32); s.pull = np.zeros_like(s.x)
        t, f = g['tri'], g['flat']
        key = {}
        for tri in t.tolist():
            for k in range(3):
                a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
                key.setdefault((min(w[a], w[b]), max(w[a], w[b])), []).append((a, b, c) if w[a] < w[b] else (b, a, c))
        s.pairs = np.array(list(key), int)
        rest = np.array([np.mean([np.linalg.norm(f[a] - f[b]) for a, b, _ in v]) for v in key.values()])
        order = {k: i for i, k in enumerate(key)}
        soft = np.ones(len(key))
        for name, by in tight.items():
            e = w[g['edge'][name]]
            for a, b in zip(e[:-1], e[1:]):
                rest[order[min(a, b), max(a, b)]] *= by
        for name, by in stiff.items():
            e = set(w[g['edge'][name] if '.' in name else g['panel'] == g['names'].index(name)].tolist())
            for (a, b), i in order.items():
                if a in e or b in e:
                    soft[i] = by
        s.rest = rest.astype(np.float32)
        s.sets = [(s.pairs[c, 0], s.pairs[c, 1], s.rest[c][:, None]) for c in colours(s.pairs, s.n)]
        # Bending: two triangles pull their shared edge back until they lie in one plane.
        row, col, val, m = [], [], [], 0
        for i, v in enumerate(key.values()):
            if len(v) != 2:
                continue
            q, ids = np.zeros(4), [w[v[0][0]], w[v[0][1]], w[v[0][2]], w[v[1][2]]]
            for k, (a, b, c) in enumerate(v):
                e = f[b] - f[a]; l = e @ e
                u = (f[c] - f[a]) @ e / l
                high = max(np.linalg.norm(f[c] - f[a] - u * e), .3 * g['h'])
                q[2 + k] = 1 / high; q[0] -= (1 - u) / high; q[1] -= u / high
            row += [m] * 4; col += ids; val += (q * np.sqrt(soft[i])).tolist(); m += 1
        B = sparse.csr_matrix((val, (row, col)), (m, s.n))
        Q = (B.T @ B).tocsr()
        s.bend = (Q * (bend / np.median(Q.diagonal()))).astype(np.float32)
        s.top = 1.4 / max(1e-9, sparse.linalg.eigsh(s.bend.astype(float), 1, return_eigenvectors=False)[0])
        s.bend = s.bend * min(1, s.top)
        near = s.pairs[:, 0] * s.n + s.pairs[:, 1]
        s.near = np.sort(near)
        M = sparse.coo_matrix((np.ones(len(near)), s.pairs.T), (s.n, s.n)).tocsr(); M = M + M.T
        s.mean = (sparse.diags(1 / np.maximum(1, np.asarray(M.sum(1)).ravel())) @ M).tocsr().astype(np.float32)
        s.under = None

    def apart(s, x):
        """Pairs of points that are close but not neighbours on the cloth."""
        p = cKDTree(x).query_pairs(s.touch + .08, output_type='ndarray')
        k = p.min(1) * s.n + p.max(1)
        i = np.minimum(np.searchsorted(s.near, k), len(s.near) - 1)
        return p[s.near[i] != k]

    def fall(s, form, seconds, gravity=(0, -1, 0), drag=2., rub=.35, dt=1 / 1400, arms=None, gap=.1, iron=0., lean=None):
        """arms: (from, to) degrees over the first 70 percent of the time; iron: smooths creases away while the seams close; lean: how far the form swings out below the shoulders, reached after half of the time."""
        g, x, v = np.array(gravity, np.float32) * G * dt, s.x, s.v
        steps, close, hold = int(seconds / dt), None, s.hold[:, None]
        for k in range(steps):
            if arms and k % 10 == 0:
                form.pose(arms[0] + (arms[1] - arms[0]) * min(1, k / steps / .7))
            if lean is not None:
                form.lean = lean * min(1, k / steps * 2)
            v = (v + g + s.pull * (G * dt)) * (1 - drag * dt)
            p = x + v * dt
            p -= s.bend @ p
            for a, b, r in s.sets:
                d = p[b] - p[a]
                l = np.sqrt((d * d).sum(1, keepdims=True)) + 1e-6
                d *= .5 * (l - r) / l
                p[a] += d; p[b] -= d
            if np.any(iron) and k % 5 == 0:
                p += iron * (s.mean @ p - p)
            if k % 7 == 0:
                close = s.apart(p)
            if len(close):
                a, b = close.T
                d = p[b] - p[a]
                l = np.sqrt((d * d).sum(1)) + 1e-6
                push = np.maximum(0, s.touch - l)
                d *= (push / l * .5)[:, None]
                c = np.bincount(a, push > 0, s.n) + np.bincount(b, push > 0, s.n)
                m = np.stack([np.bincount(b, d[:, i], s.n) - np.bincount(a, d[:, i], s.n) for i in range(3)], 1) / np.maximum(1, c)[:, None]
                p += m.astype(np.float32)
            for thing in [form] + ([s.under] if s.under else []):
                d, n = thing.out(p)
                deep = np.minimum(np.maximum(0, (gap if thing is form else .16) - d), .12)
                hit = deep > 0
                p[hit] += n[hit] * deep[hit, None]
                move = p[hit] - x[hit]
                slide = move - (move * n[hit]).sum(1, keepdims=True) * n[hit]
                p[hit] -= slide * rub
            p = x + (p - x) * hold
            v = (p - x) / dt
            fast = np.sqrt((v * v).sum(1, keepdims=True))
            v *= np.minimum(1, 60 / (fast + 1e-6))
            x = p
        s.x, s.v = x, v
        return s

    def strain(s):
        return np.linalg.norm(s.x[s.pairs[:, 0]] - s.x[s.pairs[:, 1]], axis=1) / s.rest - 1


class Skin:
    """Another hung piece as something to lie on."""
    def __init__(s, x, tri):
        s.x, n = x, np.zeros_like(x)
        f = np.cross(x[tri[:, 1]] - x[tri[:, 0]], x[tri[:, 2]] - x[tri[:, 0]])
        for k in range(3):
            np.add.at(n, tri[:, k], f)
        s.n, s.tree = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9), cKDTree(x)

    def out(s, p):
        far, i = s.tree.query(p, distance_upper_bound=1.2)
        ok = np.isfinite(far); i = np.where(ok, i, 0)
        return np.where(ok, ((p - s.x[i]) * s.n[i]).sum(1), 9.).astype(np.float32), s.n[i].astype(np.float32)
