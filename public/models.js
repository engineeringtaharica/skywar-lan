// Model pesawat prosedural bertekstur + dukungan model .glb pengganti. Hidung menghadap -Z, atas +Y.
import * as THREE from 'three';
import { buildAircraftModel } from './planes/index.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash = (str) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// Tekstur badan: warna dasar, kamuflase, garis panel, paku keling, noda
function skinCanvas(v, id) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), r = rng(hash(id));
  g.fillStyle = v.base || '#9aa0a6'; g.fillRect(0, 0, 512, 512);
  if (v.camo) {
    g.filter = 'blur(6px)';
    for (let i = 0; i < 46; i++) {
      g.fillStyle = v.camo[i % v.camo.length]; g.globalAlpha = 0.9;
      g.beginPath(); g.ellipse(r() * 512, r() * 512, 30 + r() * 70, 18 + r() * 40, r() * 3, 0, 7); g.fill();
    }
    g.filter = 'none';
  }
  g.globalAlpha = v.metal ? 0.1 : 0.06; // variasi tiap panel
  for (let y = 0; y < 512; y += 32) for (let x = 0; x < 512; x += 64) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(x, y, 64, 32); }
  g.globalAlpha = 0.32; g.strokeStyle = '#10151a'; g.lineWidth = 1;
  for (let y = 0; y <= 512; y += 32) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(512, y + 0.5); g.stroke(); }
  for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 512); g.stroke(); }
  g.globalAlpha = 0.25; g.fillStyle = '#0d1114';
  for (let y = 4; y < 512; y += 32) for (let x = 4; x < 512; x += 8) g.fillRect(x, y, 1, 1);
  g.globalAlpha = 0.07; // noda dan goresan
  for (let i = 0; i < 260; i++) { g.fillStyle = r() > 0.6 ? '#fff' : '#000'; g.fillRect(r() * 512, r() * 512, 2 + r() * 40, 1 + r() * 2); }
  g.globalAlpha = 1;
  return c;
}

// Lambang negara di sayap
function insigniaTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.translate(64, 64);
  const disc = (rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); };
  const star = (rad, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? rad * 0.4 : rad; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
  if (kind === 'us') { g.fillStyle = '#fff'; g.fillRect(-62, -12, 124, 24); disc(40, '#1d2f5c'); star(38, '#fff'); }
  else if (kind === 'raf') { disc(60, '#1d2f6b'); disc(40, '#fff'); disc(20, '#c8202a'); }
  else if (kind === 'jp') { disc(60, '#fff'); disc(52, '#c8202a'); }
  else if (kind === 'su') { star(62, '#fff'); star(52, '#c8202a'); }
  else if (kind === 'de') { g.fillStyle = '#fff'; g.fillRect(-60, -22, 120, 44); g.fillRect(-22, -60, 44, 120); g.fillStyle = '#111'; g.fillRect(-60, -13, 120, 26); g.fillRect(-13, -60, 26, 120); }
  else if (kind === 'tni') { // segi lima merah-putih
    const pent = (rad) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); };
    pent(62); g.fillStyle = '#fff'; g.fill(); g.save(); pent(54); g.clip(); g.fillStyle = '#c8202a'; g.fillRect(-64, -64, 128, 70); g.fillStyle = '#fff'; g.fillRect(-64, 6, 128, 64); g.restore();
  }
  else if (kind === 'fr') { disc(60, '#c8202a'); disc(40, '#fff'); disc(20, '#1d2f6b'); }
  else if (kind === 'eu') { disc(60, '#1d2f6b'); disc(36, '#f2b33d'); disc(18, '#1d2f6b'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function slab(pts, thick) { // bentuk datar (x, z) dengan ketebalan di sumbu Y
  const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: thick * 0.6, bevelSegments: 2, steps: 1 });
  g.rotateX(Math.PI / 2); g.translate(0, thick / 2, 0);
  return g;
}
const wingPts = (half, rootC, tipC, sweep, x0) => [[x0, 0], [half, sweep], [half, sweep + tipC], [x0, rootC]];
// Sayap elips (Spitfire, Zero): tepi melengkung menuju ujung
function ellipPts(half, rootC, x0) {
  const le = [], te = [];
  for (let i = 0; i <= 12; i++) { const x = x0 + (half - x0) * i / 12, c = rootC * Math.sqrt(Math.max(0.004, 1 - (i / 12) ** 2)); le.push([x, (rootC - c) * 0.32]); te.unshift([x, (rootC - c) * 0.32 + c]); }
  return le.concat(te);
}
function finGeo(h, rootC, tipC, sweep, thick) {
  const g = slab([[0, 0], [h, sweep], [h, sweep + tipC], [0, rootC]], thick);
  g.rotateZ(Math.PI / 2); // x → y
  return g;
}
function lathe(profile, L, R, sx = 1, sy = 1) {
  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(0.001, r * R), (0.5 - t) * L)).reverse();
  const g = new THREE.LatheGeometry(pts, 20);
  g.rotateX(-Math.PI / 2); g.scale(sx, sy, 1);
  return g;
}
const PROFILE = {
  prop: [[0, 0.5], [0.03, 0.82], [0.1, 1], [0.32, 1], [0.6, 0.78], [0.9, 0.3], [1, 0.1]],
  radial: [[0, 0.9], [0.015, 1.12], [0.13, 1.15], [0.17, 0.98], [0.34, 0.95], [0.6, 0.72], [0.9, 0.28], [1, 0.1]], // mesin radial: hidung tumpul lebar
  jet: [[0, 0.02], [0.04, 0.22], [0.12, 0.52], [0.24, 0.85], [0.34, 1], [0.72, 1], [0.92, 0.78], [1, 0.62]],
  intake: [[0, 0.62], [0.02, 0.7], [0.14, 0.9], [0.3, 1], [0.72, 1], [0.92, 0.75], [1, 0.6]],
};

const protos = new Map();
function makeProto(spec) {
  const v = spec.vis, L = v.len, R = v.rad, half = v.span / 2, jet = spec.kind === 'jet';
  const g = new THREE.Group();
  const canvas = skinCanvas(v, spec.id);
  const tex = (rx, ry) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
  const pbr = { metalness: v.metal ? 0.85 : 0.25, roughness: v.metal ? 0.34 : 0.62 };
  const body = new THREE.MeshStandardMaterial({ map: tex(2, 3), side: THREE.DoubleSide, ...pbr });
  const wingM = new THREE.MeshStandardMaterial({ map: tex(0.11, 0.11), ...pbr });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14181c, metalness: 0.6, roughness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2c3c, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.72 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const tube = (r1, r2, len, seg = 16) => { const c = new THREE.CylinderGeometry(r2, r1, len, seg, 1, true); c.rotateX(Math.PI / 2); return c; }; // r1 depan, r2 belakang

  // badan
  const wide = v.wide || 1, prof = PROFILE[v.nose ? 'intake' : jet ? 'jet' : v.radial ? 'radial' : 'prop'];
  add(lathe(prof, L, R, wide, wide > 1 ? 0.82 : 1), body);
  if (v.nose) { // lubang udara di hidung (F-86, MiG)
    add(new THREE.CircleGeometry(R * 0.58, 20), dark, 0, 0, -L / 2 + 0.02).rotation.y = Math.PI;
    if (v.nose === 'cone') { const c = new THREE.ConeGeometry(R * 0.3, L * 0.09, 14); c.rotateX(-Math.PI / 2); add(c, new THREE.MeshStandardMaterial({ color: 0x3f5f4a, roughness: 0.5 }), 0, 0, -L / 2 - L * 0.02); }
  }
  // kanopi
  const can = add(new THREE.SphereGeometry(R * 0.62, 18, 12), glass, 0, R * (wide > 1 ? 0.62 : 0.72), -L * (jet ? 0.2 : 0.08));
  can.scale.set(0.95, 0.9, spec.crew === 2 ? 3.9 : jet ? 2.9 : 2.1);
  // sayap
  const wt = jet ? 0.16 : 0.24, wz = jet ? -L * 0.08 : -L * 0.18, wy = jet ? -R * 0.1 : -R * 0.55;
  for (const sx of [1, -1]) {
    const w = add(slab(v.ellip ? ellipPts(half, v.root, R * 0.3) : wingPts(half, v.root, v.tip, v.sweep, R * 0.3), wt), wingM, 0, wy, wz);
    w.scale.x = sx; w.rotation.z = sx * (jet ? 0 : 0.07);
    const tp = add(slab(wingPts(half * 0.4, v.root * 0.5, v.tip * 0.55, v.sweep * 0.45, R * 0.2), wt * 0.7), wingM, 0, R * (jet ? 0 : 0.15), L * 0.33);
    tp.scale.x = sx; if (v.anhedral) tp.rotation.z = -sx * 0.4; // ekor menurun (F-4)
    if (v.tipDih) { const t = add(slab([[0, 0], [half * 0.3, v.sweep * 0.3], [half * 0.3, v.sweep * 0.3 + v.tip], [0, v.tip * 1.3]], wt), wingM, sx * half * 0.98, wy, wz + v.sweep * 0.98); t.scale.x = sx; t.rotation.z = sx * 0.22; } // ujung sayap menekuk ke atas (F-4)
    if (v.lerx) { const s = add(slab([[0, 0], [R * 1.25, L * 0.24], [0, L * 0.24]], wt * 0.8), wingM, sx * R * wide * 0.55, wy + 0.05, wz - L * 0.22); s.scale.x = sx; } // perpanjangan pangkal sayap
    if (v.intake === 'belly2') { add(new THREE.BoxGeometry(R * 0.95, R * 0.85, L * 0.3), body, sx * R * 0.75, -R * 0.75, -L * 0.02); add(new THREE.BoxGeometry(R * 0.8, R * 0.7, 0.1), dark, sx * R * 0.75, -R * 0.75, -L * 0.02 - L * 0.15); } // lubang udara di bawah (Su-30)
    if (v.ins) { // lambang negara di atas sayap
      const f = 0.6, chord = v.root + (v.tip - v.root) * f, rr = Math.min(chord * 0.36, half * 0.2);
      const d = new THREE.Mesh(new THREE.CircleGeometry(rr, 24), new THREE.MeshStandardMaterial({ map: insigniaTexture(v.ins), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 }));
      d.rotation.x = -Math.PI / 2; d.position.set(sx * half * f, wy + wt + 0.06 + (jet ? 0 : half * f * 0.07), wz + v.sweep * f + chord * 0.5);
      g.add(d);
    }
    if (v.intake === 'side') { add(new THREE.BoxGeometry(R * 0.75, R * 0.95, L * 0.3), body, sx * R * wide * 0.92, -R * 0.1, -L * 0.1); add(new THREE.BoxGeometry(R * 0.6, R * 0.8, 0.1), dark, sx * R * wide * 0.92, -R * 0.1, -L * 0.1 - L * 0.15); }
    for (let e = 0; e < (v.eng || 0) / 2; e++) { // mesin di sayap (pengebom)
      const ex = sx * half * (0.3 + e * 0.3), ez = wz + v.sweep * (0.3 + e * 0.3);
      add(tube(R * 0.45, R * 0.4, v.root * 1.1), body, ex, wy - R * 0.1, ez + v.root * 0.3);
      if (!jet) { const d = add(new THREE.CircleGeometry(v.span * 0.07, 18), new THREE.MeshBasicMaterial({ color: 0xbbbbbb, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }), ex, wy - R * 0.1, ez - v.root * 0.28); d.name = 'disc'; }
    }
    if (jet && !spec.bomber) { // misil di bawah sayap
      const n = Math.min(2, Math.ceil(spec.weapons.filter((w) => w.type === 'missile').reduce((a, w) => a + w.ammo, 0) / 2));
      for (let i = 0; i < n; i++) { const f = 0.5 + i * 0.3; const m = new THREE.CylinderGeometry(0.09, 0.09, 2.9, 8); m.rotateX(Math.PI / 2); add(m, new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 }), sx * half * f, wy - 0.3, wz + v.sweep * f + 1.2); }
    }
  }
  if (v.intake === 'belly') add(new THREE.BoxGeometry(R * 1.1, R * 0.6, L * 0.22), body, 0, -R * 0.95, -L * 0.14);
  if (v.scoop) add(new THREE.BoxGeometry(R * 0.75, R * 0.55, L * 0.24), body, 0, -R * 1.0, L * 0.06); // radiator perut (P-51)
  if (v.radial) add(tube(R * 1.16, R * 1.16, L * 0.02), dark, 0, 0, -L / 2 + L * 0.012);
  if (v.spine) add(new THREE.BoxGeometry(R * 0.5, R * 0.45, L * 0.42), body, 0, R * 0.85, L * 0.12); // punggung (MiG-21)
  if (v.stinger) { const st = new THREE.CylinderGeometry(R * 0.22, R * 0.3, L * 0.22, 10); st.rotateX(Math.PI / 2); add(st, body, 0, 0, L * 0.56); } // ekor penyengat (Su-30)
  for (let i = 0; i < (v.ventral || 0); i++) { const f = add(finGeo(L * 0.06, L * 0.09, L * 0.05, L * 0.03, 0.1), wingM, (v.ventral > 1 ? (i ? 1 : -1) * R * 0.5 : 0), -R * 0.6, L * 0.32); f.scale.y = -1; f.rotation.z = (v.ventral > 1 ? (i ? -1 : 1) * 0.3 : 0); }
  // sirip tegak
  const fh = L * (jet ? 0.19 : 0.17), ft = jet ? 0.14 : 0.18;
  if (v.twin) for (const sx of [1, -1]) { const f = add(finGeo(fh, L * 0.2, L * 0.08, L * 0.1, ft), wingM, sx * R * 1.15, R * 0.2, L * 0.22); f.rotation.z = -sx * 0.32; }
  else add(finGeo(fh, L * 0.2, L * 0.07, L * 0.1, ft), wingM, ft / 2, R * 0.2, L * 0.24);
  if (v.ins === 'tni') for (const sx of v.twin ? [1, -1] : [0]) { // bendera merah-putih di sirip
    for (const [c, y] of [[0xc8202a, 0.72], [0xffffff, 0.6]]) add(new THREE.BoxGeometry(ft + 0.08, fh * 0.11, L * 0.07), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), sx * (R * 1.15 + fh * y * 0.3), R * 0.2 + fh * y, L * 0.22 + L * 0.1 * y + L * 0.05);
  }
  if (v.canard) {
    for (const sx of [1, -1]) {
      const c = add(slab([[0, 0], [half * 0.28, L * 0.08], [half * 0.28, L * 0.14], [0, L * 0.16]], wt * 0.7), wingM, sx * R * 0.7, R * 0.1, -L * 0.32);
      c.scale.x = sx;
    }
  }
  if (v.twinBoom) {
    for (const sx of [1, -1]) {
      const bm = new THREE.CylinderGeometry(R * 0.36, R * 0.45, L * 0.85, 12); bm.rotateX(Math.PI / 2);
      add(bm, body, sx * half * 0.34, wy, L * 0.06);
      add(finGeo(fh * 0.9, L * 0.16, L * 0.06, L * 0.08, ft), wingM, sx * half * 0.34, R * 0.1, L * 0.34);
    }
  }
  // mesin
  if (jet) {
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.6), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const burner = new THREE.Group(); burner.name = 'burner'; g.add(burner);
    for (const ex of v.twinEng ? [-R * 0.62, R * 0.62] : [0]) {
      const nr = v.twinEng ? R * 0.5 : R * 0.58;
      if (v.twinEng) add(tube(nr * 1.05, nr, L * 0.42), body, ex, -R * 0.12, L * 0.28);
      add(tube(nr, nr * 0.86, L * 0.06), dark, ex, v.twinEng ? -R * 0.12 : 0, L / 2 + L * 0.02);
      const c = new THREE.ConeGeometry(nr * 0.8, L * 0.28, 12, 1, true); c.rotateX(Math.PI / 2); c.translate(0, 0, L * 0.14);
      const f = new THREE.Mesh(c, flame); f.position.set(ex, v.twinEng ? -R * 0.12 : 0, L / 2 + L * 0.04); burner.add(f);
    }
  } else if (!v.eng) {
    const prop = new THREE.Group(); prop.name = 'prop'; prop.position.z = -L / 2 - 0.1; g.add(prop);
    const sp = new THREE.ConeGeometry(R * 0.5, L * 0.09, 14); sp.rotateX(-Math.PI / 2);
    prop.add(new THREE.Mesh(sp, dark));
    const nb = v.blades || 3;
    for (let i = 0; i < nb; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, v.span * 0.14, 0.05), dark); b.rotation.z = i * 2 * Math.PI / nb; b.translateY(v.span * 0.07); prop.add(b); }
    const d = add(new THREE.CircleGeometry(v.span * 0.145, 24), new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0, 0, -L / 2 - 0.12); d.name = 'disc';
    for (const sx of [1, -1]) add(new THREE.BoxGeometry(0.12, 0.14, L * 0.16), dark, sx * R * 0.92, R * 0.15, -L * 0.3); // knalpot
  }
  g.traverse((m) => { if (m.isMesh && m.name !== 'disc' && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}

// Tinggi titik pusat pesawat di atas tanah saat berdiri di rodanya (dipakai fisika pendaratan)
export const gearHeight = (spec) => spec.vis.rad + Math.max(1.0, spec.vis.span * 0.1);

export function buildPlane(spec) {
  if (!protos.has(spec.id)) protos.set(spec.id, makeProto(spec));
  return buildAircraftModel(spec, (s) => protos.get(s.id).clone());
}

export function buildProto(spec) { if (!protos.has(spec.id)) protos.set(spec.id, makeProto(spec)); return protos.get(spec.id).clone(); }

export function disposeObj(o) {
  o.traverse((m) => {
    if (m.geometry) m.geometry.dispose();
    for (const mat of [].concat(m.material || [])) { if (mat.map) mat.map.dispose(); mat.dispose(); }
  });
}
