// SPEC-040 AC 3 (RR-47): when a frame draws the 3D world — the pure rule of src/client/cadence.js, driven with fake timestamps, so it runs
// on CI whatever the speed of the machine (the real-frame-rate test in tests/perf.spec.js skips itself below 40 fps). Plain Node.
import test from "node:test";
import assert from "node:assert/strict";
import { LOOK } from "../../src/client/look.js";
import { cadence, COVERED, newCadence, newUiCadence, uiCadence, uiDrew } from "../../src/client/cadence.js";

const inp = o => ({ mode: "home", rotated: false, page: false, previews: false, snap: false, menuFps: LOOK.MENU_FPS, seq: 0, fit: 0, builds: 0, settling: false, ...o });
// a loop at `hz` for `sec` seconds: what cadence answers each frame (the state is kept; `get(i)` gives the inputs of frame i)
function run(hz, sec, get, st = newCadence()) {
  const out = [];
  for (let i = 0; i < Math.round(hz * sec); i++) out.push(cadence(st, get(i), (i * 1000) / hz));
  return out;
}
const count = (a, v = "world") => a.filter(x => x === v).length;

test("LOOK.MENU_FPS is 30, a touch device's is 10 (SPEC-099)", () => { assert.equal(LOOK.MENU_FPS, 30); assert.equal(LOOK.MENU_FPS_TOUCH, 10); });

test("a level in play draws the world on every frame, at any frame rate", () => {
  for (const hz of [20, 60, 144]) assert.equal(count(run(hz, 1, () => inp({ mode: "play" }))), hz, `${hz} Hz`);
});

test("the menus draw the world at most LOOK.MENU_FPS times a second: home, map, level card, win, lose", () => {
  for (const mode of ["home", "map", "levelCard", "win", "lose"]) {
    for (const hz of [30, 60, 90, 120, 144, 240]) {
      const n = count(run(hz, 4, () => inp({ mode })));
      assert.ok(n <= 4 * LOOK.MENU_FPS + 1, `${mode} at ${hz} Hz: ${n} frames in 4 s`);
      assert.ok(n >= 4 * LOOK.MENU_FPS * 0.85, `${mode} at ${hz} Hz: ${n} frames in 4 s is not much less than the cap`);
    }
  }
  // a loop slower than the cap draws every frame
  assert.equal(count(run(20, 2, () => inp({ mode: "home" }))), 40);
});

test("a full-screen page draws no world: story, scene, Character, language, the grown-ups page, the rotate overlay", () => {
  const screens = [...COVERED.map(mode => ({ mode })), { mode: "home", page: true }, { mode: "map", page: true }, { mode: "home", rotated: true }, { mode: "play", rotated: true }, { mode: "pause", rotated: true }];
  for (const s of screens) {
    const st = newCadence(), first = run(60, 0.1, () => inp(s), st);       // the first frame of a new state draws once (nothing was drawn yet)
    assert.ok(count(first) <= 1, JSON.stringify(s));
    assert.equal(count(run(60, 3, () => inp(s), st)), 0, `covered ${JSON.stringify(s)} keeps drawing`);
  }
});

test("a page that covers the 3D hands it back with one frame, whatever the way back", () => {
  const st = newCadence();
  run(60, 1, () => inp({ mode: "story" }), st);
  assert.equal(cadence(st, inp({ mode: "home" }), 5000), "world", "back from the story page");
  assert.equal(cadence(st, inp({ mode: "home" }), 5001), null, "then the menu cap");
  run(60, 1, () => inp({ mode: "home", rotated: true }), st);
  assert.equal(cadence(st, inp({ mode: "home" }), 9000), "world", "the rotate overlay gone");
});

test("a paused scene is drawn when the pause starts, while a fade moves, and when something changes — then never", () => {
  const st = newCadence();
  run(60, 0.5, () => inp({ mode: "play" }), st);
  const a = run(60, 3, i => inp({ mode: "pause", settling: i < 5 }), st);   // five frames of fade
  assert.deepEqual(a.slice(0, 6), ["world", "world", "world", "world", "world", null], "the start and the fade");
  assert.equal(count(a), 5);
  assert.equal(count(run(60, 5, () => inp({ mode: "pause" }), st)), 0, "frozen");
  assert.equal(cadence(st, inp({ mode: "pause", seq: 1 }), 1e6), "world", "a changed screen (seq)");
  assert.equal(cadence(st, inp({ mode: "pause", seq: 1 }), 1e6 + 16), null);
  assert.equal(cadence(st, inp({ mode: "pause", seq: 1, fit: 1 }), 1e6 + 33), "world", "a resized canvas is empty");
  assert.equal(cadence(st, inp({ mode: "pause", seq: 1, fit: 1, builds: 1 }), 1e6 + 50), "world", "a rebuilt scene (a new look, a restored context)");
  assert.equal(cadence(st, inp({ mode: "pause", seq: 1, fit: 1, builds: 1 }), 1e6 + 66), null);
});

test("a resized canvas or a rebuilt scene under a full-screen page is drawn once", () => {
  const st = newCadence();
  run(60, 1, () => inp({ mode: "shop" }), st);
  assert.equal(cadence(st, inp({ mode: "shop", fit: 1 }), 2000), "world");
  assert.equal(cadence(st, inp({ mode: "shop", fit: 1 }), 2016), null);
  assert.equal(cadence(st, inp({ mode: "shop", fit: 1, builds: 1 }), 2033), "world");
  assert.equal(cadence(st, inp({ mode: "shop", fit: 1, builds: 1 }), 2050), null);
});

test("the Character previews: the world once (it is saved), then previews on the saved picture at most LOOK.MENU_FPS a second", () => {
  const st = newCadence();
  const first = cadence(st, inp({ mode: "shop", previews: true, snap: false }), 0);
  assert.equal(first, "world");
  assert.equal(cadence(st, inp({ mode: "shop", previews: true, snap: false }), 16), "world", "until the picture is saved");
  const a = run(60, 4, () => inp({ mode: "shop", previews: true, snap: true }), st);
  assert.equal(count(a), 0, "no world once it is saved");
  assert.ok(count(a, "previews") <= 4 * LOOK.MENU_FPS + 1 && count(a, "previews") >= 4 * LOOK.MENU_FPS * 0.85, `${count(a, "previews")} preview frames in 4 s`);
  // a Character page without previews (items, upgrades) draws nothing
  assert.equal(count(run(60, 2, () => inp({ mode: "shop", previews: false, snap: true }), st), "previews"), 0);
});

// ---------- SPEC-099 AC 1 / 2: a touch device draws the menus at LOOK.MENU_FPS_TOUCH, and the 2D layer when something changed ----------
test("SPEC-099 AC 1: with the touch number the menus draw the world at most MENU_FPS_TOUCH times a second, and a changed screen at once", () => {
  for (const hz of [30, 60, 120]) {
    const n = count(run(hz, 4, () => inp({ mode: "home", menuFps: LOOK.MENU_FPS_TOUCH })));
    assert.ok(n <= 4 * LOOK.MENU_FPS_TOUCH * 1.15 && n >= 4 * LOOK.MENU_FPS_TOUCH * 0.85, `${hz} Hz: ${n} frames in 4 s`);
  }
  const st = newCadence();
  run(60, 1, () => inp({ mode: "home", menuFps: LOOK.MENU_FPS_TOUCH }), st);
  // 1 ms after the last draw (the periodic redraw is not due): another screen, a menu to a menu (home to the map, the map to a card) too, draws in its first frame
  const soon = st.last + 1;
  assert.equal(cadence(st, inp({ mode: "home", menuFps: LOOK.MENU_FPS_TOUCH }), soon), null, "the same screen waits for its period");
  assert.equal(cadence(st, inp({ mode: "map", menuFps: LOOK.MENU_FPS_TOUCH, seq: 1 }), soon), "world", "another screen draws in its first frame");
  assert.equal(cadence(st, inp({ mode: "levelCard", menuFps: LOOK.MENU_FPS_TOUCH, seq: 2 }), soon + 1), "world", "so does the next one");
});

// a loop at `hz` for `sec` seconds: how many times the 2D layer is drawn; `get(i)` gives the inputs of frame i
function run2d(hz, sec, get, st = newUiCadence()) {
  let n = 0;
  for (let i = 0; i < Math.round(hz * sec); i++) { const now = (i * 1000) / hz; if (uiCadence(st, get(i), now)) { uiDrew(st, now); n++; } }
  return n;
}
const ui2 = o => ({ touch: true, mode: "home", rotated: false, dirty: false, fps: LOOK.MENU_FPS_TOUCH, seq: 0, fit: 0, ...o });

test("SPEC-099 AC 2: the computer, and a level in play on any device, draw the 2D layer on every frame", () => {
  for (const hz of [30, 60, 144]) {
    assert.equal(run2d(hz, 1, () => ui2({ touch: false })), hz, `a computer's home screen at ${hz} Hz`);
    assert.equal(run2d(hz, 1, () => ui2({ mode: "play" })), hz, `a phone's level at ${hz} Hz`);
  }
});

test("SPEC-099 AC 2: a touch device's menus, pages and pause draw the 2D layer at most MENU_FPS_TOUCH times a second when nothing changed", () => {
  for (const mode of ["home", "map", "levelCard", "shop", "settings", "pause", "win"]) {
    for (const hz of [30, 60, 120]) {
      const n = run2d(hz, 4, () => ui2({ mode }));
      assert.ok(n <= 4 * LOOK.MENU_FPS_TOUCH * 1.15 && n >= 4 * LOOK.MENU_FPS_TOUCH * 0.85, `${mode} at ${hz} Hz: ${n} draws in 4 s`);
    }
  }
  assert.equal(run2d(60, 1, () => ui2({ mode: "play", rotated: true })) < 20, true, "the rotate overlay is not a level");
});

test("SPEC-099 AC 2: a changed screen, a resized canvas, an input and a draw that had to wait each show in the next frame", () => {
  const st = newUiCadence();
  const at = (o, ms) => { const d = uiCadence(st, ui2(o), ms); if (d) uiDrew(st, ms); return d; };
  at({}, 1000);                                                                     // settled: the last draw was a moment ago
  assert.equal(at({}, 1001), false, "nothing changed");
  assert.equal(at({ seq: 1 }, 1002), true, "another screen (seq)");
  assert.equal(at({ seq: 1 }, 1003), false);
  assert.equal(at({ seq: 1, fit: 1 }, 1004), true, "a resize");
  assert.equal(at({ seq: 1, fit: 1, dirty: true }, 1005), true, "a tap or a key");
  assert.equal(at({ seq: 1, fit: 1 }, 1006), false);
  // a frame that was due but whose screen waited for its pictures stays due until it is drawn
  assert.equal(uiCadence(st, ui2({ seq: 2, fit: 1 }), 1007), true);
  assert.equal(uiCadence(st, ui2({ seq: 2, fit: 1 }), 1008), true, "still due: not drawn yet");
  uiDrew(st, 1008);
  assert.equal(uiCadence(st, ui2({ seq: 2, fit: 1 }), 1009), false);
  // and a screen that changes nothing is drawn again after one period, so animations go on
  assert.equal(at({ seq: 2, fit: 1 }, 1008 + 1000 / LOOK.MENU_FPS_TOUCH), true);
});
