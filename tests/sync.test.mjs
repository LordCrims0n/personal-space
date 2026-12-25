import test from "node:test";
import assert from "node:assert/strict";
import { setup, crawler } from "./fake-foundry.mjs";
import { diffPieces, syncHome, rebuildHome, homeScene } from "../scripts/sync.js";
import { grantPod, commonsActor, spaceFor } from "../scripts/homes.js";

const A = { key: "a", kind: "wall", data: { x: 1 } }, B = { key: "b", kind: "wall", data: { x: 2 } };
test("same pieces means no changes", () => assert.deepEqual(diffPieces([A, B], [A, B]), { create: [], update: [], remove: [] }));
test("a half-finished build is completed, not duplicated", () => assert.deepEqual(diffPieces([A], [A, B]).create.map((p) => p.key), ["b"]));
test("duplicate keys are cleaned up", () => assert.equal(diffPieces([A, A], [A]).remove.length, 1));
test("moved pieces update in place", () => assert.deepEqual(diffPieces([A], [{ ...A, data: { x: 9 } }]).update.map((p) => p.key), ["a"]));

const count = (s) => ["walls", "tiles", "lights", "regions", "drawings"].map((k) => s[k].length);
test("nothing is made until someone has an apartment", async () => {
  setup(); crawler("a", "Casey", "p1");
  assert.equal(await syncHome(), null); assert.equal(game.scenes.length, 0);
});
test("syncing twice changes nothing, and overlapping syncs don't duplicate", async () => {
  setup(); await grantPod(crawler("a", "Casey", "p1")); await grantPod(crawler("b", "Mia", "p2"));
  await Promise.all([syncHome(), syncHome(), syncHome()]);
  const s = homeScene(), before = count(s), writes = s.writes;
  await syncHome();
  assert.deepEqual(count(s), before); assert.equal(s.writes, writes);
  assert.equal(game.scenes.length, 1); assert.equal(s.regions.length, 5);
  await rebuildHome(); assert.deepEqual(count(s), before);
});
test("granting twice gives one apartment, owned by the crawler's player", async () => {
  setup(); const a = crawler("a", "Casey", "p1");
  assert.equal(await grantPod(a), await grantPod(a));
  const pod = spaceFor(a);
  assert.equal(pod.ownership.p1, 3);
  assert.deepEqual(pod.system.members, [{ uuid: a.uuid, role: "owner", spaceLevel: 0 }]);
  assert.equal(pod.getFlag("personal-space", "bare"), true);
});
test("things the GM adds by hand are left alone", async () => {
  setup(); await grantPod(crawler("a", "Casey", "p1")); const s = await syncHome();
  await s.createEmbeddedDocuments("Tile", [{ x: 5, y: 5 }]);
  await syncHome(); await rebuildHome();
  assert.equal(s.tiles.filter((t) => !t.getFlag("personal-space", "key")).length, 1);
});
test("leaving removes the door but keeps the apartment and its plot", async () => {
  setup(); const a = crawler("a", "Casey", "p1"), b = crawler("b", "Mia", "p2");
  const podA = await grantPod(a); await grantPod(b); await syncHome();
  const plot = podA.getFlag("personal-space", "plot");
  await a.setFlag("crawlspace", "inParty", false); await syncHome();
  assert.equal(homeScene().regions.length, 3);
  assert.ok(game.actors.includes(podA));
  assert.deepEqual((await commonsActor()).system.members.map((m) => m.uuid), [b.uuid]);
  await a.setFlag("crawlspace", "inParty", true); await syncHome();
  assert.equal(podA.getFlag("personal-space", "plot"), plot); assert.equal(homeScene().regions.length, 5);
});
test("the Commons keeps guests and their settings", async () => {
  setup(); const a = crawler("a", "Casey", "p1"); await grantPod(a); const c = await commonsActor();
  c.system.members.push({ uuid: "Actor.npc", role: "guest", spaceLevel: 0 });
  await commonsActor(); assert.equal(c.system.members.length, 2);
});
