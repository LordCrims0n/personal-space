import test from "node:test";
import assert from "node:assert/strict";
import { apartmentBlock, commonsBlock } from "../scripts/blocks.js";
import { assignPlots, buildHome, GRID } from "../scripts/layout.js";

test("apartment has a bathroom door and one front door", () => {
  const b = apartmentBlock();
  assert.deepEqual([b.w, b.h], [9, 7]);
  assert.equal(b.walls.filter((w) => w.door).length, 1);
  assert.deepEqual(b.doors.map((d) => d.key), ["front"]);
});
test("plots never move when someone leaves", () => {
  const p = assignPlots(["a", "b", "c"], {});
  assert.deepEqual(assignPlots(["a", "c"], p), { a: 0, b: 1, c: 2 });
});
test("a new resident takes the next free plot", () => {
  assert.equal(assignPlots(["a", "d"], { a: 0, b: 1 }).d, 2);
});
test("same-name crawlers get separate doors", () => {
  const h = buildHome({ residents: [{ id: "a", name: "Sam" }, { id: "b", name: "Sam" }], plots: { a: 0, b: 1 } });
  const keys = h.pieces.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(h.links["commons:a"].to, "apt:a:front");
  assert.equal(h.links["apt:b:front"].to, "commons:b");
});
test("no two rooms overlap with 12 residents, and all fit in the scene", () => {
  const residents = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, name: `R${i}` }));
  const h = buildHome({ residents, plots: assignPlots(residents.map((r) => r.id), {}) });
  const rooms = Object.values(h.rooms);
  assert.equal(rooms.length, 13);
  for (const [i, a] of rooms.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= h.width / GRID && a.y + a.h <= h.height / GRID);
    for (const b of rooms.slice(i + 1))
      assert.ok(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  }
});
test("commons always has an exit", () => {
  assert.equal(buildHome({ residents: [], plots: {} }).links["commons:exit"].to, "outside");
});
test("commons doors stay inside its walls", () => {
  for (const n of [0, 1, 4, 5, 12]) for (const d of commonsBlock(n).doors) {
    assert.ok(d.x >= 0 && d.x + d.w <= commonsBlock(n).w);
  }
});
test("arriving never lands on a door square", () => {
  const h = buildHome({ residents: [{ id: "a", name: "A" }, { id: "b", name: "B" }], plots: { a: 0, b: 1 } });
  const doors = h.pieces.filter((p) => p.kind === "door").map((p) => p.data);
  for (const l of Object.values(h.links)) if (l.arrive)
    assert.ok(!doors.some((d) => d.x === l.arrive.x && d.y === l.arrive.y));
});
test("floors sit by their corner, and furniture by its center so it turns in place", () => {
  const h = buildHome({ residents: [{ id: "a", name: "A" }], plots: { a: 0 } }), r = h.rooms["apt:a"];
  const tile = (key) => h.pieces.find((p) => p.key === key).data;
  assert.deepEqual([tile("apt:a:floor:main:0:0").x, tile("apt:a:floor:main:0:0").texture.anchorX], [r.x * GRID, 0]);
  const bed = tile("apt:a:item:bed");
  assert.deepEqual([bed.x, bed.y, bed.texture.anchorX], [(r.x + 1) * GRID, (r.y + 1.5) * GRID, 0.5]);
});
test("floors cover the whole room without spilling out", () => {
  const h = buildHome({ residents: [{ id: "a", name: "A" }], plots: { a: 0 } });
  const area = h.pieces.filter((p) => p.key.startsWith("apt:a:floor:main:")).reduce((n, p) => n + p.data.width * p.data.height, 0);
  assert.ok(Math.abs(area - 63 * GRID * GRID) < 5000);
});
test("room decor changes only that room", () => {
  const residents = [{ id: "a", name: "A" }, { id: "b", name: "B" }], plots = { a: 0, b: 1 };
  const one = buildHome({ residents, plots }), two = buildHome({ residents, plots, decor: { "apt:a": { items: { bed: false } } } });
  const keys = (h) => h.pieces.map((p) => p.key);
  assert.deepEqual(keys(one).filter((k) => !keys(two).includes(k)), ["apt:a:item:bed"]);
});
test("lamps give light, and room sound and glow are drawn", () => {
  const lamp = { art: "lamp", src: null, name: "Lamp", x: 1, y: 1, w: 1, h: 1, rot: 0, tint: "#ffffff", z: 0, stash: false, glow: { dim: 4, bright: 2, color: "#ffd9a0" } };
  const h = buildHome({ residents: [], plots: {}, decor: { commons: { items: { l: lamp }, light: { level: 0.5, color: "#ff0000" }, sound: { src: "a.ogg", volume: 0.3 } } } });
  const kinds = Object.fromEntries(h.pieces.map((p) => [p.key, p.kind]));
  assert.equal(kinds["commons:item:l:glow"], "light"); assert.equal(kinds["commons:glow"], "light"); assert.equal(kinds["commons:sound"], "sound");
});
test("name plates are inside the Commons, where players can see them", () => {
  const h = buildHome({ residents: [{ id: "a", name: "A" }], plots: { a: 0 } }), r = h.rooms.commons;
  for (const { data: d } of h.pieces.filter((p) => p.kind === "label"))
    assert.ok(d.x >= r.x * GRID && d.y >= r.y * GRID && d.y + d.height <= (r.y + r.h) * GRID);
});
test("every wall has art players can see, including ones they draw", () => {
  const h = buildHome({ residents: [], plots: {}, decor: { commons: { walls: { w: { c: [2, 2, 2, 6], door: false } } } } });
  const walls = h.pieces.filter((p) => p.kind === "wall");
  for (const w of walls) assert.ok(h.pieces.some((p) => p.key === `${w.key}:art` && p.kind === "tile"), w.key);
  const { data } = h.pieces.find((p) => p.key === "commons:wall:4:art");
  assert.deepEqual([data.x, data.y, data.rotation], [(2 + 2) * GRID, (3 + 4) * GRID, 90]);
});
