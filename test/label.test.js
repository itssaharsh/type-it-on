import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { pngWithDpi, withAiLabel, readAiLabel } from "../src/label.js";

const TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia";
const jpeg = readFileSync(new URL("../public/people/raj/before.jpg", import.meta.url));

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
// 2 x 2 RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0])),
  chunk("IDAT", deflateSync(Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 9, 9, 9]))),
  chunk("IEND", Buffer.alloc(0)),
]);

const count = (bytes, s) => Buffer.from(bytes).toString("latin1").split(s).length - 1;
const fromIdat = (bytes) => Buffer.from(bytes).subarray(Buffer.from(bytes).indexOf("IDAT") - 4);
// everything after the XMP segment
function afterXmp(bytes) {
  const b = Buffer.from(bytes);
  const seg = b.indexOf("http://ns.adobe.com/xap") - 4;
  return b.subarray(seg + 2 + b.readUInt16BE(seg + 2));
}
function checkCrcs(bytes) {
  const b = Buffer.from(bytes);
  for (let i = 8; i < b.length; i += 12 + b.readUInt32BE(i)) {
    const n = b.readUInt32BE(i);
    assert.equal(b.readUInt32BE(i + 8 + n), crc32(b.subarray(i + 4, i + 8 + n)));
  }
}

test("JPEG: replaces the XMP that is there, keeps the picture", () => {
  assert.equal(readAiLabel(jpeg), TYPE);
  const label = { description: "a <b> & \"c\" नमस्ते" };
  const out = withAiLabel(jpeg, label);
  assert.equal(readAiLabel(out), TYPE);
  assert.equal(count(out, "http://ns.adobe.com/xap/1.0/\0"), 1);
  const s = Buffer.from(out).toString("utf8");
  assert.ok(s.includes("a &#60;b&#62; &#38; &#34;c&#34; नमस्ते"));
  assert.ok(s.includes('CreatorTool="Type It On, with Clothsy AI"') && s.includes('Credit="Clothsy AI"'));
  assert.ok(afterXmp(out).equals(afterXmp(jpeg)));
  assert.deepEqual(withAiLabel(out, label), out);
  assert.ok(Buffer.from(jpeg).toString("latin1").includes('Credit="Google AI"'));   // the samples say who made them
});

test("PNG: label once, dpi replaced, picture unchanged, CRCs right", () => {
  assert.equal(readAiLabel(png), null);
  const labelled = withAiLabel(withAiLabel(pngWithDpi(png, 72), { description: "one" }), { description: "two" });
  const out = pngWithDpi(labelled, 300);
  assert.equal(readAiLabel(out), TYPE);
  assert.equal(count(out, "XML:com.adobe.xmp"), 1);
  assert.equal(count(out, "pHYs"), 1);
  assert.equal(Buffer.from(out).readUInt32BE(Buffer.from(out).indexOf("pHYs") + 4), 11811);
  assert.ok(fromIdat(out).equals(fromIdat(png)));
  checkCrcs(out);
});

test("broken or foreign files", () => {
  assert.equal(readAiLabel(new Uint8Array([1, 2, 3])), null);
  assert.equal(readAiLabel(jpeg.subarray(0, 30)), null);
  assert.throws(() => withAiLabel(new Uint8Array([1, 2, 3])));
  assert.throws(() => pngWithDpi(jpeg, 300));
});
