"""python scripts/measure.py RAW: puts the marks on what scripts/measure.mjs drew. Both at once: bash scripts/measure.sh
Writes for each piece lib/measure/NAME.png (the garment Clothsy gets), NAME-blank.png (the same without marks) and NAME-flat.png:
half as large, 16 bit, blue: the part (1 front, 2 left, 3 right, 4 collar or hood, 5 the rest, 6 the jacket over it), green and red: x and y on the flat cloth as (inches + 32) * 100."""
import os, sys

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PPI = 64                                     # of the sheets of marks
DARK = ['#17607a', '#7b2d5b', '#1b1b1b', '#3d5a80', '#c8553d', '#1f7a6d', '#4f7d35', '#2b2f77']
LIGHT = ['#f2c14e', '#e4572e', '#2a9d8f', '#1b1b1b', '#e8a317', '#7b2d5b', '#a7c957', '#3d5a80']
to_linear = np.where(np.arange(256) <= 10, np.arange(256) / 255 / 12.92, ((np.arange(256) / 255 + .055) / 1.055) ** 2.4).astype(np.float32)


def bgr(c):
    return [int(c[i:i + 2], 16) for i in (5, 3, 1)]


def raw(at):
    """What was drawn: the picture, the part and the flat inches of each pixel."""
    a, b = cv2.imread(at + '-x.png'), cv2.imread(at + '-y.png')
    flat = np.stack([k[..., 1] * 256. + k[..., 0] for k in (a, b)], -1).astype(np.float32) / 100 - 32
    return cv2.imread(at + '-blank.png'), a[..., 2], flat


def cloth(code, flat, part, step=.1):
    """The seen cloth of a part as a flat picture of 10 points an inch from (-32, -32): is it there, and how much narrower than from the front it is seen."""
    on = code == part
    wide = np.zeros(code.shape, np.float32)
    for k in (0, 1):                         # an inch of cloth covers so much of the picture
        g = flat[..., k]
        wide = wide + np.abs(np.gradient(g, axis=0)) ** 2 + np.abs(np.gradient(g, axis=1)) ** 2
    lean = np.sqrt(wide / 2)
    i = np.round((flat[on] + 32) / step).astype(int)
    seen, sums = np.zeros((900, 640), np.float32), np.zeros((900, 640), np.float32)
    np.add.at(seen, (i[:, 1], i[:, 0]), 1)
    np.add.at(sums, (i[:, 1], i[:, 0]), np.minimum(lean[on], 1))
    there = cv2.morphologyEx((seen > 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5)))
    return there, cv2.blur(sums, (9, 9)) / np.maximum(cv2.blur(seen, (9, 9)), 1e-3)


def places(there, lean, best, r=.7, gap=1.78):
    """Middles for the marks: first along the edge, then row by row inwards, as close as they may sit."""
    d = cv2.distanceTransform(np.pad(there, 1), cv2.DIST_L2, 5)[1:-1, 1:-1] / 10
    ys, xs = np.nonzero((d >= r + .1) & (lean < best * 1.9))
    order = np.lexsort((xs, ys, np.round(d[ys, xs] / gap * 2)))
    p, got = np.c_[xs, ys][order] / 10 - 32, []
    while len(p):
        got.append(p[0])
        p = p[np.hypot(*(p - p[0]).T) >= gap]
    return np.array(got)


def mark(sheet, at, r, kind, dark, light, turn, rnd):
    """One of six shapes with a lighter piece in it, drawn at PPI with soft edges."""
    c, s = np.cos(turn), np.sin(turn)

    def shape(p, colour):
        q = (np.array(p, float) * r) @ [[c, s], [-s, c]] + at
        cv2.fillPoly(sheet, [np.round(q * PPI * 16).astype(np.int32)], (*bgr(colour), 255), cv2.LINE_AA, 4)

    def arc(a, b, k=1., x=0., y=0.):
        t = np.linspace(a, b, 40)
        return np.c_[np.cos(t) * k + x, np.sin(t) * k + y]

    u = lambda a, b: a + (b - a) * rnd.random()
    leaf = lambda: np.r_[[(np.sin(t) * .66, -np.cos(t)) for t in np.linspace(0, np.pi, 30)]]
    if kind == 0:
        shape([(-1, u(.2, .6)), (u(-.5, .1), -1), (1, u(.3, .8))], dark); shape(arc(0, 6.3, .27, 0, .2), light)
    elif kind == 1:
        shape(arc(0, 6.3, .86), dark); shape(np.r_[[(0, 0)], arc(0, u(1., 2.4), .86)], light)
    elif kind == 2:
        x = u(-.6, .15); shape([(-.88, -.6), (.88, -.6), (.88, .6), (-.88, .6)], dark); shape([(x, -.6), (x + .42, -.6), (x + .42, .6), (x, .6)], light)
    elif kind == 3:
        shape([(-.4, -1), (.4, -1), (.4, -.35), (1, -.35), (1, .35), (.4, .35), (.4, 1), (-.4, 1)], dark); shape(arc(0, 6.3, .22, .6, 0), light)
    elif kind == 4:
        shape(np.r_[leaf(), leaf()[::-1] * [-1, 1]], dark); shape(leaf(), light)
    else:
        shape([(-.95, u(-.8, -.4)), (.7, -.7), (1, u(-.1, .3)), (0, 1), (-.8, .5)], dark); shape([(-.5, -.25), (.5, -.25), (.5, .08), (-.5, .08)], light)


def sheets(code, flat):
    """Marks for each part, as pictures with a clear ground whose corner lies at (-16, -4) inches; no two alike within six inches, on any part."""
    rnd, out, count = np.random.default_rng(77), {}, {}
    cloths = {part: cloth(code, flat, part) for part in (1, 2, 3) if (code == part).sum() > 5000}
    best = np.median(cloths[1][1][cloths[1][0] > 0])
    for part, (there, lean) in cloths.items():
        s, near = np.zeros((50 * PPI, 32 * PPI, 4), np.uint8), []
        for p in places(there, lean, best):
            while True:
                look = (int(rnd.integers(6)), int(rnd.integers(8)), int(rnd.integers(8)))
                if DARK[look[1]] != LIGHT[look[2]] and all(n[0] != look[0] or n[1] != look[1] or np.hypot(*(q - p)) > 6 for q, n in near) and all(n[0] != look[0] or np.hypot(*(q - p)) > 2.2 for q, n in near):
                    break
            near.append((p, look))
            mark(s, p + [16, 4], rnd.uniform(.64, .74), look[0], DARK[look[1]], LIGHT[look[2]], rnd.uniform(0, 6.28), rnd)
        out[part], count[part] = s, len(near)
    return out, count


def printed(blank, code, flat, marks):
    """The marks on the cloth: ink lets the light and the folds of the white cloth through."""
    light = to_linear[blank]
    for part, s in marks.items():
        on = code == part
        q = np.where(on[..., None], (flat + [16, 4]) * PPI - .5, -9).astype(np.float32)
        m = cv2.remap(cv2.GaussianBlur(s, (0, 0), 1.), q[..., 0], q[..., 1], cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        a = m[..., 3:].astype(np.float32) / 255
        ink = to_linear[np.clip(m[..., :3] / np.maximum(a, 1e-3), 0, 255).astype(np.uint8)]
        light = light * (1 - a + a * ink)
    return light


def smaller(light, k=2):
    v = cv2.resize(light, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    return np.round(np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055) * 255).clip(0, 255).astype(np.uint8)


def whole(code, flat, ppi):
    """Buttons, cords and slivers of the back beside the front belong to the part round them."""
    thin = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(ppi * .9) | 1,) * 2)
    rest = (code == 5).astype(np.uint8)
    loose = (rest > 0) & (cv2.morphologyEx(rest, cv2.MORPH_OPEN, thin) == 0)
    known = (code > 0) & ~loose
    _, lab = cv2.distanceTransformWithLabels((~known).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    at = np.zeros(lab.max() + 1, np.int64)
    at[lab[known]] = np.flatnonzero(known)
    code, flat = code.copy(), flat.copy()
    code[loose], flat[loose] = code.ravel()[at[lab[loose]]], flat.reshape(-1, 2)[at[lab[loose]]]
    return code, flat


if __name__ == '__main__':
    src, to = sys.argv[1], os.path.join(ROOT, 'lib/measure')
    os.makedirs(to, exist_ok=True)
    for name in ('tshirt', 'kurta', 'hoodie', 'denim'):
        blank, code, flat = raw(os.path.join(src, name))
        marks, count = sheets(code, flat)
        np.savez(os.path.join(src, name + '-marks.npz'), **{str(k): v for k, v in marks.items()})
        full = printed(blank, code, flat, marks)
        for tail, v in (('', full), ('-blank', to_linear[blank])):
            cv2.imwrite(os.path.join(to, name + tail + '.png'), smaller(v), [cv2.IMWRITE_PNG_COMPRESSION, 9])
        code, flat = whole(code, flat, code.shape[0] / 30)
        # one of four pixels, not a mean: a mean across a seam lies on neither part
        code, flat = code[::4, ::4], flat[::4, ::4]
        v = np.where(((code > 0) & (code < 4))[..., None], np.round((flat + 32) * 100), 0)
        cv2.imwrite(os.path.join(to, name + '-flat.png'), np.dstack([code, v]).astype(np.uint16), [cv2.IMWRITE_PNG_COMPRESSION, 9])
        print(name, count, *(os.path.getsize(os.path.join(to, name + t + '.png')) // 1024 for t in ('', '-blank', '-flat')), 'KB')
