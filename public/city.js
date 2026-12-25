// Taharica City — kota fiksi yang seluruhnya dibangkitkan program: medan, tekstur tanah (jalan, taman, ladang),
// dan gedung beragam bentuk (menara bertingkat, kaca melengkung, meruncing, kembar, podium, apartemen, rumah).
// Semuanya deterministik agar semua pemain melihat kota yang sama.
import * as THREE from 'three';

const P = 160, RC = 3300, SUB = 1100; // jarak antar jalan, radius kota, lebar pinggiran
export const AIRPORTS = [[-6500, -1500], [6500, -1500]];
const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnoise(x, z) { // value noise halus
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = (t) => t * t * (3 - 2 * t);
  const a = hash(i, j, 7), b = hash(i + 1, j, 7), c = hash(i, j + 1, 7), d = hash(i + 1, j + 1, 7);
  return a + (b - a) * s(u) + (c - a) * s(v) + (a - b - c + d) * s(u) * s(v);
}
const riverZ = (x) => 1500 + 500 * Math.sin(x / 1300);

// ---------- medan
export function elev(x, z) {
  const dr = Math.abs(z - riverZ(x));
  if (dr < 110 || z > 7300) return -5; // sungai dan laut
  let h = 14;
  const r = Math.hypot(x, z);
  if (r > 4800) h += (r - 4800) * 0.075 * (0.35 + vnoise(x / 1400, z / 1400)) * sstep(500, -2500, z); // perbukitan di utara
  h += (vnoise(x / 300, z / 300) - 0.5) * 3 * sstep(RC + SUB, RC + SUB + 800, r);
  for (const [ax, az] of AIRPORTS) h = 14 + (h - 14) * sstep(1300, 2600, Math.hypot(x - ax, z - az)); // bandara rata
  h = Math.min(h, 1 + (dr - 110) * 0.16 + 13 * sstep(190, 190.01, dr)); // tepian sungai landai
  if (z > 6900) h = Math.min(h, 1 + (7300 - z) * 0.03);
  return h;
}
const dry = (x, z, m = 60) => Math.abs(z - riverZ(x)) > 110 + m && z < 7300 - m * 2;
const blockInfo = (i, j) => {
  const cx = i * P + P / 2, cz = j * P + P / 2, r = Math.hypot(cx, cz);
  const ok = dry(cx, cz, 130) && AIRPORTS.every(([ax, az]) => Math.hypot(cx - ax, cz - az) > 1700);
  const kind = !ok ? 'none' : r < RC ? (hash(i, j, 1) < 0.07 && r > 300 ? 'park' : 'city') : r < RC + SUB ? 'suburb' : 'none';
  return { cx, cz, r, kind };
};
const roadHalf = (k) => (k % 4 === 0 ? 14 : 9);

// ---------- tekstur tanah: melukis persegi dunia (x0,z0,size) ke kanvas N×N
let noiseCv = null;
function noiseTile() {
  if (noiseCv) return noiseCv;
  noiseCv = document.createElement('canvas'); noiseCv.width = noiseCv.height = 256;
  const g = noiseCv.getContext('2d'), im = g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = Math.random() * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return noiseCv;
}
const FIELD = ['#5f7f3f', '#6b8a45', '#7c8f4a', '#8c8a52', '#4f7438', '#a39b62', '#56803f'];
export function paint(x0, z0, size, N) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), s = N / size, X = (x) => (x - x0) * s, Z = (z) => (z - z0) * s;
  const rect = (xa, za, xb, zb, col) => { g.fillStyle = col; g.fillRect(X(xa), Z(za), (xb - xa) * s + 0.6, (zb - za) * s + 0.6); };
  // ladang dan padang rumput (petak 320 m dengan variasi)
  for (let i = Math.floor(x0 / 320); i * 320 < x0 + size; i++) for (let j = Math.floor(z0 / 320); j * 320 < z0 + size; j++) {
    rect(i * 320, j * 320, i * 320 + 320, j * 320 + 320, FIELD[Math.floor(hash(i, j, 3) * FIELD.length)]);
    if (s > 0.5 && hash(i, j, 4) < 0.5) { g.strokeStyle = '#00000018'; g.lineWidth = Math.max(1, s); g.beginPath(); for (let k = 8; k < 320; k += 8) { g.moveTo(X(i * 320 + k), Z(j * 320)); g.lineTo(X(i * 320 + k), Z(j * 320 + 320)); } g.stroke(); } // alur bajak
  }
  const big = document.createElement('canvas'); big.width = big.height = 32; // bercak warna besar agar tidak seragam
  const bg = big.getContext('2d'), bi = bg.createImageData(32, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = vnoise((x0 + (x + 0.5) * size / 32) / 500, (z0 + (y + 0.5) * size / 32) / 500), k = (y * 32 + x) * 4; bi.data[k] = bi.data[k + 1] = bi.data[k + 2] = v > 0.5 ? 255 : 0; bi.data[k + 3] = Math.abs(v - 0.5) * 90; }
  bg.putImageData(bi, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(big, 0, 0, N, N);
  // pasir dan dasar air
  const C = 48, cs = size / C;
  for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) { const x = x0 + (a + 0.5) * cs, z = z0 + (b + 0.5) * cs, h = elev(x, z); if (h <= 0) rect(x - cs / 2, z - cs / 2, x + cs / 2, z + cs / 2, '#1d4a5c'); else if (h < 5) rect(x - cs / 2, z - cs / 2, x + cs / 2, z + cs / 2, '#b9ab82'); }
  // blok kota
  const i0 = Math.floor(x0 / P) - 1, i1 = Math.ceil((x0 + size) / P), j0 = Math.floor(z0 / P) - 1, j1 = Math.ceil((z0 + size) / P);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const b = blockInfo(i, j); if (b.kind === 'none') continue;
    const xa = i * P, za = j * P, xb = xa + P, zb = za + P;
    rect(xa, za, xb, zb, '#2b2d30'); // aspal
    const l = roadHalf(i), r = roadHalf(i + 1), t = roadHalf(j), bt = roadHalf(j + 1);
    rect(xa + l, za + t, xb - r, zb - bt, b.kind === 'suburb' ? '#9a968c' : '#a7a7a3'); // trotoar
    if (b.kind === 'park') { rect(xa + l + 3, za + t + 3, xb - r - 3, zb - bt - 3, '#3f7a3a'); if (s > 0.3) { g.strokeStyle = '#c9bb96'; g.lineWidth = Math.max(1, 3 * s); g.beginPath(); g.moveTo(X(xa + l + 3), Z(za + t + 3)); g.lineTo(X(xb - r - 3), Z(zb - bt - 3)); g.moveTo(X(xb - r - 3), Z(za + t + 3)); g.lineTo(X(xa + l + 3), Z(zb - bt - 3)); g.stroke(); g.fillStyle = '#4d90b8'; g.beginPath(); g.arc(X(b.cx), Z(b.cz), 14 * s, 0, 7); g.fill(); } }
    else if (b.kind === 'suburb') rect(xa + l + 3, za + t + 3, xb - r - 3, zb - bt - 3, hash(i, j, 5) < 0.5 ? '#6f8f52' : '#7d9a5a'); // halaman
    else rect(xa + l + 4, za + t + 4, xb - r - 4, zb - bt - 4, ['#8e8e8a', '#96928a', '#7f8387'][Math.floor(hash(i, j, 6) * 3)]); // plaza
    if (s >= 0.35) { // marka jalan
      g.strokeStyle = '#d9d9d2'; g.lineWidth = Math.max(1, 0.5 * s); g.setLineDash(s >= 1 ? [4 * s, 6 * s] : []);
      g.beginPath(); g.moveTo(X(xa), Z(za)); g.lineTo(X(xa), Z(zb)); g.moveTo(X(xa), Z(za)); g.lineTo(X(xb), Z(za)); g.stroke(); g.setLineDash([]);
      if (s >= 1) { g.fillStyle = '#e4e4de'; for (let k = -6; k <= 6; k += 2.4) { g.fillRect(X(xa + l + 1), Z(za + k) , 5 * s, 1.2 * s); g.fillRect(X(xa + k), Z(za + t + 1), 1.2 * s, 5 * s); } } // zebra cross
    }
  }
  // jalan raya ke bandara
  g.lineCap = 'butt';
  for (const [ax, az] of AIRPORTS) { const sx = Math.sign(ax) * (RC + SUB - 200); g.strokeStyle = '#2b2d30'; g.lineWidth = Math.max(1.5, 22 * s); g.beginPath(); g.moveTo(X(sx), Z(-1500 + 20)); g.lineTo(X(ax - Math.sign(ax) * 700), Z(az + 20)); g.stroke(); if (s > 0.3) { g.strokeStyle = '#e0c44a'; g.lineWidth = Math.max(1, 0.6 * s); g.stroke(); } }
  g.globalAlpha = 0.1; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(noiseTile(), 'repeat'); g.fillRect(0, 0, N, N); // butiran
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; return tex;
}

// ---------- tekstur fasad: 4 modul × 4 lantai per ubin, tiap jendela sedikit berbeda
function facade(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); let sd = kind.length * 977; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const G = { glassBlue: ['#5d8fb5', '#2f5878', '#16283a'], glassGreen: ['#5fa39a', '#2d6660', '#132e2c'], glassDark: ['#39485a', '#1a2430', '#0b0f14'], glassBronze: ['#b08a5a', '#6f5230', '#2b2015'], glassSilver: ['#aebfcc', '#6e8496', '#3a4853'] }[kind];
  if (G) { // dinding tirai kaca: panel memantulkan langit, garis lantai gelap, rangka tipis
    for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 8; bx++) {
      const x = bx * 64, y = fy * 128, gr = g.createLinearGradient(0, y, 0, y + 128), k = 0.86 + r() * 0.28;
      gr.addColorStop(0, G[0]); gr.addColorStop(0.75, G[1]); g.fillStyle = gr; g.fillRect(x, y, 64, 128);
      g.fillStyle = k > 1 ? `rgba(255,255,255,${(k - 1) * 0.5})` : `rgba(0,0,0,${(1 - k) * 0.6})`; g.fillRect(x, y, 64, 128);
      if (r() < 0.07) { g.fillStyle = 'rgba(255,225,160,0.35)'; g.fillRect(x + 3, y + 20, 58, 86); } // lampu menyala
      g.fillStyle = G[2]; g.fillRect(x, y + 108, 64, 20); g.fillRect(x, y, 2.5, 128);
    }
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(200, 0); g.lineTo(0, 512); g.fill(); // kilau diagonal
  } else {
    const S = { office: ['#d8d5cc', '#27323d', 96, 82, 1], stone: ['#c7b592', '#2a2f36', 40, 84, 2], brick: ['#8a4a3a', '#22272d', 46, 70, 2], white: ['#eeeeea', '#2c3945', 104, 60, 1], concrete: ['#9d9d98', '#252b31', 70, 74, 1] }[kind];
    g.fillStyle = S[0]; g.fillRect(0, 0, 512, 512);
    if (kind === 'brick') { g.strokeStyle = '#00000030'; g.lineWidth = 1; for (let y = 0; y < 512; y += 7) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(512, y + 0.5); g.stroke(); for (let x = (y / 7) % 2 * 9; x < 512; x += 18) { g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 0.5, y + 7); g.stroke(); } } }
    for (let i = 0; i < 500; i++) { g.fillStyle = r() > 0.5 ? '#ffffff10' : '#00000012'; g.fillRect(r() * 512, r() * 512, 3 + r() * 30, 2 + r() * 3); } // noda cuaca
    for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) for (let n = 0; n < S[4]; n++) {
      const cw = 128 / S[4], x = bx * 128 + n * cw + (cw - S[2]) / 2, y = fy * 128 + (128 - S[3]) / 2 - 6;
      const gr = g.createLinearGradient(0, y, 0, y + S[3]); gr.addColorStop(0, '#6b8196'); gr.addColorStop(0.5, S[1]); g.fillStyle = gr; g.fillRect(x, y, S[2], S[3]);
      const q = r(); if (q < 0.25) { g.fillStyle = '#d9d4c6cc'; g.fillRect(x, y, S[2], S[3] * (0.3 + r() * 0.5)); } else if (q < 0.33) { g.fillStyle = 'rgba(255,220,150,0.45)'; g.fillRect(x, y, S[2], S[3]); } // tirai / lampu
      g.strokeStyle = '#00000055'; g.lineWidth = 2; g.strokeRect(x, y, S[2], S[3]); g.beginPath(); g.moveTo(x + S[2] / 2, y); g.lineTo(x + S[2] / 2, y + S[3]); g.stroke();
      g.fillStyle = '#00000030'; g.fillRect(x - 3, y + S[3], S[2] + 6, 5); // ambang
      if (kind === 'brick' || kind === 'white') { g.fillStyle = '#b9b9b4'; g.fillRect(x - 6, y + S[3] + 6, S[2] + 12, 7); g.strokeStyle = '#555'; g.lineWidth = 1; for (let k = 0; k <= S[2] + 12; k += 6) { g.beginPath(); g.moveTo(x - 6 + k, y + S[3] - 12); g.lineTo(x - 6 + k, y + S[3] + 6); g.stroke(); } } // balkon
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
function roofTex(tile) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  if (tile) { g.fillStyle = '#a2523b'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#00000040'; for (let y = 0; y < 256; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); for (let x = (y / 16) % 2 * 8; x < 256; x += 16) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } } }
  else { g.fillStyle = '#6c6f72'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() > 0.5 ? '#ffffff12' : '#00000018'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } g.fillStyle = '#7d8083'; g.fillRect(30, 40, 46, 30); g.fillRect(150, 150, 60, 36); g.fillStyle = '#5a5d60'; g.fillRect(100, 60, 30, 30); g.strokeStyle = '#8b8e91'; g.lineWidth = 3; g.strokeRect(6, 6, 244, 244); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Jendela menyala saat malam: sebagian jendela acak berwarna hangat, sisanya gelap (dipakai sebagai emissiveMap)
let GLOW = null;
export function windowGlow() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.random() < 0.38) { const v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgb(${v},${v * 0.85 | 0},${v * 0.6 | 0})`; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5); }
  GLOW = new THREE.CanvasTexture(c); GLOW.wrapS = GLOW.wrapT = THREE.RepeatWrapping; GLOW.colorSpace = THREE.SRGBColorSpace; return GLOW;
}
const GLASS = ['glassBlue', 'glassGreen', 'glassDark', 'glassBronze', 'glassSilver'], SOLID = ['office', 'stone', 'brick', 'white', 'concrete'];
let MATS = null;
function materials() {
  if (MATS) return MATS;
  MATS = {};
  const Std = window.SKYWAR_LITE ? (o) => { delete o.metalness; delete o.roughness; delete o.envMapIntensity; return new THREE.MeshLambertMaterial(o); } : (o) => new THREE.MeshStandardMaterial(o); // mode Hemat: Lambert jauh lebih ringan
  for (const k of GLASS) MATS[k] = Std({ map: facade(k), emissiveMap: windowGlow(), emissive: 0xffc98a, emissiveIntensity: 0, vertexColors: true, metalness: 0.88, roughness: 0.14, envMapIntensity: 1.5, side: THREE.DoubleSide });
  for (const k of SOLID) MATS[k] = Std({ map: facade(k), emissiveMap: windowGlow(), emissive: 0xffc98a, emissiveIntensity: 0, vertexColors: true, metalness: 0.05, roughness: 0.86, side: THREE.DoubleSide });
  MATS.roof = new THREE.MeshLambertMaterial({ map: roofTex(false), vertexColors: true, side: THREE.DoubleSide });
  MATS.tile = new THREE.MeshLambertMaterial({ map: roofTex(true), vertexColors: true, side: THREE.DoubleSide });
  MATS.metal = Std({ color: 0xffffff, vertexColors: true, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
  for (const k of GLASS.concat(SOLID)) { (window.SKYWAR_GLOW = window.SKYWAR_GLOW || []).push(MATS[k]); MATS[k].emissiveIntensity = window.SKYWAR_NIGHT || 0; }
  return MATS;
}

// ---------- pembangkit gedung. Mengembalikan { meshes, buildings, trees }
export function build(height) {
  const keys = [...GLASS, ...SOLID, 'roof', 'tile', 'metal'], B = {}, buildings = [];
  for (const k of keys) B[k] = { pos: [], uv: [], col: [] };
  let cur = null; // gedung yang sedang dibuat
  const mark = () => Object.fromEntries(keys.map((k) => [k, B[k].pos.length / 3]));
  const begin = (cx, cz) => { cur = { base: height(cx, cz) - 3, top: 0, parts: [], from: mark(), vol: 0 }; return cur; };
  const end = () => { const to = mark(); cur.ranges = keys.filter((k) => to[k] > cur.from[k]).map((k) => ({ b: keys.indexOf(k), v0: cur.from[k], v1: to[k] })); cur.top += cur.base; cur.hm = Math.round(Math.max(60, Math.min(1500, cur.vol / 900))); delete cur.from; buildings.push(cur); };
  const v = (o, x, y, z, u, w, c) => { o.pos.push(x, y, z); o.uv.push(u, w); o.col.push(c[0], c[1], c[2]); };
  const W = [1, 1, 1];
  // Prisma dengan tapak poligon cembung; ts = skala atap (meruncing), y relatif terhadap dasar gedung
  function prism(key, pts, y0, y1, o = {}) {
    const m = B[key], n = pts.length, ts = o.ts === undefined ? 1 : o.ts, tint = o.tint || W, bay = o.bay || 3.6, fl = o.fl || 3.6, by = cur.base;
    let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
    const top = pts.map((p) => [cx + (p[0] - cx) * ts, cz + (p[1] - cz) * ts]);
    let u = 0; const v1 = Math.max(1, Math.round((y1 - y0) / fl)) / 4;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], a2 = top[i], b2 = top[(i + 1) % n], du = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / bay)) / 4, sh = 0.86 + 0.14 * Math.abs(Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0]) + 0.6)), c = [tint[0] * sh, tint[1] * sh, tint[2] * sh];
      v(m, a[0], by + y0, a[1], u, 0, c); v(m, b[0], by + y0, b[1], u + du, 0, c); v(m, b2[0], by + y1, b2[1], u + du, v1, c);
      v(m, a[0], by + y0, a[1], u, 0, c); v(m, b2[0], by + y1, b2[1], u + du, v1, c); v(m, a2[0], by + y1, a2[1], u, v1, c);
      u += du;
    }
    if (ts > 0.02 && o.cap !== false) { const rf = B[o.roof || 'roof'], rc = o.roofTint || W; for (let i = 0; i < n; i++) { const a = top[i], b = top[(i + 1) % n]; v(rf, cx, by + y1, cz, cx / 24, cz / 24, rc); v(rf, a[0], by + y1, a[1], a[0] / 24, a[1] / 24, rc); v(rf, b[0], by + y1, b[1], b[0] / 24, b[1] / 24, rc); } }
    let xa = 1e9, xb = -1e9, za = 1e9, zb = -1e9, area = 0;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); za = Math.min(za, p[1]); zb = Math.max(zb, p[1]); area += p[0] * q[1] - q[0] * p[1]; }
    if (o.solid !== false) { // bagian yang bisa ditabrak
      const hw = (xb - xa) / 2, hd = (zb - za) / 2;
      cur.parts.push(o.round ? { x: cx, z: cz, r: hw, top: by + y1 } : { x: cx, z: cz, hw, hd, r: Math.hypot(hw, hd), top: by + y1 });
      cur.vol += Math.abs(area) / 2 * (y1 - y0) * (0.5 + ts / 2);
    }
    cur.top = Math.max(cur.top, y1);
  }
  const box = (cx, cz, w, d) => [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];
  const ngon = (cx, cz, r, n, rot = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(rot + i * 2 * Math.PI / n) * r, cz + Math.sin(rot + i * 2 * Math.PI / n) * r]);
  const cham = (cx, cz, w, d, c) => [[cx - w / 2 + c, cz - d / 2], [cx + w / 2 - c, cz - d / 2], [cx + w / 2, cz - d / 2 + c], [cx + w / 2, cz + d / 2 - c], [cx + w / 2 - c, cz + d / 2], [cx - w / 2 + c, cz + d / 2], [cx - w / 2, cz + d / 2 - c], [cx - w / 2, cz - d / 2 + c]];
  const spire = (cx, cz, y, h, r = 1.6) => prism('metal', ngon(cx, cz, r, 6), y, y + h, { ts: 0.05, solid: false, tint: [0.8, 0.82, 0.85], cap: false });
  const mech = (cx, cz, w, d, y, key) => prism(key, box(cx, cz, w * 0.6, d * 0.6), y, y + 6, { solid: false, tint: [0.7, 0.7, 0.7] }); // ruang mesin di atap
  const TINTS = [[1, 1, 1], [0.92, 0.96, 1], [1, 0.96, 0.9], [0.88, 0.9, 0.94], [1, 0.93, 0.86]];

  function tower(cx, cz, w, d, h, rnd, i, j) { // pilih bentuk menurut tinggi dan acak
    const gl = GLASS[Math.floor(hash(i, j, 11) * GLASS.length)], so = SOLID[Math.floor(hash(i, j, 12) * SOLID.length)], tint = TINTS[Math.floor(hash(i, j, 13) * TINTS.length)], t = hash(i, j, 14);
    begin(cx, cz);
    if (h < 34) { // gedung rendah: toko, kantor kecil, apartemen pendek
      prism(so, box(cx, cz, w, d), 0, h, { tint, fl: 3.4, bay: 4 }); if (t < 0.4) mech(cx, cz, w, d, h, 'concrete');
    } else if (h < 120) {
      if (t < 0.22) { prism(so === 'brick' ? 'stone' : so, box(cx, cz, w, d), 0, 18, { tint, bay: 5, fl: 4.5 }); prism(gl, box(cx, cz, w * 0.62, d * 0.62), 18, h, { tint }); mech(cx, cz, w * 0.6, d * 0.6, h, 'concrete'); } // podium + menara
      else if (t < 0.42) { prism(gl, cham(cx, cz, w * 0.85, d * 0.85, Math.min(w, d) * 0.2), 0, h, { tint }); mech(cx, cz, w * 0.6, d * 0.6, h, 'metal'); } // sudut terpotong
      else if (t < 0.62) { prism(t < 0.52 ? 'brick' : 'white', box(cx, cz, w, d * 0.55), 0, h, { tint, fl: 3.2, bay: 4 }); mech(cx, cz, w * 0.5, d * 0.4, h, 'concrete'); } // apartemen pipih
      else if (t < 0.8) { prism(gl, ngon(cx, cz, Math.min(w, d) * 0.44, 20), 0, h, { tint, round: true, bay: 2.6 }); prism('metal', ngon(cx, cz, Math.min(w, d) * 0.3, 20), h, h + 5, { solid: false, tint: [0.75, 0.77, 0.8] }); } // silinder kaca
      else { prism(so, box(cx, cz, w * 0.9, d * 0.9), 0, h * 0.6, { tint, bay: 4 }); prism(so, box(cx, cz, w * 0.66, d * 0.66), h * 0.6, h, { tint, bay: 4 }); if (t > 0.9) spire(cx, cz, h, h * 0.18); } // bertingkat dua
    } else {
      if (t < 0.2) { // art deco bertingkat dengan puncak runcing
        const k = so === 'brick' ? 'stone' : so; let y = 0, sc = 1;
        for (const f of [0.45, 0.25, 0.17, 0.13]) { prism(sc < 0.6 ? gl : k, box(cx, cz, w * sc, d * sc), y, y + h * f, { tint, bay: 4 }); y += h * f; sc *= 0.76; }
        prism('metal', box(cx, cz, w * sc, d * sc), y, y + h * 0.06, { ts: 0.3, solid: false, tint: [0.8, 0.8, 0.82] }); spire(cx, cz, y + h * 0.06, h * 0.16);
      } else if (t < 0.4) { prism(gl, box(cx, cz, w * 0.8, d * 0.8), 0, h * 0.82, { tint }); prism(gl, box(cx, cz, w * 0.8, d * 0.8), h * 0.82, h, { ts: 0.02, tint, solid: true, cap: false }); } // puncak piramida kaca
      else if (t < 0.58) { prism(gl, cham(cx, cz, w * 0.82, d * 0.82, Math.min(w, d) * 0.18), 0, h, { ts: 0.62, tint }); spire(cx, cz, h, h * 0.12, 1.2); } // meruncing
      else if (t < 0.74) { const r = Math.min(w, d) * 0.4; prism(gl, ngon(cx, cz, r, 24), 0, h * 0.9, { tint, round: true, bay: 2.6 }); prism(gl, ngon(cx, cz, r, 24), h * 0.9, h, { ts: 0.55, tint, round: true, bay: 2.6 }); prism('metal', ngon(cx, cz, r * 0.5, 16), h, h + 4, { solid: false, tint: [0.8, 0.8, 0.82] }); } // bundar berkubah
      else if (t < 0.88 && w > 55) { const tw = w * 0.36; for (const sx of [-1, 1]) { prism(gl, box(cx + sx * w * 0.27, cz, tw, d * 0.6), 0, h * (sx > 0 ? 1 : 0.92), { tint }); mech(cx + sx * w * 0.27, cz, tw, d * 0.6, h * (sx > 0 ? 1 : 0.92), 'metal'); } prism('metal', box(cx, cz, w * 0.2, d * 0.2), h * 0.5, h * 0.5 + 7, { tint: [0.7, 0.72, 0.75], solid: true }); prism(so, box(cx, cz, w, d * 0.8), 0, 14, { tint, bay: 5, fl: 4.5 }); } // menara kembar + jembatan + podium
      else { prism(gl, box(cx, cz, w * 0.78, d * 0.5), 0, h, { tint }); prism(gl, box(cx + w * 0.1, cz + d * 0.2, w * 0.5, d * 0.4), 0, h * 0.72, { tint }); mech(cx, cz, w * 0.6, d * 0.4, h, 'metal'); if (t > 0.94) spire(cx - w * 0.2, cz, h + 6, h * 0.2); } // lempeng kaca bertumpuk
    }
    end();
  }
  function house(cx, cz, w, d, i, j, n) { // rumah beratap pelana
    const hw = 5 + hash(i, j, 20 + n) * 3, tint = [[1, 0.97, 0.9], [0.95, 0.9, 0.82], [0.9, 0.93, 0.95]][Math.floor(hash(i, j, 30 + n) * 3)], rc = hash(i, j, 40 + n) < 0.7 ? [1, 1, 1] : [0.55, 0.57, 0.6];
    begin(cx, cz); prism('white', box(cx, cz, w, d), 0, hw, { tint, cap: false, fl: 3, bay: 4 });
    const o = B.tile, y0 = cur.base + hw, y1 = y0 + w * 0.32, xa = cx - w / 2 - 0.6, xb = cx + w / 2 + 0.6, za = cz - d / 2 - 0.6, zb = cz + d / 2 + 0.6;
    for (const [x1, x2] of [[xa, cx], [xb, cx]]) { v(o, x1, y0, za, 0, 0, rc); v(o, x1, y0, zb, d / 8, 0, rc); v(o, x2, y1, zb, d / 8, 1, rc); v(o, x1, y0, za, 0, 0, rc); v(o, x2, y1, zb, d / 8, 1, rc); v(o, x2, y1, za, 0, 1, rc); }
    const wl = B.white; for (const z of [za + 0.6, zb - 0.6]) { v(wl, xa + 0.6, y0, z, 0, 0, tint); v(wl, xb - 0.6, y0, z, 0.2, 0, tint); v(wl, cx, y1, z, 0.1, 0.05, tint); }
    cur.top = hw + w * 0.32; end();
  }
  // gedung ikon (dipakai sebagai lokasi bendera dan penanda)
  const special = new Map([['0,0', 'pusat'], ['3,-3', 'kembar'], ['-4,2', 'balai']]);
  function icon(kind, b) {
    const { cx, cz } = b; begin(cx, cz);
    if (kind === 'pusat') { // Menara Taharica: 520 m, tiga ruas kaca meruncing + mahkota + antena
      prism('stone', box(cx, cz, 120, 120), 0, 22, { bay: 6, fl: 5.5 });
      let y = 22, s = 82; for (const [hh, ts, key] of [[190, 0.86, 'glassBlue'], [160, 0.82, 'glassSilver'], [110, 0.7, 'glassBlue']]) { prism(key, cham(cx, cz, s, s, s * 0.22), y, y + hh, { ts, bay: 3 }); y += hh; s *= ts; }
      prism('metal', ngon(cx, cz, s * 0.42, 12), y, y + 18, { ts: 0.6, tint: [0.85, 0.87, 0.9] }); spire(cx, cz, y + 18, 60, 2.4);
    } else if (kind === 'kembar') { // Menara Kembar Taharica: dua menara bundar 340 m dengan jembatan langit
      prism('stone', box(cx, cz, 130, 80), 0, 20, { bay: 6, fl: 5 });
      for (const sx of [-1, 1]) { const x = cx + sx * 36; prism('glassSilver', ngon(x, cz, 24, 24), 20, 270, { round: true, bay: 2.6 }); prism('glassSilver', ngon(x, cz, 24, 24), 270, 320, { ts: 0.5, round: true, bay: 2.6 }); prism('metal', ngon(x, cz, 12, 16), 320, 334, { ts: 0.3, tint: [0.85, 0.87, 0.9] }); spire(x, cz, 334, 40, 1.4); }
      prism('metal', box(cx, cz, 30, 9), 168, 178, { tint: [0.75, 0.77, 0.8] });
    } else { // Balai Kota: gedung batu berkubah
      prism('stone', box(cx, cz, 110, 70), 0, 26, { bay: 5, fl: 6.5 }); prism('stone', box(cx, cz, 44, 44), 26, 44, { bay: 5, fl: 6 });
      prism('metal', ngon(cx, cz, 20, 20), 44, 52, { tint: [0.45, 0.62, 0.55], round: true }); prism('metal', ngon(cx, cz, 20, 20), 52, 70, { ts: 0.25, tint: [0.45, 0.62, 0.55], round: true }); spire(cx, cz, 70, 16, 0.8);
    }
    end();
  }

  const trees = [], nb = Math.ceil((RC + SUB) / P) + 1;
  for (let i = -nb; i < nb; i++) for (let j = -nb; j < nb; j++) {
    const b = blockInfo(i, j); if (b.kind === 'none') continue;
    const sp = special.get(i + ',' + j);
    if (sp) { icon(sp, b); continue; }
    const c = Math.max(0, 1 - b.r / RC), x0 = i * P + roadHalf(i) + 6, x1 = (i + 1) * P - roadHalf(i + 1) - 6, z0 = j * P + roadHalf(j) + 6, z1 = (j + 1) * P - roadHalf(j + 1) - 6, bw = x1 - x0, bd = z1 - z0;
    if (b.kind === 'park') { for (let k = 0; k < 26; k++) { const x = x0 + hash(i, j, 50 + k) * bw, z = z0 + hash(i, j, 90 + k) * bd; if (Math.hypot(x - b.cx, z - b.cz) > 18) trees.push(x, height(x, z), z, 0.8 + hash(i, j, 130 + k) * 0.7); } continue; }
    if (b.kind === 'suburb') {
      if (hash(i, j, 2) < 0.14) { tower(b.cx, b.cz, bw * 0.7, bd * 0.5, 12 + hash(i, j, 8) * 22, 0, i, j); continue; }
      for (let a = 0; a < 3; a++) for (let d = 0; d < 3; d++) { if (hash(i, j, a * 3 + d + 60) < 0.3) continue; const x = x0 + (a + 0.5) * bw / 3, z = z0 + (d + 0.5) * bd / 3; house(x, z, 9 + hash(i, j, 70 + a * 3 + d) * 5, 11 + hash(i, j, 80 + a * 3 + d) * 5, i, j, a * 3 + d); if (hash(i, j, 100 + a * 3 + d) < 0.5) trees.push(x + 12, height(x + 12, z + 9), z + 9, 0.6 + hash(i, j, 110 + a) * 0.5); }
      continue;
    }
    if (hash(i, j, 2) < 0.3 && c > 0.35) tower(b.cx, b.cz, bw * (0.6 + hash(i, j, 3) * 0.3), bd * (0.6 + hash(i, j, 4) * 0.3), Math.min(460, 150 + c * c * 340 * (0.4 + hash(i, j, 5))), 0, i, j); // satu menara besar
    else for (let a = 0; a < 2; a++) for (let d = 0; d < 2; d++) { // empat kaveling, besar-kecil bercampur
      const q = a * 2 + d; if (hash(i, j, 15 + q) < 0.08) continue;
      const h = 14 + c * 46 + c * c * 270 * hash(i * 2 + a, j * 2 + d, 16) ** 2;
      tower(x0 + (a + 0.5) * bw / 2, z0 + (d + 0.5) * bd / 2, bw / 2 * (0.62 + hash(i, j, 17 + q) * 0.3), bd / 2 * (0.62 + hash(i, j, 21 + q) * 0.3), h, 0, i * 2 + a, j * 2 + d);
    }
    for (let k = 0; k < 2; k++) { const x = x0 - 3 + (k % 2) * (bw + 6), z = z0 + hash(i, j, 140 + k) * bd; trees.push(x, height(x, z), z, 0.45 + hash(i, j, 150 + k) * 0.3); } // pohon tepi jalan
  }
  const M = materials(), meshes = keys.map((k) => {
    const o = B[k]; if (!o.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M[k]); m.castShadow = m.receiveShadow = true; return m;
  });
  // pohon: tajuk dan batang sebagai instance
  const n = trees.length / 4, crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.2, 0), new THREE.MeshLambertMaterial({ color: 0x3f7f3a }), n), trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.55, 5, 5, 1, true), new THREE.MeshLambertMaterial({ color: 0x5a4632 }), n), mt = new THREE.Matrix4(), col = new THREE.Color();
  for (let k = 0; k < n; k++) { const s = trees[k * 4 + 3], x = trees[k * 4], y = trees[k * 4 + 1], z = trees[k * 4 + 2]; mt.makeScale(s, s * 1.15, s).setPosition(x, y + 6.5 * s, z); crown.setMatrixAt(k, mt); crown.setColorAt(k, col.setHSL(0.28 + hash(k, 3) * 0.08, 0.5, 0.26 + hash(k, 5) * 0.1)); mt.makeScale(s, s, s).setPosition(x, y + 2.5 * s, z); trunk.setMatrixAt(k, mt); }
  crown.castShadow = trunk.castShadow = true; crown.frustumCulled = trunk.frustumCulled = false;
  return { meshes, buildings, extras: [crown, trunk], count: buildings.length };
}
