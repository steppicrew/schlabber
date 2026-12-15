"""Read and write the repo's .env, the one place for local settings and secrets (gitignored).

The deploy tools keep their secrets here: ACCESS_CODE, VAPID_PUBLIC_KEY, VAPID_PRIVATE_JWK, BLOB_KEY,
NETLIFY_SITE_ID, NETLIFY_SITE_NAME and WEB_URL (see .env.example). Values are written in single quotes,
so the file stays loadable with `source .env` (werkzeug/android-build.sh does that).

Older checkouts kept these in werkzeug/zugang.txt, push-keys.json and netlify-site.json; adopt() moves
such a file's values into .env once and deletes the file.
"""
import json
import os
import re
from collections.abc import Callable

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ENV_FILE = os.path.join(ROOT, '.env')
LINE = re.compile(r'\s*([A-Z_][A-Z0-9_]*)=(.*)$')


def read(path: str = ENV_FILE) -> dict[str, str]:
    """KEY=VALUE lines; quotes around a value are dropped, shell expansion is not done."""
    values: dict[str, str] = {}
    if not os.path.isfile(path):
        return values
    with open(path, encoding='utf-8') as f:
        for line in f:
            m = LINE.match(line)
            if m:
                raw = m.group(2).strip()
                if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in '"\'':
                    raw = raw[1:-1]
                values[m.group(1)] = raw
    return values


def get(key: str) -> str:
    """The key from the environment, else from .env; '' when it is in neither."""
    return os.environ.get(key) or read().get(key, '')


def quote(value: str) -> str:
    if "'" in value or '\n' in value:
        raise ValueError('Wert mit Apostroph oder Zeilenumbruch passt nicht in .env')
    return f"'{value}'"


def write(values: dict[str, str]) -> None:
    """Set the keys in .env: replace an existing line (also a commented-out one), else append. Mode 0600."""
    lines: list[str] = []
    if os.path.isfile(ENV_FILE):
        with open(ENV_FILE, encoding='utf-8') as f:
            lines = f.read().splitlines()
    todo = dict(values)
    for i, line in enumerate(lines):
        m = LINE.match(line.lstrip('#').lstrip())
        if m and m.group(1) in todo:
            key = m.group(1)
            lines[i] = f'{key}={quote(todo.pop(key))}'
    if todo:
        if lines and lines[-1].strip():
            lines.append('')
        lines += [f'{k}={quote(v)}' for k, v in todo.items()]
    fd = os.open(ENV_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    os.chmod(ENV_FILE, 0o600)


def adopt(legacy: str, parse: Callable[[str], dict[str, str]]) -> bool:
    """Move an old secret file's values into .env and delete it. True if there was one."""
    if not os.path.isfile(legacy):
        return False
    with open(legacy, encoding='utf-8') as f:
        values = parse(f.read())
    write(values)
    os.remove(legacy)
    print(f'{os.path.relpath(legacy, ROOT)} nach .env übernommen und gelöscht ({", ".join(values)}).')
    return True


def adopt_json(legacy: str, keys: dict[str, str]) -> bool:
    """adopt() for a JSON file; keys maps the file's field to the .env key."""
    def parse(text: str) -> dict[str, str]:
        data = json.loads(text)
        return {env_key: str(data[field]) for field, env_key in keys.items()}
    return adopt(legacy, parse)
