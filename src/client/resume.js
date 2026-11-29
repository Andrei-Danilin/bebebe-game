// SPEC-049 AC 1: the card after a first-launch tutorial that was left before its end: "Shall we finish learning how to play?" — once, on the home
// screen after the language screen and the comic. Yes goes on from the page or practice game it stopped at, Later (the button, Escape, pad B) clears
// the flag (seen.tutorialPending; the tutorial stays under How to play → Practice). Both clear it: it never asks twice. A DOM card (errors.js
// showCard: keys and pad work like on the other cards, the highlight starts on Yes). Client module.

import { L } from "../i18n.js";
import { hideCard, showCard } from "./errors.js";
import { clearPending, pendingStop, resumeTutorial } from "./tutorial.js";

const ID = "tutorialResume";
export const resumeDue = () => pendingStop() !== null;
export const resumeOpen = () => !!document.getElementById(ID);
export function askTutorialResume() {
  if (resumeOpen() || !resumeDue()) return;
  showCard(ID, L().tutorialResume, [[L().tutorialResumeYes, () => { hideCard(ID); resumeTutorial(); }], [L().tutorialResumeLater, later]]);
}
function later() { hideCard(ID); clearPending(); }
// Escape and pad B on the open card = Later; false when it is not open
export function tutorialResumeCancel() {
  if (!resumeOpen()) return false;
  later();
  return true;
}
