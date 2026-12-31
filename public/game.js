// Sky War LAN — klien: jaringan, terbang, kamera, senjata, HUD, jeda & pengaturan.
import * as THREE from 'three';
import { buildPlane, gearHeight } from './models.js';
import { createWorld } from './world.js';
import { createGfx, WEATHER, QUALITY } from './gfx.js';
import { createSound } from './sound.js';

const { PLANES, ALL, MAPS, MODES, MAX_BOTS, REARM, ERAS, CTF, TIMES, BOT_LV, RACE, raceRings, EMOTES, LOADOUTS, loadAmmo, loadFactor } = window.GAME_DATA;
let selLo = 'std';
import { airframe, rhoAt, thrust, loadKg } from './aero.js';
import { buildGround } from './ground.js';
import * as hangar from './hangar.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast; // raycast cepat dengan BVH
const bulletRay = (() => { const r = new THREE.Raycaster(); r.firstHitOnly = true; return r; })(), _unusedRay = new THREE.Raycaster(); bulletRay.firstHitOnly = true;
let solids = [], solidsAt = 0;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TEAM_CSS = ['#4f9bff', '#ff5a4d', '#ffb020'], TEAM_NAME = ['BIRU', 'MERAH', 'NETRAL'];
const V3 = THREE.Vector3, Quat = THREE.Quaternion;
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const GRAV = 9.81;

// ---------- adegan
// Mode Hemat (HP / PC lama): tanpa antialias, tanpa model 3D Sketchfab yang berat (pakai model buatan program)
const WEAK = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2; // HP / PC sangat lama
const LITE = (() => { try { const q = JSON.parse(localStorage.getItem('skywar-settings') || '{}').quality; return q ? q === 'hemat' : WEAK; } catch { return false; } })();
window.SKYWAR_LITE = LITE;
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: !LITE, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 1, 400000);
const gfx = createGfx(renderer, scene, camera);
const world = createWorld(scene);
const flagBeam = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 2400, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 0.4), transparent: true, opacity: 0.35, fog: false, depthWrite: false, side: THREE.DoubleSide }));
flagBeam.visible = false; scene.add(flagBeam);
// Balapan: cincin besar melayang sebagai rute dan titik muncul kembali
const ringGroup = new THREE.Group(); scene.add(ringGroup);
let rings = [];
const ffa = () => cfg.mode === 'dm' || cfg.mode === 'race';
function buildRings() {
  for (const m of ringGroup.children) { m.geometry.dispose(); m.material.dispose(); } ringGroup.clear(); rings = [];
  if (cfg.mode !== 'race') return;
  rings = raceRings(MAPS[cfg.map]).map((r) => new V3(r[0], r[1], r[2]));
  const geo = new THREE.TorusGeometry(RACE.radius * 0.85, 7, 8, 40);
  rings.forEach((r, i) => {
    const m = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, fog: false }));
    m.position.copy(r); m.lookAt(rings[(i + 1) % rings.length].x, r.y, rings[(i + 1) % rings.length].z); ringGroup.add(m);
  });
}
// Model 3D dimuat dan disiapkan sejak di menu supaya tidak tersendat saat pesawat muncul
let fpsN = 0, fpsT = 0;
const warmed = new Set();
function warm(spec) {
  if (!spec || warmed.has(spec.id)) return; warmed.add(spec.id);
  const m = buildPlane(spec);
  if (m.userData.ready) m.userData.ready.then(() => {
    m.traverse((o) => { if (o.isMesh) for (const mat of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (mat[k]) renderer.initTexture(mat[k]); });
    if (renderer.compileAsync) return renderer.compileAsync(m, camera, scene);
  }).catch(() => {});
}
const hud = $('hud'), g2 = hud.getContext('2d');
let W = 1, H = 1;
function resize() { W = innerWidth; H = innerHeight; gfx.resize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); hud.width = W; hud.height = H; }
addEventListener('resize', resize);

// ---------- pengaturan (disimpan per browser)
const settings = { control: 'mouse', sens: '1', levelCam: true, quality: 'tinggi', weather: 'cerah', shadows: true, bloom: true, cine: true, clouds: true, bigFar: true, sound: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('skywar-settings') || '{}')); } catch { /* bawaan */ }
if (!localStorage.getItem('skywar-settings') && WEAK) { if (matchMedia('(pointer: coarse)').matches) settings.control = 'touch'; settings.quality = 'hemat'; settings.shadows = settings.bloom = settings.cine = false; } // HP / tablet / PC lama
else if (!localStorage.getItem('skywar-settings') && (navigator.hardwareConcurrency || 8) <= 4) { settings.quality = 'rendah'; settings.cine = false; } // laptop kantor
if (settings.v !== 2) { settings.v = 2; if (settings.quality === 'sedang') settings.quality = 'tinggi'; settings.cine = true; } // sekali saja: naikkan ke HD
function applySettings() {
  gfx.apply(settings);
  try { localStorage.setItem('skywar-settings', JSON.stringify(settings)); } catch { /* abaikan */ }
}
resize(); applySettings();

// ---------- keadaan
const air = new Map(); // id pesawat → { mesh, d (data snapshot), p, q, vel, t, plane, team }
const msl = new Map();
let snap = null, cfg = { map: 0, mode: 'pvp', bots: [0, 0], era: 'all' }, roomCode = '', hostId = 0, pendingDead = [];
const me = { id: 0, role: 'menu', air: 0, dead: false, deadAt: 0, sel: 0, view: 'chase', spawnT: 0, team: 0, plane: 0 };
const sim = { p: new V3(), q: new Quat(), speed: 0, thr: 0.8, on: false, gear: false, ground: false, flap: false, thrE: 0.8, fuel: 1, heat: 0, hot: 0, eng: 0, wing: 0, noFuel: 0, gs: 0 };
const stick = { pitch: 0, roll: 0, yaw: 0 };
const look = { yaw: 0, pitch: 0, drag: false };
const lock = { id: 0, prog: 0 };
const aim = { yaw: 0, pitch: 0, dir: new V3(0, 0, -1), fire: false, zoom: false, free: false }; // arah bidik tetikus (kompas, radian)
// Gamepad / joystick: stik kiri = angguk & guling, stik kanan (sumbu ke-3) = kemudi arah.
// Tombol: A/RT tembak · B ganti senjata · X flare · Y roda · LB/RB gas turun/naik · D-pad atas flap · D-pad bawah rem
const pad = { on: -1e9, x: 0, y: 0, yaw: 0, thr: 0, fire: false, prev: [] };
const PAD_KEYS = { 2: 'KeyG', 3: 'KeyB', 12: 'KeyN' };
function readPad(t) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected);
  pad.fire = false; pad.thr = 0; pad.x = pad.y = pad.yaw = 0;
  if (touchOn()) { pad.x = touch.x; pad.y = touch.y; pad.fire = touch.fire; } // layar sentuh memakai jalur gamepad
  if (!gp) return;
  const dz = (v) => (Math.abs(v || 0) < 0.12 ? 0 : v), b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  pad.x = dz(gp.axes[0]); pad.y = dz(gp.axes[1]); pad.yaw = dz(gp.axes[2]);
  pad.fire = b(0) || b(7); pad.thr = (b(5) ? 1 : 0) - (b(4) ? 1 : 0); keys.KeyX = b(13) || (pad.prev[13] ? false : keys.KeyX);
  if (pad.x || pad.y || pad.yaw || pad.fire || pad.thr || gp.buttons.some((x) => x.pressed)) pad.on = t;
  gp.buttons.forEach((x, i) => { // tombol sekali tekan diteruskan sebagai tombol papan ketik
    if (x.pressed && !pad.prev[i]) { const code = i === 1 ? 'Digit' + ((me.sel + 1) % (ALL[(air.get(me.air) || { plane: 0 }).plane].weapons.length) + 1) : PAD_KEYS[i]; if (code) for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(-1), bubbles: true })); }
    pad.prev[i] = x.pressed;
  });
}
// Layar sentuh: stik kiri (seret) = angguk & guling, penggeser gas, tombol tembak dan fungsi lain
const touch = { x: 0, y: 0, thr: 0.8, fire: false };
const touchOn = () => settings.control === 'touch';
function keyTap(code) { if (code === 'wpn') { const n = ALL[(air.get(me.air) || { plane: 0 }).plane].weapons.length; code = 'Digit' + ((me.sel + 1) % n + 1); } for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Enter' ? 'Enter' : code.slice(-1), bubbles: true })); }
(function setupTouch() {
  const st = $('tStick'), kn = $('tKnob'), th = $('tThr');
  const stick = (ev) => { const r = st.getBoundingClientRect(), R = r.width / 2; let dx = (ev.clientX - r.left - R) / R, dy = (ev.clientY - r.top - R) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    touch.x = Math.abs(dx) < 0.08 ? 0 : dx; touch.y = Math.abs(dy) < 0.08 ? 0 : dy; kn.style.transform = `translate(${dx * R * 0.62}px, ${dy * R * 0.62}px)`; };
  st.addEventListener('pointerdown', (ev) => { st.setPointerCapture(ev.pointerId); stick(ev); });
  st.addEventListener('pointermove', (ev) => { if (st.hasPointerCapture(ev.pointerId)) stick(ev); });
  const free = () => { touch.x = touch.y = 0; kn.style.transform = ''; }; st.addEventListener('pointerup', free); st.addEventListener('pointercancel', free);
  const gas = (ev) => { const r = th.getBoundingClientRect(); touch.thr = clamp(1 - (ev.clientY - r.top) / r.height, 0, 1); };
  th.addEventListener('pointerdown', (ev) => { th.setPointerCapture(ev.pointerId); gas(ev); }); th.addEventListener('pointermove', (ev) => { if (th.hasPointerCapture(ev.pointerId)) gas(ev); });
  const fb = $('tFire'); fb.addEventListener('pointerdown', () => { touch.fire = true; fb.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fb.addEventListener(ev, () => { touch.fire = false; fb.classList.remove('on'); });
  document.querySelectorAll('#touch [data-k]').forEach((b) => b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); keyTap(b.dataset.k); }));
  document.querySelectorAll('#touch [data-hold]').forEach((b) => { const k = b.dataset.hold; b.addEventListener('pointerdown', () => { keys[k] = true; b.classList.add('on'); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { keys[k] = false; b.classList.remove('on'); }); });
  $('touch').addEventListener('contextmenu', (ev) => ev.preventDefault());
})();
const mouseAim = () => settings.control === 'mouse' && performance.now() - pad.on > 4000; // saat gamepad dipakai, kendali langsung
const locked = () => document.pointerLockElement === $('gl');
const fd = { g: 1, vs: 0, aoa: 0, pitch: 0, roll: 0, vel: new V3(), prev: new V3(), ok: false }; // data terbang untuk HUD
const cool = [0, 0, 0, 0, 0];
const rearm = { prog: 0, wait: 0, near: false, okAlt: true, okSpd: true, dist: 0, maxSpd: 0 };
let streak = 0, streakAt = 0, killMark = 0;
let localAmmo = [], flareCool = 0, hitMark = 0, hurt = 0, noteText = '', noteT = 0, endText = '', endT = 0, killedBy = '';
let crashWhy = '';
let menuOpen = true, paused = false, selPlane = 0, selTeam = 0, ctrl = false;
const keys = {};
const notice = (t, sec = 3) => { noteText = t; noteT = sec; };

// ---------- jaringan
let ws;
const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`); ws.binaryType = 'arraybuffer';
  ws.onopen = () => { const code = location.hash.replace(/\D/g, ''); if (code) send({ t: 'join', room: code }); }; // tautan dengan #nomor langsung masuk
  ws.onmessage = (ev) => { if (typeof ev.data !== 'string') return voicePlay(ev.data); const m = JSON.parse(ev.data); const h = onMsg[m.t]; if (h) h(m); };
  ws.onclose = () => { $('msg').textContent = $('lobbyMsg').textContent = 'Koneksi ke server terputus. Mencoba lagi…'; me.role = 'menu'; setPaused(false); openMenu(); setTimeout(() => location.reload(), 3000); };
}
let roomsNow = [];
const TOD_SPOT = { pagi: 5000, siang: 99999, sore: 4500, malam: 2200 }; // jarak penanda musuh terlihat
const TOD = { pagi: 'Pagi (penanda musuh 5 km)', siang: 'Siang (penanda tanpa batas)', sore: 'Sore (penanda 4,5 km)', malam: 'Malam (penanda 2,2 km, lampu kota)' };
{ // menu utama: Main cepat / Gabung / Buat / Pengaturan / Panduan
  const nav = $('mainNav'), jp = $('joinPanel');
  nav.addEventListener('click', (e) => {
    const it = e.target.closest('.it'); if (!it || !it.dataset.go) return;
    const go = it.dataset.go;
    if (go === 'quick') { const r = roomsNow.find((x) => x.n < 10); if (r) send({ t: 'join', room: r.code }); else $('mkRoom').click(); }
    else if (go === 'join') { nav.classList.add('hidden'); jp.classList.remove('hidden'); send({ t: 'rooms' }); setTimeout(() => $('roomCode').focus(), 50); }
    else if (go === 'set') setPaused(true, 'pSet');
    else if (go === 'help') setPaused(true, 'pHelp');
  });
  $('joinBack').onclick = $('joinX').onclick = () => { jp.classList.add('hidden'); nav.classList.remove('hidden'); };
  $('pauseX').onclick = $('sSave').onclick = () => setPaused(false);
  // menu pengaturan bergaya Ocean Wars: kartu preset kualitas, sakelar, FPS langsung
  const QD = { hemat: ['LAPTOP LEMAH', 'Sangat ringan', 'Lancar di laptop tanpa kartu grafis', 5], rendah: ['PC LAMA', 'Minimal', 'PC atau laptop lama', 4], sedang: ['GRAFIS TERPADU', 'Rendah–Sedang', 'Intel / AMD terpadu', 3], tinggi: ['SEIMBANG', 'Tinggi', 'Bayangan, bloom, AO', 2], ultra: ['KARTU GRAFIS KUAT', 'Ultra', 'Awan volumetrik, air memantulkan', 1] };
  for (const k in QD) { const [tag, n, d, bars] = QD[k], b = document.createElement('button'); b.className = 'qc'; b.dataset.q = k;
    b.innerHTML = `<span class="tag">${tag}</span><b>${n}</b><small>${d}</small><span class="bars">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= bars ? 'on' : ''}"></i>`).join('')}</span>`;
    b.onclick = () => { $('sQuality').value = k; $('sQuality').dispatchEvent(new Event('change')); document.querySelectorAll('.qc').forEach((x) => x.classList.toggle('on', x === b)); }; $('qCards').appendChild(b); }
  const qOn = () => document.querySelectorAll('.qc').forEach((x) => x.classList.toggle('on', x.dataset.q === settings.quality)); qOn();
  document.querySelectorAll('.sside button[data-sg]').forEach((b) => b.onclick = () => { document.querySelectorAll('.sside button[data-sg]').forEach((x) => x.classList.toggle('on', x === b)); for (const id of ['gG', 'gS', 'gC']) $(id).classList.toggle('hidden', id !== b.dataset.sg); $('sgTitle').textContent = b.textContent.slice(2).trim(); });
  $('sReset').onclick = () => { try { localStorage.removeItem('skywar-settings'); } catch { /* */ } location.reload(); };
  try { const gl = document.createElement('canvas').getContext('webgl'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); $('gpuInfo').innerHTML = 'Kartu grafis:<br><b>' + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'tidak diketahui').replace(/ANGLE \(|\)$/g, '').slice(0, 60) + '</b>'; } catch { /* */ }
  { let fr = 0, t0 = performance.now(); const tick = () => { fr++; const t = performance.now(); if (t - t0 > 500) { $('fpsNow').textContent = Math.round(fr * 1000 / (t - t0)); fr = 0; t0 = t; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
  // geser dengan menyeret (mouse): daftar pesawat & panel bisa digeser tanpa scrollbar; layar sentuh memakai geser bawaan
  for (const id of ['planes', 'roomList']) { const el = $(id); let down = false, sx = 0, sy = 0, moved = 0;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = 0; sx = e.clientX; sy = e.clientY; });
    addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = e.clientX; sy = e.clientY; moved += Math.abs(dx) + Math.abs(dy); el.scrollLeft -= dx; el.scrollTop -= dy; });
    addEventListener('pointerup', () => { down = false; });
    el.addEventListener('click', (e) => { if (moved > 8) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true); }
  addEventListener('wheel', (e) => { const el = $('planes'); if (el.matches(':hover') && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY; }, { passive: true });
}
function showRooms(list) {
  roomsNow = list;
  const box = $('roomList'); box.textContent = '';
  for (const r of list) { const b = document.createElement('button'); b.textContent = `Sesi ${r.code} — ${r.n} pemain · ${r.map} · ${MODES[r.mode]}`; b.onclick = () => send({ t: 'join', room: r.code }); box.appendChild(b); }
  if (!list.length) { const sp = document.createElement('span'); sp.className = 'sub'; sp.textContent = 'Belum ada sesi. Buat yang baru.'; box.appendChild(sp); }
}
setInterval(() => { if (!roomCode) send({ t: 'rooms' }); }, 3000);
function applyCfg(c) {
  const mapChanged = c.map !== cfg.map || !world.grid;
  cfg = { map: c.map, mode: c.mode, bots: c.bots.slice(), era: c.era || 'all', time: c.time || 0, lvl: c.lvl || 'med', wx: c.wx || 'cerah', tod: c.tod || 'siang' }; $('timeSel').value = cfg.time; $('lvlSel').value = cfg.lvl; $('wxSel').value = cfg.wx; $('sunSel').value = cfg.tod; lvlShow();
  if (settings.weather !== cfg.wx || window.SKYWAR_TOD !== cfg.tod) { settings.weather = cfg.wx; window.SKYWAR_TOD = cfg.tod; applySettings(); } // cuaca sesi berlaku untuk semua pemain
  const map = MAPS[cfg.map];
  $('mapName').textContent = map.name; $('modeName').textContent = MODES[cfg.mode] + (cfg.era === 'all' ? '' : ` · hanya pesawat ${ERAS[cfg.era]}`);
  $('mission').textContent = `Pangkalan isi ulang — Biru: ${map.bases[0].n} · Merah: ${map.bases[1].n}. ` + (cfg.mode === 'mission' ? 'Di mode ini isi ulang dengan mendarat di landasan, atau terbang rendah dan pelan di atasnya. ' : 'Terbang masuk ke lingkaran pangkalan tim Anda selama 3 detik, atau mendarat. ');
  if (cfg.mode === 'ctf') $('mission').textContent += `REBUT BENDERA: tiap tim punya 100 poin. Sentuh tiang cahaya di bangunan bertanda ⚑ untuk mengambil bendera. Selama bendera dipegang, poin lawan berkurang 5 tiap 3 detik; membawanya ke pangkalan sendiri memotong ${CTF.deliver} poin lawan sekaligus. Tim yang poinnya habis kalah; saat waktu habis, pemegang bendera (atau poin terbanyak) menang. `;
  $('mission').textContent += cfg.mode === 'mission' ? `MISI: ${map.mission.title}. ${map.mission.desc} Sasaran: ${map.landmarks.filter((l) => l.tgt).map((l) => l.n).join(', ')}.` : '';
  buildRings(); me.cp = 0; warm(PLANES[selPlane]); for (const id of MAPS[cfg.map].bots.flat()) warm(ALL.find((x) => x.id === id));
  if (cfg.mode === 'boss') $('mission').textContent += 'DINOSAURUS MENYERANG KOTA: tiga dinosaurus raksasa berjalan masuk ke kota, menginjak gedung dan menyembur api ke landmark. Semua pilot satu tim — jatuhkan semuanya dengan kanon, roket, misil, dan bom sebelum kota hancur (batang hijau di atas) atau waktu habis. Isi ulang amunisi di pangkalan. ';
  if (cfg.mode === 'race') $('mission').textContent += `BALAPAN: terbang menembus ${RACE.rings} cincin secara berurutan (cincin hijau = berikutnya). Semua pemain boleh saling menembak. Bila jatuh, Anda muncul lagi di cincin terakhir yang dilewati. Yang pertama menyelesaikan semua cincin menang. `;
  $('mapSel').value = cfg.map; $('modeSel').value = cfg.mode; $('eraSel').value = cfg.era;
  if (cfg.era !== 'all' && PLANES[selPlane].eraKey !== cfg.era) selPlane = PLANES.findIndex((p) => p.eraKey === cfg.era);
  if (cfg.mode !== 'pvp') { $('botA').value = cfg.bots[0]; $('botB').value = cfg.bots[1]; }
  if (!mapChanged) { world.restoreAll(); for (const k of pendingDead) world.destroy(k); pendingDead = []; return; }
  $('deploy').disabled = true;
  world.treeMax = gfx.trees; world.load(map, cfg.map, (text, final) => {
    $('load').textContent = text; $('load').classList.toggle('hidden', !text);
    if (world.grid) $('deploy').disabled = false;
    if (final) { $('deploy').disabled = false; for (const k of pendingDead) world.destroy(k); pendingDead = []; if (text) setTimeout(() => $('load').classList.add('hidden'), 6000); }
  });
}
const onMsg = {
  w(m) {
    me.id = m.id; roomCode = m.room; pendingDead = m.dead || []; applyCfg(m.cfg);
    $('lobby').classList.add('hidden'); $('roomTag').textContent = `SESI ${roomCode} — bagikan nomor ini ke teman`;
    history.replaceState(null, '', '#' + roomCode);
  },
  rooms(m) { if (!roomCode) showRooms(m.list); },
  err(m) { $('lobbyMsg').textContent = m.text; history.replaceState(null, '', location.pathname); },
  deny(m) { toMenuLocal(m.why); },
  full() { $('msg').textContent = 'Server penuh.'; },
  cfg(m) { toMenuLocal('Tuan rumah memulai pertandingan baru.'); pendingDead = []; applyCfg(m.cfg); endT = 0; },
  s: onSnap,
  ride(m) {
    if (!m.ok) { $('msg').textContent = 'Kursi itu sudah tidak tersedia.'; return; }
    me.role = 'copilot'; me.air = m.pilot; me.dead = false; sim.on = false; me.sel = -1; look.yaw = look.pitch = 0; fd.ok = false; aim.sync = true;
    closeMenu(); grab(); notice('Anda kopilot: misil, bom, flare, dan penanda target ada di tangan Anda. K = minta kemudi.', 7);
  },
  eject(m) { toMenuLocal(m.why); },
  dec(m) { notice(`Flare berhasil — ${m.n} misil terkecoh`, 3); blip(660, 0.15, 'sine', 0.08); },
  rearm() { const sp = mySpec(); if (sp) localAmmo = loadAmmo(sp, selLo); Object.assign(sim, { fuel: 1, heat: 0, hot: 0, eng: 0, wing: 0, noFuel: 0, gs: 0 }); rearm.wait = REARM.cooldown; rearm.prog = 0; notice('Amunisi dan flare terisi, pesawat diperbaiki.', 4); blip(520, 0.12, 'sine', 0.1); blip(780, 0.2, 'sine', 0.1); },
  f(m) {
    const o = air.get(m.o); if (!o) return;
    const w = ALL[o.plane].weapons[m.w]; if (!w) return;
    const p = new V3().fromArray(m.p), d = new V3().fromArray(m.d);
    if (w.type === 'gun' && Math.random() < 0.6) fireFx.add(p, fxT, 0.4); // kilatan moncong senjata
    if (w.type === 'bomb') bombs.push({ p, v: d.multiplyScalar(o.d.s), mine: false });
    else { const dist = p.distanceTo(camera.position); if (dist < 1500) snd.gun(w, (1 - dist / 1500) * 0.5); addTracer(p, d.multiplyScalar(w.speed + o.d.s), w.life, w.type === 'rocket', 0); }
  },
  hit(m) { explode(new V3().fromArray(m.p), 6); if (m.v === me.air) { hurt = 0.5; snd.clank(); if (gfx.shake) gfx.shake(0.5); if (ctrl && Math.random() < 0.1) partHit(); } else if (m.a === me.air) { hitMark = 0.25; snd.blip(1900, 0.035, 'square', 0.06); } },
  ex(m) { const p = new V3().fromArray(m.p); if (p.y < 0) p.y = world.height(p.x, p.z) + 10; explode(p, m.big ? 200 : 45); },
  fl(m) { const o = air.get(m.o); if (o) for (let i = 0; i < 4; i++) flares.push({ p: o.mesh.position.clone(), v: o.vel.clone().multiplyScalar(0.6).add(new V3((Math.random() - 0.5) * 40, -20 - Math.random() * 30, (Math.random() - 0.5) * 40)), life: 3.5 }); },
  kill(m) {
    explode(new V3().fromArray(m.p), 70);
    if (m.a === me.air && me.role !== 'menu' && m.v !== me.air) { // konfirmasi kill + beruntun
      const nowS = performance.now() / 1000; streak = nowS - streakAt < 10 ? streak + 1 : 1; streakAt = nowS; killMark = 0.9; snd.blip(520, 0.12, 'triangle', 0.12); setTimeout(() => snd.blip(880, 0.16, 'triangle', 0.12), 110);
      notice((['', '', 'DOUBLE KILL! ', 'TRIPLE KILL! ', 'MULTI KILL! '][Math.min(4, streak)] || '') + `Musuh jatuh: ${m.vn}`, 4);
    }
    wreck(new V3().fromArray(m.p), (air.get(m.v) || {}).vel); // pesawat pecah: serpihan terbakar berjatuhan
    feed(m.a ? [[m.an, m.at], [` ✈ ${m.w} → `, -1], [m.vn, m.vt]] : [[m.vn, m.vt], [` ${m.w === 'keluar' ? 'keluar' : 'jatuh'}`, -1]]);
    if (m.v === me.air && me.role !== 'menu') {
      me.dead = true; me.deadAt = performance.now(); sim.on = false; if (m.a && m.a !== me.air) startKc(m.a, m.an, me.deadAt); killedBy = m.a ? `Ditembak jatuh oleh ${m.an} (${m.w})` : crashWhy || 'Pesawat jatuh'; crashWhy = '';
      noise(1.2, 0.4);
    }
  },
  bd(m) { // bangunan hancur
    if (!world.grid) { pendingDead.push(m.k); return; }
    const r = world.destroy(m.k); if (!r) return;
    for (let i = 1; i <= 8; i++) setTimeout(() => explode(r.center.clone().add(new V3((Math.random() - 0.5) * r.size * 0.7, Math.random() * (r.height || 40) * (1 - i / 9), (Math.random() - 0.5) * r.size * 0.7)), r.size * 0.35), i * 230); // ledakan beruntun selama runtuh
    explode(r.center, r.size); for (let i = 0; i < 5; i++) explode(r.center.clone().add(new V3((Math.random() - 0.5) * r.size, Math.random() * 20, (Math.random() - 0.5) * r.size)), r.size * 0.5);
    if (m.n) feed([[m.by || 'Bom', m.by ? m.tm : -1], [` menghancurkan ${m.n}`, -1]]);
  },
  rs() { world.restoreAll(); feed([['Misi dimulai ulang — sasaran dipulihkan', -1]]); },
  note(m) { feed([[m.text, -1]]); },
  chat(m) { chatLine(m.n, m.tm, m.x); },
  gfx(m) { // semburan api dinosaurus / tembakan meriam pertahanan udara
    const f = air.get(m.f), v = air.get(m.v); if (!f || (!v && !m.tp)) return;
    const from = f.mesh.userData.mouth.clone().applyQuaternion(f.mesh.quaternion).add(f.mesh.position), to = v ? v.mesh.position : new V3(m.tp[0], Math.max(m.tp[1], world.height(m.tp[0], m.tp[2]) + 20), m.tp[2]);
    if (m.k) for (let i = 1; i <= 7; i++) setTimeout(() => explode(from.clone().lerp(to, i / 7), 10 + i * 7), i * 45);
    else { explode(from, 9); const p = to.clone().add(new V3((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 70)); fireFx.add(p, fxT, 2); for (let i = 0; i < 10; i++) darkFx.add(p, fxT - Math.random() * 0.3, 9); } // ledakan flak: kilat singkat + gumpalan asap hitam
  },
  end(m) { // pertandingan selesai: semua kembali ke menu dan melihat tabel statistik
    $('respawn').classList.add('hidden'); kc = null;
    const head = m.solo ? m.text : m.win < 0 ? `${m.text} — SERI` : `${m.text} — Tim ${TEAM_NAME[m.win]} menang`;
    toMenuLocal(head); pendingDead = []; me.cp = 0; if (world.grid) world.restoreAll();
    $('statsTitle').textContent = `${MODES[m.mode] || 'Pertandingan'} selesai`;
    $('statsText').textContent = head + (m.solo ? '' : ` · pesawat dijatuhkan: Biru ${m.kl[0]} – Merah ${m.kl[1]}`);
    const tb = $('statsTable'); tb.textContent = '';
    const row = (cells, tag, color) => { const tr = tb.insertRow(); cells.forEach((c, i) => { const td = document.createElement(tag); td.textContent = c; if (i > 2) td.className = 'n'; if (color && i === 1) td.style.color = color; tr.appendChild(td); }); };
    const rc = m.mode === 'race';
    row(['#', 'Pilot', 'Tim', 'Menjatuhkan', 'Gugur'].concat(rc ? ['Cincin'] : []), 'th');
    (m.stats || []).forEach((x, i) => row([i + 1, x.n + (x.b ? ' (bot)' : ''), m.solo ? '—' : TEAM_NAME[x.tm], x.k, x.d].concat(rc ? [x.c] : []), 'td', m.solo ? '' : TEAM_CSS[x.tm]));
    $('stats').classList.remove('hidden');
  },
};

const snapTop = {}, snapPl = new Map();
function onSnap(s) {
  // server hanya mengirim bagian yang berubah: lengkapi dari snapshot sebelumnya
  for (const k in s) snapTop[k] = s[k]; s = Object.assign({}, snapTop);
  for (const d of s.pl) { if (d.n !== undefined) snapPl.set(d.i, { n: d.n, tm: d.tm, pl: d.pl, cn: d.cn, bt: d.bt, ci: d.ci, mk: d.mk }); else Object.assign(d, snapPl.get(d.i)); }
  snap = s; hostId = s.h;
  const now = performance.now(), seen = new Set();
  for (const d of s.pl) {
    seen.add(d.i);
    let o = air.get(d.i);
    if (d.pl === undefined) continue;
    if (!o || o.plane !== d.pl) {
      if (o) scene.remove(o.mesh);
      o = { mesh: ALL[d.pl].ground ? buildGround(ALL[d.pl]) : buildPlane(ALL[d.pl]), plane: d.pl, p: new V3(), q: new Quat(), vel: new V3(), fresh: true, al: 0 };
      scene.add(o.mesh); air.set(d.i, o);
    }
    o.team = d.tm; o.d = d; o.p.fromArray(d.p);
    if (d.bt === 3 && world.grid) { // penjaga darat berdiri di permukaan tanah; server diberi tahu tingginya
      const sp = ALL[d.pl], h = Math.max(world.height(d.p[0], d.p[2]), -8);
      const t = performance.now(), host = me.id === hostId;
      if (Math.abs(d.p[1] - sp.cy - h) > 3 && (!o.ghSent || (sp.walk && host && t - o.ghSent > 1000))) { o.ghSent = t; send({ t: 'gh', id: d.i, y: h }); }
      o.p.y = h + sp.cy;
      if (sp.walk && d.al) { // dinosaurus melangkah; tuan rumah melaporkan gedung yang terinjak
        o.walkPh = (o.walkPh || 0) + 0.12; if (o.mesh.userData.walk) o.mesh.userData.walk(o.walkPh, d.s > 0);
        if (host && t - (o.stompT || 0) > 400) {
          o.stompT = t; const ks = world.near(o.p, sp.hit * 0.9).filter((n) => n.s.k[0] === 'B').slice(0, 12).map((n) => [n.s.k, n.s.hm]);
          if (ks.length) send({ t: 'stomp', id: d.i, ks });
        }
      }
    } o.q.fromArray(d.q); o.vel.set(0, 0, -1).applyQuaternion(o.q).multiplyScalar(d.s); o.t = now;
    if (o.fresh || (!o.al && d.al)) { o.mesh.position.copy(o.p); o.mesh.quaternion.copy(o.q); o.fresh = false; }
    o.al = d.al;
  }
  for (const [id, o] of air) if (!seen.has(id)) { scene.remove(o.mesh); air.delete(id); }
  const seenM = new Set();
  for (const a of s.ms) {
    seenM.add(a[0]);
    let m = msl.get(a[0]);
    if (!m) { m = { mesh: new THREE.Mesh(mslGeo, mslMat), p: new V3(), d: new V3() }; m.mesh.add(new THREE.Mesh(glowGeo, glowMat)); scene.add(m.mesh); msl.set(a[0], m); }
    m.p.set(a[1], a[2], a[3]); m.d.set(a[4], a[5], a[6]); m.s = a[7]; m.tg = a[8]; m.team = a[9]; m.t = now;
  }
  for (const [id, m] of msl) if (!seenM.has(id)) { scene.remove(m.mesh); msl.delete(id); }

  const e = air.get(me.air);
  if (me.role === 'copilot') {
    if (!e) return toMenuLocal('Pilot meninggalkan pesawat.');
    if (me.dead && e.d.al) me.dead = false;
  }
  if (me.role === 'pilot' && e && now - me.spawnT > 600) for (let i = 0; i < localAmmo.length; i++) localAmmo[i] = Math.min(localAmmo[i], e.d.am[i]);
  if (menuOpen && now - lastMenuRefresh > 500) refreshMenu();
}

// ---------- menu utama
let lastMenuRefresh = 0;
const silQ = []; // siluet tampak atas dibuat bertahap agar menu tidak tersendat
setInterval(() => { const it = silQ.shift(); if (!it) return; try { const img = new Image(); img.className = 'sil'; img.src = hangar.silhouette(it[1]); it[0].prepend(img); } catch (e) { /* abaikan */ } }, 60);
// model .glb diunduh & disiapkan pelan-pelan saat di menu, supaya tidak tersendat saat pesawat muncul
setInterval(() => { if (!menuOpen) return; const p = PLANES.find((x) => !warmed.has(x.id)); if (p) warm(p); }, 2500);
function buildMenu() {
  const ERA_ORDER = ['ww2', 'cold', 'modern'];
  let lastEra = null;
  PLANES.map((p, i) => [p, i]).sort((a, b) => ERA_ORDER.indexOf(a[0].eraKey) - ERA_ORDER.indexOf(b[0].eraKey) || a[0].year - b[0].year).forEach(([p, i]) => {
    if (p.eraKey !== lastEra) { lastEra = p.eraKey; const h = document.createElement('div'); h.className = 'eraHead'; h.dataset.era = p.eraKey; h.textContent = `${ERAS[p.eraKey]} · ${PLANES.filter((x) => x.eraKey === p.eraKey).length} pesawat`; $('planes').appendChild(h); }
    const b = document.createElement('button');
    b.className = 'plane'; b.dataset.i = i; b.dataset.era = p.eraKey;
    b.innerHTML = `<span class="era">${p.era}</span><b>${p.name}</b><span class="st">${p.year} · ${p.country} · ${p.crew === 2 ? '2 kursi (pilot + kopilot)' : '1 kursi'}</span>` +
      `<span class="st">${Math.round(p.max * 3.6)} km/j · HP ${p.hp}${p.flares ? ' · ' + p.flares + ' flare' : ''}</span><span class="wp">${p.weapons.map((w) => `${w.name} ×${w.ammo}`).join('<br>')}</span>`;
    b.onclick = () => { if (cfg.era !== 'all' && p.eraKey !== cfg.era) return; selPlane = i; warm(p); refreshMenu(); };
    silQ.push([b, p]);
    $('planes').appendChild(b);
  });
  MAPS.forEach((m, i) => $('mapSel').add(new Option(m.name, i)));
  for (const k in MODES) $('modeSel').add(new Option(MODES[k], k));
  for (const k in ERAS) $('eraSel').add(new Option(ERAS[k], k));
  for (const id of ['loSel', 'rsLo']) { for (const k in LOADOUTS) $(id).add(new Option(LOADOUTS[k], k)); $(id).onchange = (ev) => { selLo = ev.target.value; $('loSel').value = $('rsLo').value = selLo; }; }
  $('rsGo').onclick = () => deploy(); $('rsMenu').onclick = () => { $('respawn').classList.add('hidden'); toMenuLocal(); };
  for (const k in BOT_LV) $('lvlSel').add(new Option(BOT_LV[k].n, k));
  for (const k of ['cerah', 'berawan', 'hujan']) $('wxSel').add(new Option(WEATHER[k].name, k));
  for (const k in TOD) $('sunSel').add(new Option(TOD[k], k));
  $('modeSel').addEventListener('change', lvlShow);
  for (const t of TIMES) $('timeSel').add(new Option(t ? `${t} menit` : 'Bawaan mode', t));
  $('statsBack').onclick = () => $('stats').classList.add('hidden');
  $('mkRoom').onclick = () => send({ t: 'create' });
  $('joinRoom').onclick = () => { const c = $('roomCode').value.replace(/\D/g, ''); if (c) send({ t: 'join', room: c }); };
  $('roomCode').onkeydown = (ev) => { if (ev.key === 'Enter') $('joinRoom').click(); };
  $('leaveRoom').onclick = () => { history.replaceState(null, '', location.pathname); location.reload(); };
  document.querySelectorAll('.team').forEach((b) => { b.onclick = () => { selTeam = +b.dataset.t; refreshMenu(); }; });
  try { $('name').value = localStorage.getItem('skywar-name') || ''; } catch { /* abaikan */ }
  $('deploy').onclick = deploy;
  $('apply').onclick = () => send({ t: 'cfg', map: +$('mapSel').value, mode: $('modeSel').value, era: $('eraSel').value, time: +$('timeSel').value, lvl: $('lvlSel').value, wx: $('wxSel').value, tod: $('sunSel').value, bots: [clamp(+$('botA').value | 0, 0, MAX_BOTS), clamp(+$('botB').value | 0, 0, MAX_BOTS)] });
  // jeda & pengaturan
  $('pHelp').appendChild($('keys').cloneNode(true)).removeAttribute('id');
  for (const k in QUALITY) $('sQuality').add(new Option(QUALITY[k].name, k));
  for (const k in WEATHER) $('sWeather').add(new Option(WEATHER[k].name, k));
  const bind = (id, key, isCheck) => { const el = $(id); if (isCheck) el.checked = settings[key]; else el.value = settings[key]; el.onchange = () => { settings[key] = isCheck ? el.checked : el.value; applySettings(); el.blur(); }; };
  $('sQuality').addEventListener('change', () => setTimeout(() => { if ((settings.quality === 'hemat') !== LITE) { try { localStorage.setItem('skywar-settings', JSON.stringify(settings)); } catch { /* */ } location.reload(); } }, 50)); // mode Hemat perlu muat ulang
  bind('sControl', 'control'); bind('sSens', 'sens'); bind('sLevel', 'levelCam', 1); bind('sQuality', 'quality'); bind('sWeather', 'weather'); bind('sShadows', 'shadows', 1); bind('sCine', 'cine', 1); bind('sBloom', 'bloom', 1); bind('sClouds', 'clouds', 1); bind('sBigFar', 'bigFar', 1); bind('sSound', 'sound', 1);
  document.querySelectorAll('#pause .tabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
  $('pResume').onclick = () => { setPaused(false); grab(); };
  $('pQuit').onclick = () => { setPaused(false); send({ t: 'leave' }); toMenuLocal(''); };
  $('pauseBtn').onclick = () => setPaused(true);
  $('openSet').onclick = () => setPaused(true, 'pSet');
  refreshMenu();
}
function showTab(id) {
  $('pause').classList.toggle('setmode', id === 'pSet'); // pengaturan selalu tampil lebar (tab kiri + kartu preset)
  for (const t of ['pMain', 'pHelp', 'pSet']) $(t).classList.toggle('hidden', t !== id);
  document.querySelectorAll('#pause .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
}
function setPaused(on, tab = 'pMain') {
  paused = on; $('pause').classList.toggle('hidden', !on);
  const inGame = me.role !== 'menu';
  $('pQuit').classList.toggle('hidden', !inGame); $('pauseNote').classList.toggle('hidden', !inGame);
  if (on) { showTab(tab); for (const k in keys) keys[k] = false; look.drag = false; aim.fire = aim.zoom = aim.free = false; if (locked()) document.exitPointerLock(); }
}
function pilotName() {
  const n = $('name').value.trim() || 'Pilot';
  try { localStorage.setItem('skywar-name', n); } catch { /* abaikan */ }
  return n;
}
$('menu').append($('planes'), $('deploy')); // kartu pesawat & tombol TERBANG lepas dari panel kiri
function planeInfo(p) { // panel info pesawat di samping model 3D hangar
  const bar = (v, max) => `<i style="width:${Math.max(4, Math.min(100, v / max * 100))}%"></i>`;
  $('pInfo').innerHTML = `<span class="era">${p.era} · ${p.country} · ${p.year}</span><h3>${p.name}</h3>` +
    `<div class="kv"><span>Kecepatan maks.</span><b>${Math.round(p.max * 3.6)} km/j</b><em>${bar(p.max, 700)}</em></div>` +
    `<div class="kv"><span>Lincah (roll)</span><b>${p.roll.toFixed(1)}</b><em>${bar(p.roll, 5)}</em></div>` +
    `<div class="kv"><span>Tarikan (pitch)</span><b>${p.pitch.toFixed(1)}</b><em>${bar(p.pitch, 2.5)}</em></div>` +
    `<div class="kv"><span>Ketahanan</span><b>HP ${p.hp}</b><em>${bar(p.hp, 200)}</em></div>` +
    `<div class="wpn">${p.weapons.map((w) => `<span>${w.name} <small>×${w.ammo}</small></span>`).join('')}</div>` +
    `<div class="sub">${p.crew === 2 ? '2 kursi (pilot + kopilot)' : '1 kursi'}${p.flares ? ' · ' + p.flares + ' flare' : ''}</div>`;
}
setTimeout(() => { if (!$('lobby').classList.contains('hidden')) hangar.show(PLANES[(Math.random() * PLANES.length) | 0]); }, 0); // lobi: pesawat acak
window.SKYWAR_MENU_OPEN = () => !$('lobby').classList.contains('hidden') || (menuOpen && !$('menu').classList.contains('hidden'));
function refreshMenu() {
  hangar.show(PLANES[selPlane]); planeInfo(PLANES[selPlane]);
  lastMenuRefresh = performance.now();
  document.querySelectorAll('.plane').forEach((b) => { b.classList.toggle('on', +b.dataset.i === selPlane); b.classList.toggle('off', cfg.era !== 'all' && b.dataset.era !== cfg.era); });
  document.querySelectorAll('.team').forEach((b) => b.classList.toggle('on', +b.dataset.t === selTeam));
  const host = me.id && me.id === hostId;
  for (const id of ['mapSel', 'modeSel', 'eraSel', 'timeSel', 'lvlSel', 'wxSel', 'sunSel', 'botA', 'botB', 'apply']) $(id).disabled = !host;
  $('hostTag').textContent = host ? '(Anda pembuat sesi)' : '(hanya pembuat sesi)';
  const st = world.stats;
  if (st && MAPS[cfg.map].synthetic) $('mapStat').textContent = `Peta fiksi buatan program (tanpa internet) · ${st.buildings < 0 ? 'membangun kota…' : st.buildings + ' gedung dan rumah'}`;
  else if (st) $('mapStat').textContent = `Peta: citra satelit ${st.satOk}/${st.satTotal}${st.satFail ? ' (' + st.satFail + ' gagal)' : ''} · ketinggian ${st.elevTotal - st.elevFail}/${st.elevTotal} petak, medan asli ${st.hMin}–${st.hMax} m · bangunan ${st.buildings < 0 ? 'tidak tersedia' : st.buildings} · citra tajam ${st.detail} petak${st.detailFail ? ' (' + st.detailFail + ' gagal)' : ''}`;
  if (!snap) return;
  $('online').textContent = `${snap.n} pemain terhubung · skor Biru ${snap.sc[0]} – Merah ${snap.sc[1]}`;
  const open = snap.pl.filter((d) => !d.bt && !d.ci && d.i !== me.id && ALL[d.pl].crew === 2);
  const key = open.map((d) => `${d.i}:${d.pl}:${d.tm}:${d.n}`).join('|');
  const box = $('seats');
  if (box.dataset.key === key) return; // jangan bangun ulang tombol yang sedang diklik
  box.dataset.key = key; box.textContent = '';
  for (const d of open) {
    const row = document.createElement('div'); row.className = 'seat';
    const t = document.createElement('span'); t.textContent = `${d.n} — ${ALL[d.pl].name}`; t.style.color = TEAM_CSS[d.tm];
    const b = document.createElement('button'); b.textContent = 'Duduk';
    b.onclick = () => { initAudio(); send({ t: 'ride', name: pilotName(), pilot: d.i }); };
    row.append(t, b); box.appendChild(row);
  }
  if (!box.children.length) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = 'Belum ada pesawat dua kursi dengan kursi kosong.'; box.appendChild(s); }
}
function lvlShow() { $('lvlBox').style.display = $('modeSel').value === 'pvp' ? 'none' : ''; } // tingkat bot hanya untuk mode yang memakai bot
function openMenu() { if (locked()) document.exitPointerLock(); aim.fire = aim.zoom = aim.free = false; menuOpen = true; $('menu').classList.remove('hidden'); $('pauseBtn').classList.add('hidden'); refreshMenu(); for (const k in keys) keys[k] = false; }
function closeMenu() { menuOpen = false; $('menu').classList.add('hidden'); $('pauseBtn').classList.remove('hidden'); $('msg').textContent = ''; }
// ---------- kerusakan bagian pesawat (dipulihkan saat isi ulang di pangkalan)
function partHit() {
  if (!sim.eng && Math.random() < 0.5) { sim.eng = 1; notice('MESIN TERKENA — tenaga berkurang', 4); }
  else if (sim.eng === 1 && Math.random() < 0.3) { sim.eng = 2; notice('MESIN MATI — melayang ke pangkalan!', 5); }
  else if (!sim.wing) { sim.wing = Math.random() < 0.5 ? -1 : 1; notice(`SAYAP ${sim.wing < 0 ? 'KIRI' : 'KANAN'} RUSAK — pesawat cenderung berguling`, 4); }
}
// ---------- killcam: 6 detik terakhir posisi semua pesawat disimpan, lalu 5 detik terakhir diputar dari belakang penembak
const kcRec = []; let kc = null;
function recordKc(now) {
  if (kc || (kcRec.length && now - kcRec[kcRec.length - 1].t < 50)) return;
  const f = { t: now, a: new Map() }; for (const [id, o] of air) if (o.d.al) f.a.set(id, [o.mesh.position.clone(), o.mesh.quaternion.clone()]);
  kcRec.push(f); while (kcRec.length && now - kcRec[0].t > 6500) kcRec.shift();
}
function startKc(killer, name, t) { if (!kcRec.some((f) => f.a.has(killer))) return; kc = { id: killer, t0: t, from: t - 5000, end: t }; notice(`KILLCAM — ${name} · Spasi untuk lewati`, 5); }
function playKc(now) {
  const t = kc.from + (now - kc.t0); if (t >= kc.end) { kc = null; return; }
  const f = kcRec.find((x) => x.t >= t) || kcRec[kcRec.length - 1];
  for (const [id, pq] of f.a) { const o = air.get(id); if (o) { o.mesh.position.copy(pq[0]); o.mesh.quaternion.copy(pq[1]); o.mesh.visible = true; } }
  const k = f.a.get(kc.id); if (!k) return;
  camera.position.copy(k[0]).add(_off.set(0, 9, 34).applyQuaternion(k[1])); camera.quaternion.copy(k[1]);
  camera.position.y = Math.max(camera.position.y, world.height(camera.position.x, camera.position.z) + 5);
}
// ---------- layar muncul kembali: pilih pesawat dan muatan tanpa kembali ke menu utama
function openRespawn() {
  if (locked()) document.exitPointerLock(); menuOpen = true; me.role = 'menu'; me.dead = false;
  $('rsWhy').textContent = killedBy; const box = $('rsPlanes'); box.textContent = '';
  PLANES.forEach((p, i) => {
    if (cfg.era !== 'all' && p.eraKey !== cfg.era) return;
    const b = document.createElement('button'); b.textContent = p.name; if (i === selPlane) b.className = 'on';
    b.onclick = () => { selPlane = i; warm(p); openRespawn(); }; box.appendChild(b);
  });
  $('rsLo').value = selLo; $('respawn').classList.remove('hidden');
}
// ---------- obrolan suara LAN: tahan H untuk bicara (browser hanya mengizinkan mikrofon lewat https atau localhost)
const voice = { on: false, ctx: null, node: null, busy: 0, next: new Map(), talk: new Map() };
const voiceCtx = () => voice.ctx || (voice.ctx = new (window.AudioContext || window.webkitAudioContext)());
async function voiceStart() {
  if (voice.node || voice.busy) return; voice.busy = 1;
  try {
    if (!navigator.mediaDevices) throw new Error('mikrofon hanya bisa dipakai lewat alamat https://');
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = voiceCtx(), src = ctx.createMediaStreamSource(st), node = ctx.createScriptProcessor(2048, 1, 1), ratio = ctx.sampleRate / 16000;
    node.onaudioprocess = (ev) => { // diturunkan ke 16 kHz, 16-bit, dikirim mentah lewat WebSocket
      if (!voice.on || !ws || ws.readyState !== 1) return;
      const inp = ev.inputBuffer.getChannelData(0), n = Math.floor(inp.length / ratio), out = new Int16Array(n);
      for (let i = 0; i < n; i++) out[i] = clamp(inp[Math.floor(i * ratio)], -1, 1) * 32767;
      ws.send(out.buffer);
    };
    src.connect(node); node.connect(ctx.destination); voice.node = node;
  } catch (e) { notice('Obrolan suara: ' + e.message, 6); }
  voice.busy = 0;
}
function voicePlay(buf) {
  const id = new DataView(buf).getUint16(0, true), pcm = new Int16Array(buf, 2), ctx = voiceCtx();
  if (ctx.state === 'suspended') ctx.resume();
  const ab = ctx.createBuffer(1, pcm.length, 16000), ch = ab.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  const s = ctx.createBufferSource(); s.buffer = ab; s.connect(ctx.destination);
  const t = Math.max(ctx.currentTime + 0.06, voice.next.get(id) || 0); s.start(t); voice.next.set(id, t + ab.duration);
  voice.talk.set(id, performance.now());
}
function toMenuLocal(why) { if (locked()) document.exitPointerLock(); me.role = 'menu'; me.dead = false; sim.on = false; setPaused(false); if (why) $('msg').textContent = why; openMenu(); }
function deploy() {
  if (!world.grid) return;
  initAudio();
  if (touchOn()) { try { const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (r && r.then) r.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); } catch { /* tidak didukung */ } touch.thr = 0.8; }
  const sp = PLANES[selPlane], side = selTeam ? 1 : -1;
  const x = side * (2200 + Math.random() * 1000), z = (Math.random() - 0.5) * 5000;
  sim.p.set(x, Math.max(1400, world.height(x, z) + 1000), z);
  let yaw0 = Math.atan2(-x, z);
  if (cfg.mode === 'race' && rings.length) { // muncul di cincin terakhir yang dilewati, menghadap cincin berikutnya
    const n = rings.length, cp = (me.cp | 0) % n, to = rings[cp], from = rings[(cp - 1 + n) % n], d = _a.copy(to).sub(from).setY(0).normalize();
    if (me.cp) sim.p.copy(from); else sim.p.copy(to).addScaledVector(d, -1500);
    sim.p.y = Math.max(sim.p.y, world.height(sim.p.x, sim.p.z) + 300); yaw0 = Math.atan2(d.x, -d.z);
  }
  sim.q.setFromAxisAngle(AY, -yaw0);
  sim.speed = sp.max * 0.7; sim.thr = 0.8; sim.on = true; sim.gear = false; sim.ground = false; sim.flap = false; sim.thrE = 0.8; fd.ok = false;
  Object.assign(me, { role: 'pilot', air: me.id, dead: false, plane: selPlane, team: selTeam, sel: 0, spawnT: performance.now() });
  localAmmo = loadAmmo(sp, selLo); cool.fill(0); Object.assign(sim, { fuel: 1, heat: 0, hot: 0, eng: 0, wing: 0, noFuel: 0, gs: 0 }); $('respawn').classList.add('hidden'); kc = null; lock.id = 0; look.yaw = look.pitch = 0;
  aim.yaw = yaw0; aim.pitch = 0; grab();
  send({ t: 'spawn', lo: selLo, name: pilotName(), team: selTeam, plane: selPlane, p: sim.p.toArray(), q: sim.q.toArray(), s: sim.speed });
  closeMenu();
}

// ---------- masukan
function grab() { if (mouseAim() && !locked()) { const r = $('gl').requestPointerLock(); if (r && r.catch) r.catch(() => {}); } }
document.addEventListener('pointerlockchange', () => { // Esc melepas tetikus → buka jeda
  if (!locked() && mouseAim() && me.role !== 'menu' && !me.dead && !menuOpen && !paused && document.activeElement !== $('chatIn')) setPaused(true);
});
// ---------- obrolan: Enter membuka kotak tulis, Enter lagi mengirim, Esc membatalkan
function chatLine(name, team, text) {
  const d = document.createElement('div'), n = document.createElement('b');
  n.textContent = name + ': '; if (team >= 0) n.style.color = TEAM_CSS[team];
  d.append(n, document.createTextNode(text)); $('chatLog').appendChild(d);
  setTimeout(() => d.classList.add('old'), 12000);
  while ($('chatLog').children.length > 8) $('chatLog').firstChild.remove();
  blip(900, 0.05, 'sine', 0.04);
}
function closeChat() { $('chatIn').classList.add('hidden'); $('chat').classList.remove('open'); $('chatIn').blur(); }
$('chatIn').addEventListener('keydown', (ev) => {
  ev.stopPropagation();
  if (!$('chatIn').value && /^[1-8]$/.test(ev.key)) { send({ t: 'chat', x: EMOTES[+ev.key - 1], n: pilotName() }); ev.preventDefault(); closeChat(); return; } // emote cepat
  if (ev.code === 'Enter' || ev.code === 'NumpadEnter') { const x = $('chatIn').value.trim(); if (x) send({ t: 'chat', x, n: pilotName() }); $('chatIn').value = ''; closeChat(); }
  else if (ev.code === 'Escape') { $('chatIn').value = ''; closeChat(); }
});
$('chatIn').addEventListener('blur', closeChat);
{ const el = document.createElement('div'); el.id = 'emotes'; el.textContent = 'Emote cepat — tekan angka: ' + EMOTES.map((e, i) => `${i + 1} ${e}`).join('   '); $('chat').insertBefore(el, $('chatIn')); }
addEventListener('keydown', (ev) => {
  if ((ev.code === 'Enter' || ev.code === 'NumpadEnter') && ev.target.tagName !== 'INPUT' && ev.target.tagName !== 'SELECT' && me.id && !paused) {
    ev.preventDefault(); for (const k in keys) keys[k] = false; aim.fire = false;
    $('chatIn').classList.remove('hidden'); $('chat').classList.add('open'); $('chatIn').focus(); return;
  }
  if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT') return;
  if (kc && ev.code === 'Space') { kc = null; return; } // lewati killcam
  if (!$('respawn').classList.contains('hidden') && ev.code === 'Space') { deploy(); return; }
  if (ev.code === 'KeyH' && !ev.repeat) { voiceStart(); voice.on = true; return; }
  if (ev.code === 'Escape') { if (paused) { setPaused(false); grab(); } else if (!menuOpen) setPaused(true); return; }
  if (menuOpen || paused) return;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  keys[ev.code] = true;
  const e = air.get(me.air), spec = mySpec();
  if (ev.code === 'Tab') showScore(true);
  else if (/^F(2|6|7|8|9|10)$/.test(ev.code)) { ev.preventDefault(); // tombol diagnosa kinerja: matikan satu bagian, lihat FPS
    const k = ev.code; let what = '', on;
    if (k === 'F2') { on = world.toggleTexture(); what = 'Citra satelit peta'; }
    else if (k === 'F6') { on = world.toggleBuildings(); what = 'Gedung'; }
    else if (k === 'F7') { on = world.toggleTrees(); what = 'Pohon'; }
    else if (k === 'F8') { on = !fxMeshes[0].visible; fxMeshes.forEach((m) => { m.visible = on; }); what = 'Asap/api/uap'; }
    else if (k === 'F9') { on = gfx.togglePost(); what = 'Efek pasca-proses (AO, bloom, SMAA)'; }
    else { on = gfx.toggleShadows(); what = 'Bayangan'; }
    notice(`${what}: ${on ? 'NYALA' : 'MATI'} — perhatikan FPS di kanan bawah`, 4); }
  else if (ev.code === 'KeyV') me.view = me.view === 'chase' ? 'cockpit' : 'chase';
  else if (ev.code === 'KeyC') { if (mouseAim()) aim.free = true; else look.yaw = look.pitch = 0; }
  else if (ev.code === 'KeyP') setPaused(true);
  else if (ev.code === 'KeyN' && ctrl) { sim.flap = !sim.flap; notice(sim.flap ? 'Flap TURUN' : 'Flap NAIK', 2); blip(sim.flap ? 260 : 300, 0.15, 'sine', 0.07); }
  else if ((ev.code === 'KeyB' || ev.code === 'KeyL') && ctrl) { if (sim.ground) notice('Roda tidak bisa dinaikkan di darat.'); else { sim.gear = !sim.gear; notice(sim.gear ? 'Roda pendarat TURUN' : 'Roda pendarat NAIK', 2); blip(sim.gear ? 220 : 330, 0.2, 'sine', 0.08); } }
  else if (/^Digit[1-9]$/.test(ev.code) && spec) {
    const i = +ev.code.slice(5) - 1;
    if (spec.weapons[i]) { if (allowed(i)) { me.sel = i; lock.id = 0; lock.prog = 0; } else notice(me.role === 'pilot' ? 'Misil dan bom dikendalikan kopilot.' : 'Kanon dan roket dikendalikan pilot.'); }
  } else if (ev.code === 'KeyG' && e) {
    if (!isWSO(e)) notice('Flare dikendalikan kopilot.');
    else if (flareCool <= 0 && e.d.fl > 0) { send({ t: 'flare' }); flareCool = 0.9; blip(300, 0.1, 'sawtooth'); }
  } else if (ev.code === 'KeyK' && e && e.d.ci) {
    if (me.role === 'pilot') send({ t: 'ctl' });
    else if (e.d.ct === me.id) send({ t: 'ctl' });
    else { send({ t: 'req' }); notice('Permintaan kemudi dikirim ke pilot.'); }
  } else if (ev.code === 'KeyT' && me.role === 'copilot') {
    const id = pickTarget(1e9, 0.35);
    send({ t: 'mark', tg: id }); notice(id ? 'Target ditandai untuk pilot.' : 'Penanda target dihapus.');
  }
});
addEventListener('keyup', (ev) => { keys[ev.code] = false; if (ev.code === 'KeyH') voice.on = false; if (ev.code === 'Tab') showScore(false); if (ev.code === 'KeyC') { aim.free = false; if (mouseAim()) look.yaw = look.pitch = 0; } });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; aim.fire = aim.zoom = aim.free = false; });
addEventListener('contextmenu', (ev) => { if (!menuOpen && !paused) ev.preventDefault(); });
$('gl').addEventListener('mousedown', (ev) => {
  if (menuOpen || paused) return;
  if (mouseAim()) { if (!locked()) return grab(); if (ev.button === 0) aim.fire = true; else if (ev.button === 2) aim.zoom = true; }
  else look.drag = true;
});
addEventListener('mouseup', (ev) => {
  if (ev.button === 0) aim.fire = false; else if (ev.button === 2) aim.zoom = false;
  if (look.drag && me.role === 'pilot') look.yaw = look.pitch = 0; look.drag = false;
});
addEventListener('mousemove', (ev) => {
  const k = 0.0022 * (+settings.sens || 1) * (aim.zoom ? 0.45 : 1);
  if (mouseAim() && locked()) {
    if (aim.free) { look.yaw = clamp(look.yaw - ev.movementX * k, -2.9, 2.9); look.pitch = clamp(look.pitch - ev.movementY * k, -1.2, 1.2); }
    else { aim.yaw += ev.movementX * k; aim.pitch = clamp(aim.pitch - ev.movementY * k, -1.45, 1.45); }
  } else if (look.drag) { look.yaw = clamp(look.yaw - ev.movementX * 0.005, -2.8, 2.8); look.pitch = clamp(look.pitch - ev.movementY * 0.005, -1.2, 1.2); }
});

// ---------- peran & senjata
const mySpec = () => { if (me.role === 'menu') return null; const e = air.get(me.air); return me.role === 'pilot' ? PLANES[me.plane] : e ? ALL[e.plane] : null; };
const isWSO = (e) => (e.d.ci ? me.role === 'copilot' : me.role === 'pilot');
// Kanon & roket: pilot. Misil & bom: kopilot bila ada, kalau tidak pilot.
function allowed(i) {
  const spec = mySpec(), e = air.get(me.air), w = spec && spec.weapons[i];
  if (!w) return false;
  const crewed = e ? e.d.ci : 0;
  return w.type === 'missile' || w.type === 'bomb' ? (crewed ? me.role === 'copilot' : me.role === 'pilot') : me.role === 'pilot';
}
function ammoOf(i) {
  const e = air.get(me.air);
  if (me.role === 'pilot') return localAmmo[i];
  return e ? e.d.am[i] : 0;
}
const _a = new V3(), _b = new V3(), _c = new V3(), _q = new Quat();
const camDir = new V3(), pose = { p: new V3(), q: new Quat(), fwd: new V3(), up: new V3() };
const curSpeed = () => { const e = air.get(me.air); return ctrl ? sim.speed : e ? e.d.s : 0; };
function pickTarget(range, cone) { // musuh terdekat ke arah pandang, dalam jangkauan radar hidung
  const e = air.get(me.air), team = e ? e.team : me.team;
  let best = 0, bestAng = cone;
  for (const [id, o] of air) {
    if (id === me.air || !o.d.al || (!ffa() && o.team === team)) continue;
    _a.copy(o.mesh.position).sub(pose.p);
    const d = _a.length();
    if (d > range) continue;
    _a.divideScalar(d);
    if (_a.dot(pose.fwd) < Math.cos(1.2)) continue;
    const ang = Math.acos(clamp(_a.dot(camDir), -1, 1));
    if (ang < bestAng) { bestAng = ang; best = id; }
  }
  return best;
}
function weapons(dt, spec) {
  for (let i = 0; i < cool.length; i++) cool[i] -= dt;
  flareCool -= dt;
  if (!allowed(me.sel)) { me.sel = spec.weapons.findIndex((w, i) => allowed(i)); lock.id = 0; }
  const w = spec.weapons[me.sel];
  if (!w) return;
  if (w.type === 'missile') {
    const id = pickTarget(w.lockRange, 0.3);
    if (id && id === lock.id) lock.prog = Math.min(1, lock.prog + dt / w.lockTime);
    else { lock.id = id; lock.prog = 0; }
  } else lock.id = 0;
  snd.seeker(lock.id ? (lock.prog >= 1 ? 2 : 1) : 0);
  if (!(keys.Space || aim.fire || pad.fire) || cool[me.sel] > 0 || !(ammoOf(me.sel) > 0)) return;
  if (w.type === 'missile') {
    if (lock.prog >= 1) { send({ t: 'msl', w: me.sel, tg: lock.id }); cool[me.sel] = 1.1; lock.prog = 0.4; snd.launch(); }
    return;
  }
  if (w.type === 'bomb') {
    const p = _a.copy(pose.p).addScaledVector(pose.up, -2);
    send({ t: 'fire', w: me.sel, p: p.toArray(), d: pose.fwd.toArray() });
    bombs.push({ p: p.clone(), v: pose.fwd.clone().multiplyScalar(curSpeed()), mine: true, dmg: w.dmg, radius: w.radius });
    blip(180, 0.15, 'sine', 0.1);
  } else {
    const d = _b.copy(pose.fwd).add(_c.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(w.spread * 2)).normalize();
    const p = _a.copy(pose.p).addScaledVector(pose.fwd, 8);
    send({ t: 'fire', w: me.sel, p: p.toArray(), d: d.toArray() });
    addTracer(p.clone(), d.clone().multiplyScalar(w.speed + curSpeed()), w.life, w.type === 'rocket', w.dmg);
    snd.gun(w);
  }
  if (me.role === 'pilot' && w.type !== 'gun') localAmmo[me.sel]--; // kanon tidak terbatas
  cool[me.sel] = w.interval;
}
// Isi ulang di pangkalan tim sendiri. Dogfight: cukup terbang di dalam zona. Misi realistik: harus rendah dan pelan di atas landasan.
function checkRearm(dt, spec) {
  const e = air.get(me.air), b = world.bases[e ? e.team : me.team];
  rearm.wait = Math.max(0, rearm.wait - dt); rearm.near = false;
  if (!b) return;
  rearm.dist = Math.hypot(pose.p.x - b.x, pose.p.z - b.z);
  rearm.near = rearm.dist < REARM.radius;
  const strict = cfg.mode === 'mission', speed = curSpeed();
  rearm.maxSpd = Math.max(spec.stall * 2.5, 95);
  rearm.okAlt = !strict || pose.p.y - Math.max(b.y, world.height(pose.p.x, pose.p.z)) < REARM.lowAlt;
  rearm.okSpd = !strict || speed < rearm.maxSpd;
  if (rearm.near && sim.ground && speed < 25 && rearm.wait <= 0) { send({ t: 'rearm' }); rearm.prog = 0; rearm.wait = 3; return; } // mendarat di pangkalan: langsung
  if (rearm.near && rearm.okAlt && rearm.okSpd && rearm.wait <= 0) {
    rearm.prog += dt / (strict ? 4 : 3);
    if (rearm.prog >= 1) { send({ t: 'rearm' }); rearm.prog = 0; rearm.wait = 3; }
  } else rearm.prog = Math.max(0, rearm.prog - dt);
}

// Titik jatuh bom bila dilepas sekarang (untuk bidikan bom)
const impact = new V3();
function bombImpact() {
  const p = impact.copy(pose.p), v = _b.copy(pose.fwd).multiplyScalar(curSpeed());
  for (let i = 0; i < 240; i++) { v.y -= GRAV * 0.2; p.addScaledVector(v, 0.2); if (p.y <= world.height(p.x, p.z)) break; }
  return p;
}

// ---------- simulasi terbang (hanya pemegang kemudi)
let sendAcc = 0;
const TURN = 1.3; // kelincahan semua pesawat dinaikkan 30% (belok lebih rapat, guling lebih cepat)
function fly(dt, spec) {
  const k = keys;
  const mouse = mouseAim();
  let tp = mouse ? 0 : (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
  let tr = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
  let ty = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0);
  if (pad.x || pad.y || pad.yaw) { tr = pad.x; tp = pad.y; ty = pad.yaw; }
  if (mouse && !paused) { // "instruktur": pesawat diterbangkan otomatis menuju lingkaran bidik
    const l = _a.copy(aim.dir).applyQuaternion(_q.copy(sim.q).invert()); // lokal: x kanan, y atas, -z depan
    const off = Math.acos(clamp(-l.z, -1, 1)), lx = l.x, ly = l.y, behind = l.z > 0;
    const level = clamp(_b.set(1, 0, 0).applyQuaternion(sim.q).y * 3, -1, 1);
    const m = clamp((off - 0.06) / 0.3, 0, 1); // jauh dari bidikan → miringkan ke arah bidikan; dekat → ratakan sayap
    if (!tr) tr = m * clamp(Math.atan2(lx, Math.abs(ly) + 0.12) * 1.7, -1, 1) + (1 - m) * level;
    tp = behind ? 1 : clamp(ly * 6, -1, 1);
    if (!ty) ty = clamp(lx * 3, -1, 1);
  }
  if (paused) { // pilot otomatis sederhana: sayap rata, hidung mendatar
    const rightY = _a.set(1, 0, 0).applyQuaternion(sim.q).y, f = _b.set(0, 0, -1).applyQuaternion(sim.q);
    tr = clamp(rightY * 3, -1, 1); tp = clamp(-f.y * 3, -0.6, 0.6);
  }
  const sm = Math.min(1, dt * 7);
  stick.pitch += (tp - stick.pitch) * sm; stick.roll += (tr - stick.roll) * sm; stick.yaw += (ty - stick.yaw) * sm;
  if (touchOn()) sim.thr = touch.thr;
  sim.thr = clamp(sim.thr + ((k.KeyR || (mouse && k.KeyW) ? 1 : 0) - (k.KeyF || (mouse && k.KeyS) ? 1 : 0) + pad.thr) * dt * 0.6, 0, 1);
  // Kendali: lemah saat pelan, paling lincah di kecepatan tikung, dan makin berat saat sangat cepat
  // (pesawat baling-baling paling terasa; jet modern dibantu komputer sehingga hampir tidak).
  const prop = spec.kind !== 'jet', modern = spec.eraKey === 'modern';
  // Model aerodinamika per pesawat (lihat aero.js): massa, luas sayap, CLmax, tenaga mesin dan batas G menentukan
  // kecepatan stall, kecepatan tikung, laju belok, dan berapa banyak energi hilang saat menikung.
  const af = airframe(spec), rho = rhoAt(sim.p.y), v = Math.max(sim.speed, 1);
  const mass = af ? af.m * (0.85 + 0.15 * sim.fuel) + loadKg(spec, localAmmo) : 1; // bahan bakar dan bom ikut menambah berat
  const qS = af ? 0.5 * rho * v * v * af.S : 0, clMax = af ? af.cl * (sim.flap ? 1.25 : 1) : 0;
  const stall = af ? Math.sqrt(2 * mass * GRAV / (rho * af.S * clMax)) : spec.stall * (sim.flap ? 0.82 : 1);
  sim.vs = af ? Math.sqrt(2 * mass * GRAV / (rho * af.S * af.cl)) : spec.stall; // kecepatan stall tanpa flap, dipakai untuk lepas landas/mendarat
  const stiff = 1 - (prop ? spec.stiff ?? 0.5 : modern ? 0.12 : 0.3) * clamp((sim.speed - spec.max * 0.7) / (spec.max * 0.45), 0, 1);
  const eff = clamp(sim.speed / (stall * 1.8), 0.2, 1) * stiff * (af ? clamp(af.m / mass, 0.75, 1) : loadFactor(spec, localAmmo)); // muatan berat = kurang lincah
  if (sim.flap && sim.speed > stall * 2.6) { sim.flap = false; notice('Flap dinaikkan otomatis — terlalu cepat', 2); }
  sim.thrE += clamp(sim.thr - sim.thrE, -1, 1) * Math.min(1, dt * (prop ? 2.2 : 0.7)); // mesin jet butuh waktu menaikkan putaran
  // Bahan bakar dan suhu mesin: gas penuh 14 menit (baling-baling) / 9 menit (jet); afterburner (gas > 95%) 3× lebih boros
  const ab = !prop && sim.thr > 0.95;
  sim.fuel = Math.max(0, sim.fuel - dt * (0.15 + sim.thrE) / 1.15 * (ab ? 3 : 1) / ((prop ? 14 : 9) * 60));
  sim.heat = clamp(sim.heat + dt * ((prop ? sim.thrE > 0.92 : ab) ? 1 / (prop ? 75 : 50) : -1 / 35), 0, 1);
  if (sim.heat >= 1 && !sim.hot) { sim.hot = 20; notice('MESIN KEPANASAN — tenaga turun selama 20 detik, kurangi gas!', 4); }
  if (sim.hot) { sim.hot = Math.max(0, sim.hot - dt); if (!sim.hot) sim.heat = 0.6; }
  if (!sim.fuel && !sim.noFuel) { sim.noFuel = 1; notice('BAHAN BAKAR HABIS — melayang dan mendarat di pangkalan untuk isi ulang', 6); }
  const engF = !sim.fuel || sim.eng === 2 ? 0 : (sim.hot ? 0.45 : 1) * (sim.eng ? 0.6 : 1) * (ab ? 1.15 : 1);
  const hpF = ((air.get(me.air) || { d: { hp: spec.hp } }).d.hp || 0) / spec.hp; // kerusakan: sayap rusak = guling lambat, mesin rusak = tenaga turun
  sim.dmgRoll = hpF < 0.35 ? 0.55 : 1; sim.dmgThr = hpF < 0.5 ? 0.55 + hpF * 0.9 : 1;
  const upDot = _c.set(0, 1, 0).applyQuaternion(sim.q).y; // bagian berat pesawat yang harus ditahan sayap
  let nCmd = 1, pitchRate;
  if (af) { // tongkat ditarik = faktor beban (G); sayap hanya sanggup sebanyak tekanan udara × luas × CLmax
    const nAero = qS * clMax * TURN / (mass * GRAV), nPos = Math.min(nAero, Math.min(10, af.g * TURN)), nNeg = Math.min(nAero * 0.5, 3);
    nCmd = clamp(upDot + (stick.pitch >= 0 ? stick.pitch * (nPos - upDot) : stick.pitch * (nNeg + upDot)), -nNeg, nPos);
    if (prop) nCmd = upDot + (nCmd - upDot) * stiff; // pesawat baling-baling: kemudi makin berat di kecepatan tinggi
    if (sim.gs > 1) nCmd = upDot + (nCmd - upDot) * 0.4; // pilot hampir pingsan karena G terlalu lama
    pitchRate = clamp((nCmd - upDot) * GRAV / v, -1.2, 1.2);
    sim.gs = clamp(sim.gs + dt * (nCmd > 9 ? (nCmd - 9) / 6 : -0.5), 0, 1.6); // pilot tahan sampai ±10 G; di atas 9 G pandangan pelan-pelan menggelap
    if (sim.gs > 1 && !sim.gsWarn) { sim.gsWarn = 1; notice('PANDANGAN MENGHITAM — kurangi tarikan G!', 3); } else if (sim.gs < 0.5) sim.gsWarn = 0;
  } else {
    const gMax = spec.g || (prop ? 6.5 : modern ? 9 : 7.5), gLim = gMax * GRAV / Math.max(sim.speed, 40);
    pitchRate = stick.pitch * Math.min(spec.pitch * TURN * eff, gLim * TURN);
  }
  sim.q.multiply(_q.setFromAxisAngle(AX, pitchRate * dt));
  sim.q.multiply(_q.setFromAxisAngle(AZ, (-stick.roll * spec.roll * TURN * eff * sim.dmgRoll * (sim.wing ? 0.65 : 1) - sim.wing * 0.18) * dt)); // sayap rusak: guling lebih lambat dan cenderung miring
  sim.q.multiply(_q.setFromAxisAngle(AY, -stick.yaw * spec.yaw * eff * dt));
  const rightY = _a.set(1, 0, 0).applyQuaternion(sim.q).y; // belok alami saat pesawat miring
  sim.q.premultiply(_q.setFromAxisAngle(AY, rightY * (GRAV / Math.max(sim.speed, 30)) * dt));
  const fwd = _a.set(0, 0, -1).applyQuaternion(sim.q);
  const drag = spec.acc / (spec.max * spec.max) * (sim.gear ? 1.7 : 1) * (sim.flap ? 1.6 : 1); // roda dan flap menambah hambatan
  if (sim.ground) return taxi(dt, spec, tp, tr + ty, drag);
  if (af) { // gaya dorong − hambatan (dasar + induksi karena gaya angkat) − gravitasi sepanjang lintasan
    const cl = Math.abs(nCmd) * mass * GRAV / qS, cd = af.cd0 * (sim.gear ? 1.8 : 1) * (sim.flap ? 1.5 : 1) + af.k / (TURN * TURN) * cl * cl;
    const pw = engF / (ab ? 1.15 : 1) * (sim.dmgThr || 1), T = ab ? thrust(af, v, 1, true, rho) * pw : thrust(af, v, sim.thrE * pw, false, rho);
    sim.speed += ((T - qS * cd) / mass - GRAV * fwd.y) * dt;
  } else {
    const gNow = Math.abs(pitchRate) * sim.speed / GRAV;
    sim.speed += (spec.acc * sim.thrE * engF * (sim.dmgThr || 1) - drag * sim.speed * sim.speed * (1 + 0.035 * gNow * gNow) - GRAV * fwd.y) * dt;
  }
  sim.speed = clamp(sim.speed, 12, spec.max * 1.3);
  let sink = 0;
  if (sim.speed < stall * 1.3) sink = (1 - sim.speed / (stall * 1.3)) ** 2 * 60 * Math.max(0.3, 1 - Math.abs(fwd.y)); // gaya angkat kurang: pesawat mulai turun sebelum stall penuh
  if (sim.speed < stall) { // stall: hidung jatuh, pesawat kehilangan ketinggian
    const f = 1 - sim.speed / stall;
    sink += f * 45;
    _b.crossVectors(fwd, _c.set(0, -1, 0));
    if (_b.lengthSq() > 1e-6) sim.q.premultiply(_q.setFromAxisAngle(_b.normalize(), f * 1.1 * dt));
  }
  sim.q.normalize();
  sim.p.addScaledVector(fwd, sim.speed * dt); sim.p.y -= sink * dt;
  const out = Math.hypot(sim.p.x, sim.p.z) - world.limit;
  const gh = groundAt(sim.p.x, sim.p.z), clear = sim.gear ? gearHeight(spec) : 3;
  const hs = world.hit(sim.p);
  if (hs) { crashWhy = `Kamikaze ke ${hs.n || 'bangunan'}`; send({ t: 'kami', k: hs.k, hm: hs.hm }); sim.on = false; explode(sim.p.clone(), 120); return; } // menabrak bangunan merusaknya
  if (out > 4000) return crash();
  for (const [id, o] of air) { // tabrakan dengan pesawat lain
    if (id === me.air || !o.d.al || o.d.pr) continue;
    const r = (spec.hit + ALL[o.d.pl].hit) * 0.55;
    if (o.mesh.position.distanceToSquared(sim.p) < r * r && !(air.get(me.air) || { d: {} }).d.pr) { crashWhy = `Bertabrakan dengan ${o.d.n}`; return crash(); }
  }
  if (sim.p.y < gh + clear) { // menyentuh tanah: mendarat bila syaratnya terpenuhi, kalau tidak jatuh
    const vs = fwd.y * sim.speed - sink, roll = Math.abs(_b.set(1, 0, 0).applyQuaternion(sim.q).y);
    const why = !sim.gear ? 'roda belum diturunkan' : vs < -9 ? 'turun terlalu cepat' : roll > 0.26 ? 'sayap tidak rata' : fwd.y < -0.2 ? 'hidung terlalu menukik' : sim.speed > spec.stall * 2.7 ? 'terlalu cepat' : !landable(sim.p.x, sim.p.z) ? 'permukaan tidak rata atau air' : '';
    if (why) { crashWhy = `Gagal mendarat: ${why}`; return crash(); }
    sim.ground = true; sim.p.y = gh + clear; notice(deckAt(sim.p.x, sim.p.z) !== null ? 'Mendarat di kapal induk — kait menahan pesawat. Gas penuh = ketapel lepas landas.' : 'Mendarat. Tahan X = rem roda. Tambah gas lalu arahkan bidikan ke atas untuk lepas landas.', 5); blip(140, 0.15, 'sine', 0.12);
  }
  sendState(dt);
}
function crash() { send({ t: 'crash' }); sim.on = false; explode(sim.p.clone(), 80); }
// Tinggi permukaan untuk roda: medan, atau landasan pangkalan (dianggap rata)
function baseAt(x, z) { for (const b of world.bases) if (!b.carrier && Math.hypot(x - b.x, z - b.z) < REARM.radius) return b; return null; }
// Dek kapal induk: bisa didarati (kait penahan) dan dipakai lepas landas (ketapel)
function deckAt(x, z) {
  for (const b of world.bases) { if (!b.carrier) continue; const a = b.rot * Math.PI / 180, dx = x - b.x, dz = z - b.z, lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a); if (Math.abs(lx) < 19 && Math.abs(lz) < 129) return b.y + 15.3; }
  return null;
}
function groundAt(x, z) { const dk = deckAt(x, z); if (dk !== null) return dk; const b = baseAt(x, z), h = world.height(x, z); return b ? Math.max(h, b.y + 1) : h; }
function landable(x, z) {
  if (deckAt(x, z) !== null || baseAt(x, z)) return true;
  const h = world.height(x, z); if (h < 0.5) return false; // laut
  for (const [dx, dz] of [[25, 0], [-25, 0], [0, 25], [0, -25]]) if (Math.abs(world.height(x + dx, z + dz) - h) > 2.5) return false;
  return true;
}
// Di darat: meluncur, mengerem, berbelok, dan lepas landas
function taxi(dt, spec, pitchIn, steer, drag) {
  const f = _a.set(0, 0, -1).applyQuaternion(sim.q); let yaw = Math.atan2(f.x, -f.z);
  yaw += clamp(steer, -1, 1) * 0.7 * clamp(sim.speed / 15, 0.15, 1) * dt;
  const deck = deckAt(sim.p.x, sim.p.z) !== null;
  const brake = deck && sim.thr < 0.5 ? 70 : keys.KeyX ? 18 : sim.thr < 0.05 ? 4 : 1.2; // dek: kait penahan; X ditahan = rem roda
  sim.speed = Math.max(0, sim.speed + (spec.acc * sim.thr * 0.9 + (deck && sim.thr > 0.9 ? 38 : 0) - (sim.speed > 0.2 ? brake : 0) - drag * sim.speed * sim.speed) * dt);
  const rot = sim.speed > (sim.vs || spec.stall) * 1.05 && pitchIn > 0.2 ? 0.14 : 0; // angkat hidung
  sim.q.setFromEuler(_eul.set(rot, -yaw, 0, 'YXZ'));
  sim.p.x += Math.sin(yaw) * sim.speed * dt; sim.p.z -= Math.cos(yaw) * sim.speed * dt;
  if (deck && deckAt(sim.p.x, sim.p.z) === null) { // melewati ujung dek
    if (sim.speed > (sim.vs || spec.stall) * 0.85) { sim.ground = false; sim.p.y += 1; notice('Lepas landas dari kapal induk. Naikkan roda dengan B.', 3); return sendState(dt); }
    crashWhy = 'Jatuh dari dek kapal induk'; return crash();
  }
  sim.p.y = groundAt(sim.p.x, sim.p.z) + gearHeight(spec);
  if (sim.speed > 25 && !landable(sim.p.x, sim.p.z)) { crashWhy = 'Keluar dari permukaan rata'; return crash(); }
  if (rot && sim.speed > (sim.vs || spec.stall) * 1.15) { sim.ground = false; sim.p.y += 1.5; notice('Lepas landas. Naikkan roda dengan B.', 3); }
  sendState(dt);
}
function sendState(dt) {
  sendAcc += dt;
  if (sendAcc >= 0.05) { sendAcc = 0; send({ t: 'st', p: sim.p.toArray().map((v) => Math.round(v * 10) / 10), q: sim.q.toArray().map((v) => Math.round(v * 1e4) / 1e4), s: Math.round(sim.speed * 10) / 10, th: Math.round(sim.thr * 100), gr: sim.gear ? 1 : 0 }); }
}

// ---------- efek
const HOT = (r, g, b) => new THREE.Color(r, g, b); // warna > 1 agar berpendar (bloom)
const mslGeo = new THREE.CylinderGeometry(0.4, 0.4, 5, 6); mslGeo.rotateX(Math.PI / 2);
const mslMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
const glowGeo = new THREE.SphereGeometry(1.4, 8, 6); glowGeo.translate(0, 0, 3.5);
const glowMat = new THREE.MeshBasicMaterial({ color: HOT(8, 4, 1.2), fog: false });
const bombGeo = new THREE.CapsuleGeometry(0.45, 2.2, 4, 8); bombGeo.rotateX(Math.PI / 2);
const bombMat = new THREE.MeshLambertMaterial({ color: 0x3f4a3a });
const bombs = [];
const TR_MAX = 400, tracers = [];
const trGeo = new THREE.BufferGeometry(); trGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR_MAX * 6), 3));
const trLines = new THREE.LineSegments(trGeo, new THREE.LineBasicMaterial({ color: HOT(5, 3.6, 1.2), fog: false })); trLines.frustumCulled = false; scene.add(trLines);
function addTracer(p, v, life, rocket, dmg) { if (tracers.length < TR_MAX) tracers.push({ p, v, life, rocket, dmg }); }
// Partikel lembut (asap, uap ujung sayap, jejak kondensasi): bulat berpinggiran halus, membesar dan memudar sesuai umur
// Partikel asap/uap/api: kartu 2D yang selalu menghadap kamera (billboard) bertekstur awan.
// Kualitas Sedang ke atas: diterangi matahari (sisi gelap/terang) sehingga tampak bervolume seperti War Thunder.
// Rendah/Hemat: tanpa pencahayaan dan jumlah partikel separuh. Gambar dari semua sisi tetap utuh.
const FX_HQ = !LITE && !['rendah'].includes(settings.quality);
const puffTex = (() => { // tekstur gumpalan awan + normal palsu di kanal alfa/warna
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N);
  const blobs = Array.from({ length: 9 }, (_, i) => [N / 2 + (Math.random() - 0.5) * N * 0.38, N / 2 + (Math.random() - 0.5) * N * 0.38, N * (0.16 + Math.random() * 0.14) * (i ? 1 : 1.5)]);
  for (let y = 0; y < N; y++) for (let X = 0; X < N; X++) {
    let d = 0; for (const [bx, by, br] of blobs) { const q = 1 - Math.hypot(X - bx, y - by) / br; if (q > 0) d += q * q; }
    const a = Math.min(1, d * 1.4) * (0.75 + Math.random() * 0.25), k = (y * N + X) * 4;
    img.data[k] = 255; img.data[k + 1] = 255; img.data[k + 2] = 255; img.data[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); return t;
})();
const _quad = new THREE.PlaneGeometry(1, 1);
const fxMeshes = [];
function makePuffs(max, color, size, life, rise, grow, opacity, additive = false) {
  if (!FX_HQ) max = Math.ceil(max / 2);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = _quad.index; geo.attributes.position = _quad.attributes.position; geo.attributes.uv = _quad.attributes.uv;
  const off = new Float32Array(max * 3).fill(-1e6), birth = new Float32Array(max).fill(-1e9), seed = new Float32Array(max); let i0 = 0;
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3)); geo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(birth, 1)); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = max;
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uMap: { value: puffTex }, uCol: { value: new THREE.Color(color) }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uOp: { value: opacity } }]),
    transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec3 aOff; attribute float aBirth; attribute float aSeed; uniform float uT; varying vec2 vUv; varying float vA; varying vec2 vRot;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float age = uT - aBirth; vA = clamp(1.0 - age / ${life.toFixed(2)}, 0.0, 1.0) * smoothstep(0.0, 0.12, age);
        float s = ${(size * 0.7).toFixed(2)} * (1.0 + age * ${grow.toFixed(2)}) * (0.8 + aSeed * 0.4);
        float r = aSeed * 6.28 + age * (aSeed - 0.5) * 0.6; vRot = vec2(cos(r), sin(r));
        vec4 mvPosition = modelViewMatrix * vec4(aOff + vec3(0.0, age * ${rise.toFixed(2)}, 0.0), 1.0);
        if (-mvPosition.z < s * 1.2) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } // gumpalan yang menempel di kamera tidak digambar: mencegah ratusan lapisan layar penuh
        mvPosition.xy += mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * position.xy * s;
        vUv = uv; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uCol; uniform vec3 uSun; uniform float uOp; varying vec2 vUv; varying float vA; varying vec2 vRot;
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float a = texture2D(uMap, vUv).a * vA * uOp; if (a < 0.01) discard;
        vec3 col = uCol;
        ${FX_HQ && !additive ? `vec2 p = vUv * 2.0 - 1.0; vec3 n = normalize(vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))) + 0.2)); // bola palsu: sisi menghadap matahari terang, bawah gelap
        vec3 sv = normalize((viewMatrix * vec4(uSun, 0.0)).xyz); col *= 0.55 + 0.6 * max(dot(n, sv), 0.0) + 0.15 * p.y;` : ''}
        gl_FragColor = vec4(col, a);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh); fxMeshes.push(mesh);
  return {
    add(p, t, jit = 0) { off[i0 * 3] = p.x + (Math.random() - 0.5) * jit; off[i0 * 3 + 1] = p.y + Math.random() * jit; off[i0 * 3 + 2] = p.z + (Math.random() - 0.5) * jit; birth[i0] = t; seed[i0] = Math.random(); i0 = (i0 + 1) % max; dirty = true; },
    update(t) { mat.uniforms.uT.value = t; if (gfx.sunDir) mat.uniforms.uSun.value.copy(gfx.sunDir); if (dirty) { geo.attributes.aOff.needsUpdate = geo.attributes.aBirth.needsUpdate = geo.attributes.aSeed.needsUpdate = true; dirty = false; } },
  };
  var dirty = false;
}
const smokeFx = makePuffs(1800, 0x8e8e8e, 13, 8, 9, 0.55, 0.55);
const vaporFx = makePuffs(1400, 0xffffff, 3.2, 1.4, 0, 1.2, 0.5); // uap di ujung sayap saat menikung tajam
const contrailFx = makePuffs(2400, 0xf4f6fa, 5, 14, 0, 0.35, 0.35); // jejak kondensasi di ketinggian
const fireFx = makePuffs(900, HOT(3.2, 1.5, 0.45), 10, 1.1, 8, 2.4, 0.9, true); // bola api ledakan
const darkFx = makePuffs(1200, 0x3b3733, 18, 7, 7, 0.8, 0.65); // asap hitam ledakan
let fxT = 0;
const blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.visible = false; scene.add(m); return m; })();
let lowN = 0, jsMs = 0, rMs = 0, hfN = 0, hfT = performance.now(); const fpsEl = document.createElement('div'); fpsEl.id = 'fpsHud'; document.body.appendChild(fpsEl); renderer.info.autoReset = false;
function puff(p, t, jit = 0) { smokeFx.add(p, t, jit); }
const FL_MAX = 120, flares = [];
const flGeo = new THREE.BufferGeometry(); flGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FL_MAX * 3), 3));
const flPts = new THREE.Points(flGeo, new THREE.PointsMaterial({ color: HOT(8, 6, 2.5), size: 5, fog: false, depthWrite: false })); flPts.frustumCulled = false; scene.add(flPts);
const booms = [], boomGeo = new THREE.SphereGeometry(1, 14, 10);
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function explode(p, size) {
  const m = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: HOT(6, 2.6, 0.6), transparent: true, depthWrite: false, fog: false }));
  m.position.copy(p); scene.add(m); booms.push({ m, t: 0, size });
  const n = Math.min(28, 3 + size / 5), jit = Math.max(3, size * 0.6); // bola api + asap hitam yang mengembang
  for (let i = 0; i < n; i++) { fireFx.add(p, fxT, jit); darkFx.add(p, fxT + 0.15, jit * 1.2); }
  { const d = p.distanceTo(camera.position); if (d < 700 && gfx.shake) gfx.shake((1 - d / 700) * Math.min(1, size / 40)); } // getaran lensa
  if (size > 30) { const d = p.distanceTo(camera.position); if (d < 7000) snd.boom((1 - d / 7000) ** 2 * Math.min(1, size / 90)); }
}
const wrecks = [], wreckGeo = [new THREE.BoxGeometry(5, 0.4, 1.6), new THREE.BoxGeometry(1.4, 1.2, 4.5), new THREE.BoxGeometry(2.4, 1.6, 0.4)], wreckMat = new THREE.MeshLambertMaterial({ color: 0x2a2826 });
function wreck(p, vel) {
  if (p.distanceTo(camera.position) > 6000) return;
  const v0 = vel || new V3();
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(wreckGeo[i % 3], wreckMat); m.position.copy(p); scene.add(m);
    wrecks.push({ m, v: new V3((Math.random() - 0.5) * 50, Math.random() * 25, (Math.random() - 0.5) * 50).addScaledVector(v0, 0.6), s: new V3(Math.random() * 6, Math.random() * 6, Math.random() * 6), t: 0, fire: i < 2 });
  }
}
function updateWrecks(t, dt) {
  for (let i = wrecks.length - 1; i >= 0; i--) {
    const w = wrecks[i]; w.t += dt; w.v.y -= 9.8 * dt; w.v.multiplyScalar(1 - 0.15 * dt); w.m.position.addScaledVector(w.v, dt);
    w.m.rotation.x += w.s.x * dt; w.m.rotation.y += w.s.y * dt; w.m.rotation.z += w.s.z * dt;
    if (w.fire && Math.random() < 0.7) { fireFx.add(w.m.position, t, 1.2); darkFx.add(w.m.position, t + 0.2, 2); } else if (Math.random() < 0.3) smokeFx.add(w.m.position, t, 1);
    const gy = world.height(w.m.position.x, w.m.position.z);
    if (w.m.position.y < gy || w.t > 9) { if (w.fire && w.m.position.y < gy + 5) explode(w.m.position, 12); scene.remove(w.m); wrecks.splice(i, 1); }
  }
}
let smokeAcc = 0, fireAcc = 0;
function effects(dt, t) {
  let n = 0; const tp = trGeo.attributes.position;
  smokeAcc += dt; const doSmoke = smokeAcc > 0.04; if (doSmoke) smokeAcc = 0;
  for (let i = tracers.length - 1; i >= 0; i--) {
    const b = tracers[i]; b.life -= dt;
    const stepLen = b.v.length() * dt;
    if (solids.length && b.p.y < world.height(b.p.x, b.p.z) + 320 && b.p.distanceToSquared(camera.position) < 9e6) { // hanya peluru dekat tanah/gedung // titik tumbukan tepat (BVH), lalu debu & percikan api
      bulletRay.set(b.p, _c.copy(b.v).divideScalar(stepLen / dt)); bulletRay.far = stepLen;
      const hit = bulletRay.intersectObjects(solids, false)[0];
      if (hit) {
        b.p.copy(hit.point); const s = world.hit(_a.copy(hit.point).addScaledVector(bulletRay.ray.direction, 2));
        if (s && b.dmg) send({ t: 'bhit', k: s.k, dmg: b.dmg, hm: s.hm });
        if (b.rocket) explode(b.p.clone(), 30);
        else { for (let k = 0; k < 3; k++) darkFx.add(b.p, t - 4, 1.5); fireFx.add(b.p, t - 0.5, 0.8); } // debu kecil + percikan
        b.life = 0; tracers.splice(i, 1); continue;
      }
    }
    b.p.addScaledVector(b.v, dt);
    const s = world.hit(b.p), ground = b.p.y < world.height(b.p.x, b.p.z);
    if (s || ground) { // mengenai bangunan atau tanah
      if (s && b.dmg) send({ t: 'bhit', k: s.k, dmg: b.dmg, hm: s.hm });
      if (s || b.rocket) explode(b.p.clone(), b.rocket ? 30 : 5); else puff(b.p, t);
      b.life = 0;
    }
    if (b.life <= 0) { tracers.splice(i, 1); continue; }
    tp.setXYZ(n * 2, b.p.x, b.p.y, b.p.z); tp.setXYZ(n * 2 + 1, b.p.x - b.v.x * 0.035, b.p.y - b.v.y * 0.035, b.p.z - b.v.z * 0.035); n++;
    if (b.rocket && doSmoke) puff(b.p, t);
  }
  trGeo.setDrawRange(0, n * 2); tp.needsUpdate = true;
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];
    if (!b.mesh) { b.mesh = new THREE.Mesh(bombGeo, bombMat); scene.add(b.mesh); }
    b.v.y -= GRAV * dt; b.p.addScaledVector(b.v, dt);
    b.mesh.position.copy(b.p); b.mesh.quaternion.setFromUnitVectors(_a.set(0, 0, -1), _b.copy(b.v).normalize());
    if (b.p.y > world.height(b.p.x, b.p.z) && !world.hit(b.p)) continue;
    explode(b.p.clone(), 110); for (let j = 0; j < 10; j++) puff(b.p, t, 40);
    if (b.mine) for (const { s, d } of world.near(b.p, b.radius)) send({ t: 'bhit', k: s.k, dmg: Math.round(b.dmg * (1 - d / b.radius)), hm: s.hm });
    scene.remove(b.mesh); bombs.splice(i, 1);
  }
  const now = performance.now();
  for (const m of msl.values()) {
    m.mesh.position.copy(m.p).addScaledVector(m.d, m.s * Math.min(0.2, (now - m.t) / 1000));
    m.mesh.quaternion.setFromUnitVectors(_a.set(0, 0, -1), m.d);
    if (doSmoke) puff(m.mesh.position, t);
  }
  if (doSmoke) for (const o of air.values()) { // kerusakan terlihat: asap tipis → asap tebal → terbakar
    if (!o.d.al || o.d.bt === 3) continue; const f = o.d.hp / ALL[o.plane].hp;
    if (f < 0.7 && (f < 0.45 || Math.random() < 0.4)) (f < 0.45 ? darkFx : smokeFx).add(o.mesh.position, t, f < 0.45 ? 3 : 0); // rusak berat: asap hitam
    if (f < 0.25 && Math.random() < 0.5) explode(_c.copy(o.mesh.position).clone(), 4 + Math.random() * 4);
  }
  fireAcc += dt; if (fireAcc > 0.12) { fireAcc = 0; for (const f of world.fires) puff(f, t, 30); } // asap bangunan hancur
  for (const o of air.values()) { // uap ujung sayap (tikungan tajam) dan jejak kondensasi (di atas 7 km)
    if (!o.d.al || o.d.bt === 3 || !o.mesh.visible) continue;
    const sp0 = ALL[o.plane], mine = o === air.get(me.air) && ctrl, half = sp0.vis.span * 0.48;
    const g = mine ? Math.abs(fd.g || 1) : 1, fast = o.d.s > (sp0.kind === 'jet' ? 230 : 150);
    const wing = g > 4.5 && fast, high = o.mesh.position.y > 7000;
    if (!wing && !high) continue;
    for (const sx of [-1, 1]) {
      _c.set(sx * half, 0, sp0.vis.len * 0.1).applyQuaternion(o.mesh.quaternion).add(o.mesh.position);
      if (wing && Math.random() < 0.8) vaporFx.add(_c, t, 0.6);
      if (high && Math.random() < 0.5) { _c.set(sx * half * 0.3, -0.5, sp0.vis.len * 0.6).applyQuaternion(o.mesh.quaternion).add(o.mesh.position); contrailFx.add(_c, t, 0.8); }
    }
  }
  if (t - solidsAt > 3) { solidsAt = t; solids = world.solids ? world.solids() : []; } // daftar permukaan diperbarui tiap 3 dtk
  updateWrecks(t, dt);
  fxT = t; fireFx.update(t, dt); darkFx.update(t, dt); smokeFx.update(t, dt); vaporFx.update(t, dt); contrailFx.update(t, dt);
  const fp = flGeo.attributes.position; n = 0;
  for (let i = flares.length - 1; i >= 0; i--) {
    const f = flares[i]; f.life -= dt;
    if (f.life <= 0) { flares.splice(i, 1); continue; }
    f.v.y -= GRAV * dt; f.v.multiplyScalar(1 - dt * 0.8); f.p.addScaledVector(f.v, dt);
    if (n < FL_MAX) fp.setXYZ(n++, f.p.x, f.p.y, f.p.z);
  }
  flGeo.setDrawRange(0, n); fp.needsUpdate = true;
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i]; b.t += dt; const k = b.t / 0.9;
    if (k >= 1) { scene.remove(b.m); b.m.material.dispose(); booms.splice(i, 1); continue; }
    b.m.scale.setScalar(b.size * (0.2 + k)); b.m.material.opacity = 1 - k;
  }
}

// ---------- suara (lihat sound.js)
const snd = createSound(settings);
const initAudio = () => snd.init(), blip = snd.blip, noise = snd.noise;

// ---------- papan skor & catatan
function feed(parts) {
  const d = document.createElement('div');
  for (const [text, team] of parts) { const s = document.createElement('span'); s.textContent = text; if (team >= 0) s.style.color = TEAM_CSS[team]; d.appendChild(s); }
  $('feed').prepend(d);
  setTimeout(() => d.remove(), 7000);
  while ($('feed').children.length > 6) $('feed').lastChild.remove();
}
function showScore(on) {
  const box = $('score'); box.classList.toggle('hidden', !on);
  if (!on || !snap) return;
  box.textContent = '';
  const h = document.createElement('div'); h.style.marginBottom = '8px';
  h.textContent = `${MAPS[cfg.map].name} · ${MODES[cfg.mode]} · Biru ${snap.sc[0]} – Merah ${snap.sc[1]}`;
  const tb = document.createElement('table');
  const head = tb.insertRow(); for (const t of ['Pilot', 'Pesawat', 'Kopilot', 'Jatuhkan', 'Gugur']) { const th = document.createElement('th'); th.textContent = t; head.appendChild(th); }
  for (const d of snap.pl.filter((p) => p.bt !== 2).sort((a, b) => a.tm - b.tm || b.k - a.k)) {
    const r = tb.insertRow(); r.style.color = TEAM_CSS[d.tm];
    for (const t of [d.n + (d.i === me.id ? ' (Anda)' : ''), ALL[d.pl].name, d.cn || '—', d.k, d.d]) r.insertCell().textContent = t;
  }
  box.append(h, tb);
}

// ---------- HUD
const HG = '#7dffa0', _s = new V3();
function toScreen(v) {
  _s.copy(v).applyMatrix4(camera.matrixWorldInverse);
  if (_s.z > -1) return null;
  _s.applyMatrix4(camera.projectionMatrix);
  return [(_s.x * 0.5 + 0.5) * W, (-_s.y * 0.5 + 0.5) * H];
}
function text(s, x, y, color = HG, align = 'left', size = 14) {
  g2.font = `${size}px ui-monospace, Consolas, monospace`; g2.textAlign = align;
  g2.fillStyle = '#000a'; g2.fillText(s, x + 1, y + 1); g2.fillStyle = color; g2.fillText(s, x, y);
}
function bar(x, y, w, h, f, color) { g2.fillStyle = '#0008'; g2.fillRect(x, y, w, h); g2.fillStyle = color; g2.fillRect(x, y, w * clamp(f, 0, 1), h); g2.strokeStyle = '#ffffff55'; g2.strokeRect(x + 0.5, y + 0.5, w, h); }
const line = (x1, y1, x2, y2) => { g2.moveTo(x1, y1); g2.lineTo(x2, y2); };
// Pita vertikal (kecepatan / ketinggian) dengan kotak nilai
function tape(x, cy, half, value, step, ppu, side, label) {
  g2.save(); g2.beginPath(); g2.rect(x - 70, cy - half, 140, half * 2); g2.clip();
  g2.strokeStyle = HG; g2.lineWidth = 1.5; g2.beginPath(); line(x, cy - half, x, cy + half);
  const first = Math.ceil((value - half / ppu) / step) * step;
  for (let v = first; v <= value + half / ppu; v += step) {
    if (v < 0) continue;
    const y = cy - (v - value) * ppu, major = Math.round(v / step) % 2 === 0;
    line(x, y, x + side * (major ? 12 : 6), y);
    if (major) text(String(v), x + side * 16, y + 4, HG, side > 0 ? 'left' : 'right', 11);
  }
  g2.stroke(); g2.restore();
  g2.fillStyle = '#001a08cc'; g2.strokeStyle = HG; const bx = side > 0 ? x - 74 : x + 6;
  g2.fillRect(bx, cy - 13, 68, 26); g2.strokeRect(bx + 0.5, cy - 13 + 0.5, 68, 26);
  text(String(Math.round(value)), bx + 62, cy + 6, HG, 'right', 17);
  text(label, x + side * 4, cy - half - 6, HG, side > 0 ? 'left' : 'right', 11);
}
function headingTape(cx, y, hdg) {
  const ppd = 4, halfW = 150, names = { 0: 'U', 90: 'T', 180: 'S', 270: 'B' };
  g2.save(); g2.beginPath(); g2.rect(cx - halfW, y - 26, halfW * 2, 40); g2.clip();
  g2.strokeStyle = HG; g2.lineWidth = 1.5; g2.beginPath();
  for (let d = Math.ceil((hdg - 40) / 5) * 5; d <= hdg + 40; d += 5) {
    const x = cx + (d - hdg) * ppd, v = ((d % 360) + 360) % 360;
    line(x, y, x, y - (v % 10 === 0 ? 9 : 5));
    if (v % 30 === 0) text(names[v] || String(v / 10).padStart(2, '0'), x, y - 13, HG, 'center', 12);
  }
  g2.stroke(); g2.restore();
  g2.strokeStyle = HG; g2.beginPath(); line(cx, y + 2, cx - 6, y + 11); line(cx, y + 2, cx + 6, y + 11); g2.stroke();
  text(String(Math.round(hdg) % 360).padStart(3, '0') + '°', cx, y + 26, HG, 'center', 14);
}
// Tangga pitch + garis cakrawala, ikut miring sesuai roll (hanya tampilan kokpit lurus ke depan)
function pitchLadder(cx, cy) {
  const ppd = H / camera.fov, pd = fd.pitch * 180 / Math.PI;
  g2.save(); g2.beginPath(); g2.rect(cx - 210, cy - 190, 420, 380); g2.clip();
  g2.translate(cx, cy); g2.rotate(-fd.roll); g2.translate(0, pd * ppd);
  g2.strokeStyle = HG; g2.lineWidth = 1.5;
  for (let a = -90; a <= 90; a += 5) {
    if (Math.abs(a - pd) > 22) continue;
    const y = -a * ppd; g2.beginPath();
    if (a === 0) { line(-200, y, -40, y); line(40, y, 200, y); }
    else {
      const w = a % 10 === 0 ? 70 : 38; g2.setLineDash(a < 0 ? [7, 5] : []);
      line(-w - 30, y, -30, y); line(30, y, w + 30, y); line(-w - 30, y, -w - 30, y + (a > 0 ? 7 : -7)); line(w + 30, y, w + 30, y + (a > 0 ? 7 : -7));
    }
    g2.stroke(); g2.setLineDash([]);
    if (a !== 0 && a % 10 === 0) { g2.font = '11px ui-monospace, monospace'; g2.fillStyle = HG; g2.textAlign = 'right'; g2.fillText(String(a), -w0(a), y + 4); g2.textAlign = 'left'; g2.fillText(String(a), w0(a), y + 4); }
  }
  g2.restore();
  // penunjuk kemiringan (bank)
  g2.save(); g2.translate(cx, cy); g2.strokeStyle = HG; g2.lineWidth = 1.5; g2.beginPath();
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const r = a * Math.PI / 180, l = a % 30 === 0 ? 14 : 8; line(Math.sin(r) * 200, -Math.cos(r) * 200, Math.sin(r) * (200 + l), -Math.cos(r) * (200 + l)); }
  g2.stroke(); g2.rotate(-fd.roll); g2.beginPath(); g2.moveTo(0, -198); g2.lineTo(-7, -184); g2.lineTo(7, -184); g2.closePath(); g2.stroke(); g2.restore();
}
const w0 = () => 106;
function gauge(x, y, r, frac, label, value) { // instrumen jarum (kokpit PD II)
  g2.fillStyle = '#0c0f12'; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.fill();
  g2.strokeStyle = '#c9c2a8'; g2.lineWidth = 2; g2.beginPath(); g2.arc(x, y, r, 0, 7);
  for (let i = 0; i <= 10; i++) { const a = -3.93 + i * 0.471; line(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7), x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2)); }
  const a = -3.93 + clamp(frac, 0, 1) * 4.71; line(x, y, x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10)); g2.stroke(); g2.lineWidth = 1;
  text(label, x, y + r * 0.45, '#c9c2a8', 'center', 10); text(value, x, y - r * 0.3, '#f1ead0', 'center', 12);
}
function horizonBall(x, y, r) {
  g2.save(); g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.clip();
  g2.translate(x, y); g2.rotate(-fd.roll); const off = clamp(fd.pitch * 180 / Math.PI * (r / 40), -r, r);
  g2.fillStyle = '#3f79b8'; g2.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3); g2.fillStyle = '#6b4a2b'; g2.fillRect(-r * 2, off, r * 4, r * 3);
  g2.strokeStyle = '#fff'; g2.beginPath(); line(-r, off, r, off); g2.stroke(); g2.restore();
  g2.strokeStyle = '#ffd76a'; g2.lineWidth = 2; g2.beginPath(); line(x - r * 0.6, y, x - r * 0.2, y); line(x + r * 0.2, y, x + r * 0.6, y); g2.stroke(); g2.lineWidth = 1;
  g2.strokeStyle = '#c9c2a8'; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.stroke();
}

// Kokpit: rangka kanopi, pelindung silau, panel instrumen, layar MFD (jet) atau kaca bidik reflektor (PD II)
function drawCockpit(jet, k) {
  const cx = W / 2, cy = H / 2, top = H * 0.8;
  const metal = g2.createLinearGradient(0, 0, W, 0); metal.addColorStop(0, '#1b2026'); metal.addColorStop(0.5, '#39424b'); metal.addColorStop(1, '#1b2026');
  g2.lineCap = 'round'; g2.strokeStyle = metal; g2.lineWidth = 26 * k; // rangka kanopi
  g2.beginPath(); g2.moveTo(W * 0.13, top); g2.quadraticCurveTo(W * 0.27, H * 0.3, W * 0.37, -20); g2.moveTo(W * 0.87, top); g2.quadraticCurveTo(W * 0.73, H * 0.3, W * 0.63, -20); g2.stroke();
  if (!jet) { g2.lineWidth = 16 * k; g2.beginPath(); g2.moveTo(W * 0.3, H * 0.13); g2.quadraticCurveTo(cx, H * 0.03, W * 0.7, H * 0.13); g2.stroke(); }
  g2.strokeStyle = '#ffffff14'; g2.lineWidth = 3 * k; g2.beginPath(); g2.moveTo(W * 0.125, top); g2.quadraticCurveTo(W * 0.265, H * 0.3, W * 0.365, -20); g2.stroke();
  g2.lineCap = 'butt';
  if (jet) { // kaca HUD dan penyangganya
    g2.fillStyle = 'rgba(120,255,170,0.035)'; g2.strokeStyle = 'rgba(150,255,190,0.22)'; g2.lineWidth = 2;
    g2.beginPath(); g2.roundRect(cx - 235 * k, cy - 215 * k, 470 * k, 430 * k, 14 * k); g2.fill(); g2.stroke();
    g2.strokeStyle = '#20262c'; g2.lineWidth = 9 * k; g2.beginPath(); g2.moveTo(cx - 235 * k, cy + 215 * k); g2.lineTo(cx - 190 * k, top - 20); g2.moveTo(cx + 235 * k, cy + 215 * k); g2.lineTo(cx + 190 * k, top - 20); g2.stroke();
  } else { // kaca bidik reflektor
    g2.fillStyle = 'rgba(255,200,120,0.05)'; g2.strokeStyle = 'rgba(255,220,170,0.3)'; g2.lineWidth = 2;
    g2.beginPath(); g2.roundRect(cx - 80 * k, cy - 95 * k, 160 * k, 170 * k, 8 * k); g2.fill(); g2.stroke();
    g2.fillStyle = '#1a1f24'; g2.fillRect(cx - 26 * k, cy + 75 * k, 52 * k, top - cy - 75 * k);
  }
  // pelindung silau + panel
  const dash = g2.createLinearGradient(0, H * 0.7, 0, H); dash.addColorStop(0, '#0a0d10'); dash.addColorStop(0.25, '#161b20'); dash.addColorStop(1, '#0b0e11');
  g2.fillStyle = dash; g2.beginPath(); g2.moveTo(0, H); g2.lineTo(0, top); g2.quadraticCurveTo(cx, H * 0.69, W, top); g2.lineTo(W, H); g2.fill();
  g2.strokeStyle = '#3b444d'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(0, top); g2.quadraticCurveTo(cx, H * 0.69, W, top); g2.stroke();
  g2.fillStyle = jet ? '#1d2329' : '#2a2620'; g2.strokeStyle = '#000'; g2.beginPath(); g2.roundRect(cx - 500 * k, H - 196 * k, 1000 * k, 230 * k, 18 * k); g2.fill(); g2.stroke();
  g2.fillStyle = '#6f7880'; for (const sx of [-1, 1]) for (const y of [H - 184 * k, H - 14 * k]) { g2.beginPath(); g2.arc(cx + sx * 486 * k, y, 3 * k, 0, 7); g2.fill(); }
  if (jet) for (const sx of [-1, 1]) { // layar MFD
    const x = cx + sx * 345 * k - 105 * k, y = H - 188 * k, w = 210 * k, h = 176 * k;
    g2.fillStyle = '#2b333b'; g2.beginPath(); g2.roundRect(x - 9 * k, y - 9 * k, w + 18 * k, h + 18 * k, 8 * k); g2.fill();
    g2.fillStyle = '#03100a'; g2.fillRect(x, y, w, h);
    g2.fillStyle = '#59636c'; for (let i = 0; i < 5; i++) { g2.fillRect(x + 22 * k + i * 38 * k, y - 7 * k, 14 * k, 4 * k); g2.fillRect(x + 22 * k + i * 38 * k, y + h + 3 * k, 14 * k, 4 * k); }
  }
  g2.lineWidth = 1;
}

function drawHUD(dt, tsec) {
  g2.clearRect(0, 0, W, H);
  if (endT > 0 && !menuOpen) { endT -= dt; text(endText, W / 2, H * 0.2, '#ffd76a', 'center', 24); }
  if (snap && snap.dm && !menuOpen) { // deathmatch: skor perorangan
    const d = snap.dm, mine = air.get(me.id), k = mine ? mine.d.k : 0;
    const x = W / 2, bw = 190, tp = d.top || [];
    g2.fillStyle = '#0d141bcc'; g2.fillRect(x - bw - 40, 6, bw * 2 + 80, 30);
    text(tp[0] ? `1. ${tp[0][0].slice(0, 14)}  ${tp[0][1]}` : '1. —', x - 44, 27, '#ffd76a', 'right', 15);
    text(tp[1] ? `2. ${tp[1][0].slice(0, 14)}  ${tp[1][1]}` : '2. —', x + 44, 27, '#d7dde3', 'left', 15);
    text(mmss(d.left), x, 27, '#fff', 'center', 15);
    text(`DEATHMATCH · Anda ${k}/${d.goal}`, x, 52, '#ffd76a', 'center', 12);
  } else if (snap && cfg.mode === 'boss' && !menuOpen) { // bos dinosaurus: batang nyawa bos
    const x = W / 2, bw = 420, bo = snap.bo || { city: 100, left: 0 }, f = bo.city / 100;
    g2.fillStyle = '#0d141bcc'; g2.fillRect(x - bw / 2 - 6, 6, bw + 12, 30); g2.fillStyle = f > 0.5 ? '#2f8f4e' : f > 0.25 ? '#c98a1c' : '#a8281f'; g2.fillRect(x - bw / 2, 12, bw * f, 18);
    text(`KOTA UTUH ${bo.city}% · ${bo.left} dinosaurus · ${mmss(snap.left)}`, x, 27, '#fff', 'center', 14);
    let yy = 52; for (const o of air.values()) { if (o.d.bt !== 3 || !o.d.al) continue; const hf = clamp(o.d.hp / ALL[o.plane].hp, 0, 1); // nyawa tiap dinosaurus
      g2.fillStyle = '#0d141bcc'; g2.fillRect(x - 110, yy - 11, 220, 14); g2.fillStyle = '#a8281f'; g2.fillRect(x - 108, yy - 9, 216 * hf, 10); text(o.d.n, x, yy, '#fff', 'center', 10); yy += 17; }
  } else if (snap && cfg.mode === 'race' && rings.length && !menuOpen) { // balapan
    const mine = air.get(me.air), cp = mine ? mine.d.cp : me.cp | 0, x = W / 2; if (mine && me.role === 'pilot') me.cp = cp;
    const order = [...air.values()].sort((a, b) => b.d.cp - a.d.cp), pos = mine ? order.indexOf(mine) + 1 : 0;
    g2.fillStyle = '#0d141bcc'; g2.fillRect(x - 250, 6, 500, 30);
    text(`CINCIN ${cp}/${rings.length}`, x - 60, 27, '#7dffb0', 'right', 15); text(mmss(snap.left), x, 27, '#fff', 'center', 15);
    text(pos ? `POSISI ${pos}/${order.length}` : '', x + 60, 27, '#ffd76a', 'left', 15);
    if (order[0]) text(`terdepan: ${order[0].d.n} (${order[0].d.cp})`, x, 52, '#ffd76a', 'center', 12);
    ringGroup.children.forEach((m, i) => { m.visible = i >= cp; m.material.color.setHex(i === cp ? 0x40ff80 : 0xffffff); m.material.opacity = i === cp ? 0.95 : 0.3; });
    const nx = rings[cp];
    if (nx) { const sc = toScreen(nx), d = nx.distanceTo(pose.p); if (sc) text(`◯ CINCIN ${cp + 1} · ${(d / 1000).toFixed(1)} km`, clamp(sc[0], 120, W - 120), clamp(sc[1] - RACE.radius * 0 - 14, 80, H - 80), '#7dffb0', 'center', 15); else text('◯ cincin berikutnya di belakang Anda — putar balik', x, 90, '#7dffb0', 'center', 14); }
  } else if (snap && snap.fg && !menuOpen) { // rebut bendera: batang poin 0–100 tiap tim
    const x = W / 2, bw = 200, p = snap.fg.pts;
    g2.fillStyle = '#0d141bcc'; g2.fillRect(x - bw - 36, 6, bw * 2 + 72, 30);
    g2.fillStyle = '#1b4fa8'; g2.fillRect(x - 34 - bw * p[0] / 100, 12, bw * p[0] / 100, 18);
    g2.fillStyle = '#a8281f'; g2.fillRect(x + 34, 12, bw * p[1] / 100, 18);
    text(`BIRU ${p[0]}`, x - 40, 27, '#fff', 'right', 14); text(`${p[1]} MERAH`, x + 40, 27, '#fff', 'left', 14);
    text(mmss(snap.fg.left), x, 27, '#ffd76a', 'center', 14);
  } else if (snap && snap.kl && !menuOpen) { // penghitung pesawat dijatuhkan tiap tim
    if (snap.left && !snap.mi) text(mmss(snap.left), W / 2, 52, '#ffd76a', 'center', 13);
    const x = W / 2, bw = 92;
    g2.fillStyle = '#1b4fa8cc'; g2.fillRect(x - bw - 2, 6, bw, 30); g2.fillStyle = '#a8281fcc'; g2.fillRect(x + 2, 6, bw, 30);
    text('BIRU', x - bw + 6, 26, '#cfe0ff', 'left', 11); text(String(snap.kl[0]), x - 12, 29, '#fff', 'right', 22);
    text('MERAH', x + bw - 4, 26, '#ffd5d0', 'right', 11); text(String(snap.kl[1]), x + 12, 29, '#fff', 'left', 22);
  }
  const spec = mySpec(), e = air.get(me.air);
  if (!spec || menuOpen) return;
  const blink = Math.floor(tsec * 4) % 2 === 0, cx = W / 2, cy = H / 2;
  if (me.dead) {
    text(killedBy, cx, cy - 10, '#ff6a5a', 'center', 26);
    text(me.role === 'pilot' ? 'Menu akan terbuka…' : 'Menunggu pilot terbang kembali (Esc = jeda / keluar)', cx, cy + 22, '#fff', 'center', 15);
    return;
  }
  const team = e ? e.team : me.team, crewed = e ? e.d.ci : 0;
  const cockpit = me.view === 'cockpit', jet = spec.kind === 'jet', straight = Math.abs(look.yaw) < 0.02 && Math.abs(look.pitch) < 0.02;
  const speed = curSpeed(), alt = pose.p.y, agl = alt - world.height(pose.p.x, pose.p.z);
  const hdg = (Math.atan2(pose.fwd.x, -pose.fwd.z) * 180 / Math.PI + 360) % 360;
  const thr = ctrl ? sim.thr : e ? e.d.th / 100 : 0, hp = e ? e.d.hp : spec.hp;
  const mach = speed / (340.3 - 0.0041 * Math.min(alt, 11000));

  const k = Math.min(W / 1280, H / 760);
  if (cockpit) drawCockpit(jet, k);

  // target, penanda, kunci
  for (const [id, o] of air) {
    if (id === me.air || !o.d.al) continue;
    const s = toScreen(o.mesh.position); if (!s) continue;
    const dm = ffa(), dist = o.mesh.position.distanceTo(pose.p), foe = dm || o.team !== team, c = dm ? '#ff5a4d' : TEAM_CSS[o.team];
    if (foe && dist > (TOD_SPOT[cfg.tod] || 99999)) continue; // waktu memengaruhi permainan: pagi/sore/malam musuh baru terlihat dari dekat
    g2.strokeStyle = c; g2.lineWidth = foe ? 1.5 : 1;
    if (o.d.bt === 2) { g2.beginPath(); g2.moveTo(s[0], s[1] - 13); g2.lineTo(s[0] + 13, s[1] + 10); g2.lineTo(s[0] - 13, s[1] + 10); g2.closePath(); g2.stroke(); }
    else g2.strokeRect(s[0] - 11, s[1] - 11, 22, 22);
    text(`${o.d.n} ${(dist / 1000).toFixed(1)} km`, s[0], s[1] - 17, c, 'center', 11);
    if (e && e.d.mk === id) { g2.strokeStyle = '#ffd76a'; g2.lineWidth = 2; g2.beginPath(); g2.arc(s[0], s[1], 20, 0, 7); g2.stroke(); text('TARGET', s[0], s[1] + 34, '#ffd76a', 'center', 11); }
    if (id === lock.id) {
      const full = lock.prog >= 1; g2.strokeStyle = full ? '#ff4030' : '#ffe14a'; g2.lineWidth = 2;
      g2.beginPath(); g2.moveTo(s[0], s[1] - 19); g2.lineTo(s[0] + 19, s[1]); g2.lineTo(s[0], s[1] + 19); g2.lineTo(s[0] - 19, s[1]); g2.closePath(); g2.stroke();
      if (full) text('KUNCI — TEMBAK', s[0], s[1] + 34, '#ff4030', 'center', 12);
      else { g2.beginPath(); g2.arc(s[0], s[1], 26, -1.57, -1.57 + lock.prog * 6.28); g2.stroke(); }
    }
    g2.lineWidth = 1;
  }
  for (const l of world.labels) {
    const d = l.pos.distanceTo(pose.p); if (!l.tgt && d > 7000) continue;
    const s = toScreen(l.pos); if (!s) continue;
    s[0] = clamp(s[0], 130, W - 130);
    if (l.s.dead) text(`✕ ${l.n} (hancur)`, s[0], s[1], '#ffffff88', 'center', 11);
    else if (l.tgt && cfg.mode === 'mission') { text(`◆ SASARAN: ${l.n} ${(d / 1000).toFixed(1)} km`, s[0], s[1], '#ffd76a', 'center', 12); }
    else text('▾ ' + l.n, s[0], s[1], '#ffffffcc', 'center', 11);
  }
  const myBase = world.bases[team];
  if (myBase) { // pangkalan sendiri: tempat isi ulang
    const s = toScreen(myBase.pos);
    if (s) { s[0] = clamp(s[0], 130, W - 130); text(`✚ ISI ULANG: ${myBase.n} ${(rearm.dist / 1000).toFixed(1)} km`, s[0], s[1], '#7fe3ff', 'center', 12); }
    if (rearm.dist < 2500 && ctrl) {
      const y0 = H * 0.66;
      if (rearm.wait > 3) text(`Isi ulang berikutnya dalam ${Math.ceil(rearm.wait)} dtk`, cx, y0, '#7fe3ff', 'center', 14);
      else if (!rearm.near) text(`Masuk ke lingkaran pangkalan untuk isi ulang (${Math.round(rearm.dist - REARM.radius)} m lagi)`, cx, y0, '#7fe3ff', 'center', 14);
      else if (!rearm.okAlt || !rearm.okSpd) text(`Isi ulang: mendarat (L = roda), atau terbang rendah di atas landasan — tinggi < ${REARM.lowAlt} m ${rearm.okAlt ? '✓' : '✗'}   kecepatan < ${Math.round(rearm.maxSpd * 3.6)} km/j ${rearm.okSpd ? '✓' : '✗'}`, cx, y0, '#ffe14a', 'center', 14);
      else { text('MENGISI ULANG…', cx, y0, '#7fe3ff', 'center', 15); bar(cx - 110, y0 + 8, 220, 10, rearm.prog, '#7fe3ff'); }
    }
  }
  if (cfg.mode === 'mission' && snap && snap.mi) {
    const ms = MAPS[cfg.map].mission, mi = snap.mi;
    text(`MISI · Tim ${TEAM_NAME[ms.atk]} menyerang · sisa waktu ${Math.floor(mi.left / 60)}:${String(mi.left % 60).padStart(2, '0')}`, cx, 54, '#ffd76a', 'center', 13);
    text(mi.tg.map(([n, p]) => `${n}: ${p ? p + '%' : 'HANCUR'}`).join('   '), cx, 71, '#ffe9a8', 'center', 12);
  }

  const fg = cfg.mode === 'ctf' && snap ? snap.fg : null;
  if (fg) { // rebut bendera
    const hold = air.get(fg.h), site = world.labels.find((l) => l.s.k === 'L' + fg.k);
    if (hold) { // pangkalan tujuan pembawa bendera
      const hb = world.bases[hold.team], mineFlag = fg.h === me.air;
      if (hb && mineFlag) { const bp = _c.set(hb.x, hb.y + 150, hb.z), s = toScreen(bp), d = Math.hypot(hb.x - pose.p.x, hb.z - pose.p.z); if (s) text(`▼ BAWA KE PANGKALAN ${(d / 1000).toFixed(1)} km`, clamp(s[0], 120, W - 120), clamp(s[1], 90, H - 90), '#7dffb0', 'center', 15); }
    }
    if (hold) {
      text(fg.h === me.air ? '⚑ ANDA MEMBAWA BENDERA — poin lawan terus berkurang; bawa ke pangkalan untuk −25' : `⚑ Bendera dibawa ${hold.d.n} (Tim ${TEAM_NAME[hold.team]})`, cx, 71, fg.h === me.air ? '#fff' : TEAM_CSS[hold.team], 'center', 13);
      if (fg.h !== me.air) { const s = toScreen(hold.mesh.position); if (s) text('⚑', s[0], s[1] - 30, '#ffd76a', 'center', 22); }
    } else if (site) {
      const d = Math.hypot(site.pos.x - pose.p.x, site.pos.z - pose.p.z), s = toScreen(site.pos);
      text(fg.wait ? `⚑ Bendera muncul di ${site.n} dalam ${fg.wait} dtk` : `⚑ Bendera di ${site.n} — sentuh tiang cahaya untuk mengambil`, cx, 71, '#ffe9a8', 'center', 13);
      if (s) text(`⚑ BENDERA ${(d / 1000).toFixed(1)} km`, clamp(s[0], 100, W - 100), s[1] - 18, '#ffd76a', 'center', 14);
    }
  }
  // bidikan
  const w = spec.weapons[me.sel];
  const fpm = toScreen(_a.copy(pose.p).addScaledVector(fd.ok ? _b.copy(fd.vel).normalize() : pose.fwd, 1000));
  if (w && w.type === 'bomb') { // bidikan bom: titik jatuh bila dilepas sekarang
    const s = toScreen(bombImpact());
    if (s) { g2.strokeStyle = '#ffd76a'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(s[0], s[1], 14, 0, 7); line(s[0] - 22, s[1], s[0] + 22, s[1]); line(s[0], s[1] - 22, s[0], s[1] + 22); if (fpm) line(fpm[0], fpm[1], s[0], s[1]); g2.stroke(); g2.lineWidth = 1; text('TITIK JATUH BOM', s[0], s[1] + 38, '#ffd76a', 'center', 11); }
    else text('Bidikan bom: turunkan pandangan / hidung', cx, H * 0.62, '#ffd76a', 'center', 12);
  } else if (me.role === 'pilot') {
    const s = toScreen(_a.copy(pose.p).addScaledVector(pose.fwd, 700));
    if (s) { g2.strokeStyle = cockpit && !jet ? '#ffb347' : HG; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(s[0], s[1], cockpit && !jet ? 46 : 9, 0, 7); line(s[0] - 16, s[1], s[0] - 5, s[1]); line(s[0] + 5, s[1], s[0] + 16, s[1]); line(s[0], s[1] - 16, s[0], s[1] - 5); g2.moveTo(s[0] + 1.5, s[1]); g2.arc(s[0], s[1], 1.5, 0, 7); g2.stroke(); g2.lineWidth = 1; }
  }
  if (mouseAim()) { // lingkaran bidik: ke sinilah pesawat akan terbang
    const s = toScreen(_a.copy(pose.p).addScaledVector(aim.dir, 3000));
    if (s) { g2.strokeStyle = '#ffffffdd'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(s[0], s[1], 15, 0, 7); g2.moveTo(s[0] + 2, s[1]); g2.arc(s[0], s[1], 2, 0, 7); g2.stroke(); g2.lineWidth = 1; }
    if (!locked() && !paused) text('Klik layar untuk mengendalikan pesawat', cx, cy + 70, '#fff', 'center', 16);
  }
  const gw = spec.weapons.find((x) => x.type === 'gun');
  if (gw && me.role === 'pilot') for (const [id, o] of air) { // titik tembak-depan: arahkan bidikan kanon ke lingkaran ini
    if (id === me.air || !o.d.al || (!ffa() && o.team === team)) continue;
    let dist = o.mesh.position.distanceTo(pose.p); if (dist > 1300) continue;
    const bs = gw.speed + speed;
    for (let i = 0; i < 2; i++) { _a.copy(o.mesh.position).addScaledVector(o.vel, dist / bs); dist = _a.distanceTo(pose.p); }
    const s = toScreen(_a), t0 = toScreen(o.mesh.position);
    if (s) { g2.strokeStyle = '#ffe14a'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(s[0], s[1], 7, 0, 7); if (t0) { g2.moveTo(t0[0], t0[1]); g2.lineTo(s[0], s[1]); } g2.stroke(); g2.lineWidth = 1; }
  }
  { // garis kecepatan di tepi layar saat menukik / sangat cepat
    const sp = sim.on ? sim.speed : 0, k = Math.max(0, Math.min(1, (sp - 170) / 110));
    if (k > 0 && !cockpit) { g2.strokeStyle = `rgba(255,255,255,${0.16 * k})`; g2.lineWidth = 1.5; g2.beginPath(); const R = Math.hypot(W, H) / 2;
      for (let i = 0; i < 26; i++) { const a = (i * 2.399 + tsec * 0.7 * ((i % 3) + 1)) % 6.283, r0 = R * (0.62 + ((i * 37 + tsec * 900) % 100) / 400), r1 = r0 + 40 + 90 * k; line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); }
      g2.stroke(); g2.lineWidth = 1; }
  }
  if (killMark > 0) { killMark -= dt; const k = 14 + (0.9 - killMark) * 30; g2.strokeStyle = `rgba(255,60,50,${Math.min(1, killMark * 2)})`; g2.lineWidth = 4; g2.beginPath(); line(cx - k, cy - k, cx + k, cy + k); line(cx + k, cy - k, cx - k, cy + k); g2.stroke(); g2.lineWidth = 1; }
  if (hitMark > 0) { hitMark -= dt; g2.strokeStyle = '#fff'; g2.lineWidth = 2; g2.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) line(cx + a * 8, cy + b * 8, cx + a * 18, cy + b * 18); g2.stroke(); g2.lineWidth = 1; }
  if (hurt > 0) { hurt -= dt; g2.fillStyle = `rgba(255,30,20,${hurt * 0.5})`; g2.fillRect(0, 0, W, H); }

  // instrumen terbang
  if (cockpit && !jet) { // PD II: panel jarum
    const gy = H - 92 * k, r = 46 * k, gap = r * 2.5;
    gauge(cx - gap * 2, gy, r, speed / (spec.max * 1.3), 'KM/J', String(Math.round(speed * 3.6)));
    gauge(cx - gap, gy, r, (alt % 1000) / 1000, 'TINGGI m', String(Math.round(alt)));
    horizonBall(cx, gy, r);
    gauge(cx + gap, gy, r, hdg / 360, 'KOMPAS', String(Math.round(hdg)).padStart(3, '0') + '°');
    gauge(cx + gap * 2, gy, r, thr, 'GAS', Math.round(thr * 100) + '%');
    text(`NAIK/TURUN ${fd.vs >= 0 ? '+' : ''}${fd.vs.toFixed(0)} m/s    G ${fd.g.toFixed(1)}    HP ${hp}/${spec.hp}`, cx, gy - r - 12, hp < spec.hp * 0.35 ? '#ff6a5a' : '#c9c2a8', 'center', 12);
  } else if (cockpit) { // jet: HUD lengkap di kaca
    if (straight) pitchLadder(cx, cy);
    if (fpm) { g2.strokeStyle = HG; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(fpm[0], fpm[1], 7, 0, 7); line(fpm[0] - 20, fpm[1], fpm[0] - 7, fpm[1]); line(fpm[0] + 7, fpm[1], fpm[0] + 20, fpm[1]); line(fpm[0], fpm[1] - 7, fpm[0], fpm[1] - 14); g2.stroke(); g2.lineWidth = 1; }
    const tx = 190 * k;
    tape(cx - tx, cy, 110 * k, speed * 3.6, 25, 1.6, -1, 'KM/J');
    tape(cx + tx, cy, 110 * k, alt, 50, 0.8, 1, 'TINGGI m');
    headingTape(cx, cy - 170 * k, hdg);
    const lx = cx - tx - 30, ly = cy + 140 * k;
    text(`G  ${fd.g.toFixed(1)}`, lx, ly, fd.g > 7 ? '#ff4030' : HG, 'left', 13);
    text(`M  ${mach.toFixed(2)}`, lx, ly + 17, HG, 'left', 13);
    text(`α  ${fd.aoa.toFixed(1)}°`, lx, ly + 34, fd.aoa > 12 ? '#ffe14a' : HG, 'left', 13);
    const rx2 = cx + tx + 30;
    text(`VS ${fd.vs >= 0 ? '+' : ''}${fd.vs.toFixed(0)}`, rx2, ly, HG, 'right', 13);
    text(`R  ${agl < 1500 ? Math.round(agl) : '----'}`, rx2, ly + 17, agl < 150 ? '#ff4030' : HG, 'right', 13);
    text(`GAS ${Math.round(thr * 100)}%${thr > 0.9 ? ' AB' : ''}`, rx2, ly + 34, HG, 'right', 13);
  } else { // orang ketiga: ringkas, seperti game arkade
    const x = 16, y = 66, rows = [['KEC', `${Math.round(speed * 3.6)} km/j`], ['TINGGI', `${Math.round(alt)} m`], ['GAS', `${Math.round(thr * 100)}%${jet && thr > 0.9 ? ' AB' : ''}`], ['ARAH', String(Math.round(hdg) % 360).padStart(3, '0') + '°'], ['G', fd.g.toFixed(1)]];
    g2.fillStyle = '#0008'; g2.beginPath(); g2.roundRect(x - 8, y - 18, 178, rows.length * 22 + 10, 6); g2.fill();
    rows.forEach(([a, b], i) => { text(a, x, y + i * 22, '#b9c8d4', 'left', 12); text(b, x + 160, y + i * 22, i === 1 && agl < 200 ? '#ff6a5a' : '#fff', 'right', 15); });
  }

  // radar, HP, gas, senjata — di layar MFD bila kokpit jet
  const inMfd = cockpit && jet;
  const tch = touchOn() && !inMfd; // layar sentuh: radar, nyawa, dan senjata di tengah bawah supaya tidak tertutup tombol
  const rx = inMfd ? cx - 345 * k : tch ? W / 2 : 100, ry = inMfd ? H - 100 * k : tch ? H - 62 : H - 110, rr = inMfd ? 78 * k : tch ? 52 : 82, range = 8000, hr = hdg * Math.PI / 180, ch = Math.cos(hr), sh = Math.sin(hr);
  if (!(cockpit && !jet)) {
    g2.fillStyle = '#04140a99'; g2.beginPath(); g2.arc(rx, ry, rr, 0, 7); g2.fill();
    g2.strokeStyle = '#8dffb066'; g2.beginPath(); g2.arc(rx, ry, rr, 0, 7); g2.moveTo(rx + rr / 2, ry); g2.arc(rx, ry, rr / 2, 0, 7); line(rx, ry - rr, rx, ry + rr); line(rx - rr, ry, rx + rr, ry); g2.stroke();
  }
  const dot = (p, color, size) => { if (cockpit && !jet) return; const dx = p.x - pose.p.x, dz = p.z - pose.p.z; let x = (dx * ch + dz * sh) / range * rr, y = (dx * sh - dz * ch) / range * rr; const l = Math.hypot(x, y); if (l > rr - 3) { x *= (rr - 3) / l; y *= (rr - 3) / l; } g2.fillStyle = color; g2.fillRect(rx + x - size / 2, ry - y - size / 2, size, size); };
  if (cfg.mode === 'race' && rings[me.cp | 0]) dot(rings[me.cp | 0], '#40ff80', 8);
  if (cfg.mode === 'mission') for (const l of world.labels) if (l.tgt && !l.s.dead) dot(l.pos, '#ffd76a', 7);
  if (myBase) dot(myBase.pos, '#7fe3ff', 7);
  if (fg) { const hold = air.get(fg.h), site = world.labels.find((l) => l.s.k === 'L' + fg.k); if (hold && fg.h !== me.air) dot(hold.mesh.position, '#ffd76a', 9); else if (!hold && site) dot(site.pos, '#ffd76a', 9); }
  for (const [id, o] of air) if (id !== me.air && o.d.al) dot(o.mesh.position, o.d.bt === 3 && ALL[o.plane].walk ? '#ffb020' : ffa() ? '#ff5a4d' : TEAM_CSS[o.team], o.d.bt === 2 || ALL[o.plane].walk ? 6 : 4);
  let threat = false;
  for (const m of msl.values()) {
    dot(m.mesh.position, '#ffe14a', 3); if (m.tg !== me.air) continue; threat = true;
    const v = _a.copy(m.mesh.position).sub(camera.position), dist = v.length(); v.applyQuaternion(_q.copy(camera.quaternion).invert()); // arah misil relatif pandangan
    const an = Math.atan2(v.x, v.y), R = Math.min(W, H) * 0.3, ax = W / 2 + Math.sin(an) * R, ay = H / 2 - Math.cos(an) * R;
    g2.save(); g2.translate(ax, ay); g2.rotate(an); g2.fillStyle = v.z > 0 ? '#ff4030' : '#ffb020'; g2.beginPath(); g2.moveTo(0, -16); g2.lineTo(11, 8); g2.lineTo(-11, 8); g2.closePath(); g2.fill(); g2.restore();
    text(`MISIL ${(dist / 1000).toFixed(1)} km${v.z > 0 ? ' · BELAKANG' : ''}`, ax, ay + 28, '#ff4030', 'center', 12);
  }
  if (!(cockpit && !jet)) text('radar 8 km', rx, inMfd ? ry - rr - 4 : ry + rr + 14, '#8dffb099', 'center', 10);
  if (!(cockpit && !jet)) {
    const bx = inMfd ? cx - 125 : tch ? W / 2 - 120 : 200, by = inMfd ? H - 96 * k : tch ? H - 150 : H - 78;
    text('HP', bx, by - 5, HG, 'left', 12); bar(bx + 34, by - 16, 170, 12, hp / spec.hp, hp < spec.hp * 0.35 ? '#ff4a3a' : '#5fe07a'); text(`${hp}`, bx + 212, by - 5, HG, 'left', 12);
    text('GAS', bx, by + 17, HG, 'left', 12); bar(bx + 34, by + 6, 170, 12, thr, '#f2b33d'); text(`${Math.round(thr * 100)}%`, bx + 212, by + 17, HG, 'left', 12);
    if (spec.crew === 2) {
      const who = !crewed ? 'kursi kopilot kosong' : ctrl ? 'KEMUDI: ANDA' : `KEMUDI: ${me.role === 'pilot' ? 'KOPILOT' : 'PILOT'}`;
      text(`${me.role === 'pilot' ? 'PILOT' : 'KOPILOT'} · ${who}${crewed && me.role === 'pilot' ? ' · kopilot: ' + e.d.cn : ''}`, inMfd ? cx : bx, by + 42, ctrl ? HG : '#ffd76a', inMfd ? 'center' : 'left', 12);
    }
  }
  // senjata
  const wxr = inMfd ? cx + 345 * k + 96 * k : tch ? W / 2 + 160 : W - 20, lh = inMfd ? 19 : 20;
  let wy = inMfd ? H - 160 * k : tch ? H - 188 : H - 34 - spec.weapons.length * 20;
  spec.weapons.forEach((wp, i) => {
    const ok = allowed(i), sel = i === me.sel;
    if (tch && !sel) return; // layar sentuh: hanya senjata terpilih
    text(`${sel ? '▶' : ' '} ${i + 1} ${inMfd ? wp.name.slice(0, 16) : wp.name}  ${wp.type === 'gun' ? '∞' : ok || !e ? ammoOf(i) : e.d.am[i]}${ok || inMfd ? '' : me.role === 'pilot' ? '  (kopilot)' : '  (pilot)'}`, wxr, wy, !ok ? '#8dffb066' : sel ? '#fff' : HG, 'right', inMfd ? 12 : 13);
    wy += lh;
  });
  if (spec.flares) text(`  G Flare  ${e ? e.d.fl : spec.flares}${e && !isWSO(e) && !inMfd ? '  (kopilot)' : ''}`, wxr, wy, e && !isWSO(e) ? '#8dffb066' : HG, 'right', inMfd ? 12 : 13);
  // peringatan
  const warn = [];
  if (threat) { warn.push(['MISIL MENGEJAR — LEPAS FLARE (G) DAN MENGHINDAR', '#ff4030']); if (blink) blip(880, 0.08); }
  if (ctrl && !sim.ground && sim.speed < (sim.vs || spec.stall) * 1.1) warn.push(['STALL — TAMBAH GAS, TURUNKAN HIDUNG', '#ffe14a']);
  if (agl < 220 && pose.fwd.y < -0.05) warn.push(['TARIK NAIK', '#ff4030']);
  if (Math.hypot(pose.p.x, pose.p.z) > world.limit) warn.push(['KELUAR AREA TEMPUR — PUTAR BALIK', '#ffe14a']);
  if (e && e.d.pr) warn.push(['perlindungan sesaat setelah muncul', '#9fd0ff']);
  if (e && e.d.rq && me.role === 'pilot') warn.push(['Kopilot meminta kemudi — tekan K untuk menyerahkan', '#ffd76a']);
  if (ctrl && sim.gs > 0.3) { g2.fillStyle = `rgba(0,0,0,${Math.min(0.85, (sim.gs - 0.3) * 0.9)})`; g2.fillRect(0, 0, W, H); } // G berlebih: pandangan menggelap
  if (ctrl) text(`BBM ${Math.round(sim.fuel * 100)}%${(mySpec() || {}).kind === 'jet' && sim.thr > 0.95 ? ' · AFTERBURNER' : ''} · SUHU MESIN ${Math.round(sim.heat * 100)}%${sim.hot ? ' KEPANASAN' : ''}${sim.eng ? (sim.eng === 2 ? ' · MESIN MATI' : ' · MESIN RUSAK') : ''}${sim.wing ? ' · SAYAP RUSAK' : ''}`, 16, H - 36, sim.fuel < 0.15 || sim.heat > 0.8 || sim.eng || sim.wing ? '#ff7a6a' : '#8ea3b5', 'left', 12);
  if (ctrl) text(`[B] RODA: ${sim.gear ? 'TURUN' : 'NAIK'}${sim.ground ? ' (DARAT)' : ''}   [N] FLAP: ${sim.flap ? 'TURUN' : 'NAIK'}${sim.ground ? '   [X] REM' : ''}`, 16, H - 18, sim.gear || sim.flap ? '#7fe3ff' : '#8ea3b5', 'left', 12);
  if (ctrl && sim.gear && !sim.ground) warn.push([`RODA TURUN — mendarat: di bawah ${Math.round((sim.vs || spec.stall) * 2.7 * 3.6)} km/j, turun pelan, sayap rata`, '#9fd0ff']);
  if (ctrl && sim.ground) warn.push([`DI DARAT · tahan X = rem roda · ${Math.round(sim.speed * 3.6)} km/j · lepas landas di atas ${Math.round((sim.vs || spec.stall) * 1.15 * 3.6)} km/j`, '#9fd0ff']);
  if (paused && ctrl) warn.push(['JEDA — pilot otomatis menjaga pesawat tetap mendatar', '#9fd0ff']);
  if (noteT > 0) { noteT -= dt; warn.push([noteText, '#fff']); }
  warn.forEach(([t, c], i) => { if (c !== '#ff4030' || blink) text(t, cx, H * 0.27 + i * 24, c, 'center', 16); });
}

// ---------- putaran utama
const camQ = new Quat(), _off = new V3(), camVel = new V3(), focus = new V3(), camPos = new V3(), _eul = new THREE.Euler();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const tA = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000), tsec = now / 1000; last = now;
  if (dt <= 0) return;
  const spec = mySpec(), e = air.get(me.air), active = me.role !== 'menu' && !me.dead && !!spec;
  if (me.dead && me.role === 'pilot' && !menuOpen && !kc && now - me.deadAt > 3000) { setPaused(false); openRespawn(); }
  const vt = [...voice.talk].filter(([, t]) => now - t < 400).map(([id]) => '🔊 ' + ((air.get(id) || { d: {} }).d.n || 'Pemain ' + id));
  $('voiceInd').textContent = (voice.on ? '🎙 Anda bicara…\n' : '') + vt.join('\n');

  const was = ctrl;
  ctrl = active && (now - me.spawnT < 600 || !e ? me.role === 'pilot' : e.d.ct === me.id);
  if (ctrl && !sim.on && e) { sim.p.copy(e.mesh.position); sim.q.copy(e.mesh.quaternion); sim.speed = e.d.s; sim.thr = sim.thrE = e.d.th / 100; sim.on = true; sim.gear = !!e.d.gr; sim.ground = false; stick.pitch = stick.roll = stick.yaw = 0; }
  if (!ctrl) sim.on = false;
  if (active && was !== ctrl && e && e.d.ci && now - me.spawnT > 1000) notice(ctrl ? 'Anda memegang kemudi.' : 'Kemudi berpindah ke rekan Anda.');
  if (ctrl && sim.on) fly(dt, spec);

  // semua pesawat: haluskan menuju posisi terkini; perbesar yang jauh agar mudah terlihat
  for (const [id, o] of air) {
    const mine = id === me.air && me.role !== 'menu';
    if (mine && ctrl && sim.on) { o.mesh.position.copy(sim.p); o.mesh.quaternion.copy(sim.q); }
    else {
      _a.copy(o.p).addScaledVector(o.vel, Math.min(0.25, (now - o.t) / 1000));
      o.mesh.position.lerp(_a, 1 - Math.exp(-14 * dt)); o.mesh.quaternion.slerp(o.q, 1 - Math.exp(-12 * dt));
    }
    o.mesh.visible = !!o.d.al && !(mine && (me.view === 'cockpit' || me.dead));
    o.mesh.scale.setScalar(mine || !settings.bigFar || o.d.bt === 3 ? 1 : clamp(o.mesh.position.distanceTo(camera.position) / 1200, 1, 2.5)); // hanya pesawat yang diperbesar dari jauh; dinosaurus & meriam tetap ukuran asli
    if (o.mesh.userData.mixer && o.mesh.visible) o.mesh.userData.mixer.update(dt * (o.d.s > 0 || !ALL[o.plane].walk ? 1 : 0.3)); // animasi dinosaurus
    const th = mine && ctrl ? sim.thr : o.d.th / 100;
    if (o.mesh.userData.setLod) o.mesh.userData.setLod(id !== me.air && o.mesh.position.distanceToSquared(camera.position) > (aim.zoom ? 9e6 : 6.4e5)); // jauh: model ringan
    if (o.mesh.userData.animate) o.mesh.userData.animate(dt, { throttle: th, gearDown: !!(mine && ctrl ? sim.gear : o.d.gr) }); // baling-baling, afterburner, roda (lihat planes/_base.js)
  }
  recordKc(now);

  // kamera
  if (me.role !== 'menu' && ((ctrl && sim.on) || e)) {
    if (!me.dead) { if (ctrl && sim.on) { pose.p.copy(sim.p); pose.q.copy(sim.q); } else { pose.p.copy(e.mesh.position); pose.q.copy(e.mesh.quaternion); } }
    pose.fwd.set(0, 0, -1).applyQuaternion(pose.q); pose.up.set(0, 1, 0).applyQuaternion(pose.q);
    const hy = Math.atan2(pose.fwd.x, -pose.fwd.z), hpit = Math.asin(clamp(pose.fwd.y, -1, 1));
    if (!mouseAim() || aim.sync) { aim.yaw = hy; aim.pitch = hpit; aim.sync = false; } // keyboard: kamera mengikuti hidung pesawat
    aim.dir.set(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch));
    const lookQ = _q.copy(pose.q).multiply(new Quat().setFromAxisAngle(AY, look.yaw)).multiply(new Quat().setFromAxisAngle(AX, look.pitch));
    if (me.view === 'cockpit' && !me.dead) {
      camera.quaternion.copy(lookQ); camQ.copy(lookQ);
      camera.position.copy(pose.p).add(_off.set(0, spec.vis.rad * 1.1, me.role === 'copilot' ? 0.5 : -spec.vis.len * 0.14).applyQuaternion(pose.q));
    } else {
      // Kamera kejar dengan cakrawala rata: tidak ikut berguling bersama pesawat, sehingga tidak memusingkan
      const level = mouseAim() || settings.levelCam;
      if (level) lookQ.setFromEuler(_eul.set(aim.pitch + look.pitch, -aim.yaw + look.yaw, 0, 'YXZ'));
      camQ.slerp(lookQ, 1 - Math.exp(-(mouseAim() ? 14 : level ? 4 : 7) * dt)); camera.quaternion.copy(camQ);
      const d = spec.vis.len * 2.2 + 8;
      camPos.copy(pose.p).add(_off.set(0, d * 0.17, d).applyQuaternion(camQ));
      camera.position.copy(camPos);
    }
    const fov = aim.zoom ? 28 : 65 + Math.max(0, Math.min(10, ((sim.on ? sim.speed : 0) - 150) / 30)); // FOV melebar saat menukik/kecepatan tinggi
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
    const gh = world.height(camera.position.x, camera.position.z) + 2; if (camera.position.y < gh) camera.position.y = gh;
    focus.copy(pose.p);
    // data terbang untuk HUD
    if (!me.dead) {
      fd.vel.copy(pose.p).sub(fd.prev).divideScalar(dt); fd.prev.copy(pose.p);
      if (fd.ok && fd.vel.length() < 1500) {
        const sp = Math.max(curSpeed(), 20), k = Math.min(1, dt * 4);
        const right = _a.set(1, 0, 0).applyQuaternion(pose.q);
        fd.pitch = Math.asin(clamp(pose.fwd.y, -1, 1)); fd.roll = Math.atan2(-right.y, pose.up.y);
        fd.vs += (fd.vel.y - fd.vs) * k;
        const acc = _b.copy(fd.vel).sub(fd.pv || fd.vel).divideScalar(dt); acc.y += GRAV;
        fd.g += (clamp(acc.dot(pose.up) / GRAV, -4, 12) - fd.g) * Math.min(1, dt * 2.5);
        fd.aoa += (clamp(14 * Math.abs(fd.g) * (spec.stall / sp) ** 2, 0, 25) - fd.aoa) * k;
      }
      (fd.pv || (fd.pv = new V3())).copy(fd.vel); fd.ok = true;
    }
    camVel.copy(pose.fwd).multiplyScalar(curSpeed());
  } else {
    const a = tsec * 0.05, h0 = world.height(0, 0);
    camera.position.set(Math.sin(a) * 3200, Math.max(1100, h0 + 1000), Math.cos(a) * 3200);
    camera.lookAt(0, h0 + 100, 0);
    focus.set(0, h0, 0); camVel.set(0, 0, 0);
  }
  if (kc) playKc(now);
  camera.updateMatrixWorld(true);
  camera.getWorldDirection(camDir);

  const fg = snap && cfg.mode === 'ctf' ? snap.fg : null, fl = fg && world.labels.find((l) => l.s.k === 'L' + fg.k);
  flagBeam.visible = !!(fl && !fg.h && !fg.over); if (flagBeam.visible) flagBeam.position.set(fl.pos.x, fl.pos.y + 1100, fl.pos.z);
  if (active && !menuOpen && !paused) weapons(dt, spec);
  if (active && ctrl) checkRearm(dt, spec); else rearm.near = false;
  effects(dt, tsec);
  snd.engine(spec, ctrl ? sim.thr : e ? e.d.th / 100 : 0.6, active ? curSpeed() : 0, active && !menuOpen, me.view === 'cockpit');
  if (!active || paused) snd.seeker(0);
  world.detail = gfx.detail; world.treeMax = gfx.trees; world.updateDetail(dt, camera.position); world.cullTrees(camera.position); world.animate(dt);
  readPad(performance.now());
  $('touch').classList.toggle('hidden', !(touchOn() && !menuOpen && me.role !== 'menu')); if (touchOn()) $('tThrFill').style.height = (sim.on ? sim.thr : touch.thr) * 100 + '%';
  fpsN++; fpsT += dt; if (fpsT > 1.5) { const fps = fpsN / fpsT; fpsN = fpsT = 0; if (!menuOpen && !paused) { if (fps < 45 && gfx.dyn > 0.5) gfx.setDyn(gfx.dyn - 0.1); else if (fps > 58 && gfx.dyn < 1) gfx.setDyn(gfx.dyn + 0.05);
      // resolusi sudah minimum tapi masih < 25 FPS dan prosesor tidak sibuk → kartu grafis kewalahan: matikan efek satu per satu
      if (fps < 25 && gfx.dyn <= 0.55 && jsMs + rMs < 30 && gfx.degrade) { lowN++; if (lowN >= 2) { lowN = 0; const what = gfx.degrade(); if (what) notice('Grafis diturunkan otomatis: ' + what, 4); } } else lowN = 0; } } // resolusi otomatis
  gfx.update(dt, focus, camVel);
  if (sim.on && !me.dead) { // bayangan kontak lembut di bawah pesawat saat terbang rendah / mendarat
    const gy = world.height(sim.p.x, sim.p.z), agl = sim.p.y - gy; blob.visible = agl < 80;
    if (blob.visible) { blob.position.set(sim.p.x, gy + 0.25, sim.p.z); const vs = (PLANES[selPlane] || {}).vis || {}, s = (vs.span || vs.len || 11) * (1 + agl / 60); blob.scale.set(s, s, 1); blob.material.opacity = 0.5 * (1 - agl / 80); }
  } else blob.visible = false;
  const tB = performance.now(); renderer.info.reset(); gfx.render(); const tC = performance.now(); jsMs = jsMs * 0.9 + (tB - tA) * 0.1; rMs = rMs * 0.9 + (tC - tB) * 0.1;
  { // penghitung FPS di pojok kanan bawah (+ jumlah langkah gambar & segitiga untuk diagnosa)
    const nowF = performance.now(); hfN++; if (nowF - hfT > 500) { const f = Math.round(hfN * 1000 / (nowF - hfT)); hfN = 0; hfT = nowF; const i = renderer.info.render;
      fpsEl.textContent = `${f} FPS · ${i.calls} gambar · ${(i.triangles / 1e6).toFixed(2)} jt segitiga · logika ${jsMs.toFixed(0)} ms · gambar ${rMs.toFixed(0)} ms`; fpsEl.style.color = f >= 45 ? '#6ee7a0' : f >= 25 ? '#f6c453' : '#ff6b5e'; }
  }
  drawHUD(dt, tsec);
}

buildMenu();
connect();
requestAnimationFrame(frame);
window.__skywar = { me, sim, air, world, keys, settings, bombs, fd, aim, send, explode, smokeFx, V3, applySettings, get snap() { return snap; } }; // untuk pengujian
