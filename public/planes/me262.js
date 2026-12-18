import { createAircraftRig } from './_base.js';
export const id = 'me262';
export const build = (spec, makeProto) => createAircraftRig(spec, makeProto, {
  glb: {
    file: 'me262.glb', rotY: 49, scale: 1.0, offset: [-0.38, 0, 0],
    nativeGear: (n) => /^(Torus01|Torus02|Torus04|Cylinder09|Cylinder11|Cylinder15)$/i.test(n),
    nativeDoors: (n) => /^stvorka/i.test(n),
    burners: [
      { x: -2.31, y: -0.92, z: 0.89, r: 0.24, len: 2.2 },
      { x: 2.35, y: -0.92, z: 0.89, r: 0.24, len: 2.2 },
    ],
  },
});
