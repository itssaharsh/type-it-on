"""A try-on in one of our marked pieces -> where each inch of its cloth went, and the picture without the marks. numpy and OpenCV only."""
import base64, functools, os
import cv2, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PPI = 128 / 3       # pixels an inch that the numbers below were tuned at
REF_W = 360.0      # mask width the pixel sizes below were tuned at
MAX_SIDE = 1600    # longest photo side accepted
MAX_ERR = 2.0


class FitError(Exception):
    def __init__(self, code, message, status=400, fit=None):
        super().__init__(message)
        self.code, self.status, self.fit = code, status, fit


def tps(a, b, smoothing):
    """Thin plate spline a -> b: scipy's RBFInterpolator(a / 100, b, 'thin_plate_spline', smoothing)."""
    a = a / 100.0

    def kernel(p):
        r2 = (p[:, 0, None] - a[:, 0]) ** 2 + (p[:, 1, None] - a[:, 1]) ** 2
        return 0.5 * r2 * np.log(np.where(r2 > 0, r2, 1))

    n = len(a)
    mid = a.mean(0)
    P = np.c_[np.ones(n), a - mid]
    A = np.zeros((n + 3, n + 3))
    A[:n, :n] = kernel(a) + smoothing * np.eye(n)
    A[:n, n:], A[n:, :n] = P, P.T
    c = np.linalg.solve(A, np.r_[b, np.zeros((3, b.shape[1]))])

    def f(p):
        p = p / 100.0
        out = [kernel(q) @ c[:n] + np.c_[np.ones(len(q)), q - mid] @ c[n:]
               for q in (p[i:i + 20000] for i in range(0, len(p), 20000))]
        return np.concatenate(out)

    return f


def sift():
    return cv2.SIFT_create(12000, contrastThreshold=.02)


def matches(photo, box, width, k1, d1):
    """Pairs (point of a drawing, photo point) that look alike, wrong ones among them, and which of them are far more alike than any other."""
    x0, y0, x1, y1 = box
    m = int(.06 * width)
    x0, y0 = max(x0 - m, 0), max(y0 - m, 0)
    crop = cv2.cvtColor(photo[y0:y1 + m, x0:x1 + m], cv2.COLOR_BGR2GRAY)
    # about 1000 px of shirt, and never more pixels than SIFT can hold in the function's memory
    z = min(float(np.clip(width, 1000, 1400)) / width, (2.4e6 / crop.size) ** .5)
    crop = cv2.resize(crop, None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC)
    k2, d2 = sift().detectAndCompute(crop, None)
    if d2 is None or len(k2) < 2:
        return np.empty((0, 2)), np.empty((0, 2)), np.zeros(0, bool)
    good = [(a, a.distance < .75 * b.distance) for a, b in cv2.BFMatcher().knnMatch(d1, d2, k=2) if a.distance < .92 * b.distance]
    if len(good) < 8:
        return np.empty((0, 2)), np.empty((0, 2)), np.zeros(0, bool)
    A = np.float32([k1[g.queryIdx] for g, _ in good])
    B = (np.float32([k2[g.trainIdx].pt for g, _ in good]) + .5) / z - .5 + [x0, y0]
    return A, B, np.array([t for _, t in good])


def heldout(A, B, folds=5):
    p = np.random.default_rng(0).permutation(len(A))
    e = np.zeros(len(A))
    for f in range(folds):
        t = p[f::folds]
        q = np.setdiff1d(p, t)
        e[t] = np.linalg.norm(tps(A[q], B[q], 1.0)(A[t]) - B[t], axis=1)
    return float(np.median(e))


def odd(v):
    return max(int(round(v)) | 1, 3)


def disk(v):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (odd(v), odd(v)))


def smooth(v, w, sx, sy):
    """Mean of v near each pixel, counting only pixels where w is 1."""
    def blur(a):
        return cv2.GaussianBlur(a, (0, 0), sigmaX=sx, sigmaY=sy)

    d = np.maximum(blur(w), 1e-6)
    if v.ndim == 3:
        w, d = w[..., None], d[..., None]
    return blur(v * w) / d


# ---- whole garments: the pictures in lib/measure, made by scripts/measure.sh

GARMENTS = ('tshirt', 'kurta', 'hoodie', 'denim')
PARTS = {'front': 1, 'left': 2, 'right': 3}   # in NAME-flat.png; 4 is a collar or hood, 5 the rest of the piece, 6 the jacket over it
NEED = {'front': 40, 'left': 10, 'right': 10}
STEP = .7                                     # inches between the points of a map


@functools.lru_cache(maxsize=2)
def garment(name):
    """The measuring garment: its SIFT points, part and flat inches of every second pixel, its inks without light."""
    pic, blank, flat = (cv2.imread(os.path.join(HERE, 'measure', name + t + '.png'), f)
                        for t, f in (('', cv2.IMREAD_COLOR), ('-blank', cv2.IMREAD_COLOR), ('-flat', cv2.IMREAD_UNCHANGED)))
    code, xy = flat[..., 0].astype(np.uint8), flat[..., 1:].astype(np.float32) / 100 - 32
    front = (code[:, 8:] == 1) & (code[:, :-8] == 1)
    inch = 16 / float(np.median((xy[:, 8:, 0] - xy[:, :-8, 0])[front]))
    f = 34 / inch                            # to 34 pixels an inch, about as in the enlarged photo
    k, d = sift().detectAndCompute(cv2.resize(cv2.cvtColor(pic, cv2.COLOR_BGR2GRAY), None, fx=f, fy=f, interpolation=cv2.INTER_AREA), None)
    ink = np.clip(linear(pic) / np.maximum(linear(blank), .02), 0, 1)
    ink[(cv2.absdiff(pic, blank).max(2) <= 12)] = 1
    even = evened(cv2.resize(cv2.cvtColor(pic, cv2.COLOR_BGR2GRAY), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), inch / 2)
    clear = cv2.erode(np.isin(code, (1, 2, 3)).astype(np.uint8), np.ones((5, 5)))
    corners = np.concatenate([cv2.goodFeaturesToTrack(even, 700 if n == 1 else 250, .02, .45 * inch / 2, mask=clear * (code == n))[:, 0] for n in PARTS.values() if (code == n).sum() > 500])
    return {'at': (np.float32([p.pt for p in k]) + .5) / f - .5, 'looks': d, 'code': code, 'flat': xy, 'ink': ink, 'inch': inch, 'even': even, 'corners': corners}


def evened(grey, inch):
    """The marks without light and shade: every spot against the brightest cloth near it."""
    top = cv2.GaussianBlur(cv2.dilate(grey, disk(1.6 * inch)), (0, 0), .8 * inch).astype(np.float32)
    return np.clip(grey * 230. / np.maximum(top, 20), 0, 255).astype(np.uint8)


def linear(im):
    v = im.astype(np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)


def flat_at(name, A, part):
    """Flat inches of points in the garment's picture, and whether they lie on that part."""
    code, xy = garment(name)['code'], garment(name)['flat']
    on = (code == part).astype(np.float32)
    x, y = ((A.T + .25) / 2).astype(np.float32)
    w = cv2.remap(on, x[:, None], y[:, None], cv2.INTER_LINEAR).ravel()
    v = cv2.remap(xy * on[..., None], x[:, None], y[:, None], cv2.INTER_LINEAR).reshape(-1, 2)
    return v / np.maximum(w, 1e-3)[:, None], w > .5


def agreeing(A, B, tol, first):
    """The pairs that lie on one smooth cloth: at first, when many are wrong, one that is roughly flat; then each against the spline through the others."""
    if len(A) < 8:
        return np.zeros(len(A), bool)
    keep = np.ones(len(A), bool)
    if first:
        cv2.setRNGSeed(0)
        keep = cv2.findHomography(A.astype(np.float32), B.astype(np.float32), cv2.RANSAC, tol)[1]
        keep = np.zeros(len(A), bool) if keep is None else keep.ravel() > 0
    for _ in range(8):
        i = np.flatnonzero(keep)
        if len(i) < 8:
            return np.zeros(len(A), bool)
        a = A[i] / 100
        r2 = ((a[:, None] - a) ** 2).sum(2)
        P = np.c_[np.ones(len(a)), a - a.mean(0)]
        K = np.block([[.5 * r2 * np.log(np.where(r2 > 0, r2, 1)) + np.eye(len(a)), P], [P.T, np.zeros((3, 3))]])
        K = np.linalg.inv(K)
        e = np.linalg.norm(K[:len(a), :len(a)] @ B[i] / np.diag(K)[:len(a), None], axis=1)
        bad = e > max(5 * np.median(e), tol / 2)
        if not bad.any():
            break
        keep[i[bad & (e >= np.quantile(e, .9))]] = False      # the worst first: they also spoil their neighbours
    return keep


def followed(photo, name, A, B):
    """Every corner of a mark, looked for where the map so far expects it: the photo is laid back on the garment's picture (at half its size) and each corner followed there and back."""
    g = garment(name)
    to_photo = tps((A - .5) / 2, B, 1.0)
    at = on_grid(to_photo, g['code'].shape).astype(np.float32)
    seen = evened(cv2.remap(cv2.cvtColor(photo, cv2.COLOR_BGR2GRAY), at[..., 0], at[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), g['inch'] / 2)
    p, how = g['corners'][:, None], dict(winSize=(odd(1.1 * g['inch'] / 2),) * 2, maxLevel=2, criteria=(3, 40, .01))
    q, ok, _ = cv2.calcOpticalFlowPyrLK(g['even'], seen, p, None, **how)
    r, ok2, _ = cv2.calcOpticalFlowPyrLK(seen, g['even'], q, None, **how)
    good = (ok & ok2).ravel().astype(bool) & (np.linalg.norm(p - r, axis=2).ravel() < .04 * g['inch'] / 2)
    patch = lambda im, at: cv2.getRectSubPix(im, how['winSize'], at.tolist()).ravel().astype(float)
    for i in np.flatnonzero(good):           # the marks come back in other tones: alike in shape is enough
        good[i] = np.corrcoef(patch(g['even'], p[i, 0]), patch(seen, q[i, 0]))[0, 1] > .8
    return p[good, 0] * 2. + .5, to_photo(q[good, 0].astype(float))


def on_grid(f, shape, step=4):
    """A slow smooth function of the pixel, worked out at every fourth and drawn out."""
    h, w = shape
    gx, gy = np.meshgrid(np.arange(0, w + step, step), np.arange(0, h + step, step))
    v = f(np.c_[gx.ravel(), gy.ravel()].astype(float)).reshape(*gx.shape, 2).astype(np.float32)
    x, y = np.meshgrid(np.arange(w, dtype=np.float32) / step, np.arange(h, dtype=np.float32) / step)
    return cv2.remap(v, x, y, cv2.INTER_LINEAR)


def nearest(code, known):
    """code, and where it is not known that of the nearest pixel where it is."""
    if not known.any():
        return code
    _, lab = cv2.distanceTransformWithLabels((~known).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    to = np.zeros(lab.max() + 1, code.dtype)
    to[lab[known]] = code[known]
    return np.where(known, code, to[lab])


def renewed(photo, before):
    """The pixels that the try-on changed, as one sheet, or None if before is another picture: all but the clothes comes back as it was."""
    h, w = photo.shape[:2]
    if abs(before.shape[1] * h / before.shape[0] / w - 1) > .02:
        return None
    soft = lambda im: cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), 1).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    a, b, far = soft(photo), soft(cv2.resize(before, (w, h), interpolation=cv2.INTER_AREA)), lambda b: np.linalg.norm((a - b) * np.float32([.6, 1, 1]), axis=2)
    try:                                     # it may come back moved by a pixel or two
        still = cv2.erode((far(b) < 12).astype(np.uint8), np.ones((9, 9)))
        to = cv2.findTransformECC(a[..., 0], b[..., 0], np.eye(2, 3, dtype=np.float32), cv2.MOTION_TRANSLATION, (3, 50, 1e-4), still, 5)[1]
        b = cv2.warpAffine(b, to, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    except cv2.error:
        pass
    new = cv2.morphologyEx((far(b) > 8).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3)))
    if new.mean() > .6:
        return None
    r = w // 25                              # white on white shows only the marks, as far apart as that
    new = cv2.morphologyEx(np.pad(new, r), cv2.MORPH_CLOSE, disk(r))[r:-r, r:-r]
    n, lbl, stats, _ = cv2.connectedComponentsWithStats(new, connectivity=4)
    if n < 2:
        return None
    new = lbl == 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    _, lbl, stats, _ = cv2.connectedComponentsWithStats((~new).astype(np.uint8), connectivity=4)
    return new | (stats[lbl, cv2.CC_STAT_AREA] < r * r)


def parts_of(name, photo, mask, there, inks, k, exact=False):
    """The part of each pixel of the photo. there: its place in the garment's picture. mask may hold the trousers too, and its edge wavers; exact: it is what renewed() found."""
    code = cv2.remap(garment(name)['code'], (there[..., 0] + .25) / 2, (there[..., 1] + .25) / 2, cv2.INTER_NEAREST)
    grown = lambda m, r: cv2.dilate(m.astype(np.uint8), disk(r * k)) > 0
    own, jacket = (code > 0) & (code < 6) & mask, name == 'denim'
    lab = cv2.cvtColor(cv2.GaussianBlur(photo, (0, 0), .6).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    marks = grown(inks.min(2) < .95, 6)
    bare = (own & ~grown(~own, 18 if jacket else 10) & ~marks).astype(np.float32)
    base = smooth(lab, bare, 40 * k, 40 * k)
    # How far each pixel is from the cloth with its marks, as the map lays them there, give or take a few pixels.
    want = linear(cv2.cvtColor(base, cv2.COLOR_LAB2BGR) * 255) * inks
    want = cv2.cvtColor(np.where(want <= .0031308, want * 12.92, 1.055 * np.maximum(want, 1e-9) ** (1 / 2.4) - .055).astype(np.float32), cv2.COLOR_BGR2LAB)
    far = np.full(mask.shape, 1e9, np.float32)
    for r, n in ((0, 1), (2, 6), (4.5, 10)):
        for t in np.arange(n) / n * 2 * np.pi:
            near = cv2.warpAffine(want, np.float32([[1, 0, r * k * np.cos(t)], [0, 1, r * k * np.sin(t)]]), mask.shape[::-1], borderMode=cv2.BORDER_REPLICATE)
            far = np.minimum(far, np.linalg.norm((lab - near) * np.float32([.42, 1, 1]), axis=2) + r)
    # Where the marks are as expected there is the garment, whatever the mask says of a loud print.
    cloth = (code > 0) & (code < 6)
    seen = cv2.morphologyEx((cloth & (far < 12)).astype(np.uint8), cv2.MORPH_OPEN, disk(3 * k))
    if not exact:
        mask = mask | cloth & (cv2.morphologyEx(seen, cv2.MORPH_CLOSE, disk(11 * k)) > 0)     # no hole as small as a mark
    own = cloth & mask
    off = lab - base
    white = (np.hypot(off[..., 1], off[..., 2]) < (6 if jacket else 10)) & (off[..., 0] > np.where(own & (not jacket), -45, -22 if jacket else -32))
    if jacket:                               # it hangs as it likes, so the colour decides everywhere; what is like neither, a button or a seam, goes with what is round it
        over = cv2.erode(((code == 6) & mask).astype(np.uint8), disk(20 * k))
        blue = np.linalg.norm((lab - smooth(lab, over.astype(np.float32), 40 * k, 40 * k)) * np.float32([.42, 1, 1]), axis=2) if over.any() else 25
        far = np.where(white, np.minimum(far, 4), far)
        say = np.where(np.minimum(blue, far) > 12, 0, np.clip(blue - far, -20, 20)).astype(np.float32)
        rim = (code == 6) & mask
        sure = cv2.GaussianBlur(say, (0, 0), 1.6 * k) + .3 * cv2.GaussianBlur(say, (0, 0), 6 * k) > 0
    else:                                    # close to the edge the colour decides; a rim that the map just misses is cloth too: but only what is thin, or white trousers would come in
        rest = (mask & ~own).astype(np.uint8)
        rim = (rest > 0) & (cv2.morphologyEx(rest, cv2.MORPH_OPEN, disk(22 * k)) == 0) | (grown(mask, 9) & ~mask & white & (off[..., 0] > -20))
        other = rest > 0
        if exact:                            # what is new is cloth, a mark on it, or what the old clothes hid: that looks like what was left alone beside it
            to = lambda on, s: np.linalg.norm((lab - smooth(lab, on.astype(np.float32), s * k, s * k)) * np.float32([.42, 1, 1]), axis=2)
            cloth_off, beside, near = to(bare, 20), to(~grown(mask, 4), 14), np.where(grown(~grown(mask, 4), 14), to(~grown(mask, 4), 3), 99)
            white, rim, other = (cloth_off < np.minimum(beside, 16)) & ((cloth_off < near) | own), (rest > 0) & ((nearest(code, own) != 5) | grown(own, 6)), mask & (beside > 8)      # 5: inside the neck and other edges without a mark to go by
        other = (other & ~white).astype(np.uint8)
        if exact:                            # an edge in shade must not tie the marks along it together
            other = cv2.morphologyEx(other, cv2.MORPH_OPEN, disk(3 * k))
        _, lbl, stats, _ = cv2.connectedComponentsWithStats(other, connectivity=8)
        spot = (lbl > 0) & (stats[lbl, cv2.CC_STAT_AREA] < (1600 if exact else 500) * k * k)     # no larger than a mark, or three that touch
        if exact:
            # a turned sleeve shows marks that our picture hides at its side, but none below its last row: there is the cuff, a watch, a hand
            g, high = garment(name), cv2.remap(garment(name)['flat'][..., 1], (there[..., 0] + .25) / 2, (there[..., 1] + .25) / 2, cv2.INTER_NEAREST)
            row = np.zeros(code.shape, bool)
            for n in PARTS.values():
                inked = (g['code'] == n) & (g['ink'][::2, ::2].min(2) < .9)
                row |= (code == n) & (high < (g['flat'][..., 1][inked].max() + .3 if inked.any() else -99))
            spot = grown(spot, 3) & mask & grown(inks.min(2) < .95, 70) & (row := nearest(row, np.isin(code, (1, 2, 3))))
            inks[spot] = np.minimum(inks[spot], .5)      # for wash(): printed here too
        sure = white | (own & (marks | (far < 16))) | spot
    sure = (own | rim) & sure if jacket else np.where((own & (grown(~own, 20) | (exact and ~row))) | (rim & grown(own, 70 if exact else 20)), sure, own)
    sure = cv2.morphologyEx(sure.astype(np.uint8), cv2.MORPH_OPEN, disk(3 * k))
    # a mark that runs over the edge, a little off its place, leaves a bite as wide as itself
    p = int(24 * k) + 2
    bite = (cv2.morphologyEx(np.pad(sure, p), cv2.MORPH_CLOSE, disk((8 if jacket else 36) * k))[p:-p, p:-p] > 0) & (own | (False if jacket else rim & (white | spot)))
    if exact and not jacket:
        bite &= row | (other == 0)
    own = cv2.GaussianBlur((bite | (sure > 0)).astype(np.float32), (0, 0), 1.3 * k) > .5
    if jacket:                               # one sheet: no holes in it, no islands on the jacket
        for v in (False, True):
            _, lbl, stats, _ = cv2.connectedComponentsWithStats((own == v).astype(np.uint8), connectivity=4)
            own = np.where((lbl > 0) & (stats[lbl, cv2.CC_STAT_AREA] < (max(stats[1:, cv2.CC_STAT_AREA], default=0) if v else 500 * k * k)), not v, own)
    if jacket and exact:                     # what the old clothes hid at the edge is new too: it looks like what was left alone beside it, not like the jacket
        kept = (~grown(mask, 4)).astype(np.float32)
        beside = np.minimum(*(np.linalg.norm((lab - smooth(lab, kept, s * k, s * k)) * np.float32([.42, 1, 1]), axis=2) for s in (14, 4)))
        hid = cv2.GaussianBlur((grown(~mask, 24) & (beside < blue) & (np.minimum(beside, blue) < 25)).astype(np.float32), (0, 0), 1.5 * k) > .5
        mask = cv2.morphologyEx((mask & ~hid).astype(np.uint8), cv2.MORPH_OPEN, disk(5 * k)) > 0
    return np.where(own, nearest(np.where(code < 6, code, 0), (code > 0) & (code < 6)), np.where(jacket & (code > 0) & mask, 6, 0)).astype(np.uint8)


DOWN = 4                                      # folds in hanging cloth run down: so much more does the fill follow them


def same_light(v, light, bare, s):
    """Mean of v near each pixel, over cloth as light as here: the sunny side does not colour the shade."""
    out, sure, (h, wide) = np.zeros_like(v), np.full(light.shape, 1e-6, np.float32), light.shape
    small = lambda a: cv2.resize(a, (max(wide // 4, 1), max(h // 4, 1)), interpolation=cv2.INTER_AREA)
    near = lambda a: cv2.resize(cv2.GaussianBlur(small(a), (0, 0), s / 4), (wide, h), interpolation=cv2.INTER_LINEAR)
    for c in np.arange(4, 100, 8):
        w = np.exp(-((light - c) / 6) ** 2)
        if not (w * bare).any():
            continue
        d = near(w * bare)
        here = w * np.minimum(d * 50, 1)
        out += near(v * (w * bare)[..., None]) / np.maximum(d, 1e-6)[..., None] * here[..., None]
        sure += here
    return out / sure[..., None]


def filled(v, hole, cloth, steps=400):
    """v with its hole filled like a skin stretched over it, held by the cloth round it and free at the outline."""
    wx = (cloth[:, 1:] & cloth[:, :-1] & (hole[:, 1:] | hole[:, :-1])).astype(np.float32)
    wy = (cloth[1:] & cloth[:-1] & (hole[1:] | hole[:-1])).astype(np.float32) * DOWN

    def pull(p):
        dx, dy, out = (p[:, 1:] - p[:, :-1]) * wx, (p[1:] - p[:-1]) * wy, np.zeros_like(p)
        out[:, 1:] += dx; out[:, :-1] -= dx; out[1:] += dy; out[:-1] -= dy
        return out * hole

    x, r = v.copy(), -pull(v)
    p, rr = r.copy(), float((r * r).sum())
    end = max(rr * 1e-7, 1e-6)
    for _ in range(steps):                   # conjugate gradients
        if rr <= end:
            break
        q = pull(p)
        a = rr / float((p * q).sum())
        x += a * p; r -= a * q
        rr, was = float((r * r).sum()), rr
        p = r + rr / was * p
    return x


def wash(photo, cloth, inks, k):
    """Takes the marks off and keeps the folds: every mark is filled from the cloth round it. cloth: the pixels of the garment. inks: the colour of the marks there, 1 where there is none."""
    ys, xs = np.nonzero(cloth)
    p = int(40 * k)
    box = np.s_[max(ys.min() - p, 0):ys.max() + p, max(xs.min() - p, 0):xs.max() + p]
    lab, cloth = cv2.cvtColor(photo[box].astype(np.float32) / 255, cv2.COLOR_BGR2LAB), cloth[box]
    grown = lambda m, r: cv2.dilate(m.astype(np.uint8), disk(r * k)) > 0
    printed = inks[box].min(2) < .9
    hole = grown(printed, 5)
    for wide, reach, much in ((9, 13, 6), (9, 13, 6), (30, 45, 17)):     # what lies off its place is found by its colour: a pixel or two in any case, further off only what is plainly ink
        off = lab - smooth(lab, (cloth & ~hole).astype(np.float32), wide * k, wide * k)
        hole |= grown((np.linalg.norm(off * np.float32([.42, 1, 1]), axis=2) > much) & (off[..., 0] < 3) & grown(printed, reach) & cloth, 3)
    hole |= grown(hole, 6) & grown(~cloth, 5)        # the last pixels before the outline are mixed with what is behind
    hole &= cloth
    bare = (cloth & ~hole).astype(np.float32)
    light = filled(np.where(hole, smooth(lab[..., 0], bare, 12 * k, 12 * k), lab[..., 0]), hole, cloth)
    # The colour of a mark runs far beyond it in a JPEG, and what is left of it between two marks would show as dirt.
    near = grown(printed, 14) & cloth
    calm = np.where(near, cv2.bilateralFilter(light, 0, 5, 3.5 * k), light)
    pure = cloth & ~grown(printed, 9) & ~grown(hole, 4)
    if pure.any():                           # nor does a mark away from its place lend its colour
        pure &= np.linalg.norm(lab[..., 1:] - np.median(lab[pure][:, 1:], 0), axis=2) < 6
    new = np.dstack([calm, same_light(lab[..., 1:], light, pure.astype(np.float32) + .002 * bare, 40 * k)])
    grain = lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 1.5)
    g = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, hole.shape).astype(np.float32), (0, 0), .7)
    new[..., 0] += g / g.std() * (.6 * 1.48 * np.median(np.abs(grain[bare > 0])) if bare.any() else 0)
    a = np.maximum(cv2.GaussianBlur((hole | near).astype(np.float32), (0, 0), 1.5 * k) * cloth, hole)[..., None].astype(np.float32)
    out = photo.copy()
    fresh = np.clip(cv2.cvtColor(lab + (new - lab) * a, cv2.COLOR_LAB2BGR) * 255, 0, 255)
    out[box] = np.where(a > 0, np.round(fresh).astype(np.uint8), photo[box])
    return out


def fit_garment(photo, mask, name, before=None):
    """photo BGR, mask grey (white = clothes), before: the photo without the try-on, if there is one -> (maps, part of each pixel, fit numbers, clean BGR)."""
    new = None if before is None else renewed(photo, before)
    mask = mask > 127 if new is None else new
    ys, xs = np.nonzero(mask)
    if len(ys) < 400:
        raise FitError('BAD_MASK', 'We could not find clothes in this photo.', 422)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    width = int(box[2] - box[0])
    g = garment(name)
    code, xy = g['code'], g['flat']

    def sorted_out(A, B, first=False):
        """The pairs that agree, part by part: flat place, photo, place in the garment's picture."""
        out = {}
        for part, n in PARTS.items():
            q, on = flat_at(name, A, n) if len(A) else (A, np.zeros(0, bool))
            a, b, pic = q[on] * PPI, B[on], A[on]
            keep = agreeing(a, b, 14 * width / REF_W, first)
            _, u = np.unique(np.round(np.c_[a[keep] / 3, b[keep]]), axis=0, return_index=True)
            out[part] = a[keep][u], b[keep][u], pic[keep][u]
        return out

    A, B, plain = matches(photo, box, width, g['at'], g['looks'])
    found = sorted_out(A[plain], B[plain], first=True)
    if len(found['front'][0]) >= 15:         # an arm hangs as it likes: look for a sleeve by itself, about as large as the front is
        size = lambda m: abs(np.linalg.det(m)) ** .5
        front = size(np.linalg.lstsq(np.c_[found['front'][2], np.ones(len(found['front'][2]))], found['front'][1], rcond=None)[0][:2])
        for part in ('left', 'right'):
            q, on = flat_at(name, A, PARTS[part])
            if len(found[part][0]) >= 8 or on.sum() < 8:
                continue
            cv2.setRNGSeed(0)
            m, keep = cv2.estimateAffinePartial2D(A[on], B[on].astype(np.float32), method=cv2.RANSAC, ransacReprojThreshold=12 * width / REF_W, maxIters=20000, confidence=.999)
            keep = np.zeros(on.sum(), bool) if m is None else keep.ravel() > 0
            if keep.sum() >= 6 and .75 < size(m[:, :2]) / front < 1.25 and abs(np.arctan2(m[1, 0], m[0, 0])) < .7:
                found[part] = q[on][keep] * PPI, B[on][keep], A[on][keep]
    for _ in range(3):                       # each look reaches further down the sleeves
        A, B = (np.concatenate([v[i] for v in found.values()]).astype(float) for i in (2, 1))
        if len(found['front'][0]) < 15:
            break
        found = sorted_out(*followed(photo, name, A, B))
    maps, per, inA, inB = {}, {}, [], []
    for part, n in PARTS.items():
        seen = xy[code == n][::23]
        if not len(seen):
            continue
        a, b, pic = found[part]
        per[part] = {'points': len(a), 'heldOutPx': None, 'covered': 0.}
        if len(a) >= NEED[part]:
            marks = flat_at(name, g['corners'] * 2 + .5, n)
            far = np.min(((marks[0][marks[1]][:, None] - a / PPI) ** 2).sum(2), 1)
            per[part] |= {'heldOutPx': round(heldout(a, b), 2), 'covered': round(float((far < 9).mean()), 2)}
        good = per[part]['covered'] >= .7 and per[part]['heldOutPx'] <= MAX_ERR * max(width / REF_W, 1)
        if not good:
            per[part]['out'] = 'too few marks read'
            continue
        lo, hi = seen.min(0) - 1, seen.max(0) + 1
        if part == 'front':                  # a hood takes the pattern of the front, drawn on past the neck
            ys, xs = np.nonzero(code == 4)
            if len(ys):
                m = np.linalg.lstsq(np.c_[pic, np.ones(len(pic))], a / PPI, rcond=None)[0]
                hood = np.c_[xs * 2., ys * 2., np.ones(len(ys))] @ m
                lo, hi = np.minimum(lo, hood.min(0) - 1), np.maximum(hi, hood.max(0) + 1)
        cols, rows = (int(c) for c in np.ceil((hi - lo) / STEP) + 1)
        net = np.stack(np.meshgrid(np.linspace(lo[0], hi[0], cols), np.linspace(lo[1], hi[1], rows)), -1).reshape(-1, 2)
        maps[part] = {'cols': cols, 'rows': rows, 'box': np.round([*lo, *(hi - lo)], 3).tolist(), 'pts': tps(a, b, .3)(net * PPI)}
        inA.append(pic); inB.append(b)
    fit = {'points': sum(v['points'] for v in per.values()), 'heldOutPx': per['front']['heldOutPx'], 'perPart': per}
    if 'front' not in maps:
        raise FitError('FEW_POINTS', 'We could not read enough of the clothes. Try a photo facing the camera, '
                       'in even light, with arms away from the chest.', 422, fit)
    back = tps(np.concatenate(inB), np.concatenate(inA).astype(float), 1.0)
    there = on_grid(back, mask.shape)
    m = np.linalg.lstsq(np.c_[inA[0], np.ones(len(inA[0]))], inB[0], rcond=None)[0]
    k = float(abs(np.linalg.det(m[:2])) ** .5 * g['inch'] / 18)     # pixels an inch, against the 18 of REF_W
    inks = cv2.remap(g['ink'], there[..., 0], there[..., 1], cv2.INTER_LINEAR, borderValue=(1, 1, 1))
    parts = parts_of(name, photo, mask, there, inks, k, new is not None)
    for part, n in PARTS.items():
        if part in per and part not in maps:
            parts[parts == n] = 5
    clean = wash(photo, (parts > 0) & (parts < 6), inks, k)
    return maps, parts, fit, clean


def jpeg(im):
    ok, buf = cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 95,
                                         cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
    assert ok
    return buf.tobytes()


def decode(url, flag, what):
    """data URL -> image, size checked from the header before the pixels are unpacked."""
    try:
        head, data = url.split(',', 1)
        raw = base64.b64decode(data, validate=True)
        assert head.startswith('data:image/') and (raw[:3] == b'\xff\xd8\xff' or raw[:8] == b'\x89PNG\r\n\x1a\n')
        w, h = size_of(raw)
    except Exception:
        raise FitError('BAD_IMAGE', what + ' must be a JPEG or PNG picture.')
    if max(w, h) > MAX_SIDE:
        raise FitError('TOO_LARGE', 'Photos can be up to 1600 pixels on the long side.', 413)
    im = cv2.imdecode(np.frombuffer(raw, np.uint8), flag)
    if im is None:
        raise FitError('BAD_IMAGE', what + ' must be a JPEG or PNG picture.')
    return im


def size_of(raw):
    if raw[:8] == b'\x89PNG\r\n\x1a\n':
        return int.from_bytes(raw[16:20], 'big'), int.from_bytes(raw[20:24], 'big')
    i = 2
    while i + 9 < len(raw):
        marker, n = raw[i + 1], int.from_bytes(raw[i + 2:i + 4], 'big')
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(raw[i + 7:i + 9], 'big'), int.from_bytes(raw[i + 5:i + 7], 'big')
        i += 2 + n
    raise ValueError('no size')


def fit_request(body):
    """The /api/fit body -> the answer."""
    if not isinstance(body, dict):
        raise FitError('BAD_REQUEST', 'Send a photo and its mask of the clothes.')
    photo = decode(body.get('image'), cv2.IMREAD_COLOR, 'The photo')
    mask = decode(body.get('mask'), cv2.IMREAD_GRAYSCALE, 'The mask of the clothes')
    if mask.shape != photo.shape[:2]:
        raise FitError('BAD_MASK', 'The mask of the clothes must be the size of the photo.')
    if body.get('garment') not in GARMENTS:
        raise FitError('BAD_GARMENT', 'We do not know this piece of clothing.')
    before = None if body.get('before') is None else decode(body['before'], cv2.IMREAD_COLOR, 'The photo before the try-on')
    maps, parts, fit, clean = fit_garment(photo, mask, body['garment'], before)
    for m in maps.values():
        m['pts'] = np.round(m['pts'], 2).tolist()
    return {'maps': maps, 'parts': 'data:image/png;base64,' + base64.b64encode(cv2.imencode('.png', parts)[1]).decode(), 'fit': fit,
            'clean': 'data:image/jpeg;base64,' + base64.b64encode(jpeg(clean)).decode()}
