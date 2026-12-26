// Local server: public/ as files, /api/tryon and /api/open in Node, /api/fit passed to a Python child.
import http from 'node:http';
import { readFileSync, existsSync, createReadStream, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), pub = join(root, 'public');
const PORT = Number(process.env.PORT || 8477);
const shared = join(homedir(), 'contri/hackathons/.env.shared');
if (!process.env.CLOTHSY_API_KEY && existsSync(shared)) {
  const value = /^(?:export )?CLOTHSY_API_KEY=(.*)$/m.exec(readFileSync(shared, 'utf8'))?.[1].trim().replace(/^["']|["']$/g, '');
  if (value) process.env.CLOTHSY_API_KEY = value;
}

const python = [join(root, '.venv/bin/python'), join(homedir(), 'contri/hackathons/_private/hackthefashion/spike/.venv/bin/python')].find(existsSync) ?? 'python3';
const fitPort = PORT + 1;
const { CLOTHSY_API_KEY, PASS, ...env } = process.env; // the fit needs neither
const child = spawn(python, ['-B', join(root, 'api/fit.py'), String(fitPort)], { stdio: 'inherit', env });
process.on('exit', () => child.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());

const api = { '/api/tryon': (await import('../api/tryon.js')).default, '/api/open': (await import('../api/open.js')).default };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };

http.createServer((req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "connect-src 'self' blob: data:");
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return res.writeHead(400).end(); }
  if (api[path]) return api[path](req, res);
  if (path === '/api/fit') {
    const up = http.request({ host: '127.0.0.1', port: fitPort, path, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end('{"error":"The fitting service is not running.","code":"FAILED"}'); });
    return req.pipe(up);
  }
  const file = join(pub, path.endsWith('/') ? path + 'index.html' : path);
  if (!file.startsWith(pub + sep) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));
