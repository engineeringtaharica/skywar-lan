Model 3D pesawat (.glb)
=======================
Taruh file .glb di folder ini. Pengaturan tiap pesawat ada di public/planes/<id>.js
(nama file, arah rotY, skala, geseran, baling-baling asli, roda asli, pintu roda, afterburner).
Daftar modulnya ada di public/planes/index.js. Pesawat tanpa modul atau tanpa file .glb memakai model bawaan.

Opsi di dalam `glb: { ... }` (lihat public/planes/_base.js):
  file, rotY, scale, offset: [x, y, z]
  nativeProp:  (nama) => true   bagian baling-baling yang diputar
  nativeGear:  (nama) => true   bagian roda yang dilipat saat roda naik; nativeGearMode: 'fold' | 'lift'
  nativeDoors: (nama) => true   pintu roda
  extract:     [...]            memisahkan baling-baling/roda dari model satu-mesh berdasarkan posisi
  struts:      [...]            roda buatan bila model tidak punya roda
  burners:     [...]            nyala afterburner
  hide:        (nama) => true   membuang bagian yang tidak dipakai (misalnya pesawat kedua dalam satu file)

Model lama Sketchfab dengan material "pbrSpecularGlossiness" didukung (teksturnya tetap tampil).
Periksa hasilnya di /gallery.html (tambahkan ?gear=1 untuk melihat roda turun).
config.json di folder ini tidak lagi dibaca oleh game; pengaturan yang berlaku ada di public/planes/.
