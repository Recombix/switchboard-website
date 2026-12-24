#!/bin/sh
# Builds the model files with Blender: npm run models [-- board room robot]
# Blender writes <file>.glb, <file>_ao.webp and layout.json; each .glb is then compressed to public/models/<file>.glb.gz.
set -e
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
OUT=public/models
mkdir -p "$OUT"
RAW="$(mktemp -d)"
"$BLENDER" -b -P models/build.py -- "$RAW" "$@" 2>&1 | grep -E "^(PART|FILE|LAYOUT)|Error|Traceback|  File " || true
for glb in "$RAW"/*.glb; do
  [ -e "$glb" ] || { echo "models: Blender wrote no model file" >&2; exit 1; }
  sh scripts/pack-model.sh "$glb" "$OUT/$(basename "$glb").gz"
done
cp "$RAW"/*_ao.webp "$RAW"/layout.json "$OUT"/
rm -r "$RAW"
ls -l "$OUT"
