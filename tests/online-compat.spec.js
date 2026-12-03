// SPEC-076 step 4 (AC 7c, 7d, 7e): the hidden stickers in an online room, on the client. The Room's `found` message writes this kid's save at once and is acknowledged, a friend's pickup is a line,
// a Room that does not place stickers (an older build: its welcome has no `finds`) shows none, and an old client (a hello with no `finds`) shares a room with a new one. The Room's own rules (the
// spot, the copies, the resend) are in tests/online/finds.test.mjs.
const { test, expect } = require("./pw");
const fs = require("fs");
const path = require("path");
const { openGame, frames, storedSave, ROOT } = require("./helpers");
const { MOCK, setUrl, human, BOT, tap } = require("./online-mock");

const WRANGLER = path.join(ROOT, "online", "node_modules", "wrangler", "bin", "wrangler.js");
const ui = page => page.evaluate(async () => (await import("./src/client/state.js")).ui);
const SLOTS = [human(0, 0), human(1, 1), human(2, 2), BOT, BOT];

// a mock Room that welcomes this device as slot 2 and says "play" on Park 3; `finds`: whether its welcome says it places stickers; `slots`: its roomState slots; `before`: run in the page before joining. → { sent, sock() }
async function playRoom(page, finds, slots = SLOTS, before = null) {
  const sent = [];
  let sock = null;
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
    sock = ws;
    ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      sent.push(m);
      if (m.type === "hello") {
        ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 2, ...(finds ? { finds: true } : {}) }));
        ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 3, phase: "play", round: 1, locked: false, map: null, slots }));
      } else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong", t: m.t }));
    });
  });
  await setUrl(page, MOCK);
  const errors = await openGame(page, { quality: "low" });
  if (before) await page.evaluate(before);
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  return { sent, errors, send: m => sock.send(JSON.stringify(m)) };
}

test("a Room that places stickers: this kid's copy is drawn, his hello said what he owns; its `found` writes his save at once, hides the copy, shows the plate and is acknowledged; a friend's is a line", async ({ page }) => {
  test.setTimeout(120_000);
  const room = await playRoom(page, true);
  expect(room.sent.find(m => m.type === "hello").finds, "the hello says which stickers this device owns").toEqual([]);
  expect(await page.evaluate(() => window.__bb.finds.spot), "his copy of the level's sticker is there").not.toBeNull();
  expect(await page.evaluate(() => window.__bb.progress.finds)).toEqual({});
  room.send({ type: "found", id: "park-3", slot: 2 });
  await page.waitForFunction(() => !!window.__bb.progress.finds["park-3"]);
  expect((await storedSave(page)).progress.finds["park-3"], "in the stored save at once").toMatch(/^\d{4}-\d\d-\d\dT/);
  expect(await page.evaluate(() => [window.__bb.finds.spot, window.__bb.finds.banner]), "his copy is hidden, the plate is up").toEqual([null, "Found it!"]);
  await expect.poll(() => room.sent.filter(m => m.type === "foundAck").map(m => m.id), { message: "acknowledged" }).toEqual(["park-3"]);
  // a friend's pickup: a line, and nothing in his save; an id that is no sticker is nothing
  room.send({ type: "found", id: "field-6", slot: 0 });
  room.send({ type: "found", id: "nope-1", slot: 0 });
  room.send({ type: "found", id: "park-6", slot: "x" });
  await expect.poll(async () => (await ui(page)).online.toast?.text).toMatch(/found a sticker!$/);
  expect(await page.evaluate(() => Object.keys(window.__bb.progress.finds))).toEqual(["park-3"]);
  expect(room.sent.filter(m => m.type === "foundAck")).toHaveLength(1);
  await frames(page);
  expect(room.errors).toEqual([]);
});

test("a Room of an older build (its welcome says nothing of stickers): the level shows none; an unknown message of the Room is ignored", async ({ page }) => {
  test.setTimeout(120_000);
  const room = await playRoom(page, false);
  expect(await page.evaluate(() => window.__bb.finds.spot), "no sticker the Room cannot give").toBeNull();
  room.send({ type: "somethingNewer", x: 1 });
  room.send({ type: "found", id: "park-3", slot: 0 });   // (not that the old Room would: a friend's line at most)
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
  expect(room.errors).toEqual([]);
});

test.describe("against the real Worker", () => {
  // on CI a missing wrangler is a red (startServer throws), on a laptop a skip with the reason
  if (!process.env.CI) test.skip(!fs.existsSync(WRANGLER), "online/node_modules is not installed (npm ci --prefix online)");
  test("an old client in a room with finds: it plays and is told what friends found; a new client in the same room takes his own copy, it is in his save and acknowledged", async ({ page }) => {
    test.setTimeout(240_000);
    const { startServer, join, newRoom, sleep, until } = await import("./online/harness.mjs");
    const server = await startServer();
    try {
      const who = "10.76.0.1", code = await newRoom(server, who);
      const old = await join(server, code, { ip: who });   // an old client: a hello with no `finds`, and the owner
      old.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 20, won: 0, stars: "" } } });
      old.c.send({ type: "setLevel", world: "park", n: 3 });
      await until(old.c, "roomState", m => m.world === "park" && m.n === 3);
      await setUrl(page, server.ws);
      const errors = await openGame(page, { quality: "low" });
      await tap(page, "home:online");
      await page.evaluate(c => window.__bb.joinOnline(c), code);
      await page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.slot === 1, null, { timeout: 60000 });
      old.c.send({ type: "start" });
      await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
      expect(await page.evaluate(() => window.__bb.finds.spot), "the new client has his copy").not.toBeNull();
      await sleep(300);
      await page.evaluate(() => window.__bb.sendOnline({ type: "_findHere" }));   // (the Room's test hook: he stands on it; the pickup is the Room's own step)
      await page.waitForFunction(() => !!window.__bb.progress.finds["park-3"], null, { timeout: 30000 });
      expect((await storedSave(page)).progress.finds["park-3"]).toBeTruthy();
      const told = await until(old.c, "found", m => m.slot === 1);
      expect(told.id, "the old client is told like everybody (and ignores it)").toBe("park-3");
      expect(await page.evaluate(() => window.__bb.online.sentBy.foundAck)).toBe(1);
      expect(old.welcome.finds, "the old client's welcome says nothing of stickers").toBeUndefined();
      expect(errors).toEqual([]);
    } finally { await server.stop(); }
  });
  test("an old client and a new one share a room with extras: the old one's look has none and the new one's accessory reaches him in the roomState (his client ignores it); the new client sees his own and none on the old one", async ({ page }) => {
    test.setTimeout(240_000);
    const { startServer, join, newRoom, until } = await import("./online/harness.mjs");
    const server = await startServer();
    try {
      const who = "10.78.0.1", code = await newRoom(server, who);
      const old = await join(server, code, { ip: who });   // an old client: a look of the four picks, and the owner
      old.c.send({ type: "setLook", look: { hair: 1, hat: 2, jacket: 3, pants: 4 } });
      old.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 20, won: 0, stars: "" } } });
      old.c.send({ type: "setLevel", world: "park", n: 3 });
      await setUrl(page, server.ws);
      const errors = await openGame(page, { quality: "low" });
      await page.evaluate(() => { const b = window.__bb; b.progress.owned.extra.push("scarf"); b.progress.owned.dadExtra.push("lei"); b.cycleOutfit("p1", "extra", 6); b.cycleBig(5, "dadExtra"); });
      await tap(page, "home:online");
      await page.evaluate(c => window.__bb.joinOnline(c), code);
      await page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.slot === 1, null, { timeout: 60000 });
      const seen = await until(old.c, "roomState", m => m.slots[1] && m.slots[1].look && m.slots[1].look.extra === "scarf");
      expect(seen.slots[1].look, "the new client's accessory as the Room tells everybody (his Dad's is for the owner's slot only: he is a guest)").toMatchObject({ extra: "scarf" });
      expect(seen.slots[1].look.dadExtra).toBeUndefined();
      expect(seen.slots[0].look, "the old client's look: none").toEqual({ hair: 1, hat: 2, jacket: 3, pants: 4 });
      old.c.send({ type: "start" });
      await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
      const tags = await page.evaluate(() => [0, 1, "big"].map(w => { const m = window.__bb.model(w); return m && m.extra ? m.extra.userData.extra : null; }));
      expect(tags, "the old kid none, the new kid his scarf, Dad (the old host's) none").toEqual([null, "scarf", null]);
      await old.c.recv("snapshot");   // (the old client's game runs on)
      expect(errors).toEqual([]);
    } finally { await server.stop(); }
  });
});

// ---------- SPEC-078 AC 9: the accessories online ----------
test("a Room's roomState with accessories: each kid wears his, Dad the host's; an id this build does not know, or none from an old Room, is none; this kid's hello says his", async ({ page }) => {
  test.setTimeout(120_000);
  const look = extra => ({ hair: 1, hat: 2, jacket: 3, pants: 4, ...extra });
  const slots = [human(0, 0, look({ extra: "moustache", dadExtra: "lei" })), human(1, 1, look({ extra: "nope-1", dadExtra: 7 })), human(2, 2, look({ extra: "clownnose" })), BOT, BOT];
  const room = await playRoom(page, false, slots, () => { const b = window.__bb; b.progress.owned.extra.push("clownnose"); b.cycleOutfit("p1", "extra", 7); });
  const tags = await page.evaluate(() => [0, 1, 2, "big"].map(w => { const m = window.__bb.model(w); return m && m.extra ? m.extra.userData.extra : null; }));
  expect(tags, "the host's moustache and his Dad's garland; an unknown id is none; this kid's own clown nose").toEqual(["moustache", null, "clownnose", "lei"]);
  expect(room.sent.find(m => m.type === "setLook").look, "the look this device told the Room").toMatchObject({ extra: "clownnose", dadExtra: "none" });
  expect(room.errors).toEqual([]);
});

test("a Room of an older build (a roomState with no accessory fields): nobody wears one, Dad neither", async ({ page }) => {
  test.setTimeout(120_000);
  const room = await playRoom(page, false);
  const tags = await page.evaluate(() => [0, 1, 2, "big"].map(w => { const m = window.__bb.model(w); return m && m.extra ? m.extra.userData.extra : null; }));
  expect(tags).toEqual([null, null, null, null]);
  expect(room.errors).toEqual([]);
});
