// Khusus kualitas ULTRA: air laut yang memantulkan langit, awan dan pesawat.
import * as THREE from 'three';
// Air memantulkan (three.js Water): dunia digambar ulang dari bawah permukaan untuk pantulan — berat, jadi hanya Ultra.
import { Water } from 'three/addons/objects/Water.js';
export function createWater(scene, normals, fogOn) {
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  const w = new Water(new THREE.PlaneGeometry(30000, 30000), { textureWidth: 384, textureHeight: 384, waterNormals: normals, sunDirection: new THREE.Vector3(0, 1, 0), sunColor: 0xfff4e0, waterColor: 0x0b3a52, distortionScale: 3.2, fog: fogOn });
  const m = w.material; // Water.js sudah mendukung logarithmic depth buffer
  { const ob = w.onBeforeRender; let n = 0; w.onBeforeRender = (...a) => { if (n++ % 3 === 0) ob(...a); }; } // pantulan diperbarui tiap 3 frame (menggambar ulang dunia itu mahal)
  w.rotation.x = -Math.PI / 2; w.position.y = -0.3; scene.add(w);
  return { mesh: w, update(dt, sunDir, cam) { m.uniforms.time.value += dt * 0.6; m.uniforms.sunDirection.value.copy(sunDir); w.position.x = Math.round(cam.position.x / 100) * 100; w.position.z = Math.round(cam.position.z / 100) * 100; } };
}
