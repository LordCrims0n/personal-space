import test from "node:test";
import assert from "node:assert/strict";
import { setup, crawler } from "./fake-foundry.mjs";
import { canUseDoor, useDoor, setLocked } from "../scripts/doors.js";
import { grantPod } from "../scripts/homes.js";
import { syncHome } from "../scripts/sync.js";

const base = { isGM: false, crawlerId: "b", ownerId: "a", locked: true, guests: [] };
test("locked door stops others", () => assert.equal(canUseDoor(base), false));
test("owner gets in", () => assert.equal(canUseDoor({ ...base, crawlerId: "a" }), true));
test("invited guest gets in", () => assert.equal(canUseDoor({ ...base, guests: ["b"] }), true));
test("GM gets in", () => assert.equal(canUseDoor({ ...base, isGM: true }), true));
test("shared doors have no owner", () => assert.equal(canUseDoor({ ...base, ownerId: null }), true));

async function home() {
  setup(); const a = crawler("a", "Casey", "p1"), b = crawler("b", "Mia", "p2");
  const pa = await grantPod(a), pb = await grantPod(b); const s = await syncHome();
  const [t] = await s.createEmbeddedDocuments("Token", [{ actorId: "b", x: 0, y: 0 }]); t.actor = b;
  game.user = game.users.get("p2");
  return { a, b, pa, pb, s, t };
}
test("doors work with no GM online, and 'here' follows the room", async () => {
  const { b, pb, t } = await home(); game.users.activeGM = null;
  await useDoor(t, { link: "commons:b", ownerId: "b" });
  assert.equal(b.getFlag("crawlspace", "inPersonalSpace"), pb.id);
  assert.notEqual(t.x, 0);
  await useDoor(t, { link: "apt:b:front", ownerId: null });
  assert.equal(game.actors.get(b.getFlag("crawlspace", "inPersonalSpace")).name, "The Commons");
});
test("a locked door gives a message and doesn't move you", async () => {
  const { a, t } = await home(); await setLocked(a, true);
  await useDoor(t, { link: "commons:a", ownerId: "a" });
  assert.equal(t.x, 0); assert.deepEqual(game.notices, ["Casey's door is locked."]);
});
test("a visitor gets no bonuses from someone else's apartment, and can leave when it's locked", async () => {
  const { a, b, t } = await home();
  await useDoor(t, { link: "commons:a", ownerId: "a" });
  assert.equal(b.getFlag("crawlspace", "inPersonalSpace"), undefined);
  await setLocked(a, true); const x = t.x;
  await useDoor(t, { link: "apt:a:front", ownerId: null });
  assert.notEqual(t.x, x);
});
