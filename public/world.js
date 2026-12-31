// Dunia: medan (elevasi + citra satelit), bangunan OSM, landmark. Semua bangunan bisa dihancurkan.
import * as THREE from 'three';
import { disposeObj } from './models.js';
import * as city from './city.js';

const { toLocal, pointOf, structHp, ARENA, RELIEF, REARM } = window.GAME_DATA;
const TEAM_COL = [0x2f7bff, 0xe5392d];
const TZ = 13, SEG = 32, COVER = 15000, CELL = 150; // peta dipotong 15×15 km (area main 10×10 km)

// Pemain dari internet (mis. lewat ngrok) mengambil citra satelit & ketinggian langsung dari penyedianya,
// bukan lewat server rumah, supaya kuota bandwidth ngrok tidak cepat habis.
const REMOTE = !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
const tileUrl = (kind, z, x, y) => !REMOTE ? `/tiles/${kind}/${z}/${x}/${y}` : kind === 'sat'
  ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
  : `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const loadImage = (url) => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => fail(new Error(url)); i.src = url; });
const mat = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color }, o));

// ---------- landmark (ukuran mendekati aslinya, bentuk disederhanakan). Mengembalikan [tinggi, radius].
function mesh(g, geo, color, x = 0, y = 0, z = 0, o) { const m = new THREE.Mesh(geo, mat(color, o)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
const box = (g, w, h, d, c, x, y, z) => mesh(g, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const cyl = (g, rt, rb, h, c, x, y, z, seg = 16) => mesh(g, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
const dome = (g, r, c, x, y, z) => mesh(g, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), c, x, y, z);
const LANDMARK = {
  monas(g) { box(g, 60, 4, 60, 0xd9d4c5, 0, 2, 0); cyl(g, 22, 13, 14, 0xe8e3d4, 0, 11, 0, 4).rotation.y = Math.PI / 4; cyl(g, 3.5, 6, 100, 0xf1ede2, 0, 68, 0, 4).rotation.y = Math.PI / 4; cyl(g, 7, 7, 3, 0xd9d4c5, 0, 119, 0); mesh(g, new THREE.ConeGeometry(4.5, 13, 10), 0xe7b62c, 0, 127, 0); return [132, 40]; },
  mosque(g) { box(g, 100, 26, 100, 0xeeeeea, 0, 13, 0); dome(g, 23, 0xf8f8f4, 0, 26, 0); cyl(g, 2.6, 3.4, 96, 0xe6e6e0, 68, 48, -30); return [96, 75]; },
  stadium(g) { mesh(g, new THREE.CylinderGeometry(152, 132, 34, 48, 1, true), 0xc9cdd1, 0, 17, 0, { side: THREE.DoubleSide }); const roof = mesh(g, new THREE.TorusGeometry(140, 18, 6, 48), 0xf2f2f2, 0, 36, 0); roof.rotation.x = Math.PI / 2; roof.scale.z = 0.25; cyl(g, 105, 105, 1, 0x3f8f45, 0, 1, 0, 40); return [45, 150]; },
  fountain(g) { cyl(g, 50, 50, 1.5, 0x4d90b8, 0, 1, 0, 32); cyl(g, 2, 2.5, 30, 0xbfb8a8, 0, 15, 0); box(g, 4, 6, 2, 0x8a6a3a, 0, 33, 0); return [36, 50]; },
  // Gedung Sate: bangunan putih memanjang dengan menara beratap susun dan tusuk "sate"
  sate(g) {
    box(g, 190, 16, 34, 0xf1eee6, 0, 8, 0); box(g, 60, 22, 60, 0xf1eee6, 0, 11, 0); for (const x of [-80, 80]) box(g, 34, 18, 60, 0xf1eee6, x, 9, 10);
    box(g, 196, 3, 40, 0x5b3d2e, 0, 17.5, 0); box(g, 26, 16, 26, 0xf1eee6, 0, 30, 0);
    for (let i = 0; i < 3; i++) mesh(g, new THREE.ConeGeometry(22 - i * 5, 7, 4), 0x3d2a22, 0, 41 + i * 6, 0).rotation.y = Math.PI / 4;
    cyl(g, 0.4, 0.4, 9, 0xd9b23a, 0, 62, 0, 6);
    return [66, 100];
  },
  tugu(g) { cyl(g, 12, 14, 3, 0xcfcabb, 0, 1.5, 0); cyl(g, 1.4, 3.1, 41, 0xf4f1e8, 0, 23.5, 0, 10); return [45, 16]; },
  // Gedung Nusantara (DPR/MPR RI): aula dengan atap hijau kembar setengah kubah, plus menara Nusantara I
  dpr(g) {
    box(g, 150, 6, 100, 0xd8d8d2, 0, 3, 0); box(g, 104, 20, 62, 0xf0efe9, 0, 16, 0);
    for (let i = -5; i <= 5; i++) box(g, 2.2, 20, 2.2, 0xffffff, i * 9.6, 16, 33);
    for (const sx of [-1, 1]) { const d = dome(g, 30, 0x2f8a55, sx * 25, 26, 0); d.scale.set(0.95, 0.85, 1.05); d.rotation.z = -sx * 0.16; }
    box(g, 6, 30, 66, 0xe6e6e0, 0, 34, 0);
    box(g, 46, 100, 26, 0xcfd6dc, -30, 50, -95); box(g, 60, 26, 34, 0xdcdcd6, 55, 13, -90);
    cyl(g, 60, 60, 0.8, 0x4d90b8, 0, 0.6, 110, 32);
    return [100, 120];
  },
  depot(g) { // sasaran militer generik: hanggar, gudang, tangki
    for (const x of [-45, 0, 45]) { const h = mesh(g, new THREE.CylinderGeometry(16, 16, 60, 16, 1, false, 0, Math.PI), 0x6f7a66, x, 0, 0); h.rotation.x = Math.PI / 2; h.rotation.z = Math.PI / 2; }
    box(g, 70, 10, 22, 0x8a8f86, 0, 5, 55); for (const x of [-50, -25, 25, 50]) cyl(g, 8, 8, 12, 0xb9bec2, x, 6, -52);
    box(g, 150, 0.6, 140, 0x77786f, 0, 0.3, 0);
    return [20, 85];
  },
  bigben(g) { box(g, 12, 70, 12, 0xb9a06a, 0, 35, 0); box(g, 13.5, 12, 13.5, 0xd8c890, 0, 62, 0); mesh(g, new THREE.ConeGeometry(9, 26, 4), 0x4a4d50, 0, 83, 0).rotation.y = Math.PI / 4; box(g, 240, 28, 40, 0xb9a06a, 0, 14, 120); return [96, 120]; },
  towerbridge(g) { for (const x of [-38, 38]) { box(g, 16, 55, 16, 0xa39678, x, 27.5, 0); mesh(g, new THREE.ConeGeometry(10, 12, 4), 0x586068, x, 61, 0).rotation.y = Math.PI / 4; } box(g, 250, 3, 18, 0x4f7fa8, 0, 9, 0); box(g, 60, 3, 6, 0x4f7fa8, 0, 43, 0); return [67, 120]; },
  stpaul(g) { box(g, 50, 30, 150, 0xcfcabb, 0, 15, 0); box(g, 110, 30, 40, 0xcfcabb, 0, 15, 0); cyl(g, 17, 17, 34, 0xd8d3c4, 0, 47, 0, 20); dome(g, 17, 0x8f9aa0, 0, 64, 0); cyl(g, 2, 3, 26, 0xd8d3c4, 0, 92, 0, 8); return [111, 80]; },
  site() { return [0, 1]; }, // penanda saja: gedungnya dibuat oleh pembangkit kota
  ship(g, o) { const L = o.len || 180, W = L / 6.5; box(g, W, 9, L, 0x6d747b, 0, 4, 0); box(g, W * 0.6, 14, L * 0.3, 0x7d858c, 0, 15, 0); cyl(g, 2.5, 2.5, 30, 0x555c62, 0, 30, -L * 0.05); for (const z of [-0.32, 0.32]) { cyl(g, W * 0.3, W * 0.3, 6, 0x5c636a, 0, 11, L * z, 12); box(g, 1.2, 1.2, 26, 0x4a5056, 0, 13, L * z + 16); } return [45, L * 0.4]; },
  carrier(g) { box(g, 34, 16, 250, 0x5f666c, 0, 6, 0); box(g, 38, 1.5, 258, 0x8a7a55, 0, 14.5, 0); box(g, 6, 16, 28, 0x6d747b, 19, 23, -30); return [32, 110]; },
};
function buildBridge(g, o, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), h = o.h || 10, w = o.w || 12;
  g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
  g.rotation.y = -Math.atan2(dz, dx);
  box(g, L, 2, w, o.color, 0, h, 0);
  const piers = Math.max(2, Math.round(L / 120));
  for (let i = 0; i <= piers; i++) box(g, 4, h, w * 0.7, 0x8c8c88, -L / 2 + (L * i) / piers, h / 2, 0);
  if (o.pylon) for (const x of [-217, 217]) for (const z of [-w / 2, w / 2]) box(g, 6, o.pylon, 5, 0xe4e6e8, x, o.pylon / 2, z);
  return (o.pylon || h) + 4;
}
// Tekstur fasad per kelas bangunan (satu petak = satu lantai × satu modul jendela)
function facadeTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  if (kind === 2) { // menara kaca: dinding tirai dengan rangka tipis
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#6f97b4'); gr.addColorStop(1, '#3f6480');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff22'; g.fillRect(6, 8, 52, 50); g.fillStyle = '#00000030'; g.fillRect(70, 70, 52, 50);
    g.fillStyle = '#1d2c38'; g.fillRect(0, 0, 128, 5); g.fillRect(0, 0, 4, 128); g.fillRect(62, 0, 4, 128);
  } else if (kind === 1) { // perkantoran: beton dengan pita jendela
    g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#2f3d4b'; g.fillRect(6, 30, 116, 62); g.fillStyle = '#56708a'; g.fillRect(6, 30, 116, 16);
    g.fillStyle = '#c9c6bd'; g.fillRect(62, 30, 5, 62);
    g.fillStyle = '#00000022'; g.fillRect(0, 96, 128, 6); g.fillStyle = '#9d9a92'; g.fillRect(0, 0, 128, 4);
  } else { // rumah / ruko: plester dengan jendela kecil
    g.fillStyle = '#e4dfd2'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#3b3f45'; g.fillRect(22, 34, 34, 50); g.fillRect(76, 34, 34, 50);
    g.fillStyle = '#7d8e9c'; g.fillRect(22, 34, 34, 14); g.fillRect(76, 34, 34, 14);
    g.fillStyle = '#b9b3a4'; g.fillRect(18, 84, 42, 5); g.fillRect(72, 84, 42, 5);
    g.fillStyle = '#00000018'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 128, Math.random() * 128, 6, 2);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Peta normal butiran halus agar tanah tidak tampak licin dari dekat

// Detail tanah saat terbang rendah: citra satelit buram dari dekat, jadi kartu grafis menambahkan butiran
// (rumput/tanah) dan warna batu di lereng curam. Hanya terlihat dalam ±3 km dari kamera; tanpa tekstur tambahan.
const CLOUD_U = window.SKYWAR_CLOUDU = { t: { value: 0 }, amt: { value: 0.35 } }; // bayangan awan bergerak di tanah
function groundDetail(m, fadeEdge) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gdT = CLOUD_U.t; sh.uniforms.gdC = CLOUD_U.amt;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nbool gdWater = diffuseColor.b > diffuseColor.r * 1.08 && diffuseColor.b + 0.03 > diffuseColor.g;\nif (gdWater) normal = normalize(vNormal); // air di citra satelit (sungai, danau, laut dangkal): tanpa pola butiran');
    if (fadeEdge) sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n#ifdef USE_MAP\n{ vec2 e = min(vMapUv, 1.0 - vMapUv); diffuseColor.a *= smoothstep(0.0, 0.08, min(e.x, e.y)); }\n#endif');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos; varying vec3 vWNrm; uniform float gdT; uniform float gdC;
float gdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gdH(i), gdH(i + vec2(1, 0)), f.x), mix(gdH(i + vec2(0, 1)), gdH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ float gdD = distance(vWPos, cameraPosition), gdF = 1.0 - smoothstep(500.0, 3000.0, gdD);
  float steep = smoothstep(0.3, 0.65, 1.0 - clamp(vWNrm.y, 0.0, 1.0));
  if ((gdF > 0.0 || steep > 0.0) && !(diffuseColor.b > diffuseColor.r * 1.08 && diffuseColor.b + 0.03 > diffuseColor.g)) { // derau hanya dihitung bila terlihat (dekat kamera / lereng curam)
    float n1 = gdN(vWPos.xz * 0.4), n3 = gdF > 0.0 ? gdN(vWPos.xz * 2.1) : 0.5;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.47, 0.44, 0.40) * (0.8 + 0.4 * n1), steep * 0.65);
    diffuseColor.rgb *= mix(1.0, 0.86 + 0.16 * n1 + 0.12 * (n3 - 0.5), gdF);
  }
  float cn = gdC > 0.01 ? gdN((vWPos.xz + vec2(gdT * 14.0, gdT * 6.0)) * 0.0009) : 0.0;
  diffuseColor.rgb *= 1.0 - smoothstep(0.62 - gdC * 0.25, 0.8 - gdC * 0.2, cn) * 0.38 * min(1.0, gdC * 2.0); }`);
  };
  return m;
}

// ---------- Pepohonan: ditanam di bagian citra satelit yang berwarna hijau (taman, hutan, kebun).
// Dua jenis pohon (rindang dan cemara), digambar sekaligus dengan InstancedMesh supaya ringan.
function treeKit() {
  const part = (geo, col, y) => { geo.translate(0, y, 0); const c = new THREE.Color(col), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 0.85 + Math.random() * 0.3; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo.toNonIndexed ? geo.toNonIndexed() : geo; };
  const merge = (list) => { const pos = [], col = []; for (const g of list) { const q = g.index ? g.toNonIndexed() : g; pos.push(...q.attributes.position.array); col.push(...q.attributes.color.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  const broad = merge([part(new THREE.CylinderGeometry(0.35, 0.5, 4, 5), 0x5a4330, 2), part(new THREE.IcosahedronGeometry(3.2, 0), 0x5e9a40, 6.2), part(new THREE.IcosahedronGeometry(2.4, 0), 0x6fae4a, 8)]);
  const pine = merge([part(new THREE.CylinderGeometry(0.3, 0.45, 3, 5), 0x4e3a2a, 1.5), part(new THREE.ConeGeometry(2.8, 6, 7), 0x46803a, 5.5), part(new THREE.ConeGeometry(2, 4.5, 7), 0x52904a, 8.5)]);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  return { broad, pine, mat };
}
function grainNormal() {
  const N = 128, h = new Float32Array(N * N), c = document.createElement('canvas'); c.width = c.height = N;
  for (let i = 0; i < N * N; i++) h[i] = Math.random();
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = (h[y * N + x] * 2 + h[y * N + (x + 1) % N] + h[((y + 1) % N) * N + x]) / 4;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 3, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 3, k = (y * N + x) * 4;
    img.data[k] = 128 + dx * 127; img.data[k + 1] = 128 + dy * 127; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Lapisan citra satelit tajam di sekitar kamera: zoom 15 (±5 m/piksel) dan zoom 17 (±1,2 m/piksel) saat terbang rendah
// lift: lapisan diangkat sedikit di atas medan dasar (polygonOffset tidak berlaku pada depth buffer logaritmik)
const LEVELS = [{ z: 15, seg: 8, lift: 0.12 }, { z: 17, seg: 2, lift: 0.24, maxAgl: 2500 }];
const SEA = -8; // dasar laut di bawah permukaan air beranimasi

export function createWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const w = { bases: [], half: 15000, limit: ARENA, labels: [], fires: [], grid: null, G: 0, ox: 0, oz: 0, tile: 1, token: 0, stats: null };
  let structs = new Map(), cells = new Map(), blds = [];
  const detail = new THREE.Group(); scene.add(detail);
  const dTiles = new Map(), grain = grainNormal(), texLoader = typeof createImageBitmap === 'function' ? (() => { // gambar didekode di luar alur utama: tidak tersendat saat ubin baru datang
    const bl = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' }); bl.setCrossOrigin('anonymous');
    return { load: (url, ok, _p, err) => bl.load(url, (bmp) => { const t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true; ok(t); }, undefined, err) };
  })() : new THREE.TextureLoader();
  let dAcc = 9, grains = [];
  w.detail = [3, 2]; // radius (dalam petak) tiap lapisan; 0 = mati

  w.height = (x, z) => {
    if (!w.grid) return 0;
    const u = (x - w.ox) / w.tile * SEG, v = (z - w.oz) / w.tile * SEG, G = w.G;
    if (!(u >= 0 && v >= 0 && u < G - 1 && v < G - 1)) return 0;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = w.grid;
    // interpolasi mengikuti segitiga mesh (diagonal kiri-bawah → kanan-atas) agar persis menempel pada medan yang terlihat
    const a = g[j * G + i], b = g[j * G + i + 1], c = g[(j + 1) * G + i], d = g[(j + 1) * G + i + 1];
    return fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
  };
  const surf = w.height;
  w.height = (x, z) => Math.max(0, surf(x, z)); // permukaan untuk fisika: laut = 0

  const spirals = []; function spiral(r) { if (!spirals[r]) { const a = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) a.push([x, y]); spirals[r] = a.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2); } return spirals[r]; } // ubin terdekat dimuat dulu
  function dropDetail(key) { const t = dTiles.get(key); detail.remove(t.mesh); t.mesh.geometry.dispose(); if (t.mesh.material.map) t.mesh.material.map.dispose(); t.mesh.material.dispose(); dTiles.delete(key); }
  w.updateDetail = (dt, cam) => {
    dAcc += dt; if (!w.grid || dAcc < 0.35) return; dAcc = 0;
    const token = w.token, keep = []; let budget = 3; // maks. 3 ubin baru per 0,35 dtk: tidak ada lonjakan unggah tekstur saat menukik
    LEVELS.forEach((L, li) => {
      const ring = w.detail[li] | 0;
      if (!ring || (L.maxAgl && cam.y - w.height(cam.x, cam.z) > L.maxAgl)) return;
      const n = 2 ** L.z, size = 40075016.686 * Math.cos(w.proj.latR) / n;
      const fx = (w.proj.lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(w.proj.latR)) / Math.PI) / 2 * n;
      const cx = Math.floor(cam.x / size + fx), cy = Math.floor(cam.z / size + fy);
      keep.push({ z: L.z, cx, cy, r: ring + 1 });
      if (!grains[li]) { grains[li] = grain.clone(); grains[li].repeat.set(size / 7, size / 7); grains[li].needsUpdate = true; } // butiran ±7 m
      for (const [dx, dy] of spiral(ring)) {
        const tx = cx + dx, ty = cy + dy, key = `${L.z}/${((tx % n) + n) % n}/${ty}`;
        if (ty < 0 || ty >= n || dTiles.has(key)) continue;
        if (budget-- <= 0) continue;
        const x0 = (tx - fx) * size, z0 = (ty - fy) * size;
        if (x0 < w.ox || z0 < w.oz || x0 + size > w.ox + w.half * 2 || z0 + size > w.oz + w.half * 2) continue;
        const geo = new THREE.PlaneGeometry(size, size, L.seg, L.seg); geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, surf(x0 + size / 2 + pos.getX(i), z0 + size / 2 + pos.getZ(i)) + L.lift);
        geo.computeVertexNormals();
        const mat = groundDetail(new THREE.MeshLambertMaterial({ normalMap: grains[li], normalScale: new THREE.Vector2(0.3, 0.3), polygonOffset: true, polygonOffsetFactor: -1 - li, polygonOffsetUnits: -2 - li * 2 })); // padat (bukan transparan): lapisan di bawahnya tidak ikut dihitung → jauh lebih ringan saat menghadap tanah
        const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x0 + size / 2, 0, z0 + size / 2); mesh.visible = false; mesh.receiveShadow = true; mesh.renderOrder = li + 1;
        mesh.renderOrder = -10 - li; const entry = { mesh, z: L.z, tx, ty }; dTiles.set(key, entry); detail.add(mesh);
        if (w.proj.synthetic) { mat.map = city.paint(x0, z0, size, 512); mesh.visible = true; w.stats.detail++; }
        else texLoader.load(tileUrl('sat', ...key.split('/')), (tex) => {
          if (token !== w.token || dTiles.get(key) !== entry) return tex.dispose();
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = window.SKYWAR_LITE ? 2 : 8;
          mat.map = tex; mat.needsUpdate = true; mesh.visible = true; w.stats.detail++;
        }, undefined, () => { w.stats.detailFail++; });
      }
    });
    for (const [key, t] of dTiles) if (!keep.some((k) => k.z === t.z && Math.abs(t.tx - k.cx) <= k.r && Math.abs(t.ty - k.cy) <= k.r)) dropDetail(key);
  };

  // ---------- struktur yang bisa dihancurkan
  const ckey = (x, z) => Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
  function addStruct(s, parts) {
    s.parts = parts; s.dead = false; structs.set(s.k, s);
    for (const p of parts) for (let x = p.x - p.r; x <= p.x + p.r + CELL; x += CELL) for (let z = p.z - p.r; z <= p.z + p.r + CELL; z += CELL) {
      const k = ckey(x, z); let list = cells.get(k); if (!list) cells.set(k, list = []);
      if (!list.includes(s)) list.push(s);
    }
  }
  // Struktur yang berisi titik p (THREE.Vector3), atau null
  w.hit = (p) => {
    for (const s of cells.get(ckey(p.x, p.z)) || []) {
      if (s.dead || p.y > s.top || p.y < s.base - 5) continue;
      for (const c of s.parts) {
        if (c.top !== undefined && p.y > c.top) continue; // tiap bagian gedung punya tinggi sendiri
        if (c.hw !== undefined ? Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd : (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r) return s;
      }
    }
    return null;
  };
  // Struktur dalam radius ledakan: [{ s, d }]
  w.near = (p, radius) => {
    const out = new Map();
    for (let x = p.x - radius; x <= p.x + radius + CELL; x += CELL) for (let z = p.z - radius; z <= p.z + radius + CELL; z += CELL) {
      for (const s of cells.get(ckey(x, z)) || []) {
        if (s.dead || out.has(s) || p.y > s.top + radius) continue;
        let best = Infinity;
        for (const c of s.parts) best = Math.min(best, Math.max(0, Math.hypot(p.x - c.x, p.z - c.z) - c.r));
        if (best < radius) out.set(s, best);
      }
    }
    return [...out].map(([s, d]) => ({ s, d }));
  };
  const falling = []; // bangunan yang sedang runtuh
  w.destroy = (k) => {
    const s = structs.get(k);
    if (!s || s.dead) return null;
    s.dead = true;
    const f = { s, t: 0, rs: [] };
    if (s.group) { // bahan disalin dulu supaya bangunan lain yang memakai bahan sama tidak ikut gelap
      if (!s.mats) { s.mats = []; s.group.traverse((m) => { if (m.isMesh && m.material && m.material.color) s.mats.push([m, m.material]); }); }
      for (const [m, mat] of s.mats) m.material = mat.clone();
    } else for (const r of s.ranges || [{ b: s.b, v0: s.v0, v1: s.v1 }]) {
      if (!blds[r.b]) continue;
      const pos = blds[r.b].geo.attributes.position, col = blds[r.b].geo.attributes.color, n = r.v1 - r.v0;
      const y0 = new Float32Array(n), c0 = new Float32Array(n * 3), rub = Math.min(14, 3 + (s.top - s.base) * 0.04);
      for (let i = 0; i < n; i++) { y0[i] = pos.getY(r.v0 + i); c0[i * 3] = col.getX(r.v0 + i); c0[i * 3 + 1] = col.getY(r.v0 + i); c0[i * 3 + 2] = col.getZ(r.v0 + i); }
      f.rs.push({ r, y0, c0, rub });
    }
    falling.push(f);
    const c = s.parts[0], center = new THREE.Vector3(c.x, s.base + 6, c.z);
    w.fires.push(center); if (w.fires.length > 14) w.fires.shift();
    return { center, size: Math.max(60, c.r * 1.6), n: s.n, height: s.top - s.base };
  };
  // Dipanggil tiap frame: bangunan ambruk selama ~2 detik (makin lama makin cepat) menjadi puing gelap
  w.animate = (dt) => {
    for (let j = falling.length - 1; j >= 0; j--) {
      const f = falling[j], s = f.s;
      if (!s.dead) { falling.splice(j, 1); continue; }
      f.t = Math.min(1, f.t + dt / 2); const k = f.t * f.t, shake = Math.sin(f.t * 60) * (1 - f.t);
      if (s.group) {
        s.group.scale.y = 1 - 0.88 * k;
        for (const [m, mat] of s.mats) m.material.color.copy(mat.color).multiplyScalar(1 - 0.75 * k);
      } else for (const { r, y0, c0, rub } of f.rs) {
        const pos = blds[r.b].geo.attributes.position, col = blds[r.b].geo.attributes.color;
        for (let i = 0, n = r.v1 - r.v0; i < n; i++) {
          const v = r.v0 + i;
          if (y0[i] > s.base + 3) pos.setY(v, y0[i] + (s.base + 2 + ((v * 7) % 5) / 5 * rub - y0[i]) * k + shake * 0.6);
          col.setXYZ(v, c0[i * 3] * (1 - 0.7 * k), c0[i * 3 + 1] * (1 - 0.72 * k), c0[i * 3 + 2] * (1 - 0.74 * k));
        }
        pos.needsUpdate = col.needsUpdate = true;
      }
      if (f.t >= 1) falling.splice(j, 1);
    }
  };
  w.restoreAll = () => {
    w.fires = []; falling.length = 0;
    for (const bld of Object.values(blds)) if (bld) { bld.geo.attributes.position.array.set(bld.pos0); bld.geo.attributes.color.array.set(bld.col0); bld.geo.attributes.position.needsUpdate = bld.geo.attributes.color.needsUpdate = true; }
    for (const s of structs.values()) {
      if (s.group) { s.group.scale.y = 1; for (const [m, mat] of s.mats || []) m.material = mat; }
      s.dead = false;
    }
  };

  // Bangunan dikelompokkan menjadi tiga kelas dengan bahan berbeda: rumah/ruko, perkantoran, menara kaca
  // Tanam pohon dari satu ubin citra satelit (dibaca kecil 64×64 piksel); batas jumlah mengikuti kualitas grafis
  function treeAt() {}
  const _tp = new THREE.Vector3();
  function plantTrees(img, x0, z0, size, token) {
    const max = w.treeMax || 0; if (!max || !img || treeAt.n >= max) return;
    let data; try { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, 64, 64); data = cx.getImageData(0, 0, 64, 64).data; } catch { return; }
    const lim = w.limit || ARENA, step = size / 64, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const spots = [[], []];
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const o = (j * 64 + i) * 4, r = data[o], g = data[o + 1], b = data[o + 2];
      if (!(g > r * 1.06 && g > b * 1.15 && g > 35 && g < 190)) continue; // hijau vegetasi, bukan air/atap/jalan (air dangkal kebiruan ditolak)
      const per = g > r * 1.2 ? 3 : 1;
      for (let k = 0; k < per; k++) {
        const x = x0 + (i + Math.random()) * step, z = z0 + (j + Math.random()) * step;
        if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
        if (Math.random() > Math.exp(-((x * x + z * z) / 3.2e7))) continue; // paling rapat di tengah peta (±5 km), tempat pertempuran
        const h = w.height(x, z); if (h < 2.5 || w.near(_tp.set(x, h + 4, z), 6).size) continue; // tidak di laut, tidak menembus gedung
        spots[Math.random() < 0.25 ? 1 : 0].push(x, h, z);
      }
    }
    if (token !== w.token) return;
    [treeAt.kit.broad, treeAt.kit.pine].forEach((geo, v) => {
      const a = spots[v], n = Math.min(a.length / 3, max - treeAt.n, Math.ceil(max / 10)); if (n <= 0) return;
      const im = new THREE.InstancedMesh(geo, treeAt.kit.mat, n);
      for (let q = 0; q < n; q++) { const s = 0.8 + Math.random() * 0.9; Q.setFromAxisAngle(Y, Math.random() * 6.28); M.compose(P.set(a[q * 3], a[q * 3 + 1] - 0.3, a[q * 3 + 2]), Q, S.set(s, s * (0.85 + Math.random() * 0.4), s)); im.setMatrixAt(q, M); }
      im.castShadow = !!window.SKYWAR_ULTRA; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); treeAt.n += n; w.stats.trees = treeAt.n;
    });
  }
  function addBuildings(list) {
    const B = {}; // gedung dikelompokkan per jenis dan per petak 2,5 km (lebih sedikit langkah gambar): petak di luar pandangan kamera tidak digambar
    const ROOF = [[0.66, 0.36, 0.27], [0.58, 0.31, 0.24], [0.62, 0.6, 0.57], [0.5, 0.5, 0.5], [0.72, 0.42, 0.3]]; // genteng tanah liat dan beton
    list.forEach((b, idx) => {
      const meta = typeof b[1] === 'string' ? b[1].split('|') : [], off = meta.length ? 2 : 1; // data baru: [tinggi, "jenis|atap|dinding|atap", titik...]
      const [kind = '', roofShape = '', wallHex = '', roofHex = ''] = meta;
      const n = (b.length - off) / 2;
      if (n < 3) return;
      let pts = [], cx = 0, cz = 0;
      for (let i = 0; i < n; i++) { pts.push(new THREE.Vector2(b[off + i * 2], b[off + 1 + i * 2])); cx += pts[i].x / n; cz += pts[i].y / n; }
      if (THREE.ShapeUtils.isClockWise(pts)) pts = pts.reverse();
      const area = Math.abs(THREE.ShapeUtils.area(pts)), hgt = b[0], cls = hgt > 60 ? 2 : hgt > 14 ? 1 : 0, bk = cls * 10000 + (Math.floor(cz / 2500) + 50) * 100 + Math.floor(cx / 2500) + 50, o = B[bk] || (B[bk] = { pos: [], col: [], uv: [] });
      const push = (x, y, z, c, s, u, v) => { o.pos.push(x, y, z); o.col.push(c[0] * s, c[1] * s, c[2] * s); o.uv.push(u, v); };
      const base = w.height(cx, cz) - 2, top = base + 2 + hgt, v0 = o.pos.length / 3;
      const rnd = (Math.abs(cx * 7.3 + cz * 3.1) % 100) / 100, shade = 0.7 + rnd * 0.3;
      const hex = (h) => [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255].map((v) => Math.min(1.25, v * 1.35));
      let wall = cls === 2 ? [0.85 + rnd * 0.15, 0.95, 1] : cls === 1 ? [1, 0.98 - rnd * 0.08, 0.95 - rnd * 0.12] : [1, 1 - rnd * 0.1, 0.96 - rnd * 0.2];
      let roof = cls === 0 ? ROOF[Math.floor(rnd * 4.99)] : cls === 1 ? [0.55, 0.55, 0.54] : [0.36, 0.4, 0.44];
      if (kind === 'i') { wall = [0.78, 0.82, 0.86]; roof = [0.7 + rnd * 0.1, 0.72 + rnd * 0.1, 0.74]; } // pabrik/gudang: seng abu-abu
      else if (kind === 'r') { wall = [1, 0.98, 0.92]; roof = [0.3, 0.52, 0.44]; } // tempat ibadah: dinding putih, kubah hijau
      if (wallHex) wall = hex(wallHex);
      if (roofHex) roof = hex(roofHex);
      // Atap: rumah kecil beratap limas (genteng), tempat ibadah berkubah, sisanya datar
      const small = area < 700 && hgt < 15, pitched = roofShape === 'p' || (small && roofShape !== 'f' && (kind === 'h' || kind === '' && cls === 0));
      const rs = cls === 0 ? shade * 1.5 : shade * 1.3, tris = THREE.ShapeUtils.triangulateShape(pts, []);
      if (pitched) {
        const rise = Math.min(7, 0.38 * Math.sqrt(area));
        for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; push(p.x, top, p.y, roof, rs, 0.01, 0.01); push(cx, top + rise, cz, roof, rs * 1.08, 0.01, 0.01); push(q.x, top, q.y, roof, rs, 0.01, 0.01); }
      } else for (const t of tris) for (const k of [t[0], t[2], t[1]]) push(pts[k].x, top, pts[k].y, roof, rs, 0.01, 0.01);
      if (roofShape === 'd' || (kind === 'r' && area > 150)) { // kubah setengah bola di tengah atap
        const R = Math.min(18, Math.sqrt(area / Math.PI) * 0.55), SEG = 10, ring = (i, j) => { const a = j / SEG * Math.PI * 2, e = i / 4 * Math.PI / 2; return [cx + Math.cos(a) * Math.cos(e) * R, top + Math.sin(e) * R, cz + Math.sin(a) * Math.cos(e) * R]; };
        for (let i = 0; i < 4; i++) for (let j = 0; j < SEG; j++) {
          const a = ring(i, j), bq = ring(i, j + 1), c = ring(i + 1, j + 1), d = ring(i + 1, j);
          for (const v of [a, c, bq, a, d, c]) push(v[0], v[1], v[2], roof, shade * 1.4, 0.01, 0.01);
        }
      }
      if (!pitched && roofShape !== 'd' && kind !== 'r' && hgt > 18 && area > 300) { // peralatan atap: unit AC / tangki air / ruang lift
        const k = Math.sqrt(area) * 0.12, cnt = 1 + Math.floor(rnd * 3);
        for (let u = 0; u < cnt; u++) {
          const bx = cx + (((rnd * 97 + u * 31) % 1) - 0.5) * k * 2, bz = cz + (((rnd * 53 + u * 17) % 1) - 0.5) * k * 2, hx = 1.5 + ((rnd * 7 + u) % 1) * k * 0.4, hz = 1.5 + ((rnd * 11 + u) % 1) * k * 0.3, hy = 1.8 + ((u + rnd) % 1) * 2.5, c = [0.72, 0.73, 0.72];
          const X = [bx - hx, bx + hx], Z = [bz - hz, bz + hz], y0 = top, y1 = top + hy;
          const f = (p) => push(p[0], p[1], p[2], c, shade * 1.1, 0.01, 0.01);
          for (const [a1, b1, c1, d1] of [[[X[0], y1, Z[0]], [X[0], y1, Z[1]], [X[1], y1, Z[1]], [X[1], y1, Z[0]]], [[X[0], y0, Z[1]], [X[1], y0, Z[1]], [X[1], y1, Z[1]], [X[0], y1, Z[1]]], [[X[1], y0, Z[0]], [X[0], y0, Z[0]], [X[0], y1, Z[0]], [X[1], y1, Z[0]]], [[X[1], y0, Z[1]], [X[1], y0, Z[0]], [X[1], y1, Z[0]], [X[1], y1, Z[1]]], [[X[0], y0, Z[0]], [X[0], y0, Z[1]], [X[0], y1, Z[1]], [X[0], y1, Z[0]]]]) { f(a1); f(b1); f(c1); f(a1); f(c1); f(d1); }
        }
      }
      const bay = cls === 2 ? 3.2 : cls === 1 ? 5 : 4.2, floor = cls === 2 ? 3.6 : 3.4;
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n], len = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / bay)), vt = Math.max(1, Math.round((top - base) / floor));
        const ao = shade * 0.55; // kaki gedung lebih gelap: terlihat menapak tanah walau bayangan mati
        push(p.x, base, p.y, wall, ao, 0, 0); push(q.x, top, q.y, wall, shade, len, vt); push(q.x, base, q.y, wall, ao, len, 0);
        push(p.x, base, p.y, wall, ao, 0, 0); push(p.x, top, p.y, wall, shade, 0, vt); push(q.x, top, q.y, wall, shade, len, vt);
      }
      let r = 0; for (const p of pts) r = Math.max(r, Math.hypot(p.x - cx, p.y - cz));
      addStruct({ k: 'B' + idx, b: bk, base, top, v0, v1: o.pos.length / 3, hm: Math.round(Math.max(30, Math.min(800, area * hgt / 150))) }, [{ x: cx, z: cz, r: Math.min(r, Math.sqrt(area / Math.PI) * 1.25) }]);
    });
    const mats = [];
    blds = {};
    for (const [key, o] of Object.entries(B)) blds[key] = ((o, cls) => {
      if (!o.pos.length) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
      geo.computeVertexNormals();
      if (!mats[cls]) {
        const opt = { vertexColors: true, map: facadeTexture(cls), emissiveMap: city.windowGlow(), emissive: 0xffc98a, emissiveIntensity: 0, side: THREE.DoubleSide };
        mats[cls] = cls === 2 && !window.SKYWAR_LITE ? new THREE.MeshStandardMaterial({ ...opt, metalness: 0.75, roughness: 0.18 }) : new THREE.MeshLambertMaterial(opt);
        (window.SKYWAR_GLOW = window.SKYWAR_GLOW || []).push(mats[cls]);
        if (window.SKYWAR_NIGHT) mats[cls].emissiveIntensity = window.SKYWAR_NIGHT;
      }
      const m = new THREE.Mesh(geo, mats[cls]); geo.computeBoundingSphere(); m.userData.bld = true;
      m.castShadow = !!window.SKYWAR_HEAVY; m.receiveShadow = true;
      group.add(m);
      return { geo, pos0: Float32Array.from(o.pos), col0: Float32Array.from(o.col) };
    })(o, Math.floor(key / 10000));
  }

  // Kota fiksi: gedung dibangkitkan program (lihat city.js)
  function addCity() {
    const c = city.build(w.height);
    blds = c.meshes.map((m) => { if (!m) return null; group.add(m); return { geo: m.geometry, pos0: Float32Array.from(m.geometry.attributes.position.array), col0: Float32Array.from(m.geometry.attributes.color.array) }; });
    for (const e of c.extras) group.add(e);
    c.buildings.forEach((b, i) => addStruct({ k: 'B' + i, base: b.base, top: b.top, ranges: b.ranges, hm: b.hm }, b.parts));
    return c.count;
  }

  function addLandmarks(map) {
    map.landmarks.forEach((o, i) => {
      const g = new THREE.Group();
      let top, x, z, parts;
      if (o.t === 'bridge') {
        const a = toLocal(map, o.a[0], o.a[1]), b = toLocal(map, o.b[0], o.b[1]);
        top = buildBridge(g, o, a, b); x = g.position.x; z = g.position.z;
        g.position.y = Math.max(0, Math.min(w.height(a[0], a[1]), w.height(b[0], b[1])));
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 70));
        parts = []; for (let j = 0; j <= n; j++) parts.push({ x: a[0] + (b[0] - a[0]) * j / n, z: a[1] + (b[1] - a[1]) * j / n, r: Math.max(40, o.w || 12) });
        parts.unshift({ x, z, r: 45 });
      } else {
        [x, z] = pointOf(map, o);
        const [h, r] = LANDMARK[o.t](g, o);
        top = o.h || h; parts = [{ x, z, r }];
        g.position.set(x, w.height(x, z), z);
        g.rotation.y = -(o.rot || 0) * Math.PI / 180;
      }
      group.add(g);
      const s = { k: 'L' + i, group, base: g.position.y, top: g.position.y + top, n: o.n, hm: structHp(o), tgt: !!o.tgt };
      addStruct(s, parts);
      if (o.n) w.labels.push({ n: o.n, s, tgt: !!o.tgt, pos: new THREE.Vector3(x, g.position.y + top + 15, z) });
    });
  }

  // Pangkalan tiap tim: landasan (atau kapal induk), hanggar, dan tiang cahaya berwarna tim. Tempat isi ulang.
  function addBases(map) {
    w.bases = map.bases.map((b, team) => {
      const [x, z] = pointOf(map, b), y = Math.max(0, w.height(x, z)), g = new THREE.Group();
      if (b.carrier) LANDMARK.carrier(g);
      else {
        box(g, 46, 1.2, 1100, 0x2c2e31, 0, 0.6, 0);
        for (let i = -5; i <= 5; i++) box(g, 1.6, 0.3, 40, 0xe8e8e8, 0, 1.3, i * 95);
        box(g, 22, 1, 700, 0x3a3c3f, 60, 0.5, 100);
        for (const zz of [-120, -40, 40]) { const h = mesh(g, new THREE.CylinderGeometry(20, 20, 60, 14, 1, false, 0, Math.PI), 0x6f7a66, 115, 0, zz); h.rotation.x = Math.PI / 2; h.rotation.z = Math.PI / 2; h.rotation.y = Math.PI / 2; }
        box(g, 10, 22, 10, 0xd8d8d2, 100, 11, 200); box(g, 14, 5, 14, 0x9fd0e8, 100, 24, 200);
      }
      g.position.set(x, y + (b.carrier ? 0 : 0.5), z); g.rotation.y = -(b.rot || 0) * Math.PI / 180;
      group.add(g);
      const col = TEAM_COL[team];
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 1800, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, fog: false, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(x, y + 900, z); group.add(beam);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(REARM.radius, 5, 6, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, fog: false }));
      ring.rotation.x = Math.PI / 2; ring.position.set(x, y + 30, z); group.add(ring);
      return { n: b.n, team, x, z, y, carrier: !!b.carrier, rot: b.rot || 0, pos: new THREE.Vector3(x, y + 60, z) };
    });
  }

  // progress(teks, selesai) dipanggil selama pemuatan. Kegagalan sumber peta tidak menghentikan permainan.
  w.load = async (map, mapIdx, progress) => {
    const token = ++w.token;
    treeAt.n = 0; w.stats && (w.stats.trees = 0);
    while (group.children.length) { const c = group.children.pop(); disposeObj(c); }
    w.labels = []; w.bases = []; w.fires = []; w.grid = null; structs = new Map(); cells = new Map(); blds = [];
    for (const key of [...dTiles.keys()]) dropDetail(key);
    for (const t of grains) if (t) t.dispose(); grains = [];
    w.proj = { lon: map.lon, latR: map.lat * Math.PI / 180, synthetic: !!map.synthetic };
    const n = 2 ** TZ, latR = map.lat * Math.PI / 180;
    const fx = (map.lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(latR)) / Math.PI) / 2 * n;
    const tile = 40075016.686 * Math.cos(latR) / n;
    let TN = Math.round(COVER / tile); if (TN % 2 === 0) TN++; TN = Math.max(3, Math.min(11, TN));
    const tx0 = Math.floor(fx) - (TN - 1) / 2, ty0 = Math.floor(fy) - (TN - 1) / 2;
    const G = TN * SEG + 1, grid = new Float32Array(G * G);
    w.tile = tile; w.G = G; w.ox = (tx0 - fx) * tile; w.oz = (ty0 - fy) * tile; window.SKYWAR_MAPBOX = [w.ox, w.oz, w.ox + TN * tile, w.oz + TN * tile]; // batas citra satelit (untuk laut)
    w.half = TN * tile / 2; w.limit = Math.min(ARENA, w.half * 0.85);

    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const tiles = [];
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) tiles.push({ i, j, x: ((tx0 + i) % n + n) % n, y: ty0 + j });
    let done = 0, failed = 0, hMin = Infinity, hMax = 0;
    const relief = map.relief || RELIEF; // kontur diperkuat agar terbaca dari udara
    const st = w.stats = { elevFail: 0, elevTotal: tiles.length, satOk: 0, satFail: 0, satTotal: tiles.length, detail: 0, detailFail: 0, buildings: -1, hMin: 0, hMax: 0 };
    await Promise.all(tiles.map(async (c) => {
      try {
        if (map.synthetic) { // medan buatan program
          const ea = c.i === TN - 1 ? SEG : SEG - 1, eb = c.j === TN - 1 ? SEG : SEG - 1;
          for (let b = 0; b <= eb; b++) for (let a = 0; a <= ea; a++) {
            const hgt = city.elev(w.ox + (c.i + a / SEG) * tile, w.oz + (c.j + b / SEG) * tile);
            if (hgt > hMax) hMax = hgt; if (Math.max(0, hgt) < hMin) hMin = Math.max(0, hgt);
            grid[(c.j * SEG + b) * G + c.i * SEG + a] = hgt <= 0 ? SEA : hgt;
          }
          return;
        }
        if (c.y < 0 || c.y >= n) throw new Error('luar peta');
        const img = await loadImage(tileUrl('elev', TZ, c.x, c.y));
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, 256, 256).data;
        const ea = c.i === TN - 1 ? SEG : SEG - 1, eb = c.j === TN - 1 ? SEG : SEG - 1;
        for (let b = 0; b <= eb; b++) for (let a = 0; a <= ea; a++) {
          const k = (Math.min(255, b * 8) * 256 + Math.min(255, a * 8)) * 4;
          const raw = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768, hgt = Math.max(0, raw);
          if (hgt < hMin) hMin = hgt; if (hgt > hMax) hMax = hgt;
          grid[(c.j * SEG + b) * G + c.i * SEG + a] = raw <= 0 ? SEA : hgt * relief; // laut diturunkan agar air beranimasi terlihat
        }
      } catch { failed++; }
      if (token === w.token) progress(`Memuat medan… ${++done}/${tiles.length}`);
    }));
    if (token !== w.token) return;
    for (let pass = 0; pass < 2; pass++) for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) { // paku/lubang palsu dari data elevasi yang rusak
      const k = j * G + i, nb = [grid[k - 1], grid[k + 1], grid[k - G], grid[k + G]], mx = Math.max(...nb), mn = Math.min(...nb);
      if (grid[k] > mx + 40 * relief || grid[k] < mn - 40 * relief) grid[k] = (nb[0] + nb[1] + nb[2] + nb[3]) / 4;
    }
    w.grid = grid;
    st.elevFail = failed; st.hMin = Math.round(hMin === Infinity ? 0 : hMin); st.hMax = Math.round(hMax);

    const loader = new THREE.TextureLoader();
    for (const c of tiles) {
      const geo = new THREE.PlaneGeometry(tile, tile, SEG, SEG);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let b = 0; b <= SEG; b++) for (let a = 0; a <= SEG; a++) pos.setY(b * (SEG + 1) + a, grid[(c.j * SEG + b) * G + c.i * SEG + a]);
      geo.computeVertexNormals(); // bayangan lereng
      const m = groundDetail(new THREE.MeshLambertMaterial({ color: 0x5c7a58 }));
      if (!treeAt.kit) { treeAt.kit = treeKit(); treeAt.n = 0; }
      const tm = new THREE.Mesh(geo, m);
      tm.position.set(w.ox + (c.i + 0.5) * tile, 0, w.oz + (c.j + 0.5) * tile);
      tm.receiveShadow = true;
      group.add(tm);
      if (map.synthetic) { m.map = city.paint(w.ox + c.i * tile, w.oz + c.j * tile, tile, 512); m.color.set(0xffffff); st.satOk++; }
      else if (c.y >= 0 && c.y < n) loader.load(tileUrl('sat', TZ, c.x, c.y), (tex) => {
        if (token !== w.token) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = window.SKYWAR_LITE ? 2 : 8;
        m.map = tex; m.color.set(0xffffff); m.needsUpdate = true; st.satOk++;
        plantTrees(tex.image, w.ox + c.i * tile, w.oz + c.j * tile, tile, token);
      }, undefined, () => { st.satFail++; });
      else st.satFail++;
    }
    addLandmarks(map);
    addBases(map);
    progress(failed === tiles.length ? 'Data ketinggian tidak tersedia — medan datar. Memuat bangunan…' : 'Memuat bangunan…');
    let ok = false;
    if (map.synthetic) { await new Promise((r) => setTimeout(r, 30)); st.buildings = addCity(); ok = true; }
    else try {
      const r = await fetch('/buildings/' + mapIdx);
      if (r.ok) { const list = await r.json(); ok = true; if (token === w.token) { addBuildings(list); st.buildings = list.length; } }
    } catch { /* tanpa bangunan */ }
    if (token === w.token) progress(ok ? '' : 'Bangunan tidak tersedia (sumber OpenStreetMap tidak dapat dihubungi).', true);
  };
  // Permukaan padat (tanah, gedung) untuk raycast cepat three-mesh-bvh; pohon & air tidak ikut
  let treeCull = 0; const _tc = new THREE.Vector3();
  w.cullTrees = (cam) => { // pohon lebih dari 3 km tidak digambar (terlalu kecil untuk terlihat, tapi tetap mahal)
    if (++treeCull % 15) return;
    group.traverse((o) => { if (o.isInstancedMesh && o.boundingSphere && !o.userData.off) { _tc.copy(o.boundingSphere.center); o.visible = _tc.distanceTo(cam) - o.boundingSphere.radius < 3000; } });
  };
  let texOff = false; const flatMat = new THREE.MeshLambertMaterial({ color: 0x8a9a7a });
  w.toggleTexture = () => { // hanya bentuk ketinggian tanah, tanpa citra satelit
    texOff = !texOff;
    group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.userData.bld) return;
      if (texOff && o.material && o.material.map) { o.userData.mat0 = o.material; o.material = flatMat; } else if (!texOff && o.userData.mat0) { o.material = o.userData.mat0; delete o.userData.mat0; } });
    detail.visible = !texOff; return !texOff;
  };
  w.toggleBuildings = () => { let on; group.traverse((o) => { if (o.userData.bld) { o.visible = on = on ?? !o.visible; } }); return !!on; };
  w.toggleTrees = () => { let on; group.traverse((o) => { if (o.isInstancedMesh) { on = on ?? !!o.userData.off; o.userData.off = !on; o.visible = on; } }); return !!on; };
  w.solids = () => { const out = []; let built = 0; group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry.attributes.position) { if (!o.geometry.boundsTree && o.geometry.computeBoundsTree) { if (built++ > 0) return; o.geometry.computeBoundsTree(); } out.push(o); } }); return out; }; // BVH dibangun satu per panggilan: tidak ada jeda panjang
  return w;
}
