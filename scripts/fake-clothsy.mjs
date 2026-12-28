// node scripts/fake-clothsy.mjs [port]: stands in for the try-on service, so that tests cost no credit.
// It answers with a try-on in the same marked piece that is there already (people/ID/PIECE/measured.jpg). Use: CLOTHSY_BASE=http://127.0.0.1:8499 CLOTHSY_API_KEY=fake LIVE=on node scripts/dev.mjs
// SECONDS_EACH: how long a try-on takes (4). CREDITS (13). ANSWER: ok, reject (two people in the photo), fail or lose (a start, but no such try-on afterwards).
import http from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const port = Number(process.argv[2] || 8499), { SECONDS_EACH = 4, CREDITS = 13, ANSWER = "ok" } = process.env;
const people = new URL("../people/", import.meta.url), saved = (piece) => { const id = readdirSync(people).find((id) => existsSync(new URL(id + "/" + piece + "/measured.jpg", people))); return readFileSync(new URL(id + "/" + piece + "/measured.jpg", people)); }, kindOf = (body) => ["kurta", "hoodie", "denim"].find((k) => body.includes(k)) ?? "tshirt";
const jobs = new Map(); // idempotency key -> {id, ready}
let credits = Number(CREDITS), images = 0;

http.createServer(async (req, res) => {
  const parts = [];
  for await (const c of req) parts.push(c);
  const body = Buffer.concat(parts), path = req.url.replace("/api/v1", ""), send = (status, json) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(json));
  console.log(req.method, path, body.length);
  const wanted = /^\/(tshirt|kurta|hoodie|denim)\.jpg$/.exec(path)?.[1];
  if (wanted) return res.writeHead(200, { "Content-Type": "image/jpeg" }).end(saved(wanted));
  if (!req.headers.authorization) return send(401, { message: "No key" });
  if (path === "/account") return send(200, { credits, scope: "account" });
  if (path === "/images") return send(201, { id: "img_" + ++images });
  if (path === "/tryons" && req.method === "POST") {
    const key = req.headers["idempotency-key"];
    if (ANSWER === "reject") return send(422, { code: "PERSON_PHOTO_REJECTED", message: "The photo must clearly show exactly one adult." });
    if (!jobs.has(key)) { credits--; jobs.set(key, { id: "job-" + (jobs.size + 1), ready: Date.now() + SECONDS_EACH * 1000, kind: kindOf(body) }); }
    return send(202, { id: jobs.get(key).id, status: "pending" });
  }
  const job = [...jobs.values()].find((j) => path === "/tryons/" + j.id);
  if (!job || ANSWER === "lose") return send(404, { message: "Not found" });
  if (Date.now() < job.ready) return send(200, { id: job.id, status: "pending" });
  send(200, ANSWER === "fail" ? { id: job.id, status: "failed" } : { id: job.id, status: "success", resultUrl: `http://127.0.0.1:${port}/${job.kind}.jpg` });
}).listen(port, "127.0.0.1", () => console.log(`fake Clothsy on http://127.0.0.1:${port}`));
