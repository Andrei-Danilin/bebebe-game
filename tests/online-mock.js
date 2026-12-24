// SPEC-013 / SPEC-064: the mock Room the online screens are tested against (Playwright's routeWebSocket and route answer for the Worker). Moved out of online.spec.js so the layout audit
// (layout-audit.spec.js) draws the same screens with the same rooms.
const { mockHealth, liftSilenceLimits } = require("./helpers");

const MOCK = "ws://127.0.0.1:59999";
// a mock page: the mock server answers GET /health too (SPEC-060) and the client's silence limits are lifted (SPEC-068; `live: true` keeps them: a test about silence)
const setUrl = async (page, url, { live = false } = {}) => {
  await page.addInitScript(u => { window.__bbOnlineUrl = u; }, url);
  if (url !== MOCK) return;
  await mockHealth(page);
  if (!live) await liftSilenceLimits(page);
};

// ---------- a mock Room: answers POST /rooms and the socket like the Worker, and records every frame the page sends ----------
// `mute` (a property of what it returns): the Room stops answering pings; `ws` is the newest socket, `hellos` every hello it got
async function mockServer(page, { slots, owner = 0, slot = 0, code = "K7QX2", world = "park", n = 1, locked = false, share = 50, map = null, step = "choosing", onHello = null } = {}) {
  const sent = [], sockets = [], cur = { slots, owner, world, n, locked, share, map, step };
  const state = () => ({ type: "roomState", code, owner: cur.owner, world: cur.world, n: cur.n, phase: "lobby", locked: cur.locked, share: cur.share, step: cur.step, ...(cur.round === undefined ? {} : { round: cur.round }), map: cur.map, slots: cur.slots });
  // SPEC-063: the Room changes something (a kid joins, the owner picks a level or moves to step 2): everybody gets the new roomState
  const set = patch => { Object.assign(cur, patch); for (const ws of sockets) ws.send(JSON.stringify(state())); };
  await page.route(/127\.0\.0\.1:59999\/rooms/, route => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    sent.push({ http: route.request().postDataJSON() });
    return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ code, ownerKey: "k".repeat(32) }) });
  });
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
    sockets.push(ws);
    ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      sent.push(m);
      if (m.type === "hello") { if (onHello) onHello(ws, m); else { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot })); ws.send(JSON.stringify(state())); } }
      else if (m.type === "ping" && !room.mute) ws.send(JSON.stringify({ type: "pong", t: m.t }));
    });
  });
  const room = { sent, sockets, state, set, mute: false, get ws() { return sockets[sockets.length - 1]; }, get hellos() { return sent.filter(m => m.type === "hello"); } };
  return room;
}
const human = (adj, animal, look = { hair: 1, hat: 2, jacket: 3, pants: 4 }, extra = {}) => ({ kind: "human", name: { adj, animal }, look, connected: true, ...extra });
const BOT = { kind: "bot" };

// the screens of the online mode: wait for a view, for the frame that draws it, for a button, and tap one
const waitView = (page, v, ms = 20000) => page.waitForFunction(x => window.__bb.online.view === x, v, { timeout: ms });
// a screen change is drawn only once its pictures are in (the old canvas stays up meanwhile, up to ART_WAIT): a test reads the rects of the screen it means, never the old one
const drawnOnline = page => page.waitForFunction(() => window.__bb.mode === "online" && window.__bb.online.drawnView === window.__bb.online.view, null, { timeout: 30000 });
const buttonDrawn = (page, id) => page.waitForFunction(k => window.__bb.buttonRects.some(r => r.id === k), id, { timeout: 30000 });
const tap = async (page, id) => { await buttonDrawn(page, id); return page.evaluate(k => window.__bb.tapButton(k), id); };

// a snapshot as the Room sends it (online/sim.js → core/snapshot.js), five kids; `extra` overrides the fields of the kid `i`
const snapLittle = (i, extra = {}) => ({ i, x: 120 + i * 40, y: 220, d: 0, st: "ok", k: 0, mv: 0, sp: 0, w: 0, dn: 0, rs: 0, dz: 0, ha: 0, iv: 0, fx: [0, 0, 0], ks: 0, kt: 0, gc: 0, ...extra });
const snapshotOf = (tick, kids, events = []) => ({ type: "snapshot", tick, ackSeq: 0, littles: kids, big: { x: 700, y: 500, d: 0, hp: 3, mhp: 3, st: "patrol", mv: 0, w: 0, stun: 0, slip: 0, sk: 0, bl: 0, kd: 0, fl: 0 },
  items: [], stars: [], kisses: [], shots: [], hud: { t: 5, hugs: 0, hp: 3, mhp: 3, ph: "play" }, events });

module.exports = { MOCK, setUrl, mockServer, human, BOT, waitView, drawnOnline, buttonDrawn, tap, snapLittle, snapshotOf };
