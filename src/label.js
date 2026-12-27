// Print resolution and the AI label inside JPEG and PNG files. No dependencies: browser and node.
const SOURCE_TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia";
export const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const XMP_KEY = "XML:com.adobe.xmp\0";
const XMP_NS = "http://ns.adobe.com/xap/1.0/\0";
const XMP_EXT = "http://ns.adobe.com/xmp/extension/\0";

export const utf8 = (s) => new TextEncoder().encode(s);
const text = (b) => new TextDecoder().decode(b);
const startsWith = (b, s) => utf8(s).every((c, i) => b[i] === c);
const isPng = (b) => PNG_SIG.every((c, i) => b[i] === c);
const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8;

export function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export const be32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const read32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

const CRC = Int32Array.from({ length: 256 }, (_, c) => {
  for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  return c;
});
export function crc32(b) {
  let c = ~0;
  for (let i = 0; i < b.length; i++) c = (c >>> 8) ^ CRC[(c ^ b[i]) & 255];
  return ~c >>> 0;
}

export function pngChunk(type, data) {
  const body = concat([utf8(type), data]);
  return concat([Uint8Array.from(be32(data.length)), body, Uint8Array.from(be32(crc32(body)))]);
}

function pngChunks(b) {
  const list = [];
  for (let i = 8; i < b.length; ) {
    const end = i + 12 + read32(b, i);
    if (i + 12 > b.length || end > b.length) throw new Error("broken PNG");
    list.push({ type: text(b.subarray(i + 4, i + 8)), data: b.subarray(i + 8, end - 4), raw: b.subarray(i, end) });
    i = end;
  }
  if (list[0]?.type !== "IHDR") throw new Error("broken PNG");
  return list;
}

// The new chunk goes right after IHDR (pHYs has to precede IDAT); those it replaces are dropped.
function pngPut(b, chunk, replaces) {
  const [ihdr, ...rest] = pngChunks(b);
  return concat([b.subarray(0, 8), ihdr.raw, chunk, ...rest.filter((c) => !replaces(c)).map((c) => c.raw)]);
}

const isXmpChunk = (c) => ["iTXt", "tEXt", "zTXt"].includes(c.type) && startsWith(c.data, XMP_KEY);

export function pngWithDpi(bytes, dpi) {
  if (!isPng(bytes)) throw new Error("not a PNG");
  if (!(dpi > 0)) throw new Error("bad dpi");
  const ppm = be32(Math.round(dpi / 0.0254));
  return pngPut(bytes, pngChunk("pHYs", Uint8Array.from([...ppm, ...ppm, 1])), (c) => c.type === "pHYs");
}

// Header segments of a JPEG up to the start of scan; "rest" is everything from there on.
function jpegSegments(b) {
  const segments = [];
  let i = 2;
  while (b[i] === 0xff && b[i + 1] !== 0xda && b[i + 1] !== 0xd9) {
    if (b[i + 1] === 0xff) { i++; continue; }
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end < i + 4 || end > b.length) throw new Error("broken JPEG");
    segments.push({ marker: b[i + 1], data: b.subarray(i + 4, end), raw: b.subarray(i, end) });
    i = end;
  }
  if (b[i] !== 0xff) throw new Error("broken JPEG");
  return { segments, rest: b.subarray(i) };
}

// Characters XML cannot hold are dropped, the five with a meaning are written as numbers.
const esc = (s) => String(s)
  .replace(/[^\t\n\r\x20-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "")
  .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const xmp = (description, credit) => `<?xpacket begin="\u{FEFF}" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
    xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"
    Iptc4xmpExt:DigitalSourceType="${SOURCE_TYPE}"
    xmp:CreatorTool="Type It On, with ${esc(credit)}"
    photoshop:Credit="${esc(credit)}">
   <dc:description>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${esc(description)}</rdf:li>
    </rdf:Alt>
   </dc:description>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="r"?>`;

/** credit: whose AI made the picture. */
export function withAiLabel(bytes, { description = "", credit = "Clothsy AI" } = {}) {
  if (isPng(bytes)) {
    // after the keyword: not compressed, empty language and translated keyword
    const data = concat([utf8(XMP_KEY), new Uint8Array(4), utf8(xmp(description, credit))]);
    return pngPut(bytes, pngChunk("iTXt", data), isXmpChunk);
  }
  if (!isJpeg(bytes)) throw new Error("not a JPEG or PNG");
  const body = concat([utf8(XMP_NS), utf8(xmp(description, credit))]);
  const length = body.length + 2;
  if (length > 0xffff) throw new Error("description too long");
  const { segments, rest } = jpegSegments(bytes);
  const kept = segments.filter((s) => !(s.marker === 0xe1 && (startsWith(s.data, XMP_NS) || startsWith(s.data, XMP_EXT))));
  let at = 0; // after JFIF (APP0) and EXIF (APP1)
  while (at < kept.length && (kept[at].marker === 0xe0 || (kept[at].marker === 0xe1 && startsWith(kept[at].data, "Exif\0")))) at++;
  const out = kept.map((s) => s.raw);
  out.splice(at, 0, concat([Uint8Array.from([0xff, 0xe1, length >> 8, length & 255]), body]));
  return concat([bytes.subarray(0, 2), ...out, rest]);
}

function readXmp(b) {
  if (isJpeg(b)) {
    const s = jpegSegments(b).segments.find((s) => s.marker === 0xe1 && startsWith(s.data, XMP_NS));
    return s && text(s.data.subarray(XMP_NS.length));
  }
  if (isPng(b)) {
    const c = pngChunks(b).find((c) => c.type === "iTXt" && startsWith(c.data, XMP_KEY));
    if (!c || c.data[XMP_KEY.length]) return; // compressed XMP is not read
    let at = XMP_KEY.length + 2;
    for (let zeros = 0; zeros < 2 && at < c.data.length; at++) if (c.data[at] === 0) zeros++;
    return text(c.data.subarray(at));
  }
}

export function readAiLabel(bytes) {
  try {
    const m = readXmp(bytes)?.match(/Iptc4xmpExt:DigitalSourceType(?:\s*=\s*(["'])(.*?)\1|\s*>\s*([^<]*?)\s*<)/);
    return m ? m[2] ?? m[3] : null;
  } catch {
    return null;
  }
}
