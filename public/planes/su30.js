import { createAircraftRig } from './_base.js';
export const id = 'su30';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'su30.glb', rotY: -90, scale: 1.0, offset: [0, 0.85, 0],
    struts: [
      { x: 0, y: -1.35, z: -4.2, h: 1.25, r: 0.30, axis: 'x', foldAngle: Math.PI * 0.48 },
      { x: -1.85, y: -1.35, z: 1.4, h: 1.25, r: 0.42, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.85, y: -1.35, z: 1.4, h: 1.25, r: 0.42, axis: 'z', foldAngle: -Math.PI * 0.48 },
    ],
    burners: [
      { x: -1.3, y: -0.79, z: 9.28, r: 0.44, len: 4.5 },
      { x: 1.3, y: -0.79, z: 9.28, r: 0.44, len: 4.5 },
    ],
  },
});