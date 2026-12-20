// SPEC-013 AC 14 (client): the prediction of your own hero. He walks at once, with the core's own movement code (movePlayer) on the view game of the same level, from
// your local controls — one step per game step (CFG.STEP), each step numbered (n counts the steps since the level began: it is the `seq` the Room acknowledges).
// Every snapshot says where the Room has him (x, y) after how many of your steps it played (ackSeq = steps consumed): the client puts him there, replays the steps
// after that one, and has where he should be now. The difference from where he was drawn (the error) is not jumped over: it is kept as an offset that fades
// (CFG.ONLINE.CORRECT_RATE per second), and only a difference over CFG.ONLINE.TELEPORT_PX (the Room sent him home, a rescue, the start) is a jump. SPEC-096 AC 3: a difference under
// CFG.ONLINE.DEAD_ZONE px is not a correction at all (he stays where he is), and the camera does not follow the drawn, corrected hero: `cam` walks with his own steps and is pulled toward the replay's
// place at CFG.ONLINE.CAM_PULL per second, so a correction reaches the screen's background slowly. No drawing here.
import { CFG } from "../../core/config.js";
import { movePlayer, withGame } from "../../core/game.js";
import { keepOutOf } from "../../core/rules.js";

const KEEP_STEPS = 600;   // the steps kept for a replay (10 s at 60 steps/s; a snapshot is never that late)
// SPEC-113 AC 10: where he was after each of the last KEEP_STEPS steps (x, y by step number mod KEEP_STEPS): a snapshot whose ackSeq position agrees with where the client had him then (within DEAD_ZONE) needs no replay;
// `scratch` holds a replay's positions until the correction is accepted
const trail = new Float64Array(KEEP_STEPS * 2), scratch = new Float64Array(KEEP_STEPS * 2);
const keep = (to, n, x, y) => { to[(n % KEEP_STEPS) * 2] = x; to[(n % KEEP_STEPS) * 2 + 1] = y; };
export const predictor = {
  n: 0,                                 // the steps taken since the level began
  log: /** @type {Map<number, { mx: number, my: number, tiptoe: boolean }>} */ (new Map()),
  logic: { x: 0, y: 0 },                // where the replay says he is (the next step starts here)
  off: { x: 0, y: 0 },                  // what the screen still adds to `logic` (a correction on its way out)
  cam: { x: 0, y: 0 },                  // where the camera looks (SPEC-096 AC 3): his own steps at once, the corrections slowly
  error: 0, maxError: 0, maxWarm: 0, errors: 0, snaps: 0, jumps: 0, replays: 0, skipped: 0   // replays / skipped: the snapshots that replayed the unacknowledged steps / agreed with the prediction and did not (SPEC-113); maxWarm: the largest error after the first 20 snapshots (a second): the start is allowed its settling
};
export function resetPredict(x = 0, y = 0) {
  Object.assign(predictor, { n: 0, error: 0, maxError: 0, maxWarm: 0, errors: 0, snaps: 0, jumps: 0, replays: 0, skipped: 0 });
  predictor.log.clear();
  keep(trail, 0, x, y);
  predictor.logic = { x, y }; predictor.off = { x: 0, y: 0 }; predictor.cam = { x, y };
}
// one step of his walk (inside withGame): the movement, then out of the Dad he sees (SPEC-098: the Room does the same, so a contact shows no correction; the filter mirrors separate() of rules.js)
function walkStep(game, hero, input) {
  movePlayer(hero, { mx: input.mx, my: input.my, kiss: false, kit: false, act: false, tiptoe: input.tiptoe }, undefined, CFG.STEP);
  if (hero.state === "ok" && hero.hugAnim <= 0) keepOutOf(hero, game.big);
}
/** @param {any} game the view game @param {any} hero his Little One @param {{ mx: number, my: number, tiptoe: boolean }} input → the step number just taken */
export function predictStep(game, hero, input) {
  const { x, y } = predictor.logic;
  hero.x = x; hero.y = y;
  withGame(game, () => walkStep(game, hero, input));
  predictor.logic.x = hero.x; predictor.logic.y = hero.y;
  predictor.cam.x += hero.x - x; predictor.cam.y += hero.y - y;
  const n = ++predictor.n;
  predictor.log.set(n, { mx: input.mx, my: input.my, tiptoe: input.tiptoe });
  predictor.log.delete(n - KEEP_STEPS);
  keep(trail, n, hero.x, hero.y);
  return n;
}
const note = err => {
  predictor.snaps++;
  predictor.error = err; predictor.errors += err; predictor.maxError = Math.max(predictor.maxError, err);
  if (predictor.snaps > 20) predictor.maxWarm = Math.max(predictor.maxWarm, err);
};
/**
 * A snapshot: put the hero where the Room has him, replay the steps it has not played yet, measure the error against where he was, ease it.
 * `server` = { x, y } of his Little One in the snapshot, `ack` = its ackSeq. His state (down, resting…) is already on `hero`: a kid who cannot act does not walk in the replay.
 * SPEC-113 AC 10: when the Room's place at `ack` is within DEAD_ZONE of where the client had him after that step, the prediction was right and there is nothing to replay (the replay would end within about the same
 * distance of where he is now, which is no correction); the error is then that one.
 */
export function reconcile(game, hero, server, ack) {
  const n = predictor.n;
  if (ack <= n && n - ack < KEEP_STEPS) {
    const at = (ack % KEEP_STEPS) * 2, err = Math.hypot(server.x - trail[at], server.y - trail[at + 1]);
    if (err < CFG.ONLINE.DEAD_ZONE) { note(err); predictor.skipped++; return err; }
  }
  predictor.replays++;
  const bx = predictor.logic.x, by = predictor.logic.y;
  // SPEC-062 AC 4: the replay moves the position only — the animation state (the legs' phase, the facing, "is running") belongs to the real steps (predictStep): a replay of the lag's
  // 10 steps on every snapshot made the legs run 3–4 times too fast
  const { walk, dir, moving, speedFrac } = hero;
  hero.x = server.x; hero.y = server.y;
  // each replayed step is kept out of the Dad drawn now, not the one drawn when it was first predicted (accepted; bounded in pushlab)
  withGame(game, () => {
    for (let k = ack + 1; k <= n; k++) {
      const s = predictor.log.get(k);
      if (s) walkStep(game, hero, s);
      keep(scratch, k, hero.x, hero.y);
    }
  });
  Object.assign(hero, { walk, dir, moving, speedFrac });
  const dx = bx - hero.x, dy = by - hero.y, err = Math.hypot(dx, dy);
  note(err);
  if (err < CFG.ONLINE.DEAD_ZONE) { hero.x = bx; hero.y = by; return err; }   // too small to correct: he stays where he is
  predictor.logic = { x: hero.x, y: hero.y };
  keep(trail, ack, server.x, server.y);   // the corrected trajectory: the Room's place at ack, then the replayed steps
  for (let k = ack + 1; k <= n; k++) { const at = (k % KEEP_STEPS) * 2; trail[at] = scratch[at]; trail[at + 1] = scratch[at + 1]; }
  // the screen keeps showing where he was: the offset takes the difference; a difference too big to be a correction is a jump (the server moved him)
  predictor.off.x += dx; predictor.off.y += dy;
  if (Math.hypot(predictor.off.x, predictor.off.y) > CFG.ONLINE.TELEPORT_PX) { predictor.off = { x: 0, y: 0 }; predictor.cam = { ...predictor.logic }; predictor.jumps++; }
  return err;
}
// every frame: the offset fades and the camera's place is pulled toward the replay's; → where the hero is drawn
export function shownPosition(dt) {
  const c = 1 - Math.exp(-CFG.ONLINE.CAM_PULL * dt);
  predictor.cam.x += (predictor.logic.x - predictor.cam.x) * c; predictor.cam.y += (predictor.logic.y - predictor.cam.y) * c;
  const k = Math.exp(-CFG.ONLINE.CORRECT_RATE * dt);
  predictor.off.x *= k; predictor.off.y *= k;
  if (Math.abs(predictor.off.x) < 0.01) predictor.off.x = 0;
  if (Math.abs(predictor.off.y) < 0.01) predictor.off.y = 0;
  return { x: predictor.logic.x + predictor.off.x, y: predictor.logic.y + predictor.off.y };
}
