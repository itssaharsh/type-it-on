import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import tryon from '../api/tryon.js';
import open from '../api/open.js';
import { getCache } from '@vercel/functions';

const KEY = 'test-key-that-must-never-leak';
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const url = (bytes, type = 'jpeg') => `data:image/${type};base64,${bytes.toString('base64')}`;
const agreed = { adult: true, keep90days: true, training: true, at: '2026-12-26T10:00:00Z' };

let fake, app, base, credits = 13, jobs = [], startAnswers = [], seen = [], lose = false; // lose: the next start is paid whatever it answers
const listen = (handler) => new Promise((ok) => { const s = http.createServer(handler).listen(0, '127.0.0.1', () => ok(s)); });

test.before(async () => {
  fake = await listen(async (req, res) => {
    const parts = [];
    for await (const c of req) parts.push(c);
    const body = Buffer.concat(parts);
    seen.push({ method: req.method, url: req.url, key: req.headers['idempotency-key'], auth: req.headers.authorization, body });
    const send = (status, json) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(json));
    if (req.url === '/result.jpg') return res.end(jpeg);
    if (req.url === '/api/v1/account') return send(200, { credits });
    if (req.url === '/api/v1/images') return send(201, { id: 'img_1' });
    if (req.url === '/api/v1/tryons' && lose) { credits--; lose = false; }
    if (req.url === '/api/v1/tryons') return send(...(startAnswers.shift() ?? [202, { id: 'job-1', status: 'pending' }]));
    const job = jobs.shift();
    send(job ? 200 : 404, job ?? { code: 'NOT_FOUND' });
  });
  app = await listen((req, res) => (req.url.startsWith('/api/open') ? open : tryon)(req, res));
  base = `http://127.0.0.1:${app.address().port}`;
  Object.assign(process.env, { CLOTHSY_BASE: `http://127.0.0.1:${fake.address().port}`, CLOTHSY_API_KEY: KEY, LIVE: 'on', PASS: 'open-sesame', CLOTHSY_BACKOFF_MS: '1' });
  delete process.env.RESERVE;
});
test.after(() => { fake.close(); app.close(); });
test.beforeEach(() => { credits = 13; jobs = []; startAnswers = []; seen = []; process.env.LIVE = 'on'; return getCache().delete('type-it-on:given'); });

let address = 0;
async function call(path, { body, headers = {} } = {}) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-real-ip': `10.0.0.${++address}`, ...headers },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  const text = await res.text();
  assert.ok(!text.includes(KEY), 'the key must never be in an answer');
  return { status: res.status, ...JSON.parse(text) };
}
const start = (extra = {}, headers) => call('/api/tryon', { body: { person: url(jpeg), garment: 'tshirt', agreed, ...extra }, headers });
const startsSent = () => seen.filter((r) => r.url === '/api/v1/tryons' && r.method === 'POST');

test('success: pending, then the picture byte for byte', async () => {
  const a = await start();
  assert.deepEqual([a.status, a.id], [202, 'job-1']);
  const sent = JSON.parse(startsSent()[0].body);
  assert.equal(sent.consent, true);
  assert.equal(sent.title, 'White crew-neck T-shirt with small scattered shapes, no pocket');
  assert.equal(startsSent()[0].auth, `Bearer ${KEY}`);
  jobs = [{ status: 'pending' }, { status: 'success' }, { status: 'success', resultUrl: `${process.env.CLOTHSY_BASE}/result.jpg` }];
  assert.equal((await call('/api/tryon?id=job-1')).status, 'pending');
  assert.equal((await call('/api/tryon?id=job-1')).status, 'pending'); // success without a picture yet
  const done = await call('/api/tryon?id=job-1');
  assert.equal(done.status, 'success');
  assert.equal(done.image, url(jpeg));
});

test('every marked piece goes out under its own name', async () => {
  for (const [garment, name] of [['kurta', /kurta/], ['hoodie', /hoodie/]]) { seen = []; assert.equal((await start({ garment })).status, 202); assert.match(JSON.parse(startsSent()[0].body).title, name); }
});

test('a design gets its own title, and a picture from another host is not fetched', async () => {
  const png = Buffer.from('89504e470d0a1a0a00', 'hex');
  assert.equal((await start({ garment: url(png, 'png') })).status, 202);
  assert.equal(JSON.parse(startsSent()[0].body).title, 'White crew-neck T-shirt with printed text');
  jobs = [{ status: 'success', resultUrl: 'http://example.invalid/x.jpg' }];
  assert.equal((await call('/api/tryon?id=job-1')).status, 502);
});

test('failed job', async () => {
  jobs = [{ status: 'failed', error: KEY }];
  const r = await call('/api/tryon?id=job-1');
  assert.equal(r.status, 'failed');
  assert.match(r.message, /another one/);
});

test('422 passes the photo message on', async () => {
  startAnswers = [[422, { code: 'PERSON_PHOTO_REJECTED', message: `Two people in the photo ${KEY}` }]];
  const r = await start();
  assert.deepEqual([r.status, r.code], [422, 'PHOTO_REJECTED']);
  assert.match(r.error, /Two people/);
  assert.equal(startsSent().length, 1);
});

test('429 then success, with the same key', async () => {
  startAnswers = [[429, {}], [503, {}]];
  const key = '11111111-2222-4333-8444-555555555555';
  assert.equal((await start({}, { 'idempotency-key': key })).status, 202);
  assert.deepEqual(startsSent().map((r) => r.key), [key, key, key]);
});

test('other errors are told in our words', async () => {
  startAnswers = [[400, { message: `secret detail ${KEY}` }]];
  const r = await start();
  assert.equal(r.status, 502);
  assert.doesNotMatch(r.error, /secret detail/);
});

test('closed: low credits or LIVE off; the pass opens only the reserve', async () => {
  credits = 2;
  assert.deepEqual(await call('/api/open'), { status: 200, open: false });
  assert.equal((await start()).code, 'CLOSED');
  assert.equal((await start({}, { 'x-pass': 'wrong' })).status, 409);
  assert.equal(startsSent().length, 0);
  assert.equal((await start({}, { 'x-pass': 'open-sesame' })).status, 202);
  process.env.LIVE = '';
  assert.equal((await start({}, { 'x-pass': 'open-sesame' })).status, 409);
  credits = 13;
  assert.equal((await call('/api/open')).open, false);
  process.env.LIVE = 'on';
  assert.equal((await call('/api/open')).open, true);
});

test('refusals cost nothing', async () => {
  for (const [extra, status] of [
    [{ agreed: undefined }, 403],
    [{ agreed: { ...agreed, training: false } }, 403],
    [{ person: url(Buffer.from('GIF89a')) }, 415],
    [{ person: url(Buffer.concat([jpeg, Buffer.alloc(4 * 1024 * 1024)])) }, 413],
    [{ person: 'https://example.invalid/me.jpg' }, 400],
    [{ garment: 'blank' }, 400],
    [{ garment: 'constructor' }, 400],
    [{ garment: '../measuring-shirt' }, 400],
  ]) assert.equal((await start(extra)).status, status, JSON.stringify(Object.keys(extra)));
  assert.equal((await start({}, { 'idempotency-key': 'x' })).status, 400);
  assert.equal((await call('/api/tryon?id=../account')).code, 'BAD_ID');
  assert.equal((await call('/api/tryon')).code, 'BAD_ID');
  assert.equal((await call('/api/tryon', { body: 'not json' })).status, 400);
  assert.equal(seen.length, 0);
});

test('one try-on for a browser; others in the same office have their own', async () => {
  const office = { 'x-real-ip': '10.9.9.9' }, key = '21111111-2222-4333-8444-555555555555', mine = { ...office, cookie: `a=b; tried=${key}` };
  const res = await fetch(base + '/api/tryon', { method: 'POST', headers: { ...office, 'idempotency-key': key }, body: JSON.stringify({ person: url(jpeg), garment: 'tshirt', agreed }) });
  assert.equal(res.status, 202);
  assert.match(res.headers.get('set-cookie'), new RegExp(`^tried=${key};.*HttpOnly; Secure`));
  assert.equal((await call('/api/open', { headers: mine })).open, false);
  assert.equal((await start({}, mine)).code, 'CLOSED');
  assert.equal((await start({}, office)).status, 202);
  credits = 2; // the same key again is the same try-on, also when nothing is left for others
  assert.equal((await start({}, { ...mine, 'idempotency-key': key })).status, 202);
  assert.equal((await call('/api/open')).open, false);
});

test('only a paid try-on counts, and asking again is the very same request', async () => {
  const key = '31111111-2222-4333-8444-555555555555', mine = { cookie: `tried=${key}` }, given = async () => ((await getCache().get('type-it-on:given')) ?? []).filter((t) => t.day).length;
  startAnswers = [[422, {}]];
  assert.equal((await start()).status, 422);
  for (let i = 0; i < 6; i++) { startAnswers = Array(4).fill([502, {}]); assert.equal((await start({}, { 'idempotency-key': key })).code, 'CLOTHSY_DOWN'); } // busy, not paid
  assert.equal(await given(), 0);
  assert.equal(seen.filter((r) => r.url === '/api/v1/images').length, 4); // two for the refused one, two for this one
  assert.equal((await start({}, { 'idempotency-key': key })).status, 202);
  assert.equal(await given(), 1);
  assert.equal(new Set(startsSent().slice(1).map((r) => r.key + r.body)).size, 1);
  await call('/api/tryon?id=' + key); // their own key is no try-on: nothing is forgotten
  assert.equal((await call('/api/open', { headers: mine })).open, false);
  jobs = [{ status: 'failed' }];   // paid back
  await call('/api/tryon?id=job-1');
  assert.equal((await call('/api/open', { headers: mine })).open, true);
  assert.equal((await start({}, { 'idempotency-key': key })).status, 202);
  assert.equal((await call('/api/tryon?id=job-1')).code, 'NOT_FOUND'); // Clothsy lost it
  assert.equal((await call('/api/open', { headers: mine })).open, true);
});

test('paid, but the answer was lost: it counts, and the same key still gets it', async () => {
  const key = '41111111-2222-4333-8444-555555555555';
  credits = 3;
  startAnswers = Array.from({ length: 4 }, () => [502, {}]);
  lose = true;
  assert.equal((await start({}, { 'idempotency-key': key })).status, 502);
  assert.equal(credits, 2);
  assert.equal((await start()).code, 'CLOSED');
  assert.equal((await start({}, { 'idempotency-key': key })).status, 202);
});

test('five a day in all, also when they come at once', async () => {
  const all = await Promise.all(Array.from({ length: 8 }, () => start()));
  assert.deepEqual(all.map((r) => r.status).sort(), [202, 202, 202, 202, 202, 409, 409, 409]);
  assert.equal((await call('/api/open')).open, false);
  assert.equal(startsSent().length, 5);
  assert.doesNotMatch(JSON.stringify(await getCache().get('type-it-on:given')), /10\.0\.0|data:/); // no address, no picture
});
