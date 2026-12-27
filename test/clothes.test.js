import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { loadClothes, kinds, NAMES } from "../src/clothes.js";

const dir = new URL("../public/clothes/", import.meta.url);
globalThis.fetch = async (name) => new Response(await readFile(new URL(name, dir)));

test("every piece unpacks into whole cloth of a sensible size", async () => {
  await loadClothes(""); let all = 0;
  for (const name of NAMES) {
    const { head, geometry: g } = kinds[name], at = g.getAttribute("position").array, turn = g.getAttribute("normal").array; all += (await readFile(new URL(name + ".bin", dir))).length;
    assert.equal(head.name, name); assert.ok(head.n <= 14000); assert.equal(at.length, head.n * 3); assert.ok(g.index.array.every((i) => i < head.n)); assert.ok(at.every(Number.isFinite));
    for (let i = 0; i < turn.length; i += 3) assert.ok(Math.abs(Math.hypot(turn[i], turn[i + 1], turn[i + 2]) - 1) < 1e-3);
    const { min, max } = g.boundingBox; assert.ok(max.x - min.x > 20 && max.x - min.x < 45 && min.y < -20 && max.y < 8, name + " is " + [min.x, max.x, min.y, max.y]);
    // The faces look outwards: the front of the chest towards us, the back away.
    const flat = g.getAttribute("flatAt").array, part = g.getAttribute("part").array, z = [0, 0]; for (let i = 0; i < head.n; i++) if (part[i] < 2 && flat[i * 2 + 1] > 8) z[part[i]] += turn[i * 3 + 2]; assert.ok(z[0] > 0 && z[1] < 0);
    for (const [area, v] of Object.entries(head.area)) if (Array.isArray(v)) { const e = head.ext[v[0]], [x, y, w, h] = v.slice(1); assert.ok(x >= e[0] && y >= e[1] && x + w <= e[2] && y + h <= e[3], name + " " + area + " lies on the cloth"); }
  }
  assert.ok(all < 3e6); assert.equal((await readdir(dir)).filter((f) => f.endsWith(".bin")).length, NAMES.length);
});
