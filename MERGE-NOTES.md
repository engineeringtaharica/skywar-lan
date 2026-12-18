# Catatan penggabungan v3 (16 November 2026)

Dasar: versi Claude terakhir (HD, obrolan, Taharica City, sesi, rebut bendera, pendaratan, isi ulang, 21 uji).
Diambil dari cabang v2 (Gemini):

- `public/planes/` seluruhnya: pengaturan per pesawat, baling-baling berputar, roda melipat, pintu roda, afterburner.
- `public/models.js` versi v2 (bentuk tambahan: twin-boom, canard, lambang Prancis/Eropa) + ekspor `gearHeight`.
- Lima pesawat: P-38J, Me 262, MiG-29A, Mirage IIIE, Eurofighter Typhoon (total 24 pesawat pemain).
- Karakter suara mesin untuk pesawat tambahan.

Perbaikan saat menggabung:

- `planes/index.js` mengimpor `f4u.js` untuk F-4E (salah ketik); kini `f4e.js`, dan id `f4` dihubungkan ke modul itu.
- `_base.js`: dukungan material lama Sketchfab dan opsi `hide`.

Tidak diambil dari v2 (versi Claude dipertahankan karena sudah teruji dan lebih lengkap):
sesi/room, rebut bendera, pendaratan, peta Bandung, `server.js`, `sim.js`, `world.js`, `gfx.js`, `index.html`.
