// Khusus kualitas ULTRA: awan volumetrik sungguhan (@takram/three-clouds) + hamburan atmosfer (@takram/three-atmosphere).
// Dimuat hanya saat Ultra dipilih, jadi mode lain tidak mengunduh atau menjalankannya sama sekali.
// Tekstur awan dibuat di kartu grafis (prosedural); hanya tekstur derau biru (STBN) yang diunduh browser langsung dari GitHub, tidak lewat server/ngrok.
import * as THREE from 'three';
import { EffectPass } from 'postprocessing';
import { AerialPerspectiveEffect, PrecomputedTexturesGenerator } from '@takram/three-atmosphere';
import { CloudsEffect, CloudShape, CloudShapeDetail, LocalWeather, Turbulence } from '@takram/three-clouds';
import { Ellipsoid, Geodetic, radians, STBNLoader, DEFAULT_STBN_URL } from '@takram/three-geospatial';

export function createUltra(renderer, camera, lat = -6.2, lon = 106.8) {
  // dunia game (x = timur, y = atas, z = selatan, meter) → koordinat bumi (ECEF)
  const pos = new Geodetic(radians(lon), radians(lat), 0).toECEF();
  const nue = new THREE.Matrix4(); Ellipsoid.WGS84.getNorthUpEastFrame(pos, nue);
  const swap = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));
  const toECEF = nue.clone().multiply(swap), rot = new THREE.Matrix4().extractRotation(toECEF);

  const clouds = new CloudsEffect(camera);
  const aerial = new AerialPerspectiveEffect(camera);
  clouds.worldToECEFMatrix.copy(toECEF); aerial.worldToECEFMatrix.copy(toECEF);
  clouds.localWeatherTexture = new LocalWeather(); clouds.shapeTexture = new CloudShape(); clouds.shapeDetailTexture = new CloudShapeDetail(); clouds.turbulenceTexture = new Turbulence();
  new STBNLoader().load(DEFAULT_STBN_URL, (t) => { clouds.stbnTexture = t; });
  clouds.coverage = 0.35; clouds.qualityPreset = 'medium';
  // awan meneruskan lapisan & bayangannya ke efek atmosfer
  const link = () => { aerial.overlay = clouds.atmosphereOverlay; aerial.shadow = clouds.atmosphereShadow; aerial.shadowLength = clouds.atmosphereShadowLength; };
  clouds.events.addEventListener('change', link); link();
  const gen = new PrecomputedTexturesGenerator(renderer);
  gen.update().then(() => { Object.assign(clouds, gen.textures); Object.assign(aerial, gen.textures); }).catch((e) => console.warn('[ultra] atmosfer gagal:', e));
  aerial.sky = false; aerial.sunLight = false; aerial.skyLight = false; // pencahayaan tetap dari game; atmosfer hanya menambah kabut jauh & awan
  const pass = new EffectPass(camera, clouds, aerial);
  const sun = new THREE.Vector3();
  return {
    pass,
    update(sunDir) { sun.copy(sunDir).applyMatrix4(rot).normalize(); clouds.sunDirection.copy(sun); aerial.sunDirection.copy(sun); },
  };
}

// Air memantulkan (three.js Water): dunia digambar ulang dari bawah permukaan untuk pantulan — berat, jadi hanya Ultra.
import { Water } from 'three/addons/objects/Water.js';
export function createWater(scene, normals, fogOn) {
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  const w = new Water(new THREE.PlaneGeometry(30000, 30000), { textureWidth: 512, textureHeight: 512, waterNormals: normals, sunDirection: new THREE.Vector3(0, 1, 0), sunColor: 0xfff4e0, waterColor: 0x0b3a52, distortionScale: 3.2, fog: fogOn });
  const m = w.material; // Water.js sudah mendukung logarithmic depth buffer
  w.rotation.x = -Math.PI / 2; w.position.y = -0.3; scene.add(w);
  return { mesh: w, update(dt, sunDir, cam) { m.uniforms.time.value += dt * 0.6; m.uniforms.sunDirection.value.copy(sunDir); w.position.x = Math.round(cam.position.x / 100) * 100; w.position.z = Math.round(cam.position.z / 100) * 100; } };
}
