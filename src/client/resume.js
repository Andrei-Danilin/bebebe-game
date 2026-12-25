// SPEC-049: the card after a first-launch tutorial that was left before its end: "Shall we finish learning how to play?" — once, on the home
// screen after the language screen and the comic. The flag (seen.tutorialPending) is cleared when the card is SHOWN and the stop kept here, so a reload
// or a closed app with the card open never asks again; Yes opens the choice of how to learn, Later (the button, Escape, pad B, the
// system Back — its data-back) just closes it (the tutorial stays under How to play → Practice). A DOM card (ui/card.js showCard: keys and pad work like
// on the other cards, the highlight starts on Yes). Client module.

import { L } from "../i18n.js";
import { hideCard, showCard } from "./ui/card.js";
import { clearPending, pendingStop, resumeTutorial } from "./tutorial.js";

const ID = "tutorialResume";
export const resumeDue = () => pendingStop() !== null;
const resumeOpen = () => !!document.getElementById(ID);
export function askTutorialResume() {
  if (resumeOpen() || !pendingStop()) return;
  clearPending();                                    // asked once: the flag goes now
  showCard(ID, L().tutorialResume, [[L().tutorialResumeYes, () => { hideCard(ID); resumeTutorial(); }, "resumeYes"], [L().tutorialResumeLater, () => hideCard(ID), "resumeLater"]], { back: ["resumeLater"] });   // back.js: a system Back presses Later
}
