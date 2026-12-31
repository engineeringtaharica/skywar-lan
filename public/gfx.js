// Grafik: langit, matahari, cuaca, awan, hujan, bayangan, bloom. Semua bisa dinyalakan/dimatikan.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
// Efek layar memakai pustaka pmndrs/postprocessing: semua efek digabung dalam satu langkah render (lebih ringan)
import { N8AOPostPass } from 'n8ao';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, HueSaturationEffect, BrightnessContrastEffect, ChromaticAberrationEffect } from 'postprocessing';

export const WEATHER = {
  cerah: { name: 'Cerah', elev: 46, turb: 2.5, ray: 1.1, fog: 0xb7cde6, far: 55000, clouds: 0.35, cloud: 0xffffff, sun: 6.5, amb: 2.2, exp: 0.55, rain: 0 },
  berawan: { name: 'Berawan', elev: 38, turb: 10, ray: 0.7, fog: 0xa7b1bc, far: 26000, clouds: 1, cloud: 0xc4c9cf, sun: 3.0, amb: 3.0, exp: 0.5, rain: 0 },
  hujan: { name: 'Hujan', elev: 32, turb: 18, ray: 0.35, fog: 0x7c858e, far: 8000, clouds: 1, cloud: 0x8a9097, sun: 1.2, amb: 2.8, exp: 0.5, rain: 1 },
  pagi: { name: 'Pagi berkabut', elev: 9, turb: 6, ray: 1.8, fog: 0xc9c2b8, far: 18000, clouds: 0.45, cloud: 0xffe2c8, sun: 4.2, amb: 2.0, exp: 0.6, rain: 0 },
  malam: { name: 'Malam (lampu kota)', elev: 14, turb: 1.5, ray: 0.25, fog: 0x1a2233, far: 22000, clouds: 0.25, cloud: 0x3a4250, sun: 0.9, amb: 0.7, exp: 0.5, rain: 0, night: 1.6 },
  senja: { name: 'Senja', elev: 4, turb: 5, ray: 2.6, fog: 0xd49b76, far: 40000, clouds: 0.5, cloud: 0xffc7a0, sun: 5.0, amb: 1.4, exp: 0.6, rain: 0 },
};
// detail = radius lapisan citra tajam [zoom 15, zoom 17] dalam petak
export const QUALITY = {
  hemat: { name: 'Hemat (HP / PC lama)', px: 0.6, shadow: 1024, clouds: 0, detail: [0, 0], lite: 1, far: 16000, trees: 0 }, // resolusi 60%, tanpa bayangan/efek/model 3D berat
  rendah: { name: 'Rendah', px: 0.85, shadow: 1024, clouds: 0.25, detail: [0, 0], trees: 2500 },
  sedang: { name: 'Sedang', px: 1.25, shadow: 2048, clouds: 0.55, detail: [1, 0], trees: 4000 },
  tinggi: { name: 'Tinggi (HD)', px: 1.5, shadow: 2048, clouds: 1, detail: [2, 1], trees: 8000 },
  ultra: { name: 'Ultra (HD, kartu grafis kuat)', px: 2, shadow: 2048, clouds: 1, detail: [2, 1], trees: 12000 },
};
// Sentuhan akhir sinematik: kontras, saturasi, dan vinyet
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
    void main() { vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.0 + 0.16 * amount);
      col = (col - 0.5) * (1.0 + 0.09 * amount) + 0.5;
      vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * 0.55 * amount;
      gl_FragColor = vec4(col, c.a); }`,
};
function waterNormal() { // riak air: gelombang berarah acak yang dapat diulang tanpa sambungan
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), T = Math.PI * 2 / N;
  let sd = 4242; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const waves = Array.from({ length: 14 }, () => { const kx = Math.round((r() - 0.5) * 22), ky = Math.round((r() - 0.5) * 22), k = Math.hypot(kx, ky) || 1; return [kx, ky, r() * 6.28, 1 / k]; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0; for (const [kx, ky, ph, a] of waves) { const cs = Math.cos((x * kx + y * ky) * T + ph) * a; dx += cs * kx; dy += cs * ky; }
    const k = (y * N + x) * 4; img.data[k] = 128 + Math.max(-1, Math.min(1, dx * 0.16)) * 60; img.data[k + 1] = 128 + Math.max(-1, Math.min(1, dy * 0.16)) * 60; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}


function cloudTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  let s = 12345; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 26; i++) {
    const x = 60 + r() * 136, y = 90 + r() * 80, rad = 26 + r() * 46;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createGfx(renderer, scene, camera) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCF biasa: jauh lebih murah dari PCFSoft, hasil hampir sama
  const sky = new Sky(); sky.scale.setScalar(380000); scene.add(sky);
  // matahari terlihat: cakram bercahaya + pantulan lensa (berkas sinar) yang hilang bila tertutup gedung/pesawat
  const glowTex = (inner, outer, rays) => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, inner); gr.addColorStop(0.25, outer); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    if (rays) { x.globalCompositeOperation = 'lighter'; x.translate(128, 128); for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); const lg = x.createLinearGradient(0, 0, 128, 0); lg.addColorStop(0, 'rgba(255,240,210,0.35)'); lg.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = lg; x.fillRect(0, -2 - (i % 3), 128, 4 + (i % 3) * 2); } }
    return new THREE.CanvasTexture(c); };
  const sunObj = new THREE.Object3D(); scene.add(sunObj);
  const flare = new Lensflare(); const tSun = glowTex('rgba(255,255,245,1)', 'rgba(255,225,170,0.55)', true), tRing = glowTex('rgba(255,200,140,0.0)', 'rgba(180,200,255,0.25)', false), tDot = glowTex('rgba(255,230,190,0.5)', 'rgba(255,200,150,0.15)', false);
  flare.addElement(new LensflareElement(tSun, 520, 0, new THREE.Color(1.6, 1.45, 1.2))); flare.addElement(new LensflareElement(tDot, 70, 0.4)); flare.addElement(new LensflareElement(tRing, 160, 0.6)); flare.addElement(new LensflareElement(tDot, 110, 0.85)); flare.addElement(new LensflareElement(tRing, 240, 1.0));
  sunObj.add(flare);
  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x5a5648, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 3); scene.add(sun, sun.target);
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 4000; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const sunDir = new THREE.Vector3(0, 1, 0);
  scene.fog = new THREE.Fog(0xb7cde6, 3000, 55000);
  // laut: permukaan mengilap dengan riak bergerak, memantulkan langit dan matahari
  // laut: gelombang prosedural ringan (jumlah 5 gelombang berarah + riak halus, dihitung di shader, tanpa tekstur):
  // warna dalam/dangkal, pantulan langit menurut sudut (fresnel), kilau matahari, buih di puncak gelombang.
  const seaT = { value: 0 }, seaCol = { value: new THREE.Color(0x0e3f5c) }, seaSky = { value: new THREE.Color(0xb7cde6) }, seaSun = { value: new THREE.Vector3(0, 1, 0) }, seaSunI = { value: 1 };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000), new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { seaBox: { value: new THREE.Vector4(-7500, -7500, 7500, 7500) } }]), fog: true, transparent: true,
    vertexShader: `varying vec3 vW; varying vec3 vV;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float seaT; uniform vec3 seaCol, seaSky, seaSun; uniform float seaSunI; uniform vec4 seaBox; varying vec3 vW; varying vec3 vV;
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      float gDist; vec3 wave(vec2 p, vec2 d, float len, float amp, float spd) { amp *= clamp(1.0 - gDist / (len * 35.0), 0.0, 1.0); float k = 6.2832 / len, f = k * (dot(d, p) - spd * seaT); return vec3(d * (amp * k * cos(f)), amp * sin(f)); } // gelombang kecil memudar di kejauhan: tidak berbintik
      void main() {
        #include <logdepthbuf_fragment>
        float dist = length(vV); gDist = dist; float fade = clamp(1.0 - dist / 9000.0, 0.08, 1.0); // jauh: gelombang diratakan agar tidak berkedip
        vec2 p = vW.xz; vec3 g = vec3(0.0);
        g += wave(p, normalize(vec2(1.0, 0.3)), 90.0, 0.9, 6.0); g += wave(p, normalize(vec2(-0.4, 1.0)), 47.0, 0.45, 4.6);
        vec3 n = normalize(vec3(-g.x * fade * 0.35, 1.0, -g.y * fade * 0.35)); // hanya alun panjang yang halus: tanpa pola riak berulang
        vec3 v = normalize(vV), l = normalize(seaSun);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 deep = seaCol * (0.55 + 0.45 * max(l.y, 0.0)), shallow = seaCol * 1.7 + vec3(0.0, 0.05, 0.05);
        vec3 col = mix(deep, shallow, clamp(g.z * 0.6 + 0.4, 0.0, 1.0) * 0.5);
        col = mix(col, seaSky, fres);
        float spec = pow(max(dot(reflect(-l, n), v), 0.0), 220.0) * 6.0 + pow(max(dot(reflect(-l, n), v), 0.0), 20.0) * 0.25;
        col += vec3(1.0, 0.92, 0.75) * spec * seaSunI;
        // di dalam peta: air setengah tembus, warna citra satelit (dangkal terang, dalam gelap) terlihat di bawahnya
        vec2 e2 = min(vW.xz - seaBox.xy, seaBox.zw - vW.xz); float inMap = smoothstep(0.0, 600.0, min(e2.x, e2.y));
        float alpha = mix(1.0, clamp(0.18 + fres * 0.55 + spec * 0.3, 0.0, 1.0), inMap); // di dalam peta warna air citra satelit yang dominan
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  Object.assign(sea.material.uniforms, { seaT, seaCol, seaSky, seaSun, seaSunI });
  sea.material.color = seaCol.value; // dipakai pengaturan cuaca
  const seaN = { offset: { x: 0, y: 0 } };
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.4; scene.add(sea);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(), envSky = new Sky(); envSky.scale.setScalar(10000); envScene.add(envSky);
  let envRT = null;

  // awan: gugus sprite
  const clouds = new THREE.Group(); scene.add(clouds);
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, opacity: 0.9 });
  let cs = 99; const cr = () => ((cs = (cs * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 70; i++) {
    const cx = (cr() - 0.5) * 44000, cz = (cr() - 0.5) * 44000, cy = 1400 + cr() * 2200, big = 500 + cr() * 900;
    for (let j = 0; j < 4; j++) { const sp = new THREE.Sprite(cloudMat); sp.position.set(cx + (cr() - 0.5) * big * 1.6, cy + (cr() - 0.5) * 160, cz + (cr() - 0.5) * big * 1.6); sp.scale.set(big * (0.8 + cr() * 0.6), big * 0.5, 1); sp.userData.i = i; clouds.add(sp); }
  }
  // hujan: garis-garis di sekitar kamera
  const RN = 1400, BOX = 70, rOff = new Float32Array(RN * 3);
  for (let i = 0; i < RN * 3; i++) rOff[i] = Math.random() * BOX;
  const rGeo = new THREE.BufferGeometry(); rGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3));
  const rain = new THREE.LineSegments(rGeo, new THREE.LineBasicMaterial({ color: 0xc9d6e2, transparent: true, opacity: 0.45 })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const drift = new THREE.Vector3(), rel = new THREE.Vector3();

  // bloom
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 4, 4); ao.configuration.aoRadius = 6; ao.configuration.distanceFalloff = 2; ao.configuration.intensity = 2.2; ao.configuration.halfRes = true; ao.enabled = false; composer.addPass(ao); // bayangan kontak antar gedung, lembah, pohon (hanya Tinggi/Ultra)
  const bloomFx = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.3, intensity: 1.1, radius: 0.7 });
  const toneFx = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const cineFx = [new HueSaturationEffect({ saturation: 0.12 }), new BrightnessContrastEffect({ contrast: 0.08 }), new VignetteEffect({ offset: 0.32, darkness: 0.55 })];
  const aberr = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.3 }); // getaran lensa saat ledakan/terkena
  let pass = null, pass2 = null, passKey = '', ultra = null, ultraOn = false, ultraLoading = false;
  const buildPass = (bloomOn, cineOn) => { // susun ulang hanya bila pilihan efek berubah
    const key = `${bloomOn}${cineOn}${ultraOn && !!ultra}`; if (key === passKey) return; passKey = key;
    for (const p of [pass, ...(pass2 || []), ultra && ultra.pass]) if (p && composer.passes.includes(p)) composer.removePass(p);
    pass = new EffectPass(camera, ...(bloomOn ? [bloomFx] : []), toneFx, ...(cineOn ? cineFx : []));
    composer.addPass(pass);
    pass2 = [...(cineOn ? [new EffectPass(camera, aberr)] : []), new EffectPass(camera, new SMAAEffect())]; for (const p of pass2) composer.addPass(p); // efek konvolusi (SMAA, getaran lensa) tidak boleh digabung: pass sendiri
  };
  const bloom = { set enabled(v) { bloom.on = v; } , on: false }, grade = { set enabled(v) { grade.on = v; }, on: false };

  const g = { sunDir, weather: WEATHER.cerah, set: null, flash: 1 };
  let W = 1, H = 1;
  // turunkan grafis otomatis bila kartu grafis tidak sanggup (dipanggil game saat FPS tetap rendah walau resolusi sudah minimum)
  g.postOff = false;
  g.togglePost = () => { g.postOff = !g.postOff; return !g.postOff; };
  g.toggleShadows = () => { const on = !sun.castShadow; sun.castShadow = on; renderer.shadowMap.enabled = on; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); return on; };
  g.degradeStep = 0;
  g.degrade = () => {
    const st = ++g.degradeStep, set = g.set || {};
    if (st === 1 && ao.enabled) { ao.enabled = false; passKey = ''; return 'bayangan kontak (AO) dimatikan'; }
    if (st <= 2 && (set.bloom || set.cine)) { g.degradeStep = 2; set.bloom = false; set.cine = false; passKey = ''; return 'bloom & warna sinematik dimatikan'; }
    if (st <= 3 && sun.castShadow) { g.degradeStep = 3; sun.castShadow = false; renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); return 'bayangan dimatikan'; }
    if (st <= 4) { g.degradeStep = 4; g.detail = [Math.min(1, (g.detail || [0])[0] | 0), 0]; return 'citra tajam dikurangi'; }
    return '';
  };
  g.resize = (w, h) => { W = w; H = h; renderer.setSize(w, h, false); composer.setSize(w, h, false); };
  g.shake = (k) => { aberr.offset.set(0.004 * k, 0.003 * k); }; // dipanggil dari game saat ledakan dekat/terkena

  // Resolusi otomatis: diturunkan saat frame rate rendah, dinaikkan lagi saat lancar
  g.setDyn = (f) => { const lo = g.lite ? 0.35 : 0.5; g.dyn = Math.max(lo, Math.min(1, f)); renderer.setPixelRatio(Math.max(lo, g.px * g.dyn)); g.resize(W, H); };
  g.apply = (set) => {
    g.set = set;
    const TODX = { pagi: { elev: 10, ray: 1.8, fog: 0xc9c2b8, cloud: 0xffe2c8, exp: 0.6 }, siang: { elev: 58 }, sore: { elev: 5, ray: 2.6, fog: 0xd49b76, cloud: 0xffc7a0, amb: 1.4, exp: 0.6 }, malam: WEATHER.malam };
    const base = WEATHER[set.weather] || WEATHER.cerah, tod = TODX[window.SKYWAR_TOD] || {};
    const wx = g.weather = window.SKYWAR_TOD === 'malam' ? { ...base, ...tod, far: Math.min(base.far, tod.far), rain: base.rain, clouds: base.clouds } : { ...base, ...tod, fog: base.rain || base.clouds > 0.9 ? base.fog : tod.fog || base.fog }, q = QUALITY[set.quality] || QUALITY.sedang; // cuaca × waktu
    window.SKYWAR_HEAVY = ['tinggi', 'ultra'].includes(set.quality); window.SKYWAR_ULTRA = set.quality === 'ultra'; // bayangan gedung (Tinggi+) dan pohon (Ultra)
    window.SKYWAR_NIGHT = wx.night || (window.SKYWAR_TOD === 'sore' ? 0.5 : 0); for (const m of window.SKYWAR_GLOW || []) m.emissiveIntensity = window.SKYWAR_NIGHT; // jendela menyala
    sky.visible = !wx.night; scene.background = wx.night ? new THREE.Color(0x0b1220) : null; // langit malam gelap
    g.lite = !!q.lite; g.px = Math.min(devicePixelRatio, q.px); g.dyn = 1; renderer.setPixelRatio(g.px); g.resize(W, H);
    ultraOn = !g.lite && set.quality === 'ultra'; 
    if (false) { ultraLoading = true; import('./ultra.js').then((m) => { try { ultra = { water: m.createWater(scene, waterNormal(), !!scene.fog) }; passKey = ''; /* awan takram dilepas: terlalu gelap & berat */ } catch (e) { console.warn('[ultra] gagal dimuat:', e); } }).catch((e) => console.warn('[ultra]', e)); }
    g.trees = q.trees || 0; ao.enabled = !g.lite && (set.quality === 'tinggi' || set.quality === 'ultra'); bloom.enabled = !g.lite && !!set.bloom; grade.enabled = !g.lite && !!set.cine; g.detail = q.detail;
    sea.material.color.set(wx.elev < 10 ? 0x3a2f3a : wx.rain ? 0x21343f : 0x0e3f5c);
    sunDir.setFromSphericalCoords(1, (90 - wx.elev) * Math.PI / 180, window.SKYWAR_TOD === 'sore' ? -1.2 : window.SKYWAR_TOD === 'pagi' ? 1.6 : 2.2); // arah matahari dari pengaturan sesi
    for (const s of [sky, envSky]) { const u = s.material.uniforms; u.turbidity.value = wx.turb; u.rayleigh.value = wx.ray; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(sunDir); }
    renderer.toneMappingExposure = wx.exp;
    sun.intensity = wx.sun; sun.color.set(wx.elev < 10 ? 0xffb070 : 0xfff4e0); hemi.intensity = wx.amb;
    scene.fog.color.set(wx.fog); scene.fog.far = g.fogFar = Math.min(wx.far, q.far || Infinity); scene.fog.near = scene.fog.far * 0.06;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture; scene.environmentIntensity = 0.6;
    cloudMat.color.set(wx.cloud);
    const shown = set.clouds ? Math.round(70 * wx.clouds * q.clouds) : 0;
    for (const sp of clouds.children) sp.visible = sp.userData.i < shown;
    rain.visible = !!wx.rain;
    const sh = !!set.shadows && !g.lite;
    if (renderer.shadowMap.enabled !== sh || sun.shadow.mapSize.x !== q.shadow) {
      renderer.shadowMap.enabled = sh; sun.castShadow = sh;
      sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      scene.traverse((m) => { if (m.material) for (const mm of [].concat(m.material)) mm.needsUpdate = true; });
    }
  };

  // focus = posisi pesawat sendiri (pusat bayangan), vel = kecepatan kamera (untuk arah garis hujan)
  g.update = (dt, focus, vel) => {
    if (window.SKYWAR_CLOUDU) { window.SKYWAR_CLOUDU.t.value += dt; window.SKYWAR_CLOUDU.amt.value = g.weather.night ? 0 : g.weather.clouds * (g.set && g.set.clouds === false ? 0 : 1); }
    if (g.fogFar && g.weather) { // kabut & cahaya pantul mengikuti ketinggian: makin tinggi udara makin jernih, pantulan tanah makin lemah
      const alt = Math.max(0, camera.position.y), k = Math.min(1, alt / 4000);
      scene.fog.far = g.fogFar * (1 + k * 0.8); scene.fog.near = scene.fog.far * (0.06 + k * 0.08);
      hemi.intensity = g.weather.amb * (1 + k * 0.15); hemi.groundColor.setRGB(0.35 - k * 0.12, 0.34 - k * 0.1, 0.28 - k * 0.06);
    }
    sky.position.copy(camera.position); sunObj.position.copy(camera.position).addScaledVector(sunDir, 20000); flare.visible = sunDir.y > -0.02 && !(g.weather.rain || g.weather.clouds > 0.9 || g.weather.night) && !!window.SKYWAR_HEAVY; // pantulan lensa hanya Tinggi/Ultra
    seaN.offset.x += dt * 0.004; seaN.offset.y += dt * 0.0025; seaT.value += dt; if (window.SKYWAR_MAPBOX) sea.material.uniforms.seaBox.value.fromArray(window.SKYWAR_MAPBOX); seaSun.value.copy(sunDir); if (scene.fog) seaSky.value.copy(scene.fog.color); seaSunI.value = g.weather.sun / 6.5;
    clouds.position.set(0, 0, 0);
    if (renderer.shadowMap.enabled) {
      const hv = window.SKYWAR_HEAVY, d = Math.max(hv ? 260 : 160, Math.min(hv ? 700 : 400, camera.position.distanceTo(focus) * 2.2)), c = sun.shadow.camera; // kotak bayangan rapat di sekitar pemain (lebih besar = jauh lebih berat)
      if (c.right !== d) { c.left = -d; c.right = d; c.top = d; c.bottom = -d; c.updateProjectionMatrix(); }
      sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 2000);
    } else { sun.target.position.set(0, 0, 0); sun.position.copy(sunDir); }
    if (rain.visible) {
      rel.set(0, -28, 0).sub(vel); drift.addScaledVector(rel, dt);
      const p = rGeo.attributes.position, c = camera.position, sx = rel.x * 0.018, sy = rel.y * 0.018, sz = rel.z * 0.018;
      const wrap = (v) => ((v % BOX) + BOX) % BOX - BOX / 2;
      for (let i = 0; i < RN; i++) {
        const x = c.x + wrap(rOff[i * 3] + drift.x), y = c.y + wrap(rOff[i * 3 + 1] + drift.y), z = c.z + wrap(rOff[i * 3 + 2] + drift.z);
        p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x - sx, y - sy, z - sz);
      }
      p.needsUpdate = true;
    }
  };
  g.render = (dt = 0.016) => { if (ultra) { const on = ultraOn; if (on) ultra.water.update(dt, sunDir, camera); ultra.water.mesh.visible = on; sea.visible = !on; } if (!g.postOff && g.set && !g.lite && (g.set.bloom || g.set.cine || ao.enabled)) { buildPass(!!g.set.bloom, !!g.set.cine); aberr.offset.multiplyScalar(Math.max(0, 1 - dt * 4)); composer.render(dt); } else renderer.render(scene, camera); }; // tanpa efek: langsung, lebih ringan
  return g;
}
