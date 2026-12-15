"""Local preview of the built app (dist/) with the same security headers as Netlify (from public/_headers),
so CSP errors show up here. Build first: npm run build. For development use npm run dev (Vite).

    python3 -I dev/serve.py            # http://127.0.0.1:8765  serves dist/
    python3 -I dev/serve.py --dist     # http://localhost:8766  the same with the service worker (offline mode)
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')


def global_headers() -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    active = False
    with open(os.path.join(ROOT, 'public', '_headers'), encoding='utf-8') as f:
        for line in f:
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

    def end_headers(self) -> None:
        for k, v in self.HEADERS:
            self.send_header(k, v)
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    if not os.path.isfile(os.path.join(DIST, 'index.html')):
        raise SystemExit('dist/ fehlt: erst "npm run build".')
    port = 8766 if '--dist' in sys.argv else 8765
    http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=DIST)).serve_forever()
