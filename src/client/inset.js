// SPEC-074 AC 6: where the painted paper of a button picture really starts. Pure (RGBA bytes in, fractions out): art.js runs it on the canvas pixels of the loaded picture, and the Node test
// (tests/core/art-insets.test.mjs) runs it on the same file read with sharp, so the two cannot disagree. Client module (a leaf: no imports, no DOM).

const middle = n => Array.from({ length: Math.max(0, Math.ceil(2 * n / 3) - Math.floor(n / 3) - 1) }, (_, i) => Math.floor(n / 3) + 1 + i);   // the indices strictly inside the middle third
// the first and the last of 0..n-1 for which `count(i)` reaches `need` ([-1, -1]: none)
function span(n, need, count) {
  let first = -1, last = -1;
  for (let i = 0; i < n; i++) if (count(i) >= need) { if (first < 0) first = i; last = i; }
  return [first, last];
}
/**
 * The transparent margin of a picture as fractions of its width (l, r) and height (t, b): the first column (from the left / the right) in which at least `cover` of the rows of the middle third are
 * opaque (alpha above `alpha`), the same for rows over the columns of the middle third. A scribble or a corner of tape that sticks out in a few rows (min / max over the rows, SPEC-032) does not
 * count: the paper starts where the sticker is drawn on most of its height.
 * @param {ArrayLike<number>} data RGBA bytes @param {number} W @param {number} H @param {number} alpha @param {number} cover
 * @returns {{ l: number, r: number, t: number, b: number }}
 */
export function insetOf(data, W, H, alpha, cover) {
  const rows = middle(H), cols = middle(W), opaque = (x, y) => data[(y * W + x) * 4 + 3] > alpha;
  const [l, r] = span(W, cover * rows.length, x => rows.filter(y => opaque(x, y)).length);
  const [t, b] = span(H, cover * cols.length, y => cols.filter(x => opaque(x, y)).length);
  return l >= 0 && b >= 0 ? { l: l / W, r: (W - 1 - r) / W, t: t / H, b: (H - 1 - b) / H } : { l: 0, r: 0, t: 0, b: 0 };
}
