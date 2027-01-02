// The Clothsy calls and the two handlers' work. The key stays here; the server keeps no photo.
import { readFile } from 'node:fs/promises';
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { getCache } from '@vercel/functions';

const MAX_IMAGE = 4 * 1024 * 1024, MAX_BODY = 12_000_000, PER_DAY = Number(process.env.PER_DAY || 5), KEPT = 14 * 86400;
// The pieces with our marks on them (lib/measure, made by scripts/measure.sh), as we name them to Clothsy.
const PIECES = {
  tshirt: 'White crew-neck T-shirt with small scattered shapes, no pocket',
  kurta: 'White knee-length kurta with a band collar and small scattered shapes',
  hoodie: 'White hoodie with small scattered shapes, no pocket',};
const base = () => new URL(process.env.CLOTHSY_BASE || 'https://api.clothsyai.fabricvton.com').origin;
// The try-ons asked for: [{ key, images, day, job }], never a picture or an address. images: their numbers at Clothsy, so that asking again is the very same request. day: only when it was paid. One for each browser (its cookie holds the key), PER_DAY in all.
// shortcut: Vercel's runtime cache may forget early and two servers may start at once; RESERVE is the hard stop. Move to a store once credits are bought.
const TRIES = 'type-it-on:given', tries = async () => (await getCache().get(TRIES)) ?? [];
const note = async (key, entry) => getCache().set(TRIES, [...(await tries()).filter((t) => t.key !== key), ...(entry ? [{ key, ...entry }] : [])], { ttl: KEPT }); // without an entry: forget this key
const unpaid = (job) => alone(async () => getCache().set(TRIES, (await tries()).filter((t) => t.job !== job), { ttl: KEPT }));
const today = () => new Date().toISOString().slice(0, 10);
let turn = Promise.resolve();
const alone = (work) => (turn = turn.then(work, work)); // looking and starting is one step

class Refuse extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const busy = () => new Refuse(502, 'CLOTHSY_DOWN', 'The try-on service did not answer. Please try again in a minute.');
const closed = () => new Refuse(409, 'CLOSED', 'New photos are closed right now. You can still try the people already here.');

// One request, retried on 429/500/502/503 and network errors. The caller's headers (and so the Idempotency-Key) stay the same.
async function request(url, init = {}) {
  const step = Number(process.env.CLOTHSY_BACKOFF_MS ?? 1000);
  for (let i = 0; ; i++) {
    let res;
    try { res = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) }); }
    catch { if (i === 3) throw busy(); }
    if (res && (![429, 500, 502, 503].includes(res.status) || i === 3)) return res;
    await res?.body?.cancel();
    await new Promise((r) => setTimeout(r, step * 2 ** i));
  }
}

async function api(path, init = {}) {
  const key = process.env.CLOTHSY_API_KEY;
  if (!key) throw closed();
  const res = await request(base() + '/api/v1' + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` } });
  const json = await res.json().catch(() => ({}));
  if (res.ok) return json;
  if (res.status === 422) {
    const theirs = [json.message, json.error?.message, json.error].find((m) => typeof m === 'string');
    throw new Refuse(422, 'PHOTO_REJECTED', theirs?.replaceAll(key, '').slice(0, 300) || 'The photo must clearly show exactly one adult.');
  }
  if (res.status === 402) throw closed();
  if (res.status === 429) throw new Refuse(429, 'BUSY', 'The try-on service is busy. Please try again in a minute.');
  if (res.status === 404) throw new Refuse(404, 'NOT_FOUND', 'We cannot find that try-on.');
  console.error('Clothsy', path.split('/')[1], res.status);
  throw busy();
}

export async function credits() {
  const { credits } = await api('/account');
  if (typeof credits !== 'number') throw busy();
  return credits;
}

const digest = (s) => createHash('sha256').update(String(s)).digest();
const passed = (req) => Boolean(process.env.PASS) && timingSafeEqual(digest(req.headers['x-pass'] ?? ''), digest(process.env.PASS));

/** May this browser start a try-on? With the key of the one it has, yes: asking again is not paid twice. */
async function isOpen(req, key) {
  if (process.env.LIVE !== 'on') return false;
  if (passed(req)) return true;
  const all = await tries(), had = /(?:^|; )tried=([0-9a-f-]{36})/i.exec(req.headers.cookie)?.[1];
  if (had !== key && all.some((t) => t.key === had)) return false;
  if (all.find((t) => t.key === key)?.day) return true;
  return all.filter((t) => t.day === today()).length < PER_DAY && (await credits()) >= Number(process.env.RESERVE || 3);
}

function picture(url, what) {
  const data = typeof url === 'string' && /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/]+=*)$/.exec(url)?.[1];
  if (!data) throw new Refuse(400, 'BAD_IMAGE', `${what} is missing or unreadable.`);
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > MAX_IMAGE) throw new Refuse(413, 'TOO_LARGE', `${what} is over 4 MB. Send a smaller one.`);
  const type = typeOf(bytes);
  if (!type) throw new Refuse(415, 'BAD_TYPE', `${what} must be a JPEG or PNG.`);
  return { bytes, type };
}

function typeOf(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
}

async function upload({ bytes, type }) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), type === 'image/png' ? 'image.png' : 'image.jpg');
  return (await api('/images', { method: 'POST', body: form })).id;
}

async function start(req) {
  const body = await readJson(req);
  const a = body?.agreed;
  if (!(a && a.adult === true && a.keep90days === true && a.training === true && Number.isFinite(Date.parse(a.at))))
    throw new Refuse(403, 'NOT_AGREED', 'The person in the photo has to agree to all three points first.');
  const person = picture(body.person, 'The photo');
  const ours = Object.hasOwn(PIECES, String(body.garment)) && PIECES[body.garment];
  const garment = ours
    ? { bytes: await readFile(new URL(`./measure/${body.garment}.png`, import.meta.url)), type: 'image/png' }
    : picture(body.garment, 'The design');
  const sent = req.headers['idempotency-key'];
  if (sent !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sent))
    throw new Refuse(400, 'BAD_ID', 'The request id is not valid.');
  const key = sent ?? randomUUID();
  const id = await alone(async () => {
    const mine = (await tries()).find((t) => t.key === key);
    if (!(await isOpen(req, key))) throw closed();
    if (mine?.job) return mine.job;
    const [before, ...images] = await Promise.all([credits(), ...(mine?.images ?? [upload(person), upload(garment)])]), given = { images, day: today() };
    await note(key, { images });
    const { id } = await api('/tryons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ personImageId: images[0], garmentImageId: images[1], title: ours || 'White crew-neck T-shirt with printed text', consent: true }),
    }).catch(async (e) => { // only what was paid counts
      if (e.code !== 'CLOTHSY_DOWN') await note(key);
      else if (mine?.day || (await credits().catch(() => before)) < before) await note(key, given);
      throw e;
    });
    await note(key, { ...given, job: id });
    return id;
  });
  return [202, { id }, { 'Set-Cookie': `tried=${key}; Path=/api; Max-Age=${KEPT}; HttpOnly; Secure; SameSite=Strict` }];
}

async function status(req) {
  const id = new URL(req.url, 'http://x').searchParams.get('id');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id ?? '')) throw new Refuse(400, 'BAD_ID', 'That is not a try-on id.');
  const job = await api('/tryons/' + id).catch(async (e) => { if (e.code === 'NOT_FOUND') await unpaid(id); throw e; }); // started, then lost by Clothsy
  if (job.status === 'failed') { await unpaid(id); return [200, { status: 'failed', message: 'The try-on did not work for this photo. Please try another one.' }]; } // paid back, so another photo may go in
  if (job.status !== 'success' || !job.resultUrl) return [200, { status: 'pending' }];
  const url = URL.parse(job.resultUrl, base());
  if (url?.origin !== base()) { console.error('Clothsy result on another host'); throw busy(); }
  const res = await request(url);
  if (!res.ok) throw busy();
  const bytes = Buffer.from(await res.arrayBuffer()), type = typeOf(bytes);
  if (!type) throw busy();
  return [200, { status: 'success', image: `data:${type};base64,${bytes.toString('base64')}` }];
}

async function readJson(req) {
  try {
    if (req.body !== undefined) return typeof req.body === 'string' || Buffer.isBuffer(req.body) ? JSON.parse(req.body) : req.body;
    const parts = [];
    let size = 0;
    for await (const c of req) {
      if ((size += c.length) > MAX_BODY) throw new Refuse(413, 'TOO_LARGE', 'This is too large to send.');
      parts.push(c);
    }
    return JSON.parse(Buffer.concat(parts));
  } catch (e) {
    throw e instanceof Refuse ? e : new Refuse(400, 'BAD_REQUEST', 'The request could not be read.');
  }
}

async function answer(res, work) {
  let status, body, headers;
  try { [status, body, headers] = await work(); }
  catch (e) {
    if (!(e instanceof Refuse)) console.error('tryon failed:', e.name);
    [status, body] = e instanceof Refuse ? [e.status, { error: e.message, code: e.code }] : [500, { error: 'Something went wrong on our side. Please try again.', code: 'FAILED' }];
  }
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

const wrongMethod = () => { throw new Refuse(405, 'BAD_METHOD', 'That method is not used here.'); };

export const tryon = (req, res) => answer(res, () => (req.method === 'POST' ? start(req) : req.method === 'GET' ? status(req) : wrongMethod()));
export const open = (req, res) => answer(res, async () => [200, { open: await isOpen(req).catch(() => false) }]);
