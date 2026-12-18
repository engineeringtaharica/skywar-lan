import { createAircraftRig } from './_base.js';
export const id = 'bf109';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'bf109.glb', rotY: -90, scale: 1.18,
    extract: [
      { role: 'prop', test: (_x, _y, z) => z < -4.08 },
      { role: 'gear', test: (x, y, z) => y < -0.60 && z > -3.1 && z < -1.8 && x < 0 },
      { role: 'gear', test: (x, y, z) => y < -0.60 && z > -3.1 && z < -1.8 && x >= 0 },
    ],
  },
});
