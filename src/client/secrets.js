// SPEC-077: the joke secrets on the client — what the core's event "secret" does here: the record in the save at once, the "New secret!" note the first time on this device, and the state of the jokes that last (a pose,
// a picture, a prop till the level's end: read by three/secrets3d.js and ui/secrets-draw.js). The one-off part — the comic word, the burst, the sound — is fx.js jokeFx. The core only says that it happened. Client module.
import { G } from "../core/active.js";
import { CFG } from "../core/config.js";
import { addSecret, progress } from "../core/economy.js";
import { secretsCount } from "../core/progress-rules.js";
import { L } from "../i18n.js";
import { art, worldArt } from "./art.js";
import { LOOK } from "./look.js";
import { saveProgress } from "./progress.js";
import { ui } from "./state.js";

const S = LOOK.SECRET_LOOK;
/** the secret's name in the language of the game, and the art name of its card */
export const secretName = id => L().secretName[id];
export const secretArt = id => "secret_" + id;
/** the jokes of a new game: none running, no cone, no cap (level.js puts it in ui.secrets when a game is built) */
export const newSecretsView = () => ({ jokes: [], cone: {}, cap: false });
// the kid of a slot (Dad when it is none: "big")
const kidOf = slot => G.littles.find(l => l.slot === slot) ?? G.big;
/** where a joke's event happened (game px): Dad, the kid of its slot, or the goal's net */
export function secretSpot(e) {
  const at = S.jokes[e.id].at;
  if (at === "net") return { x: e.x, y: e.y };
  return at === "big" ? G.big : kidOf(e.slot);
}
/** the core's event "secret": into the save at once, the note when it is new here (its card asked for now, so the first note has its picture), then the joke's long part */
export function foundSecret(e) {
  const J = S.jokes[e.id];
  if (!J) return;                                           // (an id this build has no joke for: nothing is recorded)
  if (addSecret(e.id, new Date().toISOString())) { saveProgress(); ui.secretNote = { id: e.id, t: 0 }; art(secretArt(e.id)); }
  const st = ui.secrets;
  if (J.time) st.jokes.push({ id: e.id, slot: e.slot, t: 0, drip: 0 });
  if (J.keep === "cone") st.cone[e.slot] = true;
  if (J.keep === "cap") st.cap = true;
}
/** ages the note and the jokes (the client's clock: every step of the game) → the places boots drip at now (game px) */
export function secretTick(dt) {
  if (ui.secretNote && (ui.secretNote.t += dt) >= S.noteTime) ui.secretNote = null;
  const st = ui.secrets, drips = [];
  st.jokes = st.jokes.filter(j => (j.t += dt) < S.jokes[j.id].time);
  for (const j of st.jokes) {
    if (j.id !== "puddles" || (j.drip -= dt) > 0) continue;
    j.drip = S.drip.every;
    drips.push(kidOf(j.slot));
  }
  return drips;
}
/** the running joke `id` of the kid of `slot` (Dad's: slot "big"), or null */
export const jokeOn = (id, slot) => ui.secrets.jokes.find(j => j.id === id && j.slot === slot) ?? null;
/** a kid holds the ice-cream cone (his slot) / Dad wears the snow cap — till the level's end */
export const coneOn = slot => !!ui.secrets.cone[slot];
export const capOn = () => ui.secrets.cap;
/** the note is up: how far in it is, 0 (hidden) … 1 (in place) */
export function noteSlide() {
  const n = ui.secretNote;
  return n ? Math.min(1, n.t / S.noteSlide, (S.noteTime - n.t) / S.noteSlide) : 0;
}
/** the probe of the tests (__bb.secrets): what the device has, the list, the note, the jokes running and the props */
export function secretsInfo() {
  const st = ui.secrets, n = ui.secretNote;
  return {
    found: { ...progress.secrets }, list: CFG.SECRETS.list.map(s => s.id), note: n ? { id: n.id, name: secretName(n.id), title: L().secretNew } : null,
    jokes: st.jokes.map(j => ({ id: j.id, slot: j.slot })), cone: Object.keys(st.cone), cap: st.cap
  };
}
/** how many of the twelve this device has */
export const secretsFound = () => secretsCount(progress);
/** the pictures the Book's page draws: the cards found, the "?" card, and for a secret still missing its world's picture and the 🎁 (the cards of the others are not asked for: they are lazy) */
export const bookArt = () => ["secret_unknown", "ui_gift", ...CFG.SECRETS.list.map(q => (progress.secrets[q.id] ? secretArt(q.id) : q.world && worldArt(q.world))).filter(Boolean)];
