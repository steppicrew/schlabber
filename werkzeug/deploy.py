"""Check the sources, build dist/ (npm run build: tsc + Vite) and publish Schlabber to Netlify with the access gate.

    python3 -I werkzeug/deploy.py            # check, build, upload, verify live
    python3 -I werkzeug/deploy.py --pruefen  # only check and build, no upload

Needs a one-time `netlify login` and an access code (zugang.py). Secrets and the site live in .env (see
.env.example); push keys and the Netlify site are created on first use and stored there. Refuses to publish when something
looks broken or a secret would be uploaded. Never renames the site, so address and phone data stay.
The built files are checked too: no inline script or style (the CSP forbids them), no eval, no foreign addresses.
"""
import hashlib, json, os, re, shutil, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # also works with python -I
import envfile  # noqa: E402
import zugang  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PUBLIC = os.path.join(ROOT, 'public')
DIST = os.path.join(ROOT, 'dist')
GATE = os.path.join(ROOT, 'netlify')
LEGACY_SITE_FILE = os.path.join(HERE, 'netlify-site.json')   # before .env
LEGACY_KEYS_FILE = os.path.join(HERE, 'push-keys.json')      # before .env
PUSH_KEYS = ('VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_JWK', 'BLOB_KEY')

# Sources (repo root) and what the build must produce (dist/).
REQUIRED = ['index.html', 'package.json', 'package-lock.json', 'vite.config.ts', 'src/main.tsx', 'src/sw.ts', 'src/styles/app.scss',
            'src/generated/config.ts', 'public/manifest.webmanifest', 'public/_headers', 'public/robots.txt',
            'public/icons/apple-touch-icon.png', 'public/icons/icon-192.png', 'public/icons/icon-512.png', 'public/apple-touch-icon.png']
BUILT = ['index.html', 'sw.js', 'manifest.webmanifest', '_headers', 'robots.txt',
         'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'apple-touch-icon.png']
# Addresses the built code may contain: SVG/XML namespaces, React's error page links, the contributor's
# GitHub page and the privacy page (from .env). The CSP blocks any request to them anyway.
ALLOWED_URL = r'www\.w3\.org/|react\.dev/errors/|github\.com/|steppicrew\.github\.io/'

GATE_FILES = ['edge-functions/zugang.js', 'edge-functions/zugang-pruefen.js', 'lib/tor.js', 'lib/token.js',
              'lib/push-core.mjs', 'functions/push.mjs', 'functions/push-tick.mjs']


def node_bin(name):
    return shutil.which(name) or os.path.expanduser(f'~/.local/node/bin/{name}')


def push_keys():
    """The push keys from .env; created there on first use (an older push-keys.json is taken over)."""
    envfile.adopt_json(LEGACY_KEYS_FILE, {k: k for k in PUSH_KEYS})
    keys = {k: envfile.get(k) for k in PUSH_KEYS}
    if not all(keys.values()):
        if any(keys.values()):
            raise SystemExit('Push-Schlüssel in .env unvollständig: ' + ', '.join(k for k, v in keys.items() if not v))
        out = subprocess.run([node_bin('node'), os.path.join(HERE, 'push_keys.mjs')], check=True,
                             capture_output=True, text=True).stdout
        keys = json.loads(out)
        envfile.write(keys)
        print('Neue Push-Schlüssel in .env abgelegt.')
    return keys


def netlify(*args):
    exe = shutil.which('netlify') or os.path.expanduser('~/.local/node/bin/netlify')
    env = dict(os.environ, PATH=os.path.dirname(exe) + os.pathsep + os.environ.get('PATH', ''))
    r = subprocess.run([exe, *args], text=True, capture_output=True, env=env, cwd=ROOT)
    if r.returncode:
        # never echo the arguments: they can contain secret values
        msg = (r.stderr or r.stdout).strip().splitlines()[-3:]
        raise RuntimeError(f'netlify {args[0]} {args[1] if len(args) > 1 and not args[1].startswith("-") else ""} fehlgeschlagen: ' + ' | '.join(msg))
    return r


SECRET_PATTERNS = [
    (r'nfp_[A-Za-z0-9]{20,}', 'Netlify-Token'), (r'gh[pousr]_[A-Za-z0-9]{30,}', 'GitHub-Token'),
    (r'sk-[A-Za-z0-9_-]{20,}', 'API-Key (sk-)'), (r'AKIA[0-9A-Z]{16}', 'AWS-Key'),
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----', 'privater Schlüssel'),
    (r'(?i)(api[_-]?key|secret|access[_-]?token|password)\s*["\']?\s*[:=]\s*["\'][^"\']{8,}', 'Zugangsdaten-Zuweisung'),
]
FORBIDDEN = ('.env', 'zugang.txt', 'netlify-site.json', 'push-keys.json', 'id_rsa', '.DS_Store')
TEXT = ('.html', '.js', '.mjs', '.ts', '.tsx', '.json', '.css', '.webmanifest', '.txt', '.toml', '.md', '.svg')


def secret_scan(*folders):
    problems = []
    code = zugang.code()
    keys = push_keys()
    needles = {code, zugang.normalize(code), zugang.cookie(), keys['BLOB_KEY'], json.loads(keys['VAPID_PRIVATE_JWK'])['d']}
    for folder in folders:
        for root, _, names in os.walk(folder):
            for n in names:
                path = os.path.join(root, n)
                rel = os.path.relpath(path, ROOT)
                if n in FORBIDDEN or n.endswith(('.pem', '.key', '.p12', '.py')):
                    problems.append(f'Verbotene Datei: {rel}')
                    continue
                if not (n.endswith(TEXT) or n.startswith('_')):
                    continue
                text = open(path, encoding='utf-8', errors='ignore').read()
                for pat, what in SECRET_PATTERNS:
                    if re.search(pat, text):
                        problems.append(f'{what} in {rel}')
                if any(x in text for x in needles):
                    problems.append(f'Zugangscode oder Cookie im Klartext in {rel}')
    return problems


def main_script():
    """The built app's entry script, as index.html loads it (assets/index-<hash>.js)."""
    m = re.search(r'<script type="module"[^>]* src="\./(assets/[^"]+\.js)"', open(os.path.join(DIST, 'index.html')).read())
    return m.group(1) if m else None


def build():
    """npm run build (typecheck + Vite) into dist/; returns a hash of all built files as the version."""
    if not os.path.isdir(os.path.join(ROOT, 'node_modules', 'vite')):
        subprocess.run([node_bin('npm'), 'ci', '--no-audit', '--no-fund', '--ignore-scripts'], cwd=ROOT, check=True)
    shutil.rmtree(DIST, ignore_errors=True)
    subprocess.run([node_bin('npm'), 'run', '--silent', 'build'], cwd=ROOT, check=True)
    h = hashlib.sha256()
    for root, _, names in sorted(os.walk(DIST)):
        for n in sorted(names):
            p = os.path.join(root, n)
            h.update(os.path.relpath(p, DIST).encode())
            h.update(open(p, 'rb').read())
    return h.hexdigest()[:12]


def check_built():
    """What the build produced: every file there, no inline code, nothing suspicious, no secrets."""
    problems = [f'Datei fehlt nach dem Bauen: dist/{f}' for f in BUILT if not os.path.exists(os.path.join(DIST, f))]
    script = main_script()
    if not script or not os.path.exists(os.path.join(DIST, script)):
        problems.append('dist/index.html lädt kein Skript aus assets/')
    page = open(os.path.join(DIST, 'index.html')).read()
    if re.search(r'<script(?![^>]*\bsrc=)[^>]*>', page) or '<style' in page or re.search(r'\sstyle=', page):
        problems.append('dist/index.html enthält Inline-Skript oder -Stil (die CSP verbietet das)')
    for root, _, names in os.walk(DIST):
        for n in names:
            if not n.endswith(('.js', '.mjs')):
                continue
            text = open(os.path.join(root, n), encoding='utf-8').read()
            rel = os.path.relpath(os.path.join(root, n), DIST)
            if re.search(r'\beval\(|new Function\(', text) or re.search(r'https?://(?!' + ALLOWED_URL + ')', text):
                problems.append(f'Verdächtiger Code (eval/Function/externe Adresse) in dist/{rel}')
    return problems + secret_scan(DIST)


def check():
    problems = [f'Datei fehlt: {f}' for f in REQUIRED if not os.path.exists(os.path.join(ROOT, f))]
    problems += [f'Zugangsschutz unvollständig, es fehlt netlify/{f}' for f in GATE_FILES if not os.path.exists(os.path.join(GATE, f))]
    if problems:
        return problems
    if not zugang.token_file_ok():
        problems.append('netlify/lib/token.js passt nicht zum Zugangscode: "python3 -I werkzeug/zugang.py neu --ersetzen".')
    headers = open(os.path.join(PUBLIC, '_headers')).read()
    for need in ("script-src 'self'", "frame-ancestors 'none'", 'X-Frame-Options', 'X-Robots-Tag'):
        if need not in headers:
            problems.append(f'_headers ohne {need}')
    if "'unsafe-inline'" in headers or "'unsafe-eval'" in headers:
        problems.append('_headers erlaubt unsafe-inline/unsafe-eval')
    if subprocess.run([sys.executable, '-I', os.path.join(HERE, 'konfig.py'), '--check']).returncode != 0:
        problems.append('src/generated/config.ts passt nicht zu .env: "python3 -I werkzeug/konfig.py".')
    if not os.path.isdir(os.path.join(ROOT, 'node_modules', '@netlify', 'blobs')):
        subprocess.run([node_bin('npm'), 'ci', '--no-audit', '--no-fund', '--ignore-scripts'], cwd=ROOT, check=True)
    problems += secret_scan(os.path.join(ROOT, 'src'), PUBLIC, GATE)
    return problems


def site_names():
    names = [n.strip() for n in envfile.get('NETLIFY_SITE_NAMES').split(',') if n.strip()]
    if not names:
        raise SystemExit('NETLIFY_SITE_NAMES fehlt in .env (Wunschnamen für das Netlify-Projekt, siehe .env.example).')
    return names


def site():
    """{id, name} of the Netlify site from .env; found or created on first use and stored there."""
    envfile.adopt_json(LEGACY_SITE_FILE, {'id': 'NETLIFY_SITE_ID', 'name': 'NETLIFY_SITE_NAME'})
    if envfile.get('NETLIFY_SITE_ID') and envfile.get('NETLIFY_SITE_NAME'):
        info = {'id': envfile.get('NETLIFY_SITE_ID'), 'name': envfile.get('NETLIFY_SITE_NAME')}
        if not envfile.get('WEB_URL'):
            envfile.write({'WEB_URL': f"https://{info['name']}.netlify.app/"})
        return info
    names = site_names()
    sites = json.loads(netlify('sites:list', '--json').stdout)
    for name in names:
        match = [s for s in sites if s.get('name') == name]
        if match:
            info = {'id': match[0]['id'], 'name': name}
            break
    else:
        slug = json.loads(netlify('api', 'listAccountsForUser').stdout)[0]['slug']
        info = None
        for name in names:
            try:
                out = netlify('api', 'createSiteInTeam', '--data',
                              json.dumps({'account_slug': slug, 'body': {'name': name}})).stdout
                s = json.loads(out)
                info = {'id': s['id'], 'name': s['name']}
                print('Neues Netlify-Projekt angelegt:', s['name'])
                break
            except RuntimeError as e:
                if 'must be unique' not in str(e) and '422' not in str(e):
                    raise
        if not info:
            raise SystemExit('Kein freier Projektname gefunden: ' + ', '.join(names))
        # New sites in this team are behind a Netlify login; our own access gate protects production,
        # Netlify's login stays on for preview deploys (same as the Inselkatalog).
        netlify('api', 'updateSite', '--data',
                json.dumps({'site_id': info['id'], 'body': {'sso_login_context': 'non_production'}}))
    envfile.write({'NETLIFY_SITE_ID': info['id'], 'NETLIFY_SITE_NAME': info['name'],
                   'WEB_URL': f"https://{info['name']}.netlify.app/"})
    return info


def set_push_env(site_id):
    """Store the push keys as Netlify env vars via the API (values are never printed)."""
    account = json.loads(netlify('api', 'getSite', '--data', json.dumps({'site_id': site_id})).stdout)['account_id']
    ids = {'account_id': account, 'site_id': site_id}
    existing = {v['key'] for v in json.loads(netlify('api', 'getEnvVars', '--data', json.dumps(ids)).stdout)}
    keys = push_keys()
    for name in keys:
        if name in existing:
            netlify('api', 'deleteEnvVar', '--data', json.dumps({**ids, 'key': name}))
    # This Netlify plan only allows plain variables for all contexts; only the account owner can see them.
    body = [{'key': k, 'values': [{'context': 'all', 'value': v}]} for k, v in keys.items()]
    netlify('api', 'createEnvVars', '--data', json.dumps({**ids, 'body': body}))
    now = {v['key'] for v in json.loads(netlify('api', 'getEnvVars', '--data', json.dumps(ids)).stdout)}
    if not set(keys) <= now:
        raise SystemExit('NICHT hochgeladen: Push-Schlüssel ließen sich nicht bei Netlify hinterlegen.')


def verify_live(url):
    bad = []
    sw = open(os.path.join(DIST, 'sw.js'), 'rb').read()
    script = main_script()
    css = re.search(r'href="\./(assets/[^"]+\.css)"', open(os.path.join(DIST, 'index.html')).read())
    for _ in range(12):
        st, _, body = zugang.fetch(url + 'sw.js', with_cookie=False)
        if st == 200 and body == sw:
            break
        time.sleep(5)
    else:
        return ['Die Live-Seite zeigt nach 60 s noch nicht die neue Version']
    for path in ('apple-touch-icon.png', 'icons/apple-touch-icon.png', 'icons/icon-512.png'):
        st, h, _ = zugang.fetch(url + path, with_cookie=False)
        if st != 200 or 'image/png' not in h.get('content-type', ''):
            bad.append(f'Icon /{path} ist nicht öffentlich erreichbar (Status {st}), iOS zeigt dann nur ein "S"')
    for path in ('', 'index.html', script, 'manifest.webmanifest', css.group(1) if css else 'assets/'):
        st, _, body = zugang.fetch(url + path, with_cookie=False, headers={'Accept': 'text/html'})
        if st != 403:
            bad.append(f'/{path} ist ohne Code erreichbar (Status {st})')
        if b'schlabber.v1' in body:
            bad.append(f'/{path} liefert ohne Code App-Code aus')
    st, _, body = zugang.fetch(url + 'robots.txt', with_cookie=False)
    if st != 200 or b'Disallow: /' not in body:
        bad.append(f'robots.txt fehlt (Status {st})')
    form = {'Content-Type': 'application/x-www-form-urlencoded'}
    st, _, _ = zugang.fetch(url + 'zugang', with_cookie=False, method='POST', data='code=AAAA-AAAA-AAAA', headers=form)
    if st not in (403, 429):
        bad.append(f'Falscher Code wird nicht abgewiesen (Status {st})')
    st, h, _ = zugang.fetch(url + 'zugang', with_cookie=False, method='POST', data='code=' + zugang.code(), headers=form)
    if st != 303 or zugang.cookie() not in h.get('set-cookie', ''):
        bad.append(f'Richtiger Code wird nicht angenommen (Status {st})')
    st, h, _ = zugang.fetch(url + 'zugang', with_cookie=False)
    if st != 303:
        bad.append(f'GET /zugang leitet nicht um (Status {st})')
    st, _, _ = zugang.fetch(url, method='PUT', data='x')
    if st != 405:
        bad.append(f'PUT wird nicht abgewiesen (Status {st})')
    # reminder API: gated, strict input checks, never calls foreign URLs
    st, _, _ = zugang.fetch(url + 'api/push', with_cookie=False)
    if st != 403:
        bad.append(f'/api/push ist ohne Code erreichbar (Status {st})')
    st, _, _ = zugang.fetch(url + 'api/push', with_cookie=False, method='POST', data='{}', headers={'Content-Type': 'application/json'})
    if st not in (403, 405):
        bad.append(f'POST /api/push ohne Code nicht abgewiesen (Status {st})')
    st, _, body = zugang.fetch(url + 'api/push')
    if st != 200 or json.loads(body or b'{}').get('key') != push_keys()['VAPID_PUBLIC_KEY']:
        bad.append(f'/api/push liefert nicht den richtigen öffentlichen Schlüssel (Status {st})')
    jh = {'Content-Type': 'application/json'}
    evil = json.dumps({'action': 'save', 'id': 'a' * 32, 'endpoint': 'https://evil.example/x', 'tz': 'Europe/Berlin', 'from': 9, 'to': 21, 'every': 120})
    for data, hdr, want, what in [('{"action":"save","id":"x"}', jh, 400, 'ungültige ID'), (evil, jh, 400, 'fremde Push-Adresse'),
                                  ('{}', {'Content-Type': 'text/plain'}, 415, 'falscher Typ'), ('{"id":"' + 'a' * 5000 + '"}', jh, 413, 'zu groß')]:
        st, _, _ = zugang.fetch(url + 'api/push', method='POST', data=data, headers=hdr)
        if st != want:
            bad.append(f'/api/push: {what} ergibt {st} statt {want}')
    st, h, body = zugang.fetch(url)
    if st != 200 or script.encode() not in body:
        bad.append(f'Mit Code lädt die App nicht (Status {st})')
    for name in ('content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'x-robots-tag', 'strict-transport-security'):
        if not h.get(name):
            bad.append(f'Header {name} fehlt')
    if "'unsafe-inline'" in h.get('content-security-policy', ''):
        bad.append('CSP der App erlaubt unsafe-inline')
    st, _, body = zugang.fetch(url + script)
    if st != 200 or open(os.path.join(DIST, script), 'rb').read() != body:
        bad.append(f'{script} live weicht vom Upload ab')
    return bad


def main():
    problems = check()
    if problems:
        print('NICHT hochgeladen:\n- ' + '\n- '.join(problems))
        sys.exit(2)
    version = build()
    problems = check_built()
    if problems:
        print('NICHT hochgeladen, der Build ist nicht in Ordnung:\n- ' + '\n- '.join(problems))
        sys.exit(2)
    print('Geprüft und gebaut, Version', version)
    if '--pruefen' in sys.argv:
        return
    try:
        netlify('api', 'getCurrentUser')
    except RuntimeError:
        print('NICHT hochgeladen: Netlify ist nicht angemeldet. Einmal im Terminal "netlify login" ausführen.')
        sys.exit(3)
    info = site()
    url = envfile.get('WEB_URL') or f"https://{info['name']}.netlify.app/"
    # push secrets go to Netlify as secret env vars (functions only); they never sit in uploaded files
    set_push_env(info['id'])
    shutil.rmtree(os.path.join(ROOT, '.netlify', 'edge-functions-dist'), ignore_errors=True)
    netlify('build', '--offline', '--context', 'production')
    if not os.path.isdir(os.path.join(ROOT, '.netlify', 'edge-functions-dist')):
        print('NICHT hochgeladen: Zugangsschutz (Edge Functions) ließ sich nicht bündeln.')
        sys.exit(2)
    out = netlify('deploy', '--prod', '--dir', DIST, '--site', info['id'],
                  '--message', f'Schlabber {version}', '--json').stdout
    deploy = json.loads(out)
    bad = verify_live(url)
    if bad:
        print('Hochgeladen, aber der Schutz arbeitet nicht wie erwartet:\n- ' + '\n- '.join(bad))
        sys.exit(5)
    print('Hochgeladen und geprüft:', url, '(Deploy', deploy.get('deploy_id'), ')')


if __name__ == '__main__':
    main()
