import { createAircraftRig } from './_base.js';
export const id = 'f35';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f35.glb', rotY: 0, scale: 1.0, offset: [0, 0, 0],
    nativeGear: (n) => /^(Cylinder010_9|Plane02[02-9]_\d+|Plane03[0-2]_\d+|Object_46|Object_47)$/i.test(n),
    nativeDoors: (n) => /^(Plane001_20|Plane003_4|Object_44)$/i.test(n),
    burners: [{ x: 0, y: -0.29, z: 6.26, r: 0.45, len: 3.8 }],
  },
});