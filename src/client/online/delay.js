// SPEC-062 (the lag lab, ?lag / ?jitter): a delay line that keeps ORDER. net.js delays every message by lag + a random jitter and never lets one pass the one before it (`at` never goes down), but one
// setTimeout per message does not keep that promise: a timer's delay is cut to whole milliseconds when it is set, so two messages released at the same moment, set a fraction of a millisecond
// apart, can run in the other order — the client then put an older roomState over a newer one (a lobby with no map: Start that never began) or sent Start before the map. Here the messages wait in
// ONE queue and ONE timer runs the ones that are due, oldest first. Pure: the clock and the timer are injected (a test gives it a clock that rounds the way a browser does). Client module.

/**
 * @param {{ now?: () => number, timer?: (fn: () => void, ms: number) => unknown }} [env]
 * @returns {{ push: (at: number, fn: () => void) => void, readonly length: number }} `push(at, fn)`: run `fn` at `now() >= at`; `at` never goes down from one push to the next
 */
export function makeDelayLine({ now = () => performance.now(), timer = (fn, ms) => setTimeout(fn, ms) } = {}) {
  const q = /** @type {{ at: number, fn: () => void }[]} */ ([]);
  let armed = false;
  const arm = () => { armed = true; timer(run, Math.max(0, Math.ceil(q[0].at - now()))); };   // (rounded up: a timer must not wake before the first message is due)
  function run() {
    armed = false;
    try { const t = now(); while (q.length && q[0].at <= t) q.shift().fn(); }
    finally { if (q.length && !armed) arm(); }                    // a message that throws does not strand the ones behind it
  }
  return { push(at, fn) { q.push({ at, fn }); if (!armed) arm(); }, get length() { return q.length; } };
}
