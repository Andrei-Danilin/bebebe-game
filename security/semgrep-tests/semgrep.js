// Fixtures of security/semgrep.yml, run by `semgrep --test --config security/semgrep.yml security/semgrep-tests/semgrep.js` (security.yml, semgrep job). A comment line with the word
// "ruleid" and a colon before a rule name means the rule MUST report the next line; the same with "ok" means it must NOT. Every project rule has at least one of each. Not game code: never
// imported, never scanned by the real run (that covers src/, online/src/ and scripts/), never linted or type-checked (no tool is pointed at security/). The rules' `paths` are not applied by `semgrep --test`.

// ---- bebebe-no-innerhtml-with-data
function html(el, name, room, i) {
  // ruleid: bebebe-no-innerhtml-with-data
  el.innerHTML = name;
  // ruleid: bebebe-no-innerhtml-with-data
  el.innerHTML = "<b>" + name + "</b>";
  // ruleid: bebebe-no-innerhtml-with-data
  el.outerHTML = `<i>${name}</i>`;
  // ruleid: bebebe-no-innerhtml-with-data
  el.insertAdjacentHTML("beforeend", room.code);
  // ruleid: bebebe-no-innerhtml-with-data
  document.write(name);
  // ruleid: bebebe-no-innerhtml-with-data
  document.writeln(i);
  // ok: bebebe-no-innerhtml-with-data
  el.innerHTML = "";
  // ok: bebebe-no-innerhtml-with-data
  el.innerHTML = "<b>fixed</b>";
  // ok: bebebe-no-innerhtml-with-data
  el.insertAdjacentHTML("beforeend", "<hr>");
  // ok: bebebe-no-innerhtml-with-data
  el.textContent = name;
}

// ---- bebebe-no-eval
function evals(code, fn) {
  // ruleid: bebebe-no-eval
  eval(code);
  // ruleid: bebebe-no-eval
  const f = new Function("a", code);
  // ruleid: bebebe-no-eval
  setTimeout("tick()", 10);
  // ruleid: bebebe-no-eval
  setInterval("tick()", 10);
  // ok: bebebe-no-eval
  setTimeout(fn, 10);
  // ok: bebebe-no-eval
  setInterval(() => fn(), 10);
  return f;
}

// ---- bebebe-ws-message-must-be-parsed-by-protocol
class Room {
  webSocketMessage(ws, message) {
    // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
    const early = JSON.parse(message);
    return early;
  }
}
class RoomAsync {
  async webSocketMessage(ws, message) {
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    const parsed = parseClientMessage(message);
    if (!parsed.ok) { ws.close(1008, parsed.error); return; }
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (parsed.msg.type === "ping") return send(ws, { type: "pong" });
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (message.length > 5) return;
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    const claimsInput = typeof message === "string" && INPUT_PREFIX.test(message);
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (!this.admit(ws, claimsInput)) return;
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (this.t.hooks && typeof message === "string" && message.startsWith('{"type":"_') && this.testHook(ws, message)) return;
    // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
    const otherRegex = OTHER_PREFIX.test(message);
    // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
    const beside = JSON.parse(message);
    // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
    const alias = message; this.handle(alias);
    // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
    if (message.startsWith("{")) return beside;
    return beside;
  }
}
class RoomHooks {
  async webSocketMessage(ws, message) {
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (this.t.hooks && typeof message === "string" && message.startsWith('{"type":"_win"')) { try { forceWin(JSON.parse(message)); } catch { /* a bad hook message */ } return; }
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    if (this.t.hooks && this.game && typeof message === "string" && message.startsWith('{"type":"_star"')) { try { if (!dropStar(this.game, JSON.parse(message))) send(ws, errorMsg("badStar")); } catch { send(ws, errorMsg("badStar")); } return; }
    // ok: bebebe-ws-message-must-be-parsed-by-protocol
    return parseClientMessage(message);
  }
}
class RoomHooksBypass {
  async webSocketMessage(ws, message) {
    // the guard negated: the branch runs in production
    if (!this.t.hooks) {
      // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
      JSON.parse(message);
    }
    // the else branch of a hook test runs in production: the else itself is the finding of its own rule
    // ruleid: bebebe-test-hook-branch-has-no-else
    if (this.t.hooks && this.game) { return; } else {
      JSON.parse(message);
    }
    // ruleid: bebebe-test-hook-branch-has-no-else
    if (this.t.hooks && this.game) { return; } else if (this.other) {
      JSON.parse(message);
    }
    // ruleid: bebebe-test-hook-branch-has-no-else
    if (this.t.hooks && this.game) return; else JSON.parse(message);
    // ok: bebebe-test-hook-branch-has-no-else
    if (this.other && this.game) { return; } else { this.noted = 1; }
    // a guard that is always true
    if (this.t.hooks || true) {
      // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
      JSON.parse(message);
    }
    // a hook test whose block does not return
    if (this.t.hooks && this.game) {
      // ruleid: bebebe-ws-message-must-be-parsed-by-protocol
      JSON.parse(message);
    }
    return parseClientMessage(message);
  }
}
class NotAHandler {
  // ok: bebebe-ws-message-must-be-parsed-by-protocol
  somethingElse(ws, message) { return JSON.parse(message); }
}

// ---- bebebe-no-pii-in-console
function consoles(player, ip, count, room, req, token) {
  // ruleid: bebebe-no-pii-in-console, bebebe-console-in-server-is-not-the-logger
  console.log(ip);
  // ruleid: bebebe-no-pii-in-console, bebebe-console-in-server-is-not-the-logger
  console.error("bad", player.name);
  // ruleid: bebebe-no-pii-in-console, bebebe-console-in-server-is-not-the-logger
  console.warn(req.headers);
  // ruleid: bebebe-no-pii-in-console, bebebe-console-in-server-is-not-the-logger
  console.log("join", room.code);
  // ruleid: bebebe-no-pii-in-console, bebebe-console-in-server-is-not-the-logger
  console.info(token);
  // ok: bebebe-no-pii-in-console
  // ruleid: bebebe-console-in-server-is-not-the-logger
  console.log("rooms", count);
}

// ---- bebebe-no-pii-field-in-log
function logs(count, name, ip) {
  // ruleid: bebebe-no-pii-field-in-log
  log("join", { name: name });
  // ruleid: bebebe-no-pii-field-in-log
  log("join", { count, ip: ip });
  // ruleid: bebebe-no-pii-field-in-log
  log("join", { roomCode: "x" });
  // ok: bebebe-no-pii-field-in-log
  log("join", { count: count });
  // ok: bebebe-no-pii-field-in-log
  log("tick", { players: 3, ms: 16 });
  // ok: bebebe-no-pii-field-in-log
  log("started");
}

// ---- bebebe-console-in-server-is-not-the-logger
function serverConsole(x) {
  // ruleid: bebebe-console-in-server-is-not-the-logger
  console.log("rooms", x);
  // ruleid: bebebe-console-in-server-is-not-the-logger
  console.debug(1);
  // ok: bebebe-console-in-server-is-not-the-logger
  log("rooms", { n: x });
}
