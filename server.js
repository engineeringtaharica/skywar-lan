'use strict';
// Sky War LAN — server: halaman web, WebSocket, perantara peta dengan cache.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
const { MAPS, toLocal } = require('./public/shared.js');
const { createGame } = require('./sim.js');

const PORT = +process.env.PORT || 8080;
const MAX_PLAYERS = +process.env.MAX_PLAYERS || 16;
const CACHE = process.env.CACHE_DIR || path.join(__dirname, 'cache');
const UA = 'SkyWarLAN/1.0 (game LAN pribadi)';
// Sumber peta gratis tanpa kunci API. Bisa diganti lewat variabel lingkungan.
const TILE_SOURCES = {
  sat: process.env.TILE_SAT || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  osm: process.env.TILE_OSM || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  elev: process.env.TILE_ELEV || 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
};
const OVERPASS = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const MAX_BUILDINGS = 4000;

const MIME = { '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const ROOTS = { '/tk/': path.join(__dirname, 'node_modules', '@takram'), '/n8ao/': path.join(__dirname, 'node_modules', 'n8ao', 'dist'), '/pp/': path.join(__dirname, 'node_modules', 'postprocessing', 'build'), '/bvh/': path.join(__dirname, 'node_modules', 'three-mesh-bvh', 'build'), '/vendor/': path.join(__dirname, 'node_modules', 'three', 'build'), '/addons/': path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm') };
const PUBLIC = path.join(__dirname, 'public');

// ---------- cache + unduhan
const inflight = new Map();
function cached(file, produce) {
  return fs.promises.readFile(file).catch(() => {
    if (inflight.has(file)) return inflight.get(file);
    const p = produce().then(async (buf) => {
      await fs.promises.mkdir(path.dirname(file), { recursive: true });
      await fs.promises.writeFile(file + '.tmp', buf);
      await fs.promises.rename(file + '.tmp', file);
      return buf;
    }).finally(() => inflight.delete(file));
    inflight.set(file, p);
    return p;
  });
}
async function download(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(opts.timeout || 15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} dari ${new URL(url).host}`);
  return Buffer.from(await r.arrayBuffer());
}
const getTile = (src, z, x, y) => cached(path.join(CACHE, src, String(z), String(x), String(y)),
  () => download(TILE_SOURCES[src].replace('{z}', z).replace('{x}', x).replace('{y}', y)));

// Bangunan dari OpenStreetMap → [[tinggi, x1, z1, x2, z2, ...], ...] dalam koordinat lokal
function simplifyBuildings(map, osm) {
  const out = [];
  for (const el of osm.elements || []) {
    const g = el.geometry, tags = el.tags || {};
    if (!Array.isArray(g) || g.length < 4 || g.length > 80) continue;
    const pts = g.slice(0, -1).map((n) => toLocal(map, n.lat, n.lon));
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    area = Math.abs(area) / 2;
    if (area < 60) continue;
    let h = parseFloat(tags.height) || parseFloat(tags['building:levels']) * 3.3 || 9;
    h = Math.max(4, Math.min(450, h));
    // Ciri bangunan dari OSM: jenis | bentuk atap | warna dinding | warna atap (dipakai klien untuk atap & warna yang lebih nyata)
    const bt = tags.building || '', am = tags.amenity || '';
    const kind = /mosque|church|temple|chapel|cathedral|shrine/.test(bt) || am === 'place_of_worship' ? 'r'
      : /^(house|residential|detached|semidetached_house|terrace|bungalow|hut)$/.test(bt) ? 'h'
      : /industrial|warehouse|factory|manufacture|hangar/.test(bt) ? 'i' : /commercial|retail|office|hotel|supermarket/.test(bt) ? 'c' : '';
    const rs = tags['roof:shape'] || '', roof = /gabled|hipped|pyramidal|half-hipped|gambrel|mansard/.test(rs) ? 'p' : /dome|onion/.test(rs) ? 'd' : rs === 'flat' ? 'f' : '';
    const meta = [kind, roof, colorHex(tags['building:colour']), colorHex(tags['roof:colour'])].join('|');
    out.push({ w: area * h, row: [Math.round(h), meta, ...pts.flat().map((v) => Math.round(v * 10) / 10)] });
  }
  out.sort((a, b) => b.w - a.w);
  return out.slice(0, MAX_BUILDINGS).map((o) => o.row);
}
const NAMED = { white: 'f2f2ee', grey: '9a9a96', gray: '9a9a96', red: 'a8402f', brown: '7a5236', orange: 'c8743c', yellow: 'd9c27a', beige: 'd8c8a8', blue: '4a6a94', green: '5d7a52', black: '303030', silver: 'c0c0c0', tan: 'c9a97c', pink: 'd99a9a' };
const colorHex = (c) => { if (!c) return ''; c = String(c).toLowerCase().trim(); if (NAMED[c]) return NAMED[c]; const m = c.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/); return m ? (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]) : ''; };
function getBuildings(idx) {
  const map = MAPS[idx];
  return cached(path.join(CACHE, 'buildings', map.id + '-v2.json'), async () => { // v2: dengan jenis, bentuk atap dan warna
    const a = `${map.lat},${map.lon}`;
    const q = `[out:json][timeout:50];(way["building"]["height"](around:7000,${a});way["building"]["building:levels"](around:7000,${a});way["building"](around:1800,${a}););out geom 12000;`;
    // Server Overpass sering sibuk / membatasi: coba beberapa cermin, lalu pakai cache lama (v1) bila semua gagal
    let err;
    for (const u of [OVERPASS, 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) {
      try {
        const buf = await download(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 90000 });
        return Buffer.from(JSON.stringify(simplifyBuildings(map, JSON.parse(buf.toString()))));
      } catch (e) { err = e; console.warn(`[bangunan] ${map.id}: ${new URL(u).host} gagal (${e.message}), coba berikutnya`); }
    }
    const old = path.join(CACHE, 'buildings', map.id + '.json');
    if (fs.existsSync(old)) return fs.readFileSync(old);
    throw err;
  });
}

// ---------- HTTP
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let m;
    if ((m = url.pathname.match(/^\/tiles\/(sat|osm|elev)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})$/))) {
      const buf = await getTile(m[1], +m[2], +m[3], +m[4]);
      res.writeHead(200, { 'Content-Type': buf[0] === 0x89 ? 'image/png' : 'image/jpeg', 'Cache-Control': 'public, max-age=604800' });
      return res.end(buf);
    }
    if ((m = url.pathname.match(/^\/buildings\/(\d{1,2})$/)) && MAPS[+m[1]]) {
      const buf = await getBuildings(+m[1]);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(buf);
    }
    if (url.pathname === '/models/list') { // model 3D pengganti (.glb) yang ditaruh pemilik server di public/models
      const dir = path.join(PUBLIC, 'models');
      const files = await fs.promises.readdir(dir).catch(() => []);
      const config = await fs.promises.readFile(path.join(dir, 'config.json'), 'utf8').then(JSON.parse).catch(() => ({}));
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      return res.end(JSON.stringify({ ids: files.filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)), config }));
    }
    let root = PUBLIC, rel = url.pathname === '/' ? '/index.html' : url.pathname;
    for (const [prefix, dir] of Object.entries(ROOTS)) if (rel.startsWith(prefix)) { root = dir; rel = rel.slice(prefix.length - 1); }
    const file = path.join(root, path.normalize(decodeURIComponent(rel)));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    const st = await fs.promises.stat(file), etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const ext = path.extname(file), head = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etag };
    // Browser menyimpan semua file; tiap kunjungan hanya bertanya "masih sama?" → jawaban 304 tanpa isi (hemat kuota ngrok),
    // dan file yang diperbarui (git pull) langsung terunduh ulang.
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
    let data = await fs.promises.readFile(file);
    if (/\.(js|html|json|css|txt)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { data = zlib.gzipSync(data); head['Content-Encoding'] = 'gzip'; } // hemat kuota ngrok
    res.writeHead(200, head);
    res.end(data);
  } catch (e) {
    const notFound = e.code === 'ENOENT' || e.code === 'EISDIR';
    if (!notFound) console.warn('[http]', req.url, '-', e.message);
    res.writeHead(notFound ? 404 : 502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(notFound ? 'Tidak ditemukan' : 'Sumber peta tidak dapat dihubungi');
  }
});

// ---------- WebSocket + sesi permainan (ruang bernomor)
const MAX_ROOMS = +process.env.MAX_ROOMS || 20;
const wss = new WebSocketServer({ server, maxPayload: 4096, perMessageDeflate: { threshold: 512 } }); // pesan dikompresi: hemat kuota ngrok
const rooms = new Map(); // nomor sesi → { code, game, conns: Map(id → ws), emptySince }
let nextId = 1;
const rawSend = (ws, obj) => { if (ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); };

function createRoom() {
  if (rooms.size >= MAX_ROOMS) return null;
  let code; do { code = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms.has(code));
  const room = { code, conns: new Map(), emptySince: 0 };
  room.game = createGame({
    broadcast(obj, exceptId) { const str = JSON.stringify(obj); for (const [id, ws] of room.conns) if (id !== exceptId) rawSend(ws, str); },
    sendTo(id, obj) { const ws = room.conns.get(id); if (ws) rawSend(ws, obj); },
  });
  rooms.set(code, room);
  console.log(`[sesi] ${code} dibuat`);
  return room;
}
const roomList = () => [...rooms.values()].map((r) => ({ code: r.code, n: r.conns.size, map: MAPS[r.game.cfg.map].name, mode: r.game.cfg.mode }));
function enter(ws, room) {
  if (room.conns.size >= MAX_PLAYERS) return rawSend(ws, { t: 'err', text: 'Sesi itu sudah penuh.' });
  ws.room = room; ws.pid = nextId++;
  room.conns.set(ws.pid, ws); room.prevSnap = null; room.emptySince = 0;
  room.game.join(ws.pid);
  rawSend(ws, { t: 'w', id: ws.pid, room: room.code, cfg: room.game.cfg, dead: room.game.deadList() });
}

wss.on('connection', (ws) => {
  rawSend(ws, { t: 'rooms', list: roomList() });
  ws.on('message', (data, isBinary) => {
    if (isBinary) { // obrolan suara: diteruskan ke pemain lain di sesi yang sama, diawali id pengirim
      const r = ws.room; if (!r || data.length > 4000) return;
      const out = Buffer.allocUnsafe(data.length + 2); out.writeUInt16LE(ws.pid & 0xffff, 0); data.copy(out, 2);
      for (const [id, w] of r.conns) if (id !== ws.pid && w.readyState === 1) w.send(out, { binary: true });
      return;
    }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (ws.room) { try { ws.room.game.msg(ws.pid, m); } catch (e) { console.error('[game] pesan gagal diproses:', e); } return; }
    if (m.t === 'rooms') rawSend(ws, { t: 'rooms', list: roomList() });
    else if (m.t === 'create') { const room = createRoom(); if (room) enter(ws, room); else rawSend(ws, { t: 'err', text: 'Jumlah sesi sudah maksimal.' }); }
    else if (m.t === 'join') { const room = rooms.get(String(m.room)); if (room) enter(ws, room); else rawSend(ws, { t: 'err', text: `Sesi ${String(m.room).slice(0, 8)} tidak ditemukan.` }); }
  });
  ws.on('close', () => { const r = ws.room; if (!r) return; r.conns.delete(ws.pid); r.game.leave(ws.pid); if (!r.conns.size) r.emptySince = Date.now(); });
  ws.on('error', () => {});
});

// Hemat bandwidth: kirim bagian snapshot yang jarang berubah hanya saat berubah (penuh tiap ~2 detik untuk pemain baru)
const STATIC = ['n', 'tm', 'pl', 'cn', 'bt', 'ci', 'mk'];
function slim(room, s, full) {
  const prev = room.prevSnap || (room.prevSnap = { top: {}, pl: new Map() });
  for (const k of Object.keys(s)) {
    if (k === 't' || k === 'pl' || k === 'ms' || k === 'left') continue;
    const j = JSON.stringify(s[k]);
    if (!full && prev.top[k] === j) delete s[k]; else prev.top[k] = j;
  }
  for (const p of s.pl) {
    const j = STATIC.map((k) => p[k]).join('|');
    if (!full && prev.pl.get(p.i) === j) for (const k of STATIC) delete p[k]; else prev.pl.set(p.i, j);
  }
  return s;
}
let last = Date.now(), n = 0;
setInterval(() => {
  const t = Date.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; n++;
  for (const room of rooms.values()) {
    if (!room.conns.size) { if (t - room.emptySince > 60000) { rooms.delete(room.code); console.log(`[sesi] ${room.code} ditutup (kosong)`); } continue; }
    try { room.game.tick(dt); } catch (e) { console.error('[game] tick gagal:', e); }
    if (n % 2 === 0) { const str = JSON.stringify(slim(room, room.game.snapshot(), n % 80 === 0)); for (const ws of room.conns.values()) rawSend(ws, str); }
  }
}, 25);

// HTTPS opsional untuk obrolan suara (browser hanya mengizinkan mikrofon lewat https): taruh cert.pem dan key.pem di folder ini
const CERT = path.join(__dirname, 'cert.pem'), KEY = path.join(__dirname, 'key.pem');
if (fs.existsSync(CERT) && fs.existsSync(KEY)) {
  const HPORT = +process.env.HTTPS_PORT || 9443;
  const hs = require('https').createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, server.listeners('request')[0]);
  hs.on('upgrade', (req, sock, head) => server.emit('upgrade', req, sock, head));
  hs.listen(HPORT, '0.0.0.0', () => console.log(`HTTPS (untuk obrolan suara) aktif di port ${HPORT}`));
}
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Sky War LAN berjalan di port ${PORT}. Buka dari komputer lain di jaringan yang sama:`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  http://${a.address}:${PORT}`);
});
