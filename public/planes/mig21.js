import { createAircraftRig } from './_base.js';
export const id = 'mig21';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'mig21.glb', rotY: 90, scale: 1.0, offset: [0, 0.35, 0],
    nativeGear: (n) => /wheel/i.test(n),
    nativeGearMode: 'lift',
    burners: [{ x: 0, y: -0.05, z: 6.30, r: 0.38, len: 3.4 }],
  },
});
