import { createAircraftRig } from './_base.js';
export const id = 'typhoon';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'typhoon.glb', rotY: 180, scale: 1.0, offset: [0, 0.35, 0],
    nativeGear: (n) => /^(group13_8|group16_13|group18_17)$/i.test(n),
    nativeDoors: (n) => /^cuboid_selection_(18|20|22|41|43)$/i.test(n),
    burners: [
      { x: -0.52, y: -0.2, z: 7.95, r: 0.35, len: 3.6 },
      { x: 0.52, y: -0.2, z: 7.95, r: 0.35, len: 3.6 },
    ],
  },
});
