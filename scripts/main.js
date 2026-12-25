import { ID, activeGM, inParty } from "./homes.js";
import { rebuildHome, syncHome } from "./sync.js";
import { exitHome, inHome } from "./travel.js";
import { registerDoors } from "./doors.js";
import { registerRelay } from "./relay.js";
import { addControl, openPanel, refresh } from "./panel.js";

const ownerOnline = (crawler) => game.users.find((u) => u.active && !u.isGM && crawler.testUserPermission(u, "OWNER"))?.id ?? null;

/** A crawler's party or name changed. Anyone at home who is no longer in the party is sent out first. */
export async function onCrawlerChanged() {
  if (game.user !== activeGM()) return;
  for (const crawler of game.actors.filter((a) => a.type === "crawler" && inHome(a) && !inParty(a)))
    await exitHome(crawler, { userId: ownerOnline(crawler) });
  await syncHome();
  refresh();
}

function register() {
  Hooks.once("init", () => {
    game.settings.register(ID, "open", {
      name: "Personal Space is open", hint: "Players can enter while this is on.",
      scope: "world", config: false, type: Boolean, default: false, onChange: () => refresh(),
    });
    registerDoors();
  });
  Hooks.once("ready", () => {
    registerRelay();
    game.modules.get(ID).api = { open: openPanel, sync: syncHome, rebuild: rebuildHome };
    if (game.system.id === "crawlspace") syncHome();
  });
  Hooks.on("getSceneControlButtons", addControl);
  Hooks.on("updateActor", (actor, changes) => {
    if (actor.type === "personalSpace") return refresh();
    if (actor.type !== "crawler") return;
    const cs = changes.flags?.crawlspace ?? {};
    if ("name" in changes || ["inParty", "-=inParty", "partyId", "-=partyId"].some((k) => k in cs) || "ownership" in changes) onCrawlerChanged();
  });
  Hooks.on("deleteActor", (actor) => {
    if (["crawler", "personalSpace"].includes(actor.type)) syncHome().then(refresh);
  });
  for (const hook of ["createToken", "deleteToken"]) Hooks.on(hook, (t) => { if (t.parent?.getFlag(ID, "home")) refresh(); });
}

if (globalThis.Hooks) register();
