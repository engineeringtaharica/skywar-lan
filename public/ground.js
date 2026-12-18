// Penghuni darat: dinosaurus raksasa (netral, menyembur api) dan meriam pertahanan udara pangkalan.
// Titik asal model = pusat sasaran (kaki berada di -spec.cy), arah depan = -z seperti pesawat.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
const draco = new DRACOLoader().setDecoderPath('/addons/libs/draco/gltf/'); // model .glb dikompres Draco (tools/kompres-model.sh)
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Model 3D dinosaurus dari Sketchfab (public/models). Tinggi dalam meter; rotY memutar model agar kepala menghadap −z.
// Model buatan program tetap dipakai dari jauh (ringan) dan bila file GLB tidak ada.
const DINO_GLB = { trex: { file: 'dino_trex.glb', h: 75, rotY: Math.PI }, brachio: { file: 'dino_brachio.glb', h: 118, rotY: 0 }, tricera: { file: 'dino_tricera.glb', h: 50, rotY: Math.PI } };
const dinoCache = new Map();
const loadDino = (type) => {
  if (!dinoCache.has(type)) dinoCache.set(type, new Promise((ok) => new GLTFLoader().setDRACOLoader(draco).load('/models/' + DINO_GLB[type].file, ok, undefined, () => ok(null))));
  return dinoCache.get(type);
};

const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0.02 }, o));
function add(g, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.rotation.set(rx, 0, rz);
  mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh;
}
const SPH = new THREE.SphereGeometry(1, 20, 14), CYL = new THREE.CylinderGeometry(1, 1, 1, 14), CONE = new THREE.ConeGeometry(1, 1, 14), BOX = new THREE.BoxGeometry(1, 1, 1);

function dino(type, color) {
  const g = new THREE.Group(), skin = mat(color), dark = mat(new THREE.Color(color).multiplyScalar(0.6)), eye = mat(0xffd020, { emissive: 0xff8000, emissiveIntensity: 2 }), bone = mat(0xe8e2cf);
  const legs = (xs, zs, r, h) => { for (const x of xs) for (const z of zs) { // kaki berporos di pinggul supaya bisa melangkah
    const hip = new THREE.Group(); hip.position.set(x, h, z); g.add(hip); g.userData.legs = (g.userData.legs || []).concat(hip);
    add(hip, CYL, skin, 0, -h / 2, 0, r, h, r); add(hip, SPH, dark, 0, 1.5 - h, -r * 0.5, r * 1.2, 2, r * 1.6); } };
  const eyes = (x, y, z, r) => { add(g, SPH, eye, -x, y, z, r, r, r); add(g, SPH, eye, x, y, z, r, r, r); };
  let mouth;
  if (type === 'trex') { // dua kaki, kepala besar, ±75 m
    legs([-10, 10], [4], 6.5, 36);
    add(g, SPH, skin, 0, 46, 0, 15, 17, 30, -0.25); add(g, CONE, skin, 0, 40, 44, 10, 56, 10, Math.PI / 2 + 0.12);
    add(g, CYL, skin, 0, 60, -24, 9, 22, 9, -0.9); add(g, SPH, skin, 0, 68, -38, 10, 10, 17); add(g, BOX, dark, 0, 61, -42, 13, 4, 22);
    for (let i = 0; i < 6; i++) { add(g, CONE, bone, -5 + (i % 2) * 10, 62.5, -34 - Math.floor(i / 2) * 7, 1, 3, 1, Math.PI); }
    add(g, CYL, skin, -11, 48, -22, 1.8, 10, 1.8, 0.9); add(g, CYL, skin, 11, 48, -22, 1.8, 10, 1.8, 0.9);
    eyes(7.5, 72, -44, 1.8); mouth = [0, 63, -54];
  } else if (type === 'brachio') { // leher sangat panjang, ±115 m
    legs([-12, 12], [-18, 18], 6.5, 42);
    add(g, SPH, skin, 0, 54, 0, 17, 19, 34); add(g, CONE, skin, 0, 46, 56, 9, 60, 9, Math.PI / 2 + 0.25);
    add(g, CYL, skin, 0, 86, -42, 6.5, 70, 6.5, -0.55); add(g, SPH, skin, 0, 116, -64, 6.5, 6.5, 11); add(g, SPH, dark, 0, 121, -60, 3, 3, 4);
    eyes(5.2, 118, -68, 1.4); mouth = [0, 114, -76];
  } else { // triceratops: empat kaki, perisai leher, tiga tanduk, ±50 m
    legs([-13, 13], [-20, 20], 7, 24);
    add(g, SPH, skin, 0, 38, 2, 19, 19, 38); add(g, CONE, skin, 0, 32, 54, 9, 44, 9, Math.PI / 2 + 0.2);
    add(g, SPH, skin, 0, 38, -44, 12, 12, 16); add(g, CYL, dark, 0, 50, -34, 22, 3, 22, 1.1);
    add(g, CONE, bone, -7, 54, -52, 2.2, 22, 2.2, -1.0); add(g, CONE, bone, 7, 54, -52, 2.2, 22, 2.2, -1.0); add(g, CONE, bone, 0, 42, -62, 1.8, 9, 1.8, -0.9);
    add(g, CONE, dark, 0, 33, -60, 5, 9, 5, -Math.PI / 2);
    eyes(10, 42, -50, 1.6); mouth = [0, 33, -66];
  }
  return { g, mouth };
}

function aaSite(color) {
  const g = new THREE.Group(), steel = mat(0x4a5246, { metalness: 0.4, roughness: 0.6 }), sand = mat(0xa9966e), con = mat(0x7d8078), body = mat(color);
  add(g, new THREE.TorusGeometry(15, 2.2, 8, 24), sand, 0, 1.5, 0, 1, 1, 1.4, Math.PI / 2); // lingkar karung pasir
  add(g, CYL, steel, 0, 2, 0, 5, 4, 5); add(g, BOX, body, 0, 6, 0, 6, 4, 7);
  for (const x of [-1.6, 1.6]) add(g, CYL, steel, x, 12, -7, 0.55, 18, 0.55, -0.85); // laras kembar
  add(g, BOX, con, 30, 4, 6, 18, 8, 12); add(g, BOX, con, -28, 3, 10, 12, 6, 10); add(g, BOX, body, 4, 3, 32, 10, 6, 22); // bunker, gudang, hanggar kecil
  add(g, CYL, steel, 30, 13, 6, 0.5, 10, 0.5); add(g, SPH, steel, 30, 19, 6, 5, 5, 1.2, 0.5); // radar
  return { g, mouth: [0, 18, -13] };
}

export function buildGround(spec) {
  const root = new THREE.Group(), made = spec.dino ? dino(spec.dino, spec.vis.color) : aaSite(spec.vis.color);
  const k = spec.scale || 1; made.g.scale.setScalar(k);
  made.g.position.y = -spec.cy; root.add(made.g);
  root.userData.mouth = new THREE.Vector3(made.mouth[0] * k, made.mouth[1] * k - spec.cy, made.mouth[2] * k);
  const legs = made.g.userData.legs || [];
  root.userData.walk = (ph, on) => legs.forEach((l, i) => { l.rotation.x = on ? Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.4 : 0; });
  const cfg = spec.dino && DINO_GLB[spec.dino];
  if (cfg && !window.SKYWAR_LITE) loadDino(spec.dino).then((gltf) => {
    if (!gltf) return;
    const m = cloneSkinned(gltf.scene), holder = new THREE.Group();
    m.rotation.y = cfg.rotY; holder.add(m);
    const mixer = new THREE.AnimationMixer(m);
    const clip = gltf.animations[0] && gltf.animations[0].clone();
    if (clip) { // gerakan berpindah tempat dari file dibuang: posisi diatur server, animasi hanya menggerakkan tubuh
      const roots = new Set(); m.traverse((o) => { if (o.isBone && !(o.parent && o.parent.isBone)) roots.add(o.name); });
      clip.tracks = clip.tracks.filter((t) => !(t.name.endsWith('.position') && roots.has(t.name.slice(0, -9)))); // hanya tulang akar
      mixer.clipAction(clip).play(); mixer.update(0.01);
    }
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder, true), s = cfg.h * k / Math.max(1e-3, box.max.y - box.min.y);
    holder.scale.setScalar(s); holder.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s - spec.cy, -(box.min.z + box.max.z) / 2 * s);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    const len = (box.max.z - box.min.z) * s;
    root.userData.mouth.set(0, cfg.h * k * 0.8 - spec.cy, -len * 0.48); // api keluar dari depan atas (kepala)
    root.add(holder); made.g.visible = false;
    root.userData.mixer = mixer;
  });
  return root;
}
