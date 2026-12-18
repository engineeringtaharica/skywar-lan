// import { createAircraftRig } from './_base.js';
// export const id = 'f86';
// export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
//   glb: {
//     file: 'f86.glb', rotY: 0, scale: 1.0, offset: [0, 0.45, 0],
//     struts: [
//       { x: 0, y: -0.40, z: -3.8, h: 1.15, r: 0.26, axis: 'x', foldAngle: Math.PI * 0.48 },
//       { x: -1.5, y: -0.40, z: 0.3, h: 1.15, r: 0.34, axis: 'z', foldAngle: Math.PI * 0.48 },
//       { x: 1.5, y: -0.40, z: 0.3, h: 1.15, r: 0.34, axis: 'z', foldAngle: -Math.PI * 0.48 },
//     ],
//     burners: [{ x: 0, y: 0.04, z: 5.25, r: 0.36, len: 2.8 }],
//   },
// });
import { createAircraftRig } from './_base.js';
export const id = 'f86';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f86.glb', rotY: 53, scale: 0.89, offset: [0.45, 0.18, 0],
    nativeGear: (n) => /^(Torus07|Torus08|Torus09|Cylinder45|Cylinder46|Cylinder47|Cylinder48|Cylinder49|Cylinder50|Cylinder51|Cylinder52|Cylinder54|Cylinder55|Cylinder56|Cylinder58|Cylinder59)$/i.test(n),
    nativeDoors: (n) => /^(Box39|Box51|Box59|Box60|Box61|Box62)$/i.test(n),
    burners: [{ x: 0, y: -0.35, z: 5.2, r: 0.36, len: 2.8 }],
  },
});