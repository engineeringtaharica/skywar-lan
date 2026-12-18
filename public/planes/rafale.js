import { createAircraftRig } from './_base.js';
export const id = 'rafale';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'rafale.glb', rotY: 90, scale: 1.0, offset: [0, 0.45, 0],
    struts: [
      { x: 0, y: -0.40, z: -3.4, h: 1.25, r: 0.26, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: -1.55, y: -0.40, z: 0.9, h: 1.25, r: 0.36, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.55, y: -0.40, z: 0.9, h: 1.25, r: 0.36, axis: 'z', foldAngle: -Math.PI * 0.48 },
    ],
    burners: [
      { x: -0.54, y: -0.45, z: 6.7, r: 0.34, len: 3.5 },
      { x: 0.54, y: -0.45, z: 6.7, r: 0.34, len: 3.5 },
    ],
  },
});
