// SPEC-078 AC 9 (the Room): the accessories travel in the look a kid sets — `extra` (his own) and `dadExtra` (Dad's, read from the host's look) by id; the Room keeps only ids of their own lists and tells everybody in the roomState; a look
// without the fields (an old client) is none; an id of the other list is none. The pure validation is in protocol.test.mjs.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { join, newRoom, startServer, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

let n = 100;
const ip = () => `10.78.${n >> 8}.${n++ & 255}`;
const LOOK = { hair: 1, hat: 2, jacket: 3, pants: 4 };

test("the roomState carries each kid's accessory and the host's Dad's; an unknown id, the other list's id and a look with no fields are none", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who }), old = await join(server, code, { ip: who });
  a.c.send({ type: "setLook", look: { ...LOOK, extra: "starshades", dadExtra: "partyhat" } });
  b.c.send({ type: "setLook", look: { ...LOOK, extra: "partyhat", dadExtra: "nope" } });   // Dad's id in the kid's slot; an id that is nothing
  old.c.send({ type: "setLook", look: LOOK });                                              // an old client: no fields
  const state = await until(old.c, "roomState", m => m.slots[0].look?.extra === "starshades" && m.slots[1].look && m.slots[2].look);
  assert.deepEqual(state.slots[0].look, { ...LOOK, extra: "starshades", dadExtra: "partyhat" });
  assert.deepEqual(state.slots[1].look, LOOK, "the other list's id and an unknown id are none: no field");
  assert.deepEqual(state.slots[2].look, LOOK, "an old client's look as it was");
});
