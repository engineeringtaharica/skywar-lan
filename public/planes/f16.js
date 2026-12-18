import { createAircraftRig } from './_base.js';
export const id = 'f16';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f16.glb', rotY: 180, scale: 1.0, offset: [0, 0.95, 0],
    struts: [
      { x: 0, y: 0.05, z: -3.2, h: 1.25, r: 0.26, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: -1.35, y: 0.05, z: 0.8, h: 1.25, r: 0.36, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.35, y: 0.05, z: 0.8, h: 1.25, r: 0.36, axis: 'z', foldAngle: -Math.PI * 0.48 },
    ],
    burners: [{ x: 0, y: -0.01, z: 7.0, r: 0.42, len: 3.6 }],
  },
});
