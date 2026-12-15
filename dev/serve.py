"""Local preview with the same security headers as Netlify (from app/_headers), so CSP errors show up here.

    python3 -I dev/serve.py            # http://127.0.0.1:8765  (app)  and /dev/gallery.html
    python3 -I dev/serve.py --dist     # http://localhost:8766  serves dist/ (build first) with offline mode
"""
import functools, http.server, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'app')


def global_headers():
    out, active = [], False
    for line in open(os.path.join(APP, '_headers')):
        if not line.strip():
            continue
        if not line.startswith(' '):
            active = line.strip() == '/*'
            continue
        if active:
            k, v = line.strip().split(':', 1)
            if k not in ('Strict-Transport-Security',):
                out.append((k, v.strip().replace(' upgrade-insecure-requests', '').rstrip(';')))
    return out


class Handler(http.server.SimpleHTTPRequestHandler):
    HEADERS = global_headers()

    def translate_path(self, path):
        if path.startswith('/dev/'):
            return os.path.join(ROOT, path.lstrip('/').split('?')[0])
        if path.startswith('/app/'):
            path = path[4:]
        return super().translate_path(path)

    def end_headers(self):
        if not self.path.startswith('/dev/'):
            for k, v in self.HEADERS:
                self.send_header(k, v)
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    dist = '--dist' in sys.argv
    folder = os.path.join(ROOT, 'dist') if dist else APP
    http.server.ThreadingHTTPServer(('127.0.0.1', 8766 if dist else 8765), functools.partial(Handler, directory=folder)).serve_forever()
