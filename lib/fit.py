"""Measuring-shirt photo to (cloth map, clean shirt). numpy and OpenCV only."""
import base64, functools, os
import cv2, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PPI, TOP = 1600 / 1200 * 32, 250 * 4 / 3   # the drawing: pixels per inch, top of the print area
REF_W = 360.0      # mask width the pixel sizes below were tuned at
MAX_SIDE = 1600    # longest photo side accepted
MIN_POINTS, MAX_ERR = 60, 2.0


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


@functools.lru_cache(maxsize=None)
def drawing():
    """SIFT points of the measuring shirt, and where its marks are."""
    grey = cv2.imread(os.path.join(HERE, 'measuring-shirt.png'), cv2.IMREAD_COLOR)
    blank = cv2.imread(os.path.join(HERE, 'blank-shirt.png'), cv2.IMREAD_COLOR)
    ink = (cv2.absdiff(grey, blank).max(2) > 20).astype(np.float32)
    # at 0.6 its marks are about the size they have in the enlarged crop, and it is read three times faster
    small = cv2.resize(cv2.cvtColor(grey, cv2.COLOR_BGR2GRAY), None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA)
    k, d = sift().detectAndCompute(small, None)
    ys, xs = np.nonzero(ink)
    hull = cv2.convexHull(np.c_[xs, ys].astype(np.int32))[:, 0].astype(float)
    return np.float32([p.pt for p in k]) / .6, d, cv2.GaussianBlur(ink, (0, 0), 1.5), hull


def sift():
    return cv2.SIFT_create(12000, contrastThreshold=.02)


def match(photo, box, width):
    """Pairs (drawing point, photo point) found on the shirt."""
    x0, y0, x1, y1 = box
    m = int(.06 * width)
    x0, y0 = max(x0 - m, 0), max(y0 - m, 0)
    crop = cv2.cvtColor(photo[y0:y1 + m, x0:x1 + m], cv2.COLOR_BGR2GRAY)
    # about 1000 px of shirt, and never more pixels than SIFT can hold in the function's memory
    z = min(float(np.clip(width, 1000, 1400)) / width, (2.4e6 / crop.size) ** .5)
    crop = cv2.resize(crop, None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC)
    k1, d1, _, _ = drawing()
    k2, d2 = sift().detectAndCompute(crop, None)
    if d2 is None or len(k2) < 2:
        return np.empty((0, 2)), np.empty((0, 2))
    good = [a for a, b in cv2.BFMatcher().knnMatch(d1, d2, k=2) if a.distance < .75 * b.distance]
    if len(good) < 8:
        return np.empty((0, 2)), np.empty((0, 2))
    A = np.float32([k1[g.queryIdx] for g in good])
    B = np.float32([k2[g.trainIdx].pt for g in good]) / z + [x0, y0]
    cv2.setRNGSeed(0)
    _, keep = cv2.findHomography(A, B, cv2.RANSAC, max(12 * width / REF_W, 6))
    if keep is None:
        return np.empty((0, 2)), np.empty((0, 2))
    keep = keep.ravel() > 0
    A, B = A[keep].astype(float), B[keep].astype(float)
    _, u = np.unique(np.round(np.c_[A / 3, B]), axis=0, return_index=True)
    return A[u], B[u]


def heldout(A, B, folds=5):
    p = np.random.default_rng(0).permutation(len(A))
    e = np.zeros(len(A))
    for f in range(folds):
        t = p[f::folds]
        q = np.setdiff1d(p, t)
        e[t] = np.linalg.norm(tps(A[q], B[q], 1.0)(A[t]) - B[t], axis=1)
    return float(np.median(e))


def grid_map(A, B):
    g = np.array([[(i / 32 - .5) * 12 * PPI + 800, TOP + j / 40 * 15 * PPI] for j in range(41) for i in range(33)])
    return tps(A, B, 1.0)(g)


def print_region(shirt, A, B):
    """Where the 80 marks can be: their hull carried by an affine fit, grown, kept off the outline."""
    M = np.linalg.lstsq(np.c_[A, np.ones(len(A))], B, rcond=None)[0]
    hull = drawing()[3]
    q = np.c_[hull, np.ones(len(hull))] @ M
    q = q.mean(0) + (q - q.mean(0)) * 1.12
    r = np.zeros(shirt.shape, np.uint8)
    cv2.fillConvexPoly(r, np.round(q).astype(np.int32), 1)
    inner = cv2.erode(shirt.astype(np.uint8), np.ones((5, 5)))
    return (r > 0) & (inner > 0)


def odd(v):
    return max(int(round(v)) | 1, 3)


def disk(v):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (odd(v), odd(v)))


def find_marks(im, shirt, region, A, B, k):
    """Ink by colour against the cloth round it, plus where the drawing says ink is."""
    lab = cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    ink = np.zeros(shirt.shape, bool)
    for _ in range(4):
        w = (shirt & ~ink).astype(np.float32)
        d = np.maximum(cv2.GaussianBlur(w, (0, 0), 9 * k), 1e-3)
        q = lab - cv2.GaussianBlur(lab * w[..., None], (0, 0), 9 * k) / d[..., None]
        ink = region & ((np.hypot(q[..., 1], q[..., 2]) > 5.5) | (q[..., 0] < -16))
    n, lbl, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
    big = stats[:, cv2.CC_STAT_AREA] >= 12 * k * k
    big[0] = False
    ink = big[lbl]
    ys, xs = np.nonzero(region)
    q = tps(B, A, .1)(np.c_[xs, ys].astype(float)).astype(np.float32)
    flat = drawing()[2]
    n = len(q)
    pad = -n % 1024
    mx, my = (np.pad(q[:, i], (0, pad)).reshape(-1, 1024) for i in (0, 1))
    hit = cv2.remap(flat, mx, my, cv2.INTER_LINEAR).ravel()[:n] > .08
    near = np.zeros(shirt.shape, np.uint8)
    for x, y in np.round(B).astype(int):
        cv2.circle(near, (int(x), int(y)), int(45 * k), 1, -1)
    known = np.zeros(shirt.shape, bool)
    known[ys[hit], xs[hit]] = True
    # colour alone also flags deep folds and the side seam: believe it only close to where a mark should be
    ink &= cv2.dilate(known.astype(np.uint8), disk(13 * k)) > 0
    ink |= known & (near > 0)
    return (cv2.dilate(ink.astype(np.uint8), disk(6 * k)) > 0) & region


def smooth(v, w, sx, sy):
    """Mean of v near each pixel, counting only pixels where w is 1."""
    def blur(a):
        return cv2.GaussianBlur(a, (0, 0), sigmaX=sx, sigmaY=sy)

    d = np.maximum(blur(w), 1e-6)
    if v.ndim == 3:
        w, d = w[..., None], d[..., None]
    return blur(v * w) / d


def remove_marks(im, shirt, region, A, B, k):
    """Lays smooth shading, read from the bare cloth between and around the marks, over the whole print region.
    Filling mark by mark kept every halo at a mark's rim as a ghost."""
    hole = find_marks(im, shirt, region, A, B, k)
    ys, xs = np.nonzero(region)
    # work on a box round the region: less time, less memory
    p = int(60 * k)
    box = np.s_[max(ys.min() - p, 0):ys.max() + p, max(xs.min() - p, 0):xs.max() + p]
    f = im[box].astype(np.float32) / 255
    lab = cv2.cvtColor(f, cv2.COLOR_BGR2LAB)
    inner = cv2.erode(shirt.astype(np.uint8), np.ones((5, 5)))[box] > 0
    hole, region = hole[box], region[box]
    cloth = (inner & ~hole).astype(np.float32)
    est = np.empty_like(lab)
    # folds on a hanging shirt run mostly downwards, so read further up and down than sideways
    est[..., 0] = smooth(lab[..., 0], cloth, 4.5 * k, 20 * k)
    est[..., 1:] = smooth(lab[..., 1:], cloth, 30 * k, 30 * k)
    # fade in only round the marks, so the real folds at the sides and hem stay
    core = cv2.morphologyEx(cv2.dilate(hole.astype(np.uint8), disk(12 * k)), cv2.MORPH_CLOSE, disk(25 * k))
    core = region & (core > 0)
    ramp = np.clip(cv2.distanceTransform(np.pad(core.astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1] / (5 * k), 0, 1)
    ramp = cv2.GaussianBlur(ramp, (0, 0), 2.5 * k)
    near = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), disk(4 * k)).astype(np.float32), (0, 0), 1.5 * k)
    edge = np.clip(cv2.distanceTransform(np.pad(inner.astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1] / (8 * k), 0, 1)
    alpha = (np.maximum(np.maximum(ramp * edge, near), hole) * inner).astype(np.float32)
    # grain, half as strong as the photo's own
    hi = lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 1.5)
    plain = inner & ~region
    sd = .5 * np.median(np.abs(hi[plain])) * 1.48 if plain.any() else 0.
    g = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, alpha.shape).astype(np.float32), (0, 0), .7)
    est[..., 0] += g * (sd / g.std())
    new = np.clip(cv2.cvtColor(lab + (est - lab) * alpha[..., None], cv2.COLOR_LAB2BGR) * 255, 0, 255)
    out = im.copy()
    out[box] = np.where(alpha[..., None] > 0, np.round(new).astype(np.uint8), im[box])
    changed = np.zeros(shirt.shape, bool)
    changed[box] = alpha > 0
    return out, changed


def fit_arrays(photo, mask):
    """photo BGR, mask grey (white = shirt) -> (map points, fit numbers, clean BGR, region)."""
    shirt = mask > 127
    ys, xs = np.nonzero(shirt)
    if len(ys) < 400:
        raise FitError('BAD_MASK', 'We could not find a shirt in this photo.', 422)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    width = int(box[2] - box[0])
    A, B = match(photo, box, width)
    x, y = ((A[:, 0] - 800) / PPI, (A[:, 1] - TOP) / PPI) if len(A) else (A[:, 0], A[:, 1])
    fit = {'points': len(A), 'inPrintArea': int(((abs(x) < 6) & (y > 0) & (y < 15)).sum()), 'heldOutPx': None}
    if fit['inPrintArea'] >= MIN_POINTS:
        fit['heldOutPx'] = round(heldout(A, B), 2)
    if fit['inPrintArea'] < MIN_POINTS or fit['heldOutPx'] > MAX_ERR:
        raise FitError('FEW_POINTS', 'We could not read enough of the shirt. Try a photo facing the camera, '
                       'in even light, with arms away from the chest.', 422, fit)
    region = print_region(shirt, A, B)
    clean, _ = remove_marks(photo, shirt, region, A, B, width / REF_W)
    return grid_map(A, B), fit, clean, region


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
        raise FitError('BAD_REQUEST', 'Send a photo and its shirt mask.')
    photo = decode(body.get('image'), cv2.IMREAD_COLOR, 'The photo')
    mask = decode(body.get('mask'), cv2.IMREAD_GRAYSCALE, 'The shirt mask')
    if mask.shape != photo.shape[:2]:
        raise FitError('BAD_MASK', 'The shirt mask must be the size of the photo.')
    pts, fit, clean, _ = fit_arrays(photo, mask)
    return {'map': {'cols': 33, 'rows': 41, 'pts': np.round(pts, 2).tolist()}, 'fit': fit,
            'clean': 'data:image/jpeg;base64,' + base64.b64encode(jpeg(clean)).decode()}
