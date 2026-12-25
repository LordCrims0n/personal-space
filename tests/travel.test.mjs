import test from "node:test";
import assert from "node:assert/strict";
import { setup, crawler, townWith } from "./fake-foundry.mjs";
import { presenceFor, exitTarget, enterHome, exitHome, inHome } from "../scripts/travel.js";
import { request, handle } from "../scripts/relay.js";
import { grantPod } from "../scripts/homes.js";
import { syncHome, homeScene } from "../scripts/sync.js";

const ids = { commonsId: "C", aptIds: { a: "A1" } };
test("here follows the room", () => {
  assert.equal(presenceFor("commons", ids), "C"); assert.equal(presenceFor("apt:a", ids), "A1"); assert.equal(presenceFor("outside", ids), null);
});
test("exit survives a deleted scene", () => assert.deepEqual(exitTarget({ saved: { sceneId: "x" }, sceneExists: false, activeSceneId: "s" }), { sceneId: "s", notice: true }));
test("normal exit goes back", () => assert.deepEqual(exitTarget({ saved: { sceneId: "x" }, sceneExists: true, activeSceneId: "s" }), { sceneId: "x", notice: false }));

async function ready() {
  setup(); const a = crawler("a", "Casey", "p1"); await grantPod(a); await syncHome();
  return { a, ...(await townWith(a)) };
}
const enter = (extra = {}) => ({ op: "enter", crawlerId: "a", userId: "p1", sceneId: "town", ...extra });
test("enter then exit puts the token back exactly", async () => {
  const { a, t } = await ready();
  await handle(enter(), "p1");
  assert.equal(t.hidden, true); assert.ok(inHome(a)); assert.equal(homeScene().tokens.length, 1);
  assert.deepEqual(game.sent.at(-1), { op: "view", userId: "p1", sceneId: homeScene().id });
  await handle({ op: "exit", crawlerId: "a", userId: "p1" }, "p1");
  assert.deepEqual([t.hidden, t.x, t.y], [false, 700, 800]);
  assert.equal(homeScene().tokens.length, 0); assert.equal(a.getFlag("crawlspace", "inPersonalSpace"), undefined);
  assert.equal(game.sent.at(-1).sceneId, "town");
});
test("entering twice makes one token and still remembers the way back", async () => {
  const { a, t } = await ready();
  await enterHome(a, { userId: "p1", sceneId: "town" }); await enterHome(a, { userId: "p1", sceneId: homeScene().id });
  assert.equal(homeScene().tokens.length, 1);
  await exitHome(a, { userId: "p1" }); assert.equal(t.hidden, false);
});
test("a token the GM had hidden stays hidden", async () => {
  const { a, t } = await ready(); t.hidden = true;
  await enterHome(a, { userId: "p1", sceneId: "town" }); await exitHome(a, { userId: "p1" });
  assert.equal(t.hidden, true);
});
test("exit works after the original scene is deleted", async () => {
  const { a } = await ready(); await enterHome(a, { userId: "p1", sceneId: "town" });
  game.scenes.splice(game.scenes.findIndex((s) => s.id === "town"), 1);
  const street = await Scene.create({ _id: "street", name: "Street", active: true }); game.scenes.active = street;
  await exitHome(a, { userId: "p1" });
  assert.equal(inHome(a), false); assert.ok(game.sent.some((m) => m.op === "view" && m.sceneId === "street")); assert.ok(game.sent.some((m) => m.op === "notify"));
});
test("players can't move someone else's crawler", async () => {
  const { a } = await ready(); await handle(enter({ userId: "p2" }), "p2"); assert.equal(inHome(a), false);
  await handle(enter({ userId: "p1" }), "p2"); assert.equal(inHome(a), false);
});
test("a closed space blocks entry but not exit", async () => {
  const { a } = await ready(); await handle(enter(), "p1"); await game.settings.set("personal-space", "open", false);
  await handle({ op: "exit", crawlerId: "a", userId: "p1" }, "p1"); assert.equal(inHome(a), false);
  await handle(enter(), "p1"); assert.equal(inHome(a), false);
});
test("with no GM online, nothing changes and the player is told", async () => {
  await ready(); game.user = game.users.get("p1"); game.users.activeGM = null; game.users[0].active = false;
  assert.equal(await request("enter", "a"), false);
  assert.deepEqual(game.notices, ["A GM needs to be online for that."]); assert.equal(game.sent.length, 0);
});
test("leaving the party while home sends you out", async () => {
  const { a, t } = await ready(); await enterHome(a, { userId: "p1", sceneId: "town" });
  const { onCrawlerChanged } = await import("../scripts/main.js");
  await a.setFlag("crawlspace", "inParty", false); await onCrawlerChanged(a);
  assert.equal(inHome(a), false); assert.equal(t.hidden, false); assert.equal(homeScene().regions.length, 1);
});
test("double-clicking Enter still makes one token", async () => {
  await ready(); await Promise.all([handle(enter(), "p1"), handle(enter(), "p1")]);
  assert.equal(homeScene().tokens.length, 1);
});
test("a visitor isn't stranded when the apartment's owner leaves the party", async () => {
  const { a } = await ready(); const b = crawler("b", "Mia", "p2"); await grantPod(b); await syncHome();
  await enterHome(b, { userId: "p2", sceneId: "town" });
  const t = homeScene().tokens[0]; const { useDoor } = await import("../scripts/doors.js");
  await useDoor(t, { link: "commons:a", ownerId: "a" }); assert.ok(t.y > 2000);
  await a.setFlag("crawlspace", "inParty", false); await syncHome();
  assert.ok(t.y < 2000);
  assert.equal(game.actors.get(b.getFlag("crawlspace", "inPersonalSpace")).name, "The Commons");
});
