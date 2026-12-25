import test from "node:test";
import assert from "node:assert/strict";
import { applyEdit, clampItem, effective, hitTest, makeHistory, makeItem, nearestWall, snap } from "../scripts/decor.js";
import { ITEMS, FLOORS, artPath } from "../scripts/catalog.js";
import { existsSync } from "node:fs";

const item = (o = {}) => makeItem("plant", { x: 1, y: 1, ...o });
test("every edit can be undone exactly", () => {
  for (const edit of [
    { path: "items.new", value: item() }, { path: "items.bed", value: item({ x: 4 }) }, { path: "items.bed", value: false },
    { path: "walls.b1", value: false }, { path: "floors.main", value: { art: "floor-stone", src: null, tint: "#ffffff" } },
    { path: "light", value: { level: 1, color: "#00ff00" } }, { path: "sound", value: { src: "x.ogg", volume: 1 } },
  ]) {
    const start = { items: { couch: false } }, done = applyEdit("apt", start, edit);
    assert.notDeepEqual(effective("apt", done.saved), effective("apt", start), edit.path);
    assert.deepEqual(effective("apt", applyEdit("apt", done.saved, done.inverse).saved), effective("apt", start), edit.path);
  }
});
test("resetting a room can be undone", () => {
  const start = { items: { bed: false, n: item() } }, done = applyEdit("apt", start, { path: "", value: null });
  assert.deepEqual(effective("apt", done.saved), effective("apt", {}));
  assert.deepEqual(effective("apt", applyEdit("apt", done.saved, done.inverse).saved), effective("apt", start));
});
test("edits to different things don't affect each other", () => {
  const a = { path: "items.bed", value: item({ x: 5 }) }, b = { path: "items.couch", value: false };
  const run = (...es) => es.reduce((s, e) => applyEdit("apt", s, e).saved, {});
  assert.deepEqual(effective("apt", run(a, b)), effective("apt", run(b, a)));
});
test("an item dragged far away is pulled back in", () => {
  assert.equal(clampItem({ x: 50, y: 0, w: 2, h: 1 }, { w: 9, h: 7 }).x, 8);
  assert.equal(clampItem({ x: -50, y: 0, w: 2, h: 1 }, { w: 9, h: 7 }).x, -1);
});
test("clicking finds the top item, and turned items", () => {
  const items = { low: item({ x: 0, y: 0, w: 3, h: 3, z: 0 }), high: item({ x: 1, y: 1, w: 1, h: 1, z: 2 }), long: item({ x: 5, y: 5, w: 4, h: 1, rot: 90 }) };
  assert.equal(hitTest(items, { x: 1.5, y: 1.5 }), "high"); assert.equal(hitTest(items, { x: 0.2, y: 0.2 }), "low");
  assert.equal(hitTest(items, { x: 7, y: 7.3 }), "long"); assert.equal(hitTest(items, { x: 5.1, y: 5.5 }), null);
});
test("walls are found by distance", () => {
  const walls = { a: { c: [0, 0, 4, 0] }, b: { c: [2, 2, 2, 5] } };
  assert.equal(nearestWall(walls, { x: 2.1, y: 3 }), "b"); assert.equal(nearestWall(walls, { x: 3, y: 1.5 }), null);
});
test("snapping is to half squares unless free", () => { assert.equal(snap(1.3), 1.5); assert.equal(snap(1.334, true), 1.33); });
test("history undoes, redoes, and a new change clears redo", () => {
  const h = makeHistory(2); h.push("a"); h.push("b"); h.push("c");
  assert.equal(h.undo(), "c"); assert.equal(h.redo(), "c"); assert.equal(h.undo(), "c"); assert.equal(h.undo(), "b"); assert.equal(h.undo(), null);
  h.push("d"); assert.equal(h.redo(), null);
});
test("every catalog entry has its picture", () => {
  for (const id of [...Object.keys(ITEMS), ...Object.keys(FLOORS), "door", "door-exit"])
    assert.ok(existsSync(new URL("../" + artPath(id).replace("modules/personal-space/", ""), import.meta.url)), id);
  assert.ok(Object.keys(ITEMS).length >= 30); assert.equal(Object.keys(FLOORS).length, 8);
});
