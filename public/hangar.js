// Hangar 3D di menu: pesawat pilihan diputar di landasan (seperti War Thunder / World of Warplanes).
// Renderer sendiri yang ringan: resolusi maks. 1×, 30 FPS, hanya jalan saat menu/lobi terbuka.
import * as THREE from 'three';
import { buildPlane, buildProto } from './models.js';

const cv = document.createElement('canvas'); cv.id = 'hangar';
document.body.prepend(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: !window.SKYWAR_LITE, powerPreference: 'low-power' });
r.setPixelRatio(Math.min(devicePixelRatio, window.SKYWAR_LITE ? 0.75 : 1));
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
r.shadowMap.enabled = !window.SKYWAR_LITE; r.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b2838); scene.fog = new THREE.Fog(0x1b2838, 40, 140);
const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 400);
scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x3a3128, 1.6));
const sun = new THREE.DirectionalLight(0xffe2b8, 3.2); sun.position.set(-18, 30, 14); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 }); sun.shadow.bias = -0.0005; scene.add(sun);
const rim = new THREE.DirectionalLight(0x6fa8ff, 1.4); rim.position.set(20, 8, -20); scene.add(rim);

// landasan beton dengan garis sambungan dan bercak oli
const tc = document.createElement('canvas'); tc.width = tc.height = 512; const g = tc.getContext('2d');
g.fillStyle = '#6d6f70'; g.fillRect(0, 0, 512, 512);
for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? '#ffffff0c' : '#0000000f'; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
for (let i = 0; i < 14; i++) { g.fillStyle = '#2a2a2a18'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 10 + Math.random() * 40, 6 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill(); }
g.strokeStyle = '#3a3b3c'; g.lineWidth = 3; for (let k = 0; k <= 512; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); }
const tex = new THREE.CanvasTexture(tc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// garis kuning parkir
const line = new THREE.Mesh(new THREE.RingGeometry(9.6, 9.9, 64), new THREE.MeshBasicMaterial({ color: 0xc9a227 })); line.rotation.x = -Math.PI / 2; line.position.y = 0.02; scene.add(line);

const stand = new THREE.Group(); scene.add(stand);
let cur = null, curId = '', yaw = 0.7, pitch = 0.18, dist = 26, drag = false, auto = true, lastT = 0, acc = 0;
cv.addEventListener('pointerdown', (e) => { drag = true; auto = false; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointerup', () => { drag = false; setTimeout(() => { auto = true; }, 4000); });
cv.addEventListener('pointermove', (e) => { if (drag) { yaw -= e.movementX * 0.006; pitch = Math.max(0.04, Math.min(0.9, pitch + e.movementY * 0.004)); } });
cv.addEventListener('wheel', (e) => { dist = Math.max(12, Math.min(48, dist * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: true });

export function show(spec) {
  if (!spec || spec.id === curId) return;
  curId = spec.id;
  if (cur) { stand.remove(cur); }
  cur = buildPlane(spec);
  cur.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  cur.position.y = (spec.vis && spec.vis.rad ? spec.vis.rad : 1) * 1.25 + 0.6; // berdiri di atas roda
  if (cur.userData.setGear) cur.userData.setGear(1);
  stand.add(cur);
  dist = Math.max(20, (spec.vis ? Math.max(spec.vis.span || 0, spec.vis.len || 0) : 12) * 2.6);
}

function frame(t) {
  requestAnimationFrame(frame);
  const on = window.SKYWAR_MENU_OPEN ? window.SKYWAR_MENU_OPEN() : true;
  cv.style.display = on ? 'block' : 'none';
  if (!on) return;
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t; acc += dt;
  if (acc < 1 / 30) return; // 30 FPS cukup untuk menu
  const step = acc; acc = 0;
  const w = innerWidth, h = innerHeight;
  if (cv.width !== Math.floor(w * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  if (auto) yaw += step * 0.18;
  // pesawat sedikit di kanan tengah layar (panel info di kiri, kartu pesawat di bawah)
  const tx = 0;
  cam.position.set(Math.sin(yaw) * dist, 1.5 + Math.sin(pitch) * dist, Math.cos(yaw) * dist);
  const tgt = new THREE.Vector3(tx * Math.cos(yaw), 2.2, -tx * Math.sin(yaw)); cam.lookAt(tgt);
  if (cur && cur.userData.animate) cur.userData.animate(step, { throttle: 0.25, gearDown: true });
  r.render(scene, cam);
}
requestAnimationFrame(frame);

// Siluet tampak atas untuk kartu pesawat (dari model ringan, tanpa mengunduh .glb)
let sr = null; const sScene = new THREE.Scene(), sCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), sMat = new THREE.MeshBasicMaterial({ color: 0xc9d6e6 });
export function silhouette(spec) {
  if (!sr) { sr = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); sr.setSize(220, 110, false); sr.setClearColor(0, 0); }
  const m = buildProto(spec); sScene.clear(); sScene.add(m); sScene.overrideMaterial = sMat;
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), half = Math.max(s.x / 2, s.z) * 0.55 + 0.3;
  Object.assign(sCam, { left: -half * 2, right: half * 2, top: half, bottom: -half }); sCam.updateProjectionMatrix();
  sCam.position.set(c.x, c.y + 50, c.z); sCam.up.set(0, 0, -1); sCam.lookAt(c.x, c.y, c.z);
  m.rotation.y = Math.PI / 2; // hidung ke kanan seperti kartu kapal
  b.setFromObject(m); b.getCenter(c); const s2 = b.getSize(new THREE.Vector3()), h2 = Math.max(s2.x / 4, s2.z / 2) * 1.1 + 0.2;
  Object.assign(sCam, { left: -h2 * 2, right: h2 * 2, top: h2, bottom: -h2 }); sCam.updateProjectionMatrix(); sCam.position.set(c.x, c.y + 50, c.z); sCam.lookAt(c.x, c.y, c.z);
  sr.render(sScene, sCam); return sr.domElement.toDataURL();
}
