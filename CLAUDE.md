# Sky War LAN — panduan untuk Claude

## Target tampilan
Pertempuran udara semi-realistis PD II sampai modern, terinspirasi War Thunder. Harus tetap jalan di laptop tanpa kartu grafis (mode Hemat/Rendah) dan hemat bandwidth (dimainkan lewat ngrok/cloudflared).

## Jangan diubah tanpa diminta
- Fisika terbang, aerodinamika, input, dan hitbox (`aero.js`, `sim.js`, bagian fisika `game.js`).
- Nama node/bone GLB dan aturan `extract` / `nativeProp` di `public/planes/*.js` (koordinat uji = arah pesawat di game, sesudah diputar).
- Proyeksi koordinat OSM (`toLocal`, `pointOf` di `shared.js`, pembuatan gedung di `world.js`).

## Aturan teknis
- Renderer memakai `logarithmicDepthBuffer`: setiap `ShaderMaterial` buatan sendiri WAJIB memakai chunk `common`, `logdepthbuf_pars_*`, `logdepthbuf_vertex`, `logdepthbuf_fragment`.
- Tanpa langkah build: modul ES lewat importmap di `public/index.html`; paket baru disajikan lewat `ROOTS` di `server.js`.
- Fitur berat hanya di Tinggi/Ultra (`window.SKYWAR_HEAVY`, `window.SKYWAR_ULTRA`); Hemat = `window.SKYWAR_LITE`.
- Kotak bayangan matahari harus tetap rapat di sekitar pemain (maks ±700 m) — memperbesarnya membuat FPS anjlok di atas kota.
- Server dijalankan dengan npm + pm2 (port 9000). Perubahan selalu ke cabang `claude/...`, bukan `main`.
- Tes server: `node --test test/sim.test.js`.
