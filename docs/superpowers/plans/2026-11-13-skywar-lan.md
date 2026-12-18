# Sky War LAN Implementation Plan

**Goal:** Game dogfight 3D multiplayer LAN di browser dengan peta nyata, 10 pesawat, kopilot, bot, dan misi.

**Architecture:** Server Node.js menjadi wasit (HP, peluru, misil, bot, misi) dan perantara peta ber-cache. Klien Three.js mensimulasikan pesawat yang sedang ia kemudikan dan mengirim posisinya 20×/detik. Logika permainan dipisah dari jaringan (`sim.js`) agar bisa diuji tanpa browser.

**Tech Stack:** Node.js ≥ 18, `ws`, `three`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-13-skywar-lan-design.md`

**Eksekusi:** dikerjakan langsung dalam sesi ini atas instruksi pemilik ("setuju dan mulai pembuatan").

## Global Constraints

- Server: Ubuntu 24.04, Node.js ≥ 18, tanpa langkah build.
- Maksimal 16 pemain manusia, 5 bot per tim, 10 pesawat yang bisa dimainkan, 6 peta.
- Hanya server yang mengakses internet (tile, elevasi, bangunan), dengan cache di disk.
- Kegagalan sumber peta tidak boleh menghentikan permainan.
- Teks antarmuka berbahasa Indonesia.

## Review Focus

1. Sumber peta gagal/lambat → medan datar, tanpa bangunan, game tetap jalan.
2. Pilot keluar saat kopilot memegang kemudi → kopilot kembali ke menu, tidak ada pesawat "hantu".
3. Kopilot keluar saat memegang kemudi → kemudi kembali ke pilot.
4. Pesan rusak/aneh dari klien (angka NaN, indeks senjata di luar batas) → diabaikan, server tidak mati.
5. Tuan rumah mengganti peta/mode saat pertandingan berjalan → semua pemain kembali ke menu dengan rapi.

Butir 2–5 diuji di `test/sim.test.js`; butir 1 ditangani di `server.js` dan `public/world.js`.

## File Structure

| File | Tanggung jawab |
|---|---|
| `public/shared.js` | Data: pesawat, senjata, peta, misi, landmark, `toLocal()` |
| `sim.js` | Logika permainan: `createGame({broadcast, sendTo})` → `join/leave/msg/tick/snapshot` |
| `server.js` | HTTP statis, WebSocket, perantara tile + bangunan dengan cache |
| `test/sim.test.js` | Uji logika permainan |
| `public/index.html` | Menu, gaya, kanvas |
| `public/models.js` | `buildPlane(spec, team)` |
| `public/world.js` | `createWorld(scene)` → medan, bangunan, landmark, `height(x,z)` |
| `public/game.js` | Jaringan, simulasi terbang, kamera, senjata, HUD, suara |
| `README.md` | Pemasangan di Ubuntu 24.04 |

## Tasks

- [ ] **1. Data bersama** — `shared.js`: 10 pesawat + pesawat bot, 6 peta dengan landmark dan misi, `toLocal(map, lat, lon) → [x, z]`.
- [ ] **2. Logika inti** — `sim.js`: spawn, state, peluru, misil, flare, HP, kill, skor. Uji: kena tembak mengurangi HP; HP ≤ 0 = jatuh; tembakan kawan tidak melukai; perlindungan spawn 4 detik.
- [ ] **3. Kopilot** — `ride`, `req`, `ctl`, `mark`, pembagian peran. Uji: kanon hanya pilot; misil/flare hanya kopilot bila ada kopilot; pilot solo boleh semuanya; `st` hanya diterima dari pemegang kemudi; butir Review Focus 2 dan 3.
- [ ] **4. Mode, bot, misi** — `cfg` oleh tuan rumah, bot tempur (maks 5/tim), pengebom misi, kondisi menang. Uji: batas 5 bot; hanya tuan rumah boleh `cfg`; misi dimenangkan penyerang saat cukup pengebom tiba dan pihak bertahan saat pengebom habis; Review Focus 4 dan 5.
- [ ] **5. Server** — statis, WebSocket, `/tiles/{sat|osm|elev}/z/x/y`, `/buildings/{peta}`; cache; batas 16 pemain.
- [ ] **6. Klien: dunia** — medan elevasi + satelit, bangunan, landmark.
- [ ] **7. Klien: permainan** — menu, terbang, kamera, senjata, kunci radar, serah-terima kemudi, HUD, skor, suara.
- [ ] **8. Verifikasi** — `node --test`, pemain tiruan lewat WebSocket, muat halaman di browser tanpa layar bila tersedia; README.
