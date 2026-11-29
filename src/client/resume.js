// SPEC-049 AC 1: the card after a first-launch tutorial that was left before its end: "Shall we finish learning how to play?" — once, on the home
// screen after the language screen and the comic. The flag (seen.tutorialPending) is cleared when the card is SHOWN and the stop kept here, so a reload
// or a closed app with the card open never asks again; Yes goes on from the page or practice game it stopped at, Later (the button, Escape, pad B, the
// system Back — its data-back) just closes it (the tutorial stays under How to play → Practice). A DOM card (errors.js showCard: keys and pad work like
// on the other cards, the highlight starts on Yes). Client module.

import { L } from "../i18n.js";
import { hideCard, showCard } from "./errors.js";
import { clearPending, pendingStop, resumeTutorial } from "./tutorial.js";

const ID = "tutorialResume";
export const resumeDue = () => pendingStop() !== null;
export const resumeOpen = () => !!document.getElementById(ID);
export function askTutorialResume() {
  const stop = pendingStop();
  if (resumeOpen() || !stop) return;
  clearPending();                                    // asked once: the flag goes now, the stop is kept for Yes
  const el = showCard(ID, L().tutorialResume, [[L().tutorialResumeYes, () => { hideCard(ID); resumeTutorial(stop); }], [L().tutorialResumeLater, () => hideCard(ID)]]);
  /** @type {HTMLElement} */ (el.querySelectorAll("button")[1]).dataset.back = "1";   // back.js: a system Back on a card presses its [data-back] button — Later
}
// Escape and pad B on the open card = Later; false when it is not open
export function tutorialResumeCancel() {
  if (!resumeOpen()) return false;
  hideCard(ID);
  return true;
}
