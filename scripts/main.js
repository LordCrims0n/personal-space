import { ID, activeGM, inParty } from "./homes.js";
import { homeScene, rebuildHome, roomAt, roomRect, syncHome } from "./sync.js";
import { exitHome, inHome } from "./travel.js";
import { registerDoors } from "./doors.js";
import { registerRelay } from "./relay.js";
import { addControl, openPanel, refresh } from "./panel.js";
import { closeEditor, followToken, makeUploadFolder, refreshEditor } from "./editor.js";
import { redraw } from "./canvas-tool.js";
import { ownerIdOf, roomDecor } from "./access.js";
import { hitTest } from "./decor.js";
import { openStash } from "./stash.js";
import { GRID } from "./layout.js";

const ownerOnline = (crawler) => game.users.find((u) => u.active && !u.isGM && crawler.testUserPermission(u, "OWNER"))?.id ?? null;

/** A crawler's party or name changed. Anyone at home who is no longer in the party is sent out first. */
export async function onCrawlerChanged() {
  if (game.user !== activeGM()) return;
  for (const crawler of game.actors.filter((a) => a.type === "crawler" && inHome(a) && !inParty(a)))
    await exitHome(crawler, { userId: ownerOnline(crawler) });
  await syncHome();
  refresh();
}

let timer = null;
const syncSoon = () => { clearTimeout(timer); timer = setTimeout(() => syncHome().then(refresh), 250); };

/** Double-clicking a stash on the map opens it. */
function onDoubleClick(event) {
  const home = homeScene(), view = canvas.app?.view ?? canvas.app?.canvas;
  if (!canvas.ready || !home || canvas.scene?.id !== home.id || event.target !== view) return;
  const p = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY }), room = roomAt(home, p);
  if (!room || canvas.tokens.placeables.some((t) => t.bounds.contains(p.x, p.y))) return;
  const rect = roomRect(home, room), items = roomDecor(room).items, id = hitTest(items, { x: p.x / GRID - rect.x, y: p.y / GRID - rect.y });
  if (items[id]?.stash) openStash(ownerIdOf(room) ?? "party");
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
    window.addEventListener("dblclick", onDoubleClick, true);
    if (game.system.id !== "crawlspace") return;
    syncHome().then((scene) => scene && makeUploadFolder());
  });
  Hooks.on("getSceneControlButtons", addControl);
  Hooks.on("updateActor", (actor, changes) => {
    if (actor.type === "personalSpace") {
      const ours = changes.flags?.[ID] ?? {};
      if (Object.keys(ours).some((k) => k.includes("decor") || k.includes("guests"))) syncSoon();
      refresh();
      return refreshEditor();
    }
    if (actor.type !== "crawler") return;
    const cs = changes.flags?.crawlspace ?? {};
    if ("name" in changes || ["inParty", "-=inParty", "partyId", "-=partyId"].some((k) => k in cs) || "ownership" in changes) onCrawlerChanged();
  });
  Hooks.on("deleteActor", (actor) => {
    if (["crawler", "personalSpace"].includes(actor.type)) syncHome().then(refresh);
  });
  Hooks.on("updateToken", (token, changes) => {
    if (!token.parent?.getFlag(ID, "home") || !("x" in changes || "y" in changes)) return;
    refresh();
    followToken(token);
  });
  Hooks.on("canvasReady", () => redraw());
  Hooks.on("canvasTearDown", () => closeEditor());
  for (const hook of ["createToken", "deleteToken"]) Hooks.on(hook, (t) => { if (t.parent?.getFlag(ID, "home")) refresh(); });
}

if (globalThis.Hooks) register();
