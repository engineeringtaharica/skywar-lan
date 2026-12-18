import { createAircraftRig } from './_base.js';
export const id = 'mirage3';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'mirage3.glb', rotY: 0, scale: 1.0, offset: [0, 0.45, 0],
    nativeGear: (n) => /^(nose_gear|gear_l|gear_r)$/i.test(n),
    nativeDoors: (n) => /door/i.test(n),
    burners: [{ x: 0, y: -0.03, z: 7.45, r: 0.42, len: 3.5 }],
  },
});
