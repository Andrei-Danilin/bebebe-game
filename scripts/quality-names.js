// SPEC-065 AC 4: the stable name of the function a lint message belongs to — the ratchet's baseline is "file + function name + value", never a line number,
// so moving code inside a file does not break it. ESLint's messages carry a line and a column only; this finds the innermost function around that point
// (espree, the parser ESLint itself uses) and names it from its code: `name`, `Class.method`, `outer > inner`, `test("title")` for a callback.
// A name is made of identifiers and the text of a title only — never an argument list or a number of whitespace — so a reformat does not rename it.
//   functionNames(source) → { units, at(line, column) → "name" }   ("<module>" outside any function; the same name twice in a file gets `#2`, `#3`)
const crypto = require("crypto");
const path = require("path");
const espree = require(require.resolve("espree", { paths: [path.dirname(require.resolve("eslint"))] }));   // ESLint's own parser, as scripts/eslint-imports.js

const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const CLASSES = new Set(["ClassDeclaration", "ClassExpression"]);
const HOLDERS = new Set(["MethodDefinition", "Property", "PropertyDefinition"]);
const MAX_NAME = 120;   // a longer name (a test title) is cut and gets a short hash of the whole text, so two long titles with the same start stay two names

const hash = s => crypto.createHash("sha1").update(s).digest("hex").slice(0, 6);
const cut = text => {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length > MAX_NAME ? `${s.slice(0, MAX_NAME - 8)}…~${hash(s)}` : s;
};

function parse(source) {
  const base = { ecmaVersion: "latest", range: true, loc: false };
  try { return espree.parse(source, { ...base, sourceType: "module" }); }
  catch (first) {
    try { return espree.parse(source, { ...base, sourceType: "commonjs" }); }   // CommonJS code with a top-level `return`, `with`, …
    catch { throw first; }   // a real syntax error: the module parser's message is the one to read
  }
}

/** the children of an AST node, in source order */
function* children(node) {
  for (const key of espree.VisitorKeys[node.type] || []) {
    const v = node[key];
    if (Array.isArray(v)) { for (const c of v) if (c) yield c; }
    else if (v) yield v;
  }
}

// an expression as a name: identifiers and dots; no call arguments, no literals' contents (`a.b(1, {x}).c` → "a.b().c")
const EXPR = {
  Identifier: n => n.name,
  PrivateIdentifier: n => `#${n.name}`,
  ThisExpression: () => "this",
  Super: () => "super",
  Literal: n => String(n.value),
  ArrayExpression: () => "[]",
  ObjectExpression: () => "{}",
  TemplateLiteral: () => "`…`",
  MemberExpression: n => `${exprName(n.object)}${n.computed ? "[…]" : `.${exprName(n.property)}`}`,
  CallExpression: n => `${exprName(n.callee)}()`,
  NewExpression: n => `new ${exprName(n.callee)}()`,
  ChainExpression: n => exprName(n.expression)
};
const exprName = n => cut((EXPR[n.type] || (() => "…"))(n));
const keyName = holder => (holder.computed ? `[${exprName(holder.key)}]` : exprName(holder.key));

// the title a call passes first (`test("title", fn)`): a string, or a template written out with `${…}` for each expression
const TITLES = {
  Literal: a => (typeof a.value === "string" ? a.value : undefined),
  TemplateLiteral: a => a.quasis.map(q => q.value.cooked ?? q.value.raw).join("${…}")
};
function titleOf(arg, fn) {
  const text = arg && arg !== fn && TITLES[arg.type] ? TITLES[arg.type](arg) : undefined;
  return text === undefined ? "" : `(${JSON.stringify(cut(text))})`;
}

const member = (holder, classes) => (classes.length ? `${classes[classes.length - 1]}.${keyName(holder)}` : keyName(holder));

// the name of an anonymous function by what holds it, by the holder's type: the variable, the assigned target, the property, the method, the call it is an argument of
const NAMERS = {
  VariableDeclarator: (fn, p) => (p.id.type === "Identifier" ? p.id.name : undefined),
  AssignmentExpression: (fn, p) => (p.right === fn ? exprName(p.left) : undefined),
  Property: (fn, p) => (p.value === fn ? keyName(p) : undefined),
  MethodDefinition: (fn, p, classes) => member(p, classes),
  PropertyDefinition: (fn, p, classes) => (p.value === fn ? member(p, classes) : undefined),
  CallExpression: (fn, p) => (p.arguments.includes(fn) ? `${exprName(p.callee)}${titleOf(p.arguments[0], fn)}` : undefined)
};
const ownName = (fn, parent, classes) => fn.id?.name ?? NAMERS[parent?.type]?.(fn, parent, classes) ?? "<anonymous>";

// `const A = class { … }` is "A"
const classNameOf = (node, parent) => node.id?.name ?? (parent?.type === "VariableDeclarator" ? NAMERS.VariableDeclarator(node, parent) : undefined);

// a method's or property's key lies outside the function node's own range, but a lint message may point at it
const holderOf = (node, parent) => (parent && HOLDERS.has(parent.type) && parent.value === node ? parent : node);

/** every function of the tree as { start, end, name }, in source order */
function collect(ast) {
  const units = [], taken = new Map();   // taken: full name → how many times, for the `#n`
  (function walk(node, parent, names, classes) {
    let nextNames = names, nextClasses = classes;
    if (FUNCTIONS.has(node.type)) {
      const own = ownName(node, parent, classes), full = [...names, own].join(" > ");
      const n = (taken.get(full) || 0) + 1;
      taken.set(full, n);
      units.push({ start: holderOf(node, parent).range[0], end: node.range[1], name: n === 1 ? full : `${full} #${n}` });
      nextNames = [...names, own];
    }
    const cls = CLASSES.has(node.type) && classNameOf(node, parent);
    if (cls) nextClasses = [...classes, cls];
    for (const c of children(node)) walk(c, node, nextNames, nextClasses);
  })(ast, null, [], []);
  return units;
}

function functionNames(source) {
  const units = collect(parse(source));
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") lineStarts.push(i + 1);
  return {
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
