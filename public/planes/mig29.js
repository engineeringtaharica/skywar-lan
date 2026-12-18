import { createAircraftRig } from './_base.js';
export const id = 'mig29';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'mig29.glb', rotY: 0, scale: 1.0, offset: [0, 0.35, 0],
    struts: [
      { x: 0, y: -0.94, z: -3.2, h: 1.35, r: 0.28, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: -1.45, y: -0.94, z: 1.1, h: 1.35, r: 0.38, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.45, y: -0.94, z: 1.1, h: 1.35, r: 0.38, axis: 'z', foldAngle: -Math.PI * 0.48 },
    ],
    burners: [
      { x: -0.55, y: -0.62, z: 6.81, r: 0.38, len: 3.8 },
      { x: 0.55, y: -0.62, z: 6.81, r: 0.38, len: 3.8 },
    ],
  },
});