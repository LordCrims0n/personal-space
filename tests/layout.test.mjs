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
test("tiles are positioned from their top left corner (Foundry 14 defaults to the center)", () => {
  const h = buildHome({ residents: [], plots: {} });
  for (const p of h.pieces.filter((p) => p.kind === "tile")) assert.deepEqual([p.data.texture.anchorX, p.data.texture.anchorY], [0, 0]);
});
test("name plates are inside the Commons, where players can see them", () => {
  const h = buildHome({ residents: [{ id: "a", name: "A" }], plots: { a: 0 } }), r = h.rooms.commons;
  for (const { data: d } of h.pieces.filter((p) => p.kind === "label"))
    assert.ok(d.x >= r.x * GRID && d.y >= r.y * GRID && d.y + d.height <= (r.y + r.h) * GRID);
});
