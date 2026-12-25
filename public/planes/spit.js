// import { createAircraftRig } from './_base.js';
// export const id = 'spit';
// export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
//   glb: {
//     file: 'spit.glb', rotY: 0, scale: 1.18,
//     extract: [
//       { role: 'prop', test: (_x, _y, z, nm) => nm === 'Object_4' && z < -4.11 },
//       { role: 'gear', test: (x, y, z) => y < -0.92 && z > -2.5 && z < -0.5 && x < -0.45 },
//       { role: 'gear', test: (x, y, z) => y < -0.92 && z > -2.5 && z < -0.5 && x > 0.45 },
//     ],
//   },
// });
import { createAircraftRig } from './_base.js';
export const id = 'spit';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'spit.glb', rotY: 0, scale: 1.18, offset: [0, 0, 0],
    nativeProp: (n) => /^(Cube\.?041_86|Circle_91)$/i.test(n),
    nativeGear: (n) => /^(Cylinder013_110|Cylinder012_111|Cube032_112|Cylinder004_113|Cube022_116|Cube004_128|Cylinder027_129|Cube006_130|Cylinder033_131|Cylinder046_132|Cylinder005_81|Cube029_108|Cube016_109)$/i.test(n), 
    // nativeGear: (n) => /^(Cylinder\.013_110|Cylinder\.012_111|Cube\.032_112|Cylinder\.004_113|Cube\.022_116|Cube\.004_128|Cylinder\.027_129|Cube\.006_130|Cylinder\.033_131|Cylinder\.046_132|Cylinder\.005_81|Cube\.029_108|Cube\.016_109)$/i.test(n),
  },
});