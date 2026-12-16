#!/usr/bin/env bash
# Build the Android app.
#
#   werkzeug/android-build.sh            # release .aab for Play (signed when .env has the upload key)
#   werkzeug/android-build.sh apk        # release .apk
#   werkzeug/android-build.sh debug      # debug .apk ([D] Schlabber, package ….debug)
#
# Everything configurable comes from .env (see .env.example): toolchain, ADX_DIR, signing.
# Release builds refuse uncommitted ADX changes or an ADX commit not on origin/main, so the
# artefact can be rebuilt; the ADX commit is written beside it. Output: build-output/.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
TARGET="${1:-bundle}"

if [ -f .env ]; then set -a; . ./.env; set +a; fi
if command -v fnm >/dev/null 2>&1; then eval "$(fnm env)"; fnm use 22 >/dev/null 2>&1 || true; fi
: "${JAVA_HOME:?JAVA_HOME not set (see .env.example)}"
: "${ANDROID_HOME:?ANDROID_HOME not set (see .env.example)}"

ADX_DIR="${ADX_DIR:-../android-apx}"
case "$ADX_DIR" in /*) ;; *) ADX_DIR="$ROOT/$ADX_DIR" ;; esac
[ -d "$ADX_DIR/.git" ] || { echo "ADX checkout not found at $ADX_DIR (ADX_DIR in .env)." >&2; exit 1; }
ADX_COMMIT="$(git -C "$ADX_DIR" rev-parse --short HEAD)"
if [ "$TARGET" != debug ]; then
  if [ -n "$(git -C "$ADX_DIR" status --porcelain --untracked-files=no)" ]; then
    echo "ADX at $ADX_DIR has uncommitted changes — commit them before a release build." >&2; exit 1
  fi
  git -C "$ADX_DIR" fetch --quiet origin main
  git -C "$ADX_DIR" merge-base --is-ancestor HEAD origin/main \
    || { echo "ADX commit $ADX_COMMIT is not on origin/main — push it before a release build." >&2; exit 1; }
  [ -n "${ANDROID_KEYSTORE_FILE:-}" ] || echo "Warning: no ANDROID_KEYSTORE_FILE in .env, the release stays unsigned." >&2
fi

python3 -I werkzeug/konfig.py --check
python3 -I werkzeug/privacy.py --check
VERSION="$(node -p "require('./package.json').version")"
CODE="$(node -p "require('./package.json').androidVersionCode")"
echo "Schlabber $VERSION (versionCode $CODE), ADX $ADX_COMMIT"

[ -d node_modules/vite ] || npm ci --no-audit --no-fund --ignore-scripts
npm run --silent build   # typecheck + Vite into dist/, the web part Capacitor copies into the app
npx cap sync android
cd android
case "$TARGET" in
  bundle) ./gradlew --quiet bundleRelease; SRC=app/build/outputs/bundle/release/app-release.aab; OUT="schlabber-$VERSION.aab" ;;
  apk)    ./gradlew --quiet assembleRelease; SRC=app/build/outputs/apk/release/app-release.apk; [ -f "$SRC" ] || SRC=app/build/outputs/apk/release/app-release-unsigned.apk; OUT="schlabber-$VERSION.apk" ;;
  debug)  ./gradlew --quiet assembleDebug; SRC=app/build/outputs/apk/debug/app-debug.apk; OUT="schlabber-$VERSION-debug.apk" ;;
  *) echo "unknown target: $TARGET" >&2; exit 2 ;;
esac
mkdir -p "$ROOT/build-output"
cp "$SRC" "$ROOT/build-output/$OUT"
echo "$ADX_COMMIT" > "$ROOT/build-output/$OUT.adx-commit"
# R8's mapping (release builds): Play needs it to show readable crash reports; play-upload.mjs sends it
MAPPING=app/build/outputs/mapping/release/mapping.txt
if [ "$TARGET" != debug ] && [ -f "$MAPPING" ]; then cp "$MAPPING" "$ROOT/build-output/$OUT.mapping.txt"; fi
echo "→ build-output/$OUT"
