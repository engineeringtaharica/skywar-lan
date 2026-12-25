import { createAircraftRig } from './_base.js';
export const id = 'p38';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'p38.glb', rotY: 0, scale: 1.05,
    extract: [
      { role: 'prop', test: (x, _y, z) => x < -1.0 && z < -3.15 },
      { role: 'prop', test: (x, _y, z) => x > 1.0 && z < -3.15 },
      { role: 'gear', test: (x, y, z) => y < -0.74 && z > -3.7 && z < -0.6 && Math.abs(x) <= 0.5 },
      { role: 'gear', test: (x, y, z) => y < -0.74 && z > -3.7 && z < -0.6 && x < -0.5 },
      { role: 'gear', test: (x, y, z) => y < -0.74 && z > -3.7 && z < -0.6 && x > 0.5 },
    ],
  },
});
