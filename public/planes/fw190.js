import { createAircraftRig } from './_base.js';
export const id = 'fw190';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'fw190.glb', rotY: 0, scale: 1.15,
    extract: [
      { role: 'prop', test: (_x, _y, z, nm) => nm === 'Object_8' && z < -3.91 },
      { role: 'gear', test: (x, y, z) => y < -1.02 && z > -3.5 && z < -1.6 && x < -0.4 },
      { role: 'gear', test: (x, y, z) => y < -1.02 && z > -3.5 && z < -1.6 && x > 0.4 },
    ],
  },
});
