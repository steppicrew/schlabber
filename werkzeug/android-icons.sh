#!/usr/bin/env bash
# Android launcher icons from werkzeug/icon.svg (the same drawing as the web app's icons).
#
#   werkzeug/android-icons.sh
#
# Adaptive icon (API 26+): background = the sky gradient, foreground = everything else, with the
# 1024 px drawing mapped onto the 72 dp visible area of the 108 dp layer, so launchers' masks cut
# where the original square ends. Older launchers get the whole square / round icon. The debug
# build (src/debug) gets an orange sky, so it can't be mistaken for a release on the home screen.
# Needs rsvg-convert and ImageMagick (magick).
set -euo pipefail
cd "$(dirname "$0")/.."
SVG=werkzeug/icon.svg
RES=android/app/src/main/res
DBG=android/app/src/debug/res
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# The drawing without its background rectangle; the debug variant swaps the sky colours.
sed 's#<rect width="1024" height="1024" fill="url(\#bg)"/>##' "$SVG" > "$TMP/fg.svg"
sed 's/#A6E4FA/#FFD59A/; s/#47BCEC/#FF8A3D/' "$SVG" > "$TMP/debug.svg"

sky() { # sky <out> <top> <bottom> <size>
  magick -size "$4x$4" "gradient:$2-$3" "$1"
}

declare -A LEGACY=([mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192)
for d in "${!LEGACY[@]}"; do
  px=${LEGACY[$d]}; layer=$((px * 9 / 4)); art=$((px * 3 / 2))   # 108 dp layer, 72 dp art, per 48 dp icon
  for variant in main debug; do
    if [ $variant = main ]; then out=$RES; src=$SVG; top='#A6E4FA'; bottom='#47BCEC'
    else out=$DBG; src=$TMP/debug.svg; top='#FFD59A'; bottom='#FF8A3D'; fi
    mkdir -p "$out/mipmap-$d"
    rsvg-convert -w "$px" -h "$px" "$src" -o "$out/mipmap-$d/ic_launcher.png"
    magick "$out/mipmap-$d/ic_launcher.png" \( +clone -alpha extract -fill black -colorize 100 -fill white \
      -draw "circle $((px / 2)),$((px / 2)) $((px / 2)),0" \) -alpha off -compose CopyOpacity -composite \
      "$out/mipmap-$d/ic_launcher_round.png"
    sky "$out/mipmap-$d/ic_launcher_background.png" "$top" "$bottom" "$layer"
  done
  rsvg-convert -w "$art" -h "$art" "$TMP/fg.svg" -o "$TMP/fg-$d.png"
  magick "$TMP/fg-$d.png" -background none -gravity center -extent "${layer}x${layer}" "$RES/mipmap-$d/ic_launcher_foreground.png"
done
echo "icons written to $RES and $DBG"
