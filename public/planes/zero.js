import { createAircraftRig } from './_base.js';
export const id = 'zero';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'zero.glb', rotY: 0, scale: 1.31,
    nativeProp: (n) => /^rotor_/i.test(n),
    struts: [
      { x: -1.35, y: -0.35, z: -1.0, h: 1.2, r: 0.34, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.35, y: -0.35, z: -1.0, h: 1.2, r: 0.34, axis: 'z', foldAngle: -Math.PI * 0.48 },
      { x: 0, y: -0.2, z: 3.6, h: 0.65, r: 0.18, axis: 'x', foldAngle: -Math.PI * 0.48 },
    ],
  },
});
