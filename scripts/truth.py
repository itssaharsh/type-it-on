"""Truth without Clothsy: the measuring garments, swung, turned and warped, laid on the sample people, where the place of every point is known.
python scripts/truth.py jobs > jobs.json; node scripts/measure.mjs RAW "$(cat jobs.json)"; python scripts/truth.py RAW MARKS OUT
With "jobs finished" and - for MARKS: only the pictures, in the finished design (scripts/check.mjs measures our print against them).
RAW: what measure.mjs drew. MARKS: the folder scripts/measure.py ran on. OUT gets the pictures, truth.json the errors: they show people, so it stays off the laptop's shared folders."""
import json, os, sys, time

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path[:0] = [os.path.join(ROOT, 'lib'), os.path.join(ROOT, 'scripts')]
import fit      # noqa: E402
import measure  # noqa: E402

WHO = {'tshirt': 'jem', 'kurta': 'joey', 'hoodie': 'harsh', 'denim': 'raj'}
POSE = {'tshirt': ([.5, .3], 6), 'kurta': ([-.4, .4], -7), 'hoodie': ([.4, .2], 8), 'denim': ([-.3, .3], -5)}
S = 4                                        # drawn so much larger than the photo


def place(who):
    """Pixels an inch and the middle of the neck in the photo of a person."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = json.load(open(os.path.join(ROOT, 'public/people', who, 'person.json')))['landmarks']
    inch = ((cy + dy) - (ay + by)) / 2 / 20.5
    return inch, (ax + bx) / 2, (ay + by) / 2 - 1.1 * inch


def jobs():
    out = []
    for name, who in WHO.items():
        inch, x, y = place(who)
        swing, turn = POSE[name]
        w, h = 756, 760                      # the window of the photo that is drawn, its top at y - 60
        out.append({'out': name, 'name': name, 'w': w * S, 'h': h * S, 'ppi': inch * S, 'x': (w / 2 - x) / inch, 'y': (h / 2 - 60) / inch, 'swing': swing, 'turn': turn})
    return out


def dressed(raw, marks, name, seed=0, noise=2.5, quality=90, blur=0.):
    """-> photo, mask as a segmenter gives it, part and flat inches of each pixel."""
    who = WHO[name]
    inch, x, y = place(who)
    photo = cv2.imread(os.path.join(ROOT, 'people', who, 'before.png'))
    body = cv2.imread(os.path.join(ROOT, 'public/people', who, 'cut-before.png'), 0) > 127
    blank, code, flat = measure.raw(os.path.join(raw, name))
    if marks == '-':                         # drawn with the finished design on it
        light = measure.to_linear[blank]
    else:
        with np.load(os.path.join(marks, name + '-marks.npz')) as z:
            light = measure.printed(blank, code, flat, {int(k): z[k] for k in z})
    rnd = np.random.default_rng(seed)
    h, w = code.shape
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    mx, my = gx.copy(), gy.copy()
    for m in (mx, my):                       # slow waves, up to half an inch each way
        for _ in range(3):
            a, long, phase = rnd.uniform(0, 6.28), rnd.uniform(10, 24) * inch * S, rnd.uniform(0, 6.28)
            m += .17 * inch * S * np.sin((gx * np.cos(a) + gy * np.sin(a)) / long * 6.28 + phase)
    light = cv2.remap(light, mx, my, cv2.INTER_LINEAR)
    code, flat = cv2.remap(code, mx, my, cv2.INTER_NEAREST), cv2.remap(flat, mx, my, cv2.INTER_NEAREST)
    own = code                               # the inside of a cuff or a sliver of the back counts as its part, but has no true place on it
    code, flat = measure.whole(code, flat, inch * S)
    flat[code != own] = np.nan
    small = lambda v: cv2.resize(v, (w // S, h // S), interpolation=cv2.INTER_AREA)
    cover, light = small((code > 0).astype(np.float32))[..., None], small(light * (code > 0)[..., None])
    top = int(round(y - 60))
    win = np.s_[top:top + h // S]
    tone = np.float32([.93, .95, .97]) * .93
    lin = fit.linear(photo)
    lin[win] = lin[win] * (1 - cover) + light * tone
    out = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.maximum(lin, 1e-9) ** (1 / 2.4) - .055) * 255
    if blur:
        out = cv2.GaussianBlur(out, (0, 0), blur)
    out = np.round(out + rnd.normal(0, noise, out.shape)).clip(0, 255).astype(np.uint8)
    out = cv2.imdecode(cv2.imencode('.jpg', out, [cv2.IMWRITE_JPEG_QUALITY, quality])[1], 1)
    c, f = np.zeros(photo.shape[:2], np.uint8), np.zeros((*photo.shape[:2], 2), np.float32)
    c[win], f[win] = code[S // 2::S, S // 2::S], flat[S // 2::S, S // 2::S]
    # a segmenter's edge is wavy, and it takes the trousers for clothes too, but not the hands
    lab = cv2.cvtColor(photo.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    body &= cv2.morphologyEx(((lab[..., 1] > 7) & (lab[..., 2] > 9)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))) == 0
    m = cv2.GaussianBlur((c > 0).astype(np.float32), (0, 0), 3) + cv2.resize(rnd.normal(0, .12, (photo.shape[0] // 24, photo.shape[1] // 24)).astype(np.float32), photo.shape[1::-1], interpolation=cv2.INTER_CUBIC)
    legs = body.copy()
    legs[:int(place(who)[2] + 20.5 * inch)] = False
    legs[int(place(who)[2] + 48 * inch):] = False
    return out, (((m > .5) | legs) * 255).astype(np.uint8), c, f


def errors(maps, parts, code, flat):
    """Per part, for each of its pixels: how far from it the map puts the point of cloth that is really there."""
    out = {}
    for part, n in fit.PARTS.items():
        on = (code == n) & np.isfinite(flat[..., 0])
        if part not in maps or on.sum() < 50:
            continue
        ys, xs = np.nonzero(on)
        m, q = maps[part], flat[on]
        pts = np.float32(m['pts']).reshape(m['rows'], m['cols'], 2)
        u, v = ((q - m['box'][:2]) / m['box'][2:] * [m['cols'] - 1, m['rows'] - 1]).astype(np.float32).T
        n1 = 30000
        p = np.concatenate([cv2.remap(pts, u[i:i + n1, None], v[i:i + n1, None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(-1, 2) for i in range(0, len(u), n1)])
        d = p - np.c_[xs, ys]
        e = np.linalg.norm(d, axis=1)
        inch = np.median(np.linalg.norm(np.diff(pts, axis=0), axis=2)) / (m['box'][3] / (m['rows'] - 1))
        mm = e / inch * 25.4
        both = (code == n) & (parts == n)
        out[part] = {'px': [round(float(np.median(e)), 2), round(float(np.quantile(e, .9)), 2)], 'mm': [round(float(np.median(mm)), 1), round(float(np.quantile(mm, .9)), 1)],
                     'shift': np.round(np.median(d, 0), 2).tolist(), 'partIoU': round(float(both.sum() / ((code == n) | (parts == n)).sum()), 3), 'pxPerInch': round(float(inch), 1)}
    return out


if __name__ == '__main__':
    if sys.argv[1] == 'jobs':
        sys.exit(print(json.dumps([{**j, 'look': 'finished' in sys.argv} for j in jobs()])))
    raw, marks, to = sys.argv[1:4]
    names = sys.argv[4].split(',') if len(sys.argv) > 4 else fit.GARMENTS
    os.makedirs(to, exist_ok=True)
    report = {}
    for name in names:
        photo, mask, code, flat = dressed(raw, marks, name)
        cv2.imwrite(os.path.join(to, name + '-photo.png'), photo)
        if marks == '-':
            continue
        cv2.imwrite(os.path.join(to, name + '-mask.png'), mask)
        t = time.time()
        maps, parts, numbers, clean = fit.fit_garment(photo, mask, name)
        t = time.time() - t
        report[name] = {'seconds': round(t, 1), **numbers, 'errors': errors(maps, parts, code, flat)}
        print(name, json.dumps(report[name]))
        with open(os.path.join(to, name + '-clean.jpg'), 'wb') as f:
            f.write(fit.jpeg(clean))
        cv2.imwrite(os.path.join(to, name + '-parts.png'), parts)
        json.dump({p: {**m, 'pts': np.round(m['pts'], 2).tolist()} for p, m in maps.items()}, open(os.path.join(to, name + '-maps.json'), 'w'))
        see = photo.copy()                   # one line an inch, for the eye
        for m in maps.values():
            pts = np.float32(m['pts']).reshape(m['rows'], m['cols'], 2)
            for i in range(m['rows']):
                cv2.polylines(see, [np.round(pts[i] * 16).astype(np.int32)], False, (255, 0, 255), 1, cv2.LINE_AA, 4)
            for i in range(m['cols']):
                cv2.polylines(see, [np.round(pts[:, i] * 16).astype(np.int32)], False, (255, 0, 255), 1, cv2.LINE_AA, 4)
        tint = np.uint8([[0, 0, 0], [60, 60, 220], [60, 200, 60], [220, 120, 40], [200, 60, 200], [120, 120, 120], [40, 200, 220]])
        top = int(place(WHO[name])[2] - 70)
        cv2.imwrite(os.path.join(to, name + '-check.jpg'), np.hstack([a[top:top + 760] for a in (photo, clean, see, cv2.addWeighted(photo, .5, tint[parts], .5, 0), cv2.addWeighted(photo, .5, tint[code], .5, 0))]), [1, 88])
    json.dump(report, open(os.path.join(to, 'truth.json'), 'w'), indent=1)
