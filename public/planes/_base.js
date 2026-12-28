import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
const draco = new DRACOLoader().setDecoderPath('/addons/libs/draco/gltf/'); // model .glb dikompres Draco (tools/kompres-model.sh)

const glbCache = new Map();
const boxCache = new WeakMap();

function exactBoxOf(root, objects) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  for (const obj of objects) {
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      m.copy(o.matrixWorld).premultiply(invRoot);
      let per = boxCache.get(o.geometry); if (!per) boxCache.set(o.geometry, per = new Map());
      const key = (o.geometry.index ? o.geometry.index.count : 0) + ':' + m.elements.map((e) => Math.round(e * 1e4)).join(',');
      let b = per.get(key);
      if (!b) { // dihitung sekali; salinan pesawat berikutnya memakai hasil yang sama
        b = new THREE.Box3();
        const pos = o.geometry.attributes.position, idx = o.geometry.index;
        if (idx) for (let i = 0; i < idx.count; i++) b.expandByPoint(v.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m));
        else for (let i = 0; i < pos.count; i++) b.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
        per.set(key, b);
      }
      box.union(b);
    });
  }
  return box;
}

export function loadGlbAsset(key, file, spec, cfg) {
  if (!glbCache.has(key)) {
    glbCache.set(key, new GLTFLoader().setDRACOLoader(draco).loadAsync(`/models/${file}`).then((gltf) => {
      const m = gltf.scene;
      m.updateMatrixWorld(true);
      const box = exactBoxOf(m, [m]);
      const size = box.getSize(new THREE.Vector3());
      const k = (spec.vis.len / Math.max(size.x, size.z)) * (cfg.scale || 1);
      m.position.sub(box.getCenter(new THREE.Vector3()));
      const inner = new THREE.Group();
      inner.add(m);
      inner.scale.setScalar(k);
      const outer = new THREE.Group();
      outer.add(inner);
      outer.rotation.y = Math.PI + ((cfg.rotY || 0) * Math.PI) / 180;
      if (cfg.offset) outer.position.set(cfg.offset[0] || 0, cfg.offset[1] || 0, cfg.offset[2] || 0);
      outer.updateMatrixWorld(true); // baling-baling/roda dipisahkan SEKALI saat model dimuat
      if (cfg.extract) { const frame = new THREE.Group(); frame.add(outer); frame.updateMatrixWorld(true); extractMeshParts(frame, cfg.extract).forEach((list, r) => { for (const sub of list) { sub.userData.bucket = r; outer.attach(sub); } }); frame.remove(outer); } // koordinat uji = arah pesawat di game (sesudah diputar), sama seperti konfigurasi asli
      outer.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = true; // tidak digambar bila di luar pandangan kamera
          const mats = [].concat(o.material || []).map((mat) => {
            // kalibrasi PBR: warna sRGB, peta data linier, tidak terlalu gelap/plastik
            for (const k of ['map', 'emissiveMap']) if (mat[k]) mat[k].colorSpace = THREE.SRGBColorSpace;
            for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (mat[k]) mat[k].colorSpace = THREE.NoColorSpace;
            if (mat.isMeshStandardMaterial) { mat.envMapIntensity = 1.1; if (!mat.metalnessMap) mat.metalness = Math.min(mat.metalness, 0.6); if (!mat.roughnessMap) mat.roughness = Math.max(0.35, Math.min(mat.roughness, 0.75)); }
            if (/glass|canopy|cockpit.?glass|windshield|window|kaca|vidro|verre|cristal/i.test((mat.name || '') + ' ' + (o.name || ''))) {
              // kaca kanopi: memantul (clearcoat + fresnel), sedikit berwarna, tembus pandang
              const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fb8c8, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.32, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
              glass.name = mat.name; return glass;
            }
            mat.side = THREE.DoubleSide; mat.needsUpdate = true; return mat;
          });
          o.material = Array.isArray(o.material) ? mats : mats[0];
        }
      });
      return outer;
    }).catch((err) => {
      console.warn('GLB load failed:', file, err);
      return null;
    }));
  }
  return glbCache.get(key);
}

export function buildBurnerFlames(nozzles) {
  const outerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.6), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 4.5, 8.0), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const group = new THREE.Group();
  for (const n of nozzles) {
    const c1 = new THREE.ConeGeometry(n.r, n.len, 14, 1, true);
    c1.rotateX(Math.PI / 2); c1.translate(0, 0, n.len * 0.5);
    const f1 = new THREE.Mesh(c1, outerMat);
    f1.position.set(n.x, n.y, n.z);
    const c2 = new THREE.ConeGeometry(n.r * 0.55, n.len * 0.6, 12, 1, true);
    c2.rotateX(Math.PI / 2); c2.translate(0, 0, n.len * 0.3);
    const f2 = new THREE.Mesh(c2, coreMat);
    f2.position.set(n.x, n.y, n.z + 0.02);
    group.add(f1, f2);
  }
  return group;
}

export function buildFoldingStruts(struts) {
  const gear = new THREE.Group();
  const strutM = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 0.75, roughness: 0.35 });
  const tireM = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.85 });
  const legs = [];
  for (const s of struts) {
    const piv = new THREE.Group();
    piv.position.set(s.x, s.y, s.z);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, s.h, 8), strutM);
    st.position.set(0, -s.h / 2, 0);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, s.r * 0.58, 16), tireM);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(0, -s.h, 0);
    piv.add(st, wh);
    gear.add(piv);
    legs.push({ piv, axis: s.axis || 'z', foldAngle: s.foldAngle ?? Math.PI * 0.48 });
  }
  return {
    group: gear,
    setProgress(p) {
      gear.visible = p > 0.02;
      const t = 1 - p;
      for (const lg of legs) lg.piv.rotation[lg.axis] = lg.foldAngle * t;
    },
  };
}

export function extractMeshParts(root, regions) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o); });

  const buckets = regions.map(() => []);
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const toRoot = new THREE.Matrix4();

  for (const mesh of meshes) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    if (triCount < 6) continue;

    toRoot.copy(mesh.matrixWorld).premultiply(invRoot);
    const keepIdx = [];
    const partIdx = regions.map(() => []);
    let moved = false;

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(toRoot);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(toRoot);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(toRoot);
      const cx = (vA.x + vB.x + vC.x) / 3;
      const cy = (vA.y + vB.y + vC.y) / 3;
      const cz = (vA.z + vB.z + vC.z) / 3;

      let matched = -1;
      for (let r = 0; r < regions.length; r++) {
        if (regions[r].test(cx, cy, cz, mesh.name || '')) { matched = r; break; }
      }
      if (matched >= 0) {
        partIdx[matched].push(i0, i1, i2);
        moved = true;
      } else {
        keepIdx.push(i0, i1, i2);
      }
    }

    if (moved) {
      const baseGeo = geo.clone();
      baseGeo.setIndex(keepIdx);
      mesh.geometry = baseGeo;

      for (let r = 0; r < regions.length; r++) {
        if (!partIdx[r].length) continue;
        const subGeo = geo.clone();
        subGeo.setIndex(partIdx[r]);
        const subMesh = new THREE.Mesh(subGeo, mesh.material);
        subMesh.matrixAutoUpdate = false;
        subMesh.matrix.copy(toRoot);
        subMesh.castShadow = subMesh.receiveShadow = true;
        subMesh.frustumCulled = true;
        root.add(subMesh);
        buckets[r].push(subMesh);
      }
    }
  }
  return buckets;
}

function makePivotForObjects(root, objects, addBlurDisc = false) {
  if (!objects.length) return null;
  const box = exactBoxOf(root, objects);
  if (box.isEmpty()) return null;
  const ctr = box.getCenter(new THREE.Vector3());
  { // poros = rata-rata titik bilah (bilah simetris → tepat di tengah hub), bukan tengah kotak pembatas yang bergeser saat bilah miring
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), v = new THREE.Vector3(), sum = new THREE.Vector3(); let n = 0;
    for (const o of objects) o.traverse((m) => {
      if (!m.isMesh) return; const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), p = m.geometry.attributes.position, ix = m.geometry.index;
      const cnt = ix ? ix.count : p.count; for (let i = 0; i < cnt; i += 3) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M); sum.add(v); n++; }
    });
    if (n) { sum.divideScalar(n); ctr.x = sum.x; ctr.y = sum.y; }
  }
  const piv = new THREE.Group();
  piv.position.copy(ctr);
  root.add(piv);
  piv.updateWorldMatrix(true, false);
  for (const obj of objects) piv.attach(obj);
  if (addBlurDisc) {
    const rad = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.48;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(rad, 24),
      new THREE.MeshBasicMaterial({ color: 0xd0d4d8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    piv.add(disc);
    piv.userData.disc = disc;
  }
  return piv;
}

export function bindNativeGear(root, matchFn, mode = 'fold', doorMatchFn = null) {
  root.updateMatrixWorld(true);
  const targets = [], doors = [];
  root.traverse((o) => {
    if (!o.name) return;
    if (doorMatchFn && doorMatchFn(o.name)) {
      doors.push(o);
      return;
    }
    if (!matchFn(o.name)) return;
    let p = o.parent, covered = false;
    while (p) { if (targets.includes(p)) { covered = true; break; } p = p.parent; }
    if (!covered) targets.push(o);
  });

  if (mode === 'lift') {
    const rigs = targets.map((node) => {
      const b = exactBoxOf(root, [node]);
      const liftWorld = new THREE.Vector3(0, Math.max(0.45, (b.max.y - b.min.y) * 0.9), 0);
      const origPos = node.position.clone();
      let liftLocal = liftWorld.clone();
      if (node.parent) {
        node.parent.updateWorldMatrix(true, false);
        const invMat = new THREE.Matrix3().setFromMatrix4(node.parent.matrixWorld).invert();
        liftLocal.applyMatrix3(invMat);
      }
      return { node, origPos, liftLocal };
    });
    return (p) => {
      const vis = p > 0.02;
      const t = 1 - p;
      for (const r of rigs) {
        r.node.visible = vis;
        r.node.position.copy(r.origPos).addScaledVector(r.liftLocal, t);
      }
      for (const d of doors) d.visible = p < 0.25;
    };
  }

  const rigs = targets.map((node) => {
    const b = exactBoxOf(root, [node]);
    const ctr = b.getCenter(new THREE.Vector3());
    const piv = new THREE.Group();
    piv.position.set(ctr.x, b.max.y, ctr.z);
    root.add(piv);
    piv.updateWorldMatrix(true, false);
    piv.attach(node);
    const isCenter = Math.abs(ctr.x) < 0.28;
    const axis = isCenter ? 'x' : 'z';
    const foldAngle = isCenter ? (ctr.z < 0 ? Math.PI * 0.45 : -Math.PI * 0.45) : (ctr.x > 0 ? -Math.PI * 0.45 : Math.PI * 0.45);
    return { piv, axis, foldAngle, baseY: b.max.y, liftY: Math.max(0.4, (b.max.y - b.min.y) * 0.85) };
  });
  return (p) => {
    const vis = p > 0.02;
    const t = 1 - p;
    for (const r of rigs) {
      r.piv.visible = vis;
      r.piv.rotation[r.axis] = r.foldAngle * t;
      r.piv.position.y = r.baseY + r.liftY * 0.35 * t;
    }
    for (const d of doors) d.visible = p < 0.25;
  };
}

export function bindNativePropeller(root, matchFn, addBlurDisc = true) {
  root.updateMatrixWorld(true);
  const nodes = [];
  root.traverse((o) => {
    if (!o.name || !matchFn(o.name)) return;
    let p = o.parent, covered = false;
    while (p) { if (nodes.includes(p)) { covered = true; break; } p = p.parent; }
    if (!covered) nodes.push(o);
  });
  return makePivotForObjects(root, nodes, addBlurDisc);
}

export function defaultProceduralStruts(spec) {
  const v = spec.vis, L = v.len, R = v.rad, half = v.span / 2;
  const wz = spec.kind === 'jet' ? -L * 0.08 : -L * 0.16;
  const wy = spec.kind === 'jet' ? -R * 0.25 : -R * 0.45;
  const h = R * 1.15 + 0.55;
  const out = [
    { x: -half * 0.22, y: wy, z: wz + v.root * 0.25, h, r: 0.38, axis: 'z', foldAngle: Math.PI * 0.48 },
    { x: half * 0.22, y: wy, z: wz + v.root * 0.25, h, r: 0.38, axis: 'z', foldAngle: -Math.PI * 0.48 },
  ];
  if (spec.kind === 'jet') out.push({ x: 0, y: wy, z: -L * 0.32, h, r: 0.28, axis: 'x', foldAngle: Math.PI * 0.48 });
  else out.push({ x: 0, y: wy + R * 0.15, z: L * 0.36, h: h * 0.55, r: 0.2, axis: 'x', foldAngle: -Math.PI * 0.48 });
  return out;
}

const NAV_GEO = new THREE.SphereGeometry(0.14, 8, 6);
const NAV_MAT = { r: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.2, 0.15) }), g: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 4, 0.5) }), w: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) }), off: new THREE.MeshBasicMaterial({ color: 0x333333 }) };
export function createAircraftRig(spec, protoFactory, cfg = {}) {
  const root = new THREE.Group();
  const state = {
    propSpinners: [],
    burnerGroup: null,
    gearSetters: [],
    gearProg: 0,
  };

  const applyProcedural = () => {
    root.clear();
    state.propSpinners = [];
    state.burnerGroup = null;
    state.gearSetters = [];
    const base = protoFactory(spec);
    root.add(base);
    const p = base.getObjectByName('prop');
    if (p) state.propSpinners.push(p);
    const b = base.getObjectByName('burner');
    if (b) state.burnerGroup = b;
    const g = cfg.proceduralGear || defaultProceduralStruts(spec);
    const rig = buildFoldingStruts(g);
    root.add(rig.group);
    state.gearSetters.push(rig.setProgress);
  };

  applyProcedural();

  if (cfg.glb && !window.SKYWAR_LITE) { // mode Hemat: model GLB tidak dimuat
    root.userData.ready = loadGlbAsset(spec.id, cfg.glb.file, spec, cfg.glb).then((model) => {
      if (!model) return;
      root.clear();
      state.propSpinners = [];
      state.burnerGroup = null;
      state.gearSetters = [];
      const clone = model.clone();
      const near = new THREE.Group(), far = protoFactory(spec); // dari jauh: model ringan
      far.visible = false; near.add(clone); root.add(near, far);
      root.userData.setLod = (isFar) => { near.visible = !isFar; far.visible = !!isFar; };
      { // lampu navigasi: merah di sayap kiri, hijau di kanan, kedip putih di ekor (bersinar lewat bloom)
        const bb = new THREE.Box3().setFromObject(clone), y = (bb.min.y + bb.max.y) / 2, zc = (bb.min.z + bb.max.z) / 2;
        const mk = (mat, x, yy, z) => { const m = new THREE.Mesh(NAV_GEO, mat); m.position.set(x, yy, z); near.add(m); return m; };
        mk(NAV_MAT.r, bb.min.x + 0.05, y, zc); mk(NAV_MAT.g, bb.max.x - 0.05, y, zc);
        const st = mk(NAV_MAT.w, 0, bb.max.y - 0.05, bb.max.z - 0.3); st.onBeforeRender = () => { st.material = (performance.now() % 1400) < 90 ? NAV_MAT.w : NAV_MAT.off; };
      }

      // Extract native propeller & gear sub-meshes if defined for single-mesh models
      if (cfg.glb.extract) {
        const regions = cfg.glb.extract;
        const buckets = regions.map(() => []);
        clone.traverse((o) => { if (o.userData.bucket !== undefined && buckets[o.userData.bucket]) buckets[o.userData.bucket].push(o); });
        const gearObjs = [];
        for (let i = 0; i < regions.length; i++) {
          if (!buckets[i].length) continue;
          if (regions[i].role === 'prop') {
            const piv = makePivotForObjects(clone, buckets[i], regions[i].blur !== false);
            if (piv) state.propSpinners.push(piv);
          } else if (regions[i].role === 'gear') {
            gearObjs.push(...buckets[i]);
          }
        }
        if (gearObjs.length) {
          const rigs = gearObjs.map((node) => {
            const b = exactBoxOf(clone, [node]);
            const ctr = b.getCenter(new THREE.Vector3());
            const piv = new THREE.Group();
            piv.position.set(ctr.x, b.max.y, ctr.z);
            clone.add(piv);
            piv.updateWorldMatrix(true, false);
            piv.attach(node);
            const isCenter = Math.abs(ctr.x) < 0.28;
            const axis = isCenter ? 'x' : 'z';
            const foldAngle = isCenter ? (ctr.z < 0 ? Math.PI * 0.45 : -Math.PI * 0.45) : (ctr.x > 0 ? -Math.PI * 0.45 : Math.PI * 0.45);
            return { piv, axis, foldAngle, baseY: b.max.y, liftY: Math.max(0.35, (b.max.y - b.min.y) * 0.6) };
          });
          state.gearSetters.push((p) => {
            const vis = p > 0.02;
            const t = 1 - p;
            for (const r of rigs) {
              r.piv.visible = vis;
              r.piv.rotation[r.axis] = r.foldAngle * t;
              r.piv.position.y = r.baseY + r.liftY * 0.35 * t;
            }
          });
        }
      }

      // Named native propellers
      if (cfg.glb.nativeProp) {
        const np = bindNativePropeller(clone, cfg.glb.nativeProp, cfg.glb.propBlur !== false);
        if (np) state.propSpinners.push(np);
      }

      // Named native landing gear (+ optional bay doors)
      if (cfg.glb.nativeGear) {
        state.gearSetters.push(bindNativeGear(clone, cfg.glb.nativeGear, cfg.glb.nativeGearMode || 'fold', cfg.glb.nativeDoors || null));
      }

      // Folding struts (only for models that do NOT already have native/extracted gear)
      if (cfg.glb.struts) {
        const rig = buildFoldingStruts(cfg.glb.struts);
        near.add(rig.group);
        state.gearSetters.push(rig.setProgress);
      }

      // Jet afterburner flames
      if (cfg.glb.burners) {
        const bg = buildBurnerFlames(cfg.glb.burners);
        near.add(bg);
        state.burnerGroup = bg;
      }

      for (const fn of state.gearSetters) fn(state.gearProg);
    });
  }

  root.userData.setGear = (down) => {
    const p = typeof down === 'number' ? down : (down ? 1 : 0);
    state.gearProg = p;
    for (const fn of state.gearSetters) fn(p);
  };

  root.userData.animate = (dt, { throttle = 0, gearDown = false } = {}) => {
    const rpm = Math.min(0.42, dt * (9 + throttle * 16)); // dibatasi supaya tidak tampak diam (efek stroboskop) di 60 FPS
    for (const sp of state.propSpinners) {
      sp.rotation.z += rpm;
      if (sp.userData.disc) sp.userData.disc.material.opacity = 0.08 + throttle * 0.16;
    }
    if (state.burnerGroup) {
      const k = Math.max(0, Math.min(1, (throttle - 0.55) / 0.45));
      state.burnerGroup.visible = k > 0.02;
      state.burnerGroup.scale.set(1, 1, 0.3 + k * (0.9 + Math.random() * 0.25));
    }
    const target = gearDown ? 1 : 0;
    if (state.gearProg !== target) {
      const step = dt / 1.4;
      state.gearProg = target > state.gearProg ? Math.min(1, state.gearProg + step) : Math.max(0, state.gearProg - step);
    }
    for (const fn of state.gearSetters) fn(state.gearProg);
  };

  root.userData.setGear(0);
  return root;
}
