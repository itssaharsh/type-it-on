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
