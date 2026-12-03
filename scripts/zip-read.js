// SPEC-085: reads the zip that scripts/app-bundle.js writes, and only that: no zip64, no archive comment, entries stored (0) or deflated (8), names in UTF-8. Returns { name → bytes } and throws when an entry's crc
// does not match or there is no end-of-central-directory record; any other zip (another method, a comment, an encrypted entry) is not guaranteed to read. Used by the tests of the bundle
// (tests/core/app-bundle.test.mjs, tests/app-bundle-boot.spec.js); no dependency.
const zlib = require("zlib");

const END_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);

/** @param {Buffer} buf @returns {Record<string, Buffer>} */
function readZip(buf) {
  const end = buf.lastIndexOf(END_SIGNATURE);
  if (end < 0) throw new Error("zip-read: not a zip (no end of central directory)");
  const count = buf.readUInt16LE(end + 10), out = {};
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen), start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), raw = buf.subarray(start, start + csize);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    if (zlib.crc32(out[name]) !== crc) throw new Error(`zip-read: crc of ${name} does not match`);
    p += 46 + nameLen;
  }
  return out;
}

module.exports = { readZip };
