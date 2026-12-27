import base64, json, os, sys, threading, unittest, urllib.request, urllib.error
from http.server import HTTPServer

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path[:0] = [os.path.join(ROOT, 'lib'), os.path.join(ROOT, 'api')]
import fit  # noqa: E402  (lib/fit.py)
import importlib.util  # noqa: E402

spec = importlib.util.spec_from_file_location('api_fit', os.path.join(ROOT, 'api', 'fit.py'))
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


def at(name):
    """The pictures as they came lie in people/, what the page shows in public/people/."""
    return os.path.join(ROOT, 'public/people' if name == 'mask.png' else 'people', 'joey', name)


def read(name, flag=cv2.IMREAD_COLOR):
    return cv2.imread(at(name), flag)


def url(name, kind):
    with open(at(name), 'rb') as f:
        return 'data:image/%s;base64,%s' % (kind, base64.b64encode(f.read()).decode())


worn = unittest.skipUnless(os.path.exists(at('measured.jpg')), 'needs a try-on in the measuring shirt')


@worn
class Fit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.im, cls.mask = read('measured.jpg'), read('mask.png', cv2.IMREAD_GRAYSCALE)
        cls.pts, cls.fit, cls.clean, cls.region = fit.fit_arrays(cls.im, cls.mask)

    def test_numbers(self):
        self.assertGreaterEqual(self.fit['inPrintArea'], 75)
        self.assertLess(self.fit['heldOutPx'], 1.0)

    def test_map(self):   # the same picture twice as large gives the same map
        im, mask = (cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC) for a in (self.im, self.mask))
        self.assertLess(np.median(np.linalg.norm(fit.fit_arrays(im, mask)[0] / 2 - self.pts, axis=1)), 1.5)

    def test_nothing_outside_the_shirt_changes(self):
        outside = self.mask <= 127
        self.assertTrue(np.array_equal(self.clean[outside], self.im[outside]))

    def test_no_mark_left(self):
        def colour(a):
            ab = cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(float)[self.region][:, 1:]
            return np.hypot(*(ab - np.median(ab, 0)).T)
        self.assertGreater((colour(self.im) > 20).sum(), 3000)   # the check can see marks
        self.assertEqual((colour(self.clean) > 20).sum(), 0)

    def test_blank_shirt(self):
        with self.assertRaises(fit.FitError) as e:
            fit.fit_arrays(read('before.png'), self.mask)
        self.assertEqual((e.exception.code, e.exception.status), ('FEW_POINTS', 422))


def hung(name, blank=None):
    """The measuring garment, bent and unevenly lit on a plain ground -> photo, its mask, the place of each pixel in the garment's picture. blank: a part (see fit.PARTS) that shows no marks."""
    g, (pic, bare) = fit.garment(name), (cv2.imread(os.path.join(ROOT, 'lib/measure', name + t + '.png')) for t in ('', '-blank'))
    if blank:
        pic = np.where(cv2.resize(g['code'], pic.shape[1::-1], interpolation=cv2.INTER_NEAREST)[..., None] == blank, bare, pic)
    f = 16 / g['inch']                       # to 16 pixels an inch, as in a photo
    w, h = (int(round(s * f)) for s in pic.shape[1::-1])
    small, code = cv2.resize(pic, (w, h), interpolation=cv2.INTER_AREA), cv2.resize(g['code'], (w, h), interpolation=cv2.INTER_NEAREST)
    y, x = np.mgrid[:h, :w].astype(np.float32)
    mx, my = x + .02 * (y - h / 2) + 5 * np.sin(y / 90), y - .03 * (x - w / 2) + 4 * np.sin(x / 70 + 1)
    on = cv2.remap(code, mx, my, cv2.INTER_NEAREST) > 0
    light = .8 + .15 * np.sin(x / 110 + y / 160)
    photo = np.where(on[..., None], cv2.remap(small, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) * light[..., None], (96, 120, 88)).clip(0, 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode('.jpg', photo, [cv2.IMWRITE_JPEG_QUALITY, 90])[1], 1), on.astype(np.uint8) * 255, (np.dstack([mx, my]) + .5) / f - .5


class Garments(unittest.TestCase):
    def check(self, name, want):
        photo, mask, there = hung(name)
        maps, parts, numbers, clean = fit.fit_garment(photo, mask, name)
        self.assertEqual(set(maps), want)
        for part, m in maps.items():
            ys, xs = (v[::37] for v in np.nonzero((parts == fit.PARTS[part]) & (cv2.erode(mask, np.ones((25, 25))) > 0)))
            flat, on = fit.flat_at(name, there[ys, xs], fit.PARTS[part])
            self.assertGreater(on.mean(), .95, part)
            u, v = ((flat[on] - m['box'][:2]) / m['box'][2:] * [m['cols'] - 1, m['rows'] - 1]).astype(np.float32).T
            got = cv2.remap(m['pts'].astype(np.float32).reshape(m['rows'], m['cols'], 2), u[:, None], v[:, None], cv2.INTER_LINEAR)[:, 0]
            off = np.linalg.norm(got - np.c_[xs, ys][on], axis=1)
            self.assertLess(np.median(off), 1, part)
            self.assertLess(np.quantile(off, .9), 3, part)
        own = cv2.erode(((parts > 0) & (parts < 4)).astype(np.uint8), np.ones((9, 9))) > 0
        ab = lambda a: np.hypot(*(cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(float)[own][:, 1:] - 128).T)
        self.assertGreater((ab(photo) > 20).mean(), .1)      # the check can see marks
        self.assertLess((ab(clean) > 20).mean(), .001)
        out = (parts == 0) | (parts == 6)
        self.assertTrue(np.array_equal(clean[out], photo[out]))

    def test_tshirt(self):
        self.check('tshirt', {'front', 'left', 'right'})

    def test_kurta(self):
        self.check('kurta', {'front', 'left', 'right'})

    def test_hoodie(self):
        self.check('hoodie', {'front', 'left', 'right'})

    def test_denim(self):                    # the T-shirt under the jacket has no sleeve to see
        self.check('denim', {'front'})

    def test_sleeve_without_marks(self):     # is left out and says so, the shirt still counts
        photo, mask, _ = hung('tshirt', blank=2)
        maps, parts, numbers, _ = fit.fit_garment(photo, mask, 'tshirt')
        self.assertEqual(set(maps), {'front', 'right'})
        self.assertEqual(numbers['perPart']['left']['out'], 'too few marks read')
        self.assertFalse((parts == 2).any())

    def test_request(self):
        photo, mask, _ = hung('tshirt')
        body = {k: 'data:image/png;base64,' + base64.b64encode(cv2.imencode('.png', v)[1].tobytes()).decode() for k, v in (('image', photo), ('mask', mask))}
        j = json.loads(json.dumps(fit.fit_request({**body, 'garment': 'tshirt'})))
        self.assertEqual(len(j['maps']['front']['pts']), j['maps']['front']['cols'] * j['maps']['front']['rows'])
        self.assertTrue(j['parts'].startswith('data:image/png') and j['clean'].startswith('data:image/jpeg'))
        with self.assertRaises(fit.FitError):
            fit.fit_request({**body, 'garment': '../secret'})


class Http(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(('127.0.0.1', 0), api.handler)
        api.handler.log_message = lambda *a: None
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def post(self, body):
        req = urllib.request.Request('http://127.0.0.1:%d/api/fit' % self.server.server_port, data=body)
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    @worn
    def test_answer(self):
        status, j = self.post(json.dumps({'image': url('measured.jpg', 'jpeg'), 'mask': url('mask.png', 'png')}).encode())
        self.assertEqual(status, 200)
        self.assertEqual(len(j['map']['pts']), 33 * 41)
        self.assertTrue(j['clean'].startswith('data:image/jpeg;base64,'))

    def test_refusals(self):
        big = cv2.imencode('.png', np.zeros((1700, 10), np.uint8))[1].tobytes()
        big = 'data:image/png;base64,' + base64.b64encode(big).decode()
        for body, want in ((b'nonsense', (400, 'BAD_REQUEST')), (b'[]', (400, 'BAD_REQUEST')),
                           (json.dumps({'image': 'data:image/gif;base64,R0lGOD'}).encode(), (400, 'BAD_IMAGE')),
                           (json.dumps({'image': big}).encode(), (413, 'TOO_LARGE')),
                           (json.dumps({'image': url('before.png', 'png'), 'mask': url('before.png', 'png')[:40]}).encode(), (400, 'BAD_IMAGE'))):
            status, j = self.post(body)
            self.assertEqual((status, j['code']), want)


if __name__ == '__main__':
    unittest.main()
