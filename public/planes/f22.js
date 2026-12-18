import { createAircraftRig } from './_base.js';
export const id = 'f22';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f22.glb', rotY: 180, scale: 1.0, offset: [0, 0.40, 0],
    // nativeGear: (n) => /^(wheel_l|gear_f|gear_lm1|gear_rm1)$/i.test(n),
    nativeGear: (n) => /^(wheel_l|gear_f|gear_lm1|gear_rm1)/i.test(n),
    nativeDoors: (n) => /^gear_door_/i.test(n),
    burners: [
      { x: -0.92, y: -0.04, z: 8.48, r: 0.42, len: 4.2 },
      { x: 0.92, y: -0.04, z: 8.48, r: 0.42, len: 4.2 },
    ],
  },
});
