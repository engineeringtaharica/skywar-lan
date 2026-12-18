import { createAircraftRig } from './_base.js';
export const id = 'f14';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'f14.glb', rotY: 66, scale: 1.0, offset: [1.42, 0.35, 1.73],
    nativeGear: (n) => /^(Torus08|Torus09|Torus10|Torus11|Cylinder48|Cylinder50|Cylinder51|Cylinder54|Cylinder55|Cylinder56|Cylinder58|Cylinder60|Cylinder61|Cylinder63|Cylinder64|Cylinder65|Cylinder66|Cylinder67|Box09|Box10|Box60|Box61|Box64|Box65|Box66|Box67|Box68|Line03)$/i.test(n),
    burners: [
      { x: -1.39, y: -0.23, z: 8.85, r: 0.40, len: 4.2 },
      { x: 1.56, y: -0.23, z: 8.85, r: 0.40, len: 4.2 },
    ],
  },
});
