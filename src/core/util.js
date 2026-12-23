// SPEC-011: small helpers — distance, clamp, angles, and the gameplay randomness rng() (seeded, SPEC-008) next to the
// visual one vrand(). Core module.
import { CFG, TAU } from "./config.js";
import { G } from "./active.js";

// =====================================================================
//  ПОМОЩНИКИ
// =====================================================================
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** the distance from a point to a rectangle { x, y, w, h } (0 inside it) */
export const distToRect = (p, r) => dist(p, { x: clamp(p.x, r.x, r.x + r.w), y: clamp(p.y, r.y, r.y + r.h) });
// SPEC-096: the mean and the standard deviation of a list of numbers ({ mean: 0, sd: 0 } for an empty one): the panel's jitter, the interpolation delay's spread
export const meanSd = (a) => {
  const mean = a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  return { mean, sd: a.length ? Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / a.length) : 0 };
};
// SPEC-034: the accumulator of live play. A frame adds its time (at most CFG.MAX_FRAME) to acc; n = whole CFG.STEP steps (at most
// CFG.MAX_STEPS, the excess is dropped); the sub-step remainder stays. The 1e-9 absorbs float error (20 frames of 0.05 s are 60 steps).
// SPEC-049: with a lock (newFrameLock()) a screen whose frames sit on a multiple of STEP / 2 on average (59.94 / 60.05 / 60 Hz, 120 Hz, 30 Hz)
// gets its frames snapped to exactly that multiple, so the panel's drift and the timestamps' jitter never move the remainder across
// a step boundary (0 / 2-step frames). A screen that is not on a multiple (144, 100, 90 Hz) is never touched.
export const newFrameLock = () => ({ ema: NaN, on: false, since: 0, released: false });            // NaN: no average yet — it starts at the first frame near a multiple, so no screen is locked by a start value
function snapFrame(lock, dt) {
  const h = CFG.STEP / 2, k = Math.round(dt / h), off = dt - k * h;
  if (k < 1 || Math.abs(off) > CFG.SNAP_FRAME) return dt;                 // a long or odd frame: real time, and the average ignores it
  lock.ema = Number.isNaN(lock.ema) ? off : lock.ema + (off - lock.ema) * CFG.SNAP_EMA;
  // the tolerance is a share of the frame: 0.1 % panels lock, 1.6 % ones (59 / 61 Hz) do not. SPEC-050: the lock engages under SNAP_TOL, and while it holds it is checked against the average every
  // SNAP_RECHECK s and released when the average is out of SNAP_TOL — the average starts from one frame, so a panel 0.2–0.6 % off passes inside the tolerance on its way to its real offset and
  // must not keep the lock for the whole level (it would run slow). Between two checks the lock does not flicker (a flickering lock drops a share of the jitter each time)
  const m = Math.abs(lock.ema) / (k * h);
  // After a release the lock engages again only when the average has been under SNAP_TOL for a whole SNAP_RECHECK without a break (a panel at the edge of the tolerance would flip it every check).
  if (!lock.on) {
    lock.since = m < CFG.SNAP_TOL ? lock.since + dt : 0;
    if (m < CFG.SNAP_TOL && (!lock.released || lock.since >= CFG.SNAP_RECHECK)) { lock.on = true; lock.since = 0; }
  } else {
    lock.since += dt;
    if (lock.since >= CFG.SNAP_RECHECK) { lock.since = 0; if (m >= CFG.SNAP_TOL) { lock.on = false; lock.released = true; } }
  }
  return lock.on ? k * h : dt;
}
/** @param {number} acc @param {number} frameTime @param {{ ema: number, on: boolean, since: number, released: boolean } | null} [lock] */
export function frameSteps(acc, frameTime, lock) {
  let dt = clamp(frameTime, 0, CFG.MAX_FRAME);
  if (lock) dt = snapFrame(lock, dt);
  acc += dt;
  const whole = Math.floor(acc / CFG.STEP + 1e-9);
  return { n: Math.min(whole, CFG.MAX_STEPS), acc: Math.max(0, acc - whole * CFG.STEP) };
}
// SPEC-008: случайность. Игровая — только rng() (mulberry32): __bb.seedRandom(n) задаёт зерно, без зерна — случайное
// (игра как раньше). rand() — игровой. Визуальная — vrand() на Math.random: частицы burst, сердечки при обнимашках,
// тряска камеры, снег, randomOutfit; она не трогает rng(), поэтому sim (без частиц) тянет тот же ряд, что и игра.
// Без зерна — случайное. Тесты задают window.__bbSeed — клиент сеет им игру при запуске (до первой игры).
// rngOff — имя кода, которому игровая случайность запрещена (генератор уровней, 3D, рисование): у него свой сид (lc.rng, mulberry32).
// Забыл взять свой rng: в тестах (strictRng, его включает openGame) — громкая ошибка; в игре — визуальная vrand(),
// чтобы начало уровня у игрока не сломалось, а посев игры остался цел.
export let rngOff = "", strictRng = false;   // strictRng: клиент включает из window.__bbStrictRng (тесты)
// SPEC-012: the stream of each game is G.rng = { s, draws } (plain data: mulberry32's state and how many times it was drawn)
export function rng() {
  if (rngOff) { if (strictRng) throw new Error(`${rngOff}: gameplay rng() used; take its own seeded rng`); return vrand(); }
  const st = G.rng;
  st.draws++;
  return rngStep(st);
}
export function noGameRng(name, fn) { const prev = rngOff; rngOff = name; try { return fn(); } finally { rngOff = prev; } }
// a stream from seed n (no number — random); seedRandom(n, st) starts stream st (default: the active game's) again from n
const seedOf = n => (Number.isFinite(n) ? n >>> 0 : (vrand() * 4294967296) >>> 0);
export const newRng = n => ({ s: seedOf(n), draws: 0 });
export function seedRandom(n, st = G.rng) { st.s = seedOf(n); }
export const rand = (a, b) => a + rng() * (b - a);
export const vrand = (a = 0, b = 1) => a + Math.random() * (b - a);
/** Fisher–Yates in place; draws rnd() a.length - 1 times @template T @param {() => number} rnd @param {T[]} a @returns {T[]} */
export const shuffle = (rnd, a) => { for (let k = a.length - 1; k > 0; k--) { const r = Math.floor(rnd() * (k + 1)); [a[k], a[r]] = [a[r], a[k]]; } return a; };
export const normAng = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const angDiff = (a, b) => Math.abs(normAng(b - a));
export const turnToward = (cur, target, step) => { const d = normAng(target - cur); return Math.abs(d) <= step ? target : cur + Math.sign(d) * step; };
// one step of mulberry32 on a stream's state (the same numbers as mulberry32(seed))
function rngStep(st) {
  let a = st.s | 0; a = a + 0x6D2B79F5 | 0; st.s = a;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// Other modules change this module's state only through these setters (live bindings are read-only there)
export function setStrictRng(v) { return (strictRng = v); }
