import { createAircraftRig } from './_base.js';
export const id = 'f4u';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f4u.glb', rotY: 0, scale: 1.23, offset: [0, 0.2, 0],
    nativeProp: (n) => /^(PropTip|ProBlades)$/i.test(n),
    struts: [
      { x: -1.85, y: -0.65, z: -1.35, h: 1.35, r: 0.36, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: 1.85, y: -0.65, z: -1.35, h: 1.35, r: 0.36, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: 0, y: -0.45, z: 4.2, h: 0.65, r: 0.18, axis: 'x', foldAngle: -Math.PI * 0.48 },
    ],
  },
});