// Unduh SEKALI data bangunan OpenStreetMap semua peta ke folder cache server,
// supaya saat bermain tidak perlu menghubungi Overpass lagi.
// Pakai (server game harus sedang jalan): node tools/unduh-peta.js [port]
const { MAPS } = require('../public/shared.js');
const port = process.argv[2] || process.env.PORT || 9000;
(async () => {
  for (let i = 0; i < MAPS.length; i++) {
    process.stdout.write(`${MAPS[i].name} ... `);
    try { const r = await fetch(`http://localhost:${port}/buildings/${i}`); const j = await r.json(); console.log(r.ok ? `${j.length} bangunan tersimpan` : `gagal (${r.status})`); }
    catch (e) { console.log('gagal: ' + e.message); }
  }
})();
