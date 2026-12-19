// SPEC-039: the calls a low module makes UP the stack, bound by main.js at the start (boot() wires them first): a wardrobe change
// re-dresses the game on screen (level.js redress) and a change of the names, outfits or progress queues the save (save.js queueSave,
// which itself reads the names and the outfits); a newer save taken in a menu rebuilds the menu (reset.js progressReplaced); the save module logs the error of a save it could not use or write (errors.js logError, SPEC-066). Without them outfits.js would import flow.js and progress.js would import save.js, and
// both import them back; SPEC-083: `entitlement` (entitlement.js reads save.js, which imports outfits.js) tells outfits.js whether this device may wear a paid world's accessory. A port not wired throws, naming itself. Client module.
const unwired = name => /** @type {(...args: any[]) => any} */ (() => { throw new Error("port " + name + " is not wired (main.js: setPorts)"); });
export const ports = { redress: unwired("redress"), queueSave: unwired("queueSave"), progressReplaced: unwired("progressReplaced"), logError: unwired("logError"), openFullCard: unwired("openFullCard"), entitlement: unwired("entitlement") };
export function setPorts(p) {
  for (const [k, f] of Object.entries(p)) {
    if (!Object.hasOwn(ports, k) || typeof f !== "function") throw new Error("setPorts: unknown port or not a function: " + k);
    ports[k] = f;
  }
}
