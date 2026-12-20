// SPEC-110: a run that watches something other than the rests (Dad's stalls) must not end in a lost level: the rest limit is lifted while `fn` runs
import { CFG } from "../../src/core/index.js";

export function withoutRestLimit(fn) {
  const limit = CFG.REST_LIMIT;
  CFG.REST_LIMIT = Infinity;
  try { return fn(); } finally { CFG.REST_LIMIT = limit; }
}
