import { createAircraftRig } from './_base.js';
export const id = 'p51';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'p51.glb', rotY: 0, scale: 1.26,
    nativeProp: (n) => /^propeler$/i.test(n),
    nativeGear: (n) => /^back_wheels$/i.test(n),
    struts: [
      { x: -1.45, y: -0.45, z: -1.1, h: 1.25, r: 0.35, axis: 'z', foldAngle: Math.PI * 0.48 },
      { x: 1.45, y: -0.45, z: -1.1, h: 1.25, r: 0.35, axis: 'z', foldAngle: -Math.PI * 0.48 },
    ],
  },
});
