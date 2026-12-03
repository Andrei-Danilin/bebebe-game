// A zip's entries { name → bytes }, read from the central directory and checked against each entry's crc — for the tests of scripts/app-bundle.js and the bundles of scripts/app-update-smoke.js.
import assert from "node:assert/strict";
import zlib from "node:zlib";

export function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), count = buf.readUInt16LE(end + 10), out = {};
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen), start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), raw = buf.subarray(start, start + csize);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(zlib.crc32(out[name]), crc, `crc of ${name}`);
    p += 46 + nameLen;
  }
  return out;
}
