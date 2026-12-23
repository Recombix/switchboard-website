#!/bin/sh
# Compresses one model file: pack-model.sh <in.glb> <out.glb.gz>
# Meshopt compression, then gzip. Positions and texture coordinates stay as floats, so that a part needs no
# transform to undo quantisation; normals keep 10 bits, because the glossy paint shows coarser ones.
set -e
TMP="$(mktemp -d)"
npx gltfpack -cc -kn -km -kv -vpf -vtf -vn 10 -i "$1" -o "$TMP/packed.glb" >/dev/null
gzip -9 -n -c "$TMP/packed.glb" > "$2"
rm -r "$TMP"
