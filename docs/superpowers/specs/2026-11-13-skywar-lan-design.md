# Sky War LAN — Dokumen Desain

Tanggal: 13 November 2026 · Status: disetujui 13 November 2026 (dengan koreksi butir kopilot)

Tanda **[Anda]** = keputusan dari Anda. Tanda **[usul]** = pilihan saya yang belum Anda setujui; silakan coret atau ubah.

## 1. Tujuan

Game dogfight 3D di browser untuk dimainkan bersama di satu jaringan lokal. Server berjalan di satu komputer Ubuntu 24.04; pemain membuka alamat server dari browser komputer lain. **[Anda]**

Yang membuatnya istimewa: pertempuran terjadi di atas lokasi nyata, dan pesawat dua kursi dikemudikan berdua. Menerbangkan pesawat berdua harus terasa lebih seru daripada sendirian. **[Anda]**

**Bukan tujuan versi ini:** bomber multi-kru yang bisa dimainkan (ditunda **[Anda]**), main lewat internet, akun/penyimpanan progres, kontrol layar sentuh.

**Yang membuatnya gagal walau "jalan":** pesawat dua kursi terasa sama saja dengan satu kursi; peta terasa seperti tekstur datar tanpa ciri kota aslinya; game tidak bisa dicoba sendirian karena kosong tanpa lawan.

## 2. Pendekatan

| | A. Server Node.js + klien Three.js (dipilih) | B. Mesin game (Godot/Unity ekspor web) | C. Peer-to-peer WebRTC tanpa server game |
|---|---|---|---|
| Pemasangan di Ubuntu | `npm install` lalu `node server.js` | Perlu build dari editor di komputer lain | Tetap perlu server kecil untuk halaman + sinyal |
| Peta nyata | Server mengunduh dan menyimpan tile; mudah | Harus menulis pemuat tile sendiri di dalam mesin | Tiap pemain butuh internet sendiri |
| Mudah dikembangkan lanjut | Satu bahasa (JavaScript) di server dan klien | Butuh editor dan keahlian mesin itu | Logika tembak-menembak sulit dijaga adil |

Saya pilih **A** **[usul]**: paling sederhana dipasang di server Linux, tidak butuh editor, dan server bisa menjadi wasit tunggal untuk peluru, misil, bot, dan misi.

## 3. Arsitektur

- **Server (Node.js 18+, pustaka `ws`)**: menyajikan halaman game, menjadi wasit (HP, peluru, misil, skor), menjalankan bot dan misi, serta menjadi perantara peta.
- **Klien (browser, Three.js)**: menggambar dunia, mensimulasikan pesawat sendiri, mengirim posisi 20×/detik.
- **Perantara peta dengan cache di disk**: hanya server yang butuh internet. Peta yang pernah dimuat tetap bisa dimainkan tanpa internet. **[usul]**
- Maksimal 16 pemain manusia + 10 bot. **[usul]**

## 4. Peta (6 buah)

| Peta | Jenis | Bangunan terkenal yang dimodelkan |
|---|---|---|
| Pearl Harbor, Hawaii (1941) | Pertempuran terkenal | Ford Island, deretan kapal perang (Battleship Row) |
| London — The Blitz (1940) | Pertempuran terkenal | Big Ben, Tower Bridge, Katedral St Paul |
| Atol Midway (1942) | Pertempuran terkenal | Landasan pacu, kapal induk di laut |
| MiG Alley — Sungai Yalu, Korea (1951) | Pertempuran terkenal | Jembatan Sungai Yalu |
| Jakarta dan sekitarnya | Indonesia **[Anda]** | Monas, Masjid Istiqlal, Stadion GBK, Bundaran HI |
| Surabaya (10 November 1945) | Indonesia | Tugu Pahlawan, Jembatan Merah, Jembatan Suramadu |

Sumber data, semuanya gratis tanpa kunci API **[usul]**:

- **Citra satelit**: Esri World Imagery. Cadangan: tile OpenStreetMap biasa.
- **Ketinggian medan**: AWS Terrain Tiles, sehingga gunung dan lembah berbentuk 3D.
- **Bangunan dasar**: tapak dan tinggi bangunan dari OpenStreetMap (Overpass API), dijadikan balok 3D di sekitar pusat kota, dibatasi beberapa ribu bangunan terbesar agar ringan.
- **Monumen terkenal**: OpenStreetMap tidak menyediakan model 3D-nya, jadi saya buat sendiri sebagai model sederhana yang mudah dikenali, ditaruh di koordinat aslinya.

Risiko: saya tidak bisa menguji unduhan peta dari lingkungan kerja saya. Bila satu sumber gagal, game tetap jalan (medan datar berwarna, tanpa bangunan), dan alamat sumber bisa diganti di konfigurasi. Lisensi Esri perlu Anda periksa bila game dipakai di luar keperluan pribadi/internal.

## 5. Pesawat (10 yang bisa dimainkan)

| Era | Pesawat | Kursi | Senjata pilihan |
|---|---|---|---|
| PD II | P-51D Mustang | 1 | Senapan mesin 12,7 mm, roket HVAR |
| PD II | Spitfire Mk IX | 1 | Kanon 20 mm, senapan mesin 7,7 mm |
| PD II | Bf 109 G-6 | 1 | Kanon 30 mm, senapan mesin 13 mm |
| PD II | A6M5 Zero | 1 | Kanon 20 mm, senapan mesin 7,7 mm |
| Perang Dingin | F-86F Sabre | 1 | Senapan mesin 12,7 mm, roket |
| Perang Dingin | MiG-21 | 1 | Kanon 23 mm, misil K-13 |
| Perang Dingin | F-4E Phantom II | 2 | Vulcan 20 mm, AIM-9, AIM-7 |
| Modern | F-22A Raptor | 1 | Vulcan 20 mm, AIM-9X, AIM-120 |
| Modern, TNI AU | F-16C (corak TNI AU) | 1 | Vulcan 20 mm, AIM-9, AIM-120 |
| Modern, TNI AU | Su-30MK2 (corak TNI AU) | 2 | Kanon 30 mm, R-73, R-77 |

Dua pesawat TNI AU: F-16 dan Su-30MK2 **[usul]**. Model 3D dibuat dari bentuk sederhana (bukan model foto-realistis), cukup untuk membedakan tiap pesawat.

Setiap pesawat punya HP yang berkurang saat kena tembak **[Anda]**. Pilot memilih senjata aktif dengan tombol angka **[Anda]**.

## 6. Pilot dan kopilot

Pesawat dua kursi bisa terbang tanpa kopilot; pemain lain bisa bergabung ke kursi belakang dari menu. **[Anda]**

Kemudi **[usul]**: satu orang memegang kemudi pada satu waktu, seperti prosedur nyata "saya ambil kendali / kendali Anda". Kopilot menekan tombol untuk meminta kemudi; pilot menekan tombol untuk menyerahkan atau mengambil kembali kapan saja.

| Hanya pilot utama | Hanya kopilot | Keduanya |
|---|---|---|
| Menembakkan kanon | Mengunci target dengan radar ke segala arah yang ia lihat | Menerbangkan pesawat (bergantian) |
| Memilih pesawat dan tim | Menembakkan misil berpemandu | Mengganti sudut pandang |
| Menyerahkan / merebut kemudi | Melepas flare dan chaff | |
| | Menandai target agar muncul di layar pilot | |

Pembagian peran di atas hanya berlaku selama ada kopilot di kursi belakang. **Tanpa kopilot, pilot otomatis menjalankan semua fungsi sendirian** (kanon, kunci radar, misil, flare) tanpa pembatasan. **[Anda]**

MiG-15 ditambahkan sebagai pesawat bot saja (tidak bisa dipilih pemain) untuk peta MiG Alley. **[usul]**

## 7. Mode permainan

Pemain pertama yang masuk menjadi tuan rumah dan memilih peta serta mode. **[usul]**

1. **Dogfight pemain**: dua tim (Biru dan Merah), tanpa bot. **[Anda]**
2. **Dogfight dengan bot**: tuan rumah menambah bot, maksimal 5 per tim. **[Anda]**
3. **Misi realistik**: bot memerankan pihak dalam pertempuran nyata; pemain dari kedua tim menyerang atau melindunginya. **[Anda]** Satu misi per peta **[usul]**:

| Peta | Misi | Tim Biru | Tim Merah |
|---|---|---|---|
| Pearl Harbor | Serangan 7 Desember 1941 | Lindungi kapal perang, tembak pengebom | Kawal pengebom Jepang |
| London | The Blitz | Cegat pengebom He 111 | Kawal pengebom |
| Midway | Serangan ke kapal induk | Kawal pengebom tukik AS | Lindungi kapal induk |
| MiG Alley | Pengeboman jembatan Yalu | Kawal B-29 | Cegat B-29 |
| Surabaya | Serangan udara November 1945 | Lindungi kota | Kawal pesawat penyerang Inggris |
| Jakarta | Latihan pertahanan udara (fiksi) | Lindungi ibu kota | Kawal pengebom |

Aturan misi **[usul]**: pengebom bot terbang menuju sasaran. Tim penyerang menang bila cukup banyak pengebom tiba; tim bertahan menang bila pengebom habis lebih dulu. Pengebom adalah bot yang tidak bisa dimainkan. Jakarta tidak punya pertempuran udara bersejarah, jadi misinya saya beri label fiksi. Di Surabaya 1945 pihak Indonesia nyaris tidak punya pesawat tempur; misi ini disederhanakan dan diberi catatan itu.

## 8. Lain-lain yang saya tambahkan [usul]

- Tampilan kokpit dan orang ketiga, tombol V untuk berganti. **[Anda]**
- Layar informasi: kecepatan, ketinggian, arah, HP, amunisi, radar mini, peringatan misil dan stall.
- Model terbang semi-realistis: stall, kehilangan kecepatan saat menanjak, belok dengan memiringkan pesawat. Dikendalikan dengan keyboard.
- Muncul kembali setelah jatuh, dengan perlindungan 4 detik.
- Papan skor, catatan siapa menembak siapa, suara mesin dan senjata sederhana.
- Panduan pasang untuk Ubuntu 24.04, termasuk menjalankan otomatis saat komputer menyala dan membuka port di firewall.

## 9. Yang diserahkan ke tahap pembangunan

Angka keseimbangan (kecepatan, kerusakan, HP), tata letak layar, tombol persisnya, dan jumlah pengebom per misi. Semuanya disimpan di satu file data agar mudah Anda ubah.

## 10. Cara saya menguji

Server diuji dengan pemain tiruan (tembakan, misil, kopilot, bot, misi). Tampilan diuji di browser tanpa layar bila tersedia di lingkungan kerja saya. Unduhan peta dan permainan dengan banyak komputer sungguhan harus Anda coba sendiri di jaringan Anda.

## 11. Perubahan 13 November 2026 (permintaan lanjutan)

- Arena diperkecil menjadi jari-jari 12 km; pesawat yang jauh diperbesar di layar (bisa dimatikan). **[Anda: perkecil peta]**
- Model pesawat prosedural yang lebih detail dengan tekstur, lambang negara, material logam, afterburner; dukungan model `.glb` pengganti. **[usul, karena aset buatan seniman tidak bisa saya sediakan]**
- Menu jeda: bantuan, pengaturan, keluar ke menu. Pertandingan tidak berhenti untuk pemain lain. **[Anda / usul]**
- Gedung DPR/MPR RI di peta Jakarta. **[Anda]**
- Semua bangunan bisa dihancurkan. **[Anda]**
- Misi realistik menjadi misi mengebom bangunan sasaran; semua pesawat pemain membawa bom. Sasaran berupa objek militer/pelabuhan/kapal, bukan monumen. **[Anda / usul]**
- Pengaturan grafis: kualitas, cuaca, bayangan, bloom, awan. Cuaca per pemain. **[Anda / usul]**
- HUD simulator: pita kecepatan/ketinggian/kompas, tangga pitch, penunjuk kemiringan, G, Mach, sudut serang, laju naik-turun; panel jarum untuk kokpit PD II. **[Anda / usul]**
