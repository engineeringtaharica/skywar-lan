#!/usr/bin/env bash
# Kompres model 3D (.glb) agar cepat dimuat lewat ngrok dan ringan di HP:
# tekstur diperkecil ke maks. 1024 px dan diubah ke WebP, bentuk 3D dikompres Draco.
# Nama bagian model (baling-baling, roda) tidak diubah, jadi animasi tetap jalan.
# Pakai: bash tools/kompres-model.sh public/models/nama.glb [lainnya.glb ...]
# Perlu Node.js; alat gltf-transform diunduh otomatis lewat npx saat pertama dipakai.
set -e
G="npx --yes @gltf-transform/cli@4"
for f in "$@"; do
  t=$(mktemp -d)
  $G resize "$f" "$t/a.glb" --width 1024 --height 1024 >/dev/null
  $G webp "$t/a.glb" "$t/b.glb" >/dev/null
  $G draco "$t/b.glb" "$t/c.glb" >/dev/null
  echo "$(basename "$f"): $(du -h "$f" | cut -f1) -> $(du -h "$t/c.glb" | cut -f1)"
  mv "$t/c.glb" "$f"; rm -rf "$t"
done
