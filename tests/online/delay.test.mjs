// SPEC-062 (the lag lab): the delay line keeps the order of the messages. A browser cuts a timer's delay to whole milliseconds, so one setTimeout per message — what net.js did — can run two messages that
// were released at the same moment in the other order. The test gives both a clock and a timer that round like a browser's and shows that the naive way reorders and the delay line does not.
import test from "node:test";
import assert from "node:assert/strict";
import { makeDelayLine } from "../../src/client/online/delay.js";

// a clock that moves 0.4 ms every time it is read (a busy handler setting several timers one after another) and timers that fire at now + the delay cut to whole ms
function world() {
  let t = 1000.9;
  const timers = [];
  const now = () => (t += 0.4);
  const timer = (fn, ms) => timers.push({ at: t + Math.trunc(ms), n: timers.length, fn });
  const drain = () => {
    while (timers.length) {
      timers.sort((a, b) => a.at - b.at || a.n - b.n);
      const x = timers.shift();
      t = Math.max(t, x.at);
      x.fn();
    }
  };
  return { now, timer, drain };
}

test("one setTimeout per message reorders messages released together; the delay line does not", () => {
  const release = 1100.2, order = [];
  // the naive way (net.js before): a timer per message, set a fraction of a millisecond apart
  const w = world();
  for (let i = 0; i < 12; i++) { const delay = release - w.now(); w.timer(() => order.push(i), delay); }
  w.drain();
  assert.notDeepEqual(order, [...order].sort((a, b) => a - b), "(the clock of this test makes the naive way run out of order: " + order.join(",") + ")");
  // the delay line
  const v = world(), ran = [], line = makeDelayLine({ now: v.now, timer: v.timer });
  for (let i = 0; i < 12; i++) line.push(release, () => ran.push(i));
  v.drain();
  assert.deepEqual(ran, Array.from({ length: 12 }, (_, i) => i), "in the order they were pushed");
  assert.equal(line.length, 0);
});

test("the delay line: later messages wait for their time, a message that throws does not strand the others, nothing runs early", () => {
  const w = world(), ran = [], when = [], line = makeDelayLine({ now: w.now, timer: w.timer });
  const t0 = 1000.9;
  line.push(t0 + 50, () => { ran.push("a"); when.push(w.now()); });
  line.push(t0 + 50, () => { throw new Error("a handler fails"); });
  line.push(t0 + 120, () => { ran.push("c"); when.push(w.now()); });
  assert.throws(() => w.drain(), /a handler fails/);
  w.drain();                                                         // the line armed itself again after the throw
  assert.deepEqual(ran, ["a", "c"]);
  assert.ok(when[0] >= t0 + 50 && when[1] >= t0 + 120, `not early: ${when.join(", ")}`);
});
