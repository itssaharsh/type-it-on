"""POST /api/fit {image, mask, garment, before?} -> {maps, parts, fit, clean}. The work is in lib/fit.py. The photo is not kept."""
import json, os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib'))
import fit as engine  # noqa: E402

MAX_BODY = 9_000_000   # Vercel itself stops at 4.5 MB


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            n = int(self.headers.get('content-length') or 0)
            if not 0 < n <= MAX_BODY:
                self.close_connection = True
                raise engine.FitError('TOO_LARGE', 'This photo is too large to send.', 413)
            try:
                body = json.loads(self.rfile.read(n))
            except ValueError:
                raise engine.FitError('BAD_REQUEST', 'Send a photo and its mask of the clothes.')
            self.answer(200, engine.fit_request(body))
        except engine.FitError as e:
            self.answer(e.status, {'error': str(e), 'code': e.code, **({'fit': e.fit} if e.fit else {})})
        except Exception as e:
            print('fit failed:', type(e).__name__, file=sys.stderr)
            self.answer(500, {'error': 'We could not work on this photo. Please try another one.', 'code': 'FAILED'})

    def answer(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('content-type', 'application/json')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':   # local use: scripts/dev.mjs passes /api/fit to this
    HTTPServer(('127.0.0.1', int(sys.argv[1])), handler).serve_forever()
