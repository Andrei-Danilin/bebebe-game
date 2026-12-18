// SPEC-099: the one timeout helper of the client. A plugin, a write, a request or a driver that never answers must hold nothing for ever.
// Client module (a leaf: imports nothing).

/** what `within` gives when `promise` was too slow */
export const SLOW = Symbol("slow");

/** waits for `promise` at most `seconds`. → what the promise gave, or SLOW; a failed promise throws; the timer never outlives the wait */
export async function within(promise, seconds) {
  let timer;
  try { return await Promise.race([promise, new Promise(done => { timer = setTimeout(() => done(SLOW), seconds * 1000); })]); } finally { clearTimeout(timer); }
}
