// SPEC-065 AC 4: the stable name of the function a lint message belongs to — the ratchet's baseline is "file + function name + value", never a line number,
// so moving code inside a file does not break it. ESLint's messages carry a line and a column only; this finds the innermost function around that point
// (espree, the parser ESLint itself uses) and names it from its code: `name`, `Class.method`, `outer > inner`, `test("title")` for a callback.
//   functionNames(source, file) → { at(line, column) → "name" }   ("<module>" outside any function; the same name twice in a file gets `#2`, `#3`)
const path = require("path");
const espree = require(require.resolve("espree", { paths: [path.dirname(require.resolve("eslint"))] }));   // ESLint's own parser, as scripts/eslint-imports.js

const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const MAX = 60;   // a longer name (a test title) is cut

function parse(source) {
  const base = { ecmaVersion: "latest", range: true, loc: false };
  try { return espree.parse(source, { ...base, sourceType: "module" }); }
  catch { return espree.parse(source, { ...base, sourceType: "commonjs" }); }   // CommonJS code with a top-level `return`, `with`, …
}

/** the children of an AST node, in source order */
function* children(node) {
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const v = node[key];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === "string") yield c; }
    else if (v && typeof v.type === "string") yield v;
  }
}

const cut = s => (s.length > MAX ? `${s.slice(0, MAX - 1)}…` : s);
const keyName = (key, computed, source) => (!computed && key.type === "Identifier" ? key.name : key.type === "Literal" ? String(key.value) : cut(source.slice(key.range[0], key.range[1])));
// `a.b.c(...)` → "a.b.c"; anything else → its first 30 characters
const calleeName = (callee, source) => (callee.type === "Identifier" || callee.type === "MemberExpression" ? cut(source.slice(callee.range[0], callee.range[1])) : "(call)");

/** the name of a function node by what holds it (its own name, the variable, the property, the call it is an argument of) */
function ownName(fn, parent, classes, source) {
  if (fn.id) return fn.id.name;
  if (!parent) return "<anonymous>";
  if (parent.type === "VariableDeclarator" && parent.id.type === "Identifier") return parent.id.name;
  if (parent.type === "AssignmentExpression" && parent.right === fn) return cut(source.slice(parent.left.range[0], parent.left.range[1]));
  if (parent.type === "Property" && parent.value === fn) return keyName(parent.key, parent.computed, source);
  if (parent.type === "MethodDefinition" || parent.type === "PropertyDefinition") {
    const m = keyName(parent.key, parent.computed, source);
    return classes.length ? `${classes[classes.length - 1]}.${m}` : m;
  }
  if (parent.type === "CallExpression" && parent.arguments.includes(fn)) {
    const first = parent.arguments[0];
    const title = first && first !== fn && first.type === "Literal" && typeof first.value === "string" ? `(${JSON.stringify(cut(first.value))})` : "";
    return `${calleeName(parent.callee, source)}${title}`;
  }
  return "<anonymous>";
}

function functionNames(source, file = "") {
  const ast = parse(source);
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") lineStarts.push(i + 1);
  const units = [];   // { start, end, name }
  const taken = new Map();   // full name → how many times, for the `#n`

  (function walk(node, parent, path, classes) {
    let nextPath = path, nextClasses = classes;
    if (FUNCTIONS.has(node.type)) {
      const own = ownName(node, parent, classes, source);
      const full = [...path, own].join(" > ");
      const n = (taken.get(full) || 0) + 1;
      taken.set(full, n);
      // a method's or property's key lies outside the function node's own range, but a lint message may point at it
      const holder = parent && (parent.type === "MethodDefinition" || parent.type === "Property" || parent.type === "PropertyDefinition") && parent.value === node ? parent : node;
      units.push({ start: holder.range[0], end: node.range[1], name: n === 1 ? full : `${full} #${n}` });
      nextPath = [...path, own];
    }
    if ((node.type === "ClassDeclaration" || node.type === "ClassExpression") && node.id) nextClasses = [...classes, node.id.name];
    for (const c of children(node)) walk(c, node, nextPath, nextClasses);
  })(ast, null, [], []);

  return {
    file,
    units,
    /** the innermost function holding line:column (ESLint's 1-based line and column), "<module>" when none does */
    at(line, column) {
      const off = (lineStarts[line - 1] ?? 0) + Math.max(0, column - 1);
      let best = null;
      for (const u of units) if (u.start <= off && off < u.end && (!best || u.start > best.start || (u.start === best.start && u.end < best.end))) best = u;
      return best ? best.name : "<module>";
    }
  };
}

module.exports = { functionNames };
