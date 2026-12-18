import * as p51 from './p51.js';
import * as spit from './spit.js';
import * as bf109 from './bf109.js';
import * as zero from './zero.js';
import * as f4u from './f4u.js';
import * as f4e from './f4e.js';
import * as fw190 from './fw190.js';
import * as p38 from './p38.js';
import * as me262 from './me262.js';
import * as f86 from './f86.js';
import * as mig21 from './mig21.js';
import * as mig29 from './mig29.js';
import * as mirage3 from './mirage3.js';
import * as f14 from './f14.js';
import * as f22 from './f22.js';
import * as f16 from './f16.js';
import * as su30 from './su30.js';
import * as f35 from './f35.js';
import * as typhoon from './typhoon.js';
import * as rafale from './rafale.js';
import { buildProcedural } from './procedural.js';

const REGISTRY = new Map([p51, spit, bf109, zero, f4u, f4e, fw190, p38, me262, f86, mig21, mig29, mirage3, f14, f22, f16, su30, f35, typhoon, rafale].map((m) => [m.id, m]));

REGISTRY.set('f4', f4e); // id pesawat F-4E di game adalah 'f4'

export function buildAircraftModel(spec, makeProto) {
  const mod = REGISTRY.get(spec.id);
  return mod ? mod.build(spec, makeProto) : buildProcedural(spec, makeProto);
}