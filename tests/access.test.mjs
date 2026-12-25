import test from "node:test";
import assert from "node:assert/strict";
import { setup, crawler, townWith } from "./fake-foundry.mjs";
import { canEdit, saveEdit, roomActor, setGuest, savedDecor } from "../scripts/access.js";
import { grantPod, spaceFor } from "../scripts/homes.js";
import { syncHome, homeScene } from "../scripts/sync.js";
import { makeItem } from "../scripts/decor.js";
import { ensureStash, openStash, stashFor } from "../scripts/stash.js";
import { enterHome } from "../scripts/travel.js";
import { useDoor, setLocked } from "../scripts/doors.js";

const apt = { isGM: false, room: "apt:a", ownerId: "a", crawlerIds: ["b"], partyIds: ["a", "b"], guests: {} };
test("who can edit an apartment", () => {
  assert.equal(canEdit({ ...apt, crawlerIds: ["a"] }), true); assert.equal(canEdit(apt), false);
  assert.equal(canEdit({ ...apt, guests: { b: "enter" } }), false); assert.equal(canEdit({ ...apt, guests: { b: "decorate" } }), true);
  assert.equal(canEdit({ ...apt, isGM: true }), true);
});
test("who can edit the Commons", () => {
  const c = { ...apt, room: "commons", ownerId: null };
  assert.equal(canEdit(c), true); assert.equal(canEdit({ ...c, partyIds: ["a"] }), false);
});

async function home() {
  setup(); const a = crawler("a", "Casey", "p1"), b = crawler("b", "Mia", "p2");
  await grantPod(a); await grantPod(b); await syncHome(); return { a, b };
}
const as = (id) => { game.user = game.users.get(id); };
const plant = () => makeItem("plant", { x: 3, y: 3 });
test("two players editing the Commons at once both keep their changes", async () => {
  await home(); as("p1"); const one = saveEdit("commons", { path: "items.one", value: plant() });
  as("p2"); const two = saveEdit("commons", { path: "items.two", value: plant() });
  assert.ok(await one && await two); as("gm"); await syncHome();
  const keys = homeScene().tiles.map((t) => t.getFlag("personal-space", "key"));
  assert.ok(keys.includes("commons:item:one") && keys.includes("commons:item:two"));
});
test("with no GM online it still saves, and says so", async () => {
  await home(); as("p1"); game.users.activeGM = null;
  assert.ok(await saveEdit("apt:a", { path: "items.bed", value: false }));
  assert.deepEqual(game.notices, ["Saved. It'll appear when a GM is online."]);
  assert.equal(savedDecor(roomActor("apt:a")).items.bed, false);
});
test("strangers and people who left the party are refused", async () => {
  const { b } = await home(); as("p2");
  assert.equal(await saveEdit("apt:a", { path: "items.bed", value: false }), null);
  as("gm"); await b.setFlag("crawlspace", "inParty", false); await syncHome(); as("p2");
  assert.equal(await saveEdit("commons", { path: "items.couch", value: false }), null);
  assert.notEqual(roomActor("commons").ownership.p2, 3);
});
test("a decorating guest gets access, and loses it when uninvited", async () => {
  const { a } = await home(); await setGuest(a, "b", "decorate"); await syncHome(); as("p2");
  assert.ok(await saveEdit("apt:a", { path: "items.x", value: plant() }));
  as("gm"); await setGuest(a, "b", false); await syncHome(); as("p2");
  assert.equal(spaceFor(a).ownership.p2, 0); assert.equal(await saveEdit("apt:a", { path: "items.x", value: false }), null);
});
test("an enter-only guest gets through a locked door", async () => {
  const { a, b } = await home(); await setLocked(a, true); await setGuest(a, "b", "enter");
  const [t] = await homeScene().createEmbeddedDocuments("Token", [{ actorId: "b", x: 0, y: 0 }]); as("p2");
  await useDoor(t, { link: "commons:a", ownerId: "a" }); assert.notEqual(t.x, 0);
});
test("one stash each, private from decorating guests, and it survives a reset", async () => {
  const { a } = await home(); await setGuest(a, "b", "decorate"); await syncHome();
  const s = stashFor("a"); assert.equal(await ensureStash("a"), s); assert.equal(s.name, "Casey's Stash");
  assert.equal(s.ownership.p1, 3); assert.notEqual(s.ownership.p2, 3);
  await saveEdit("apt:a", { path: "items.stash", value: false }); await saveEdit("apt:a", { path: "", value: null }); await syncHome();
  assert.equal(stashFor("a"), s);
  assert.equal(game.actors.filter((x) => x.type === "lootChest").length, 3);
});
test("a stash only opens for its owner, at home", async () => {
  const { a } = await home(); await townWith(a); let opened = 0;
  for (const id of ["a", "party"]) stashFor(id).sheet = { render: () => opened++ };
  as("p1"); assert.equal(openStash("a"), false);
  as("gm"); await enterHome(a, { userId: "gm", sceneId: "town" });
  as("p1"); assert.equal(openStash("a"), true); assert.equal(openStash("party"), true);
  as("p2"); assert.equal(openStash("a"), false); assert.equal(opened, 2);
});
test("decor survives a rebuild", async () => {
  await home(); await saveEdit("apt:a", { path: "items.x", value: plant() }); await syncHome();
  const { rebuildHome } = await import("../scripts/sync.js"); const n = homeScene().tiles.length;
  await rebuildHome(); assert.equal(homeScene().tiles.length, n);
});
