import { ID, findCommons, inParty, spaceFor } from "./homes.js";
import { homeScene } from "./sync.js";

export function presenceFor(roomKey, { commonsId, aptIds }) {
  if (roomKey === "commons") return commonsId ?? null;
  return roomKey.startsWith("apt:") ? aptIds[roomKey.slice(4)] ?? null : null;
}

export function exitTarget({ saved, sceneExists, activeSceneId }) {
  return sceneExists && saved?.sceneId ? { sceneId: saved.sceneId, notice: false } : { sceneId: activeSceneId, notice: true };
}

/** CrawlSpace's "here" toggle. It holds one space at a time, and only counts for members of that space. */
export async function setPresence(crawler, roomKey, { commonsId = null } = {}) {
  const pod = spaceFor(crawler);
  const id = presenceFor(roomKey, { commonsId, aptIds: pod ? { [crawler.id]: pod.id } : {} });
  if (id) return crawler.setFlag("crawlspace", "inPersonalSpace", id);
  if (crawler.getFlag("crawlspace", "inPersonalSpace")) return crawler.unsetFlag("crawlspace", "inPersonalSpace");
}

const homeTokens = (crawler) => (homeScene()?.tokens ?? []).filter((t) => t.actorId === crawler.id);
export const inHome = (crawler) => homeTokens(crawler).length > 0;

export async function tell(userId, message) {
  if (userId !== game.user.id) return void game.socket.emit(`module.${ID}`, { ...message, userId });
  if (message.op === "view") return game.scenes.get(message.sceneId)?.view();
  ui.notifications.info(message.text);
}

/** GM side. */
export async function enterHome(crawler, { userId, sceneId }) {
  const home = homeScene();
  if (!home || !inParty(crawler) || !spaceFor(crawler)) return tell(userId, { op: "notify", text: `${crawler.name} doesn't have an apartment yet.` });
  if (!inHome(crawler)) {
    const from = game.scenes.get(sceneId);
    const token = from && from !== home ? [...from.tokens].find((t) => t.actorId === crawler.id) : null;
    await crawler.setFlag(ID, "return", {
      sceneId: from && from !== home ? from.id : null, tokenId: token?.id ?? null, wasHidden: !!token?.hidden,
    });
    const spawn = JSON.parse(home.getFlag(ID, "spawn")), at = home.tokens.length % spawn.squares;
    const data = await crawler.getTokenDocument({ x: spawn.x + at * 100, y: spawn.y, hidden: false, actorLink: true }, { parent: home });
    const made = data.toObject();
    delete made._id;
    const level = home.initialLevel?.id ?? home.initialLevel;
    if (level) made.level = level;
    await home.createEmbeddedDocuments("Token", [made]);
    if (token) await token.update({ hidden: true });
    await setPresence(crawler, "commons", { commonsId: findCommons()?.id ?? null });
  }
  await tell(userId, { op: "view", sceneId: home.id });
}

/** GM side. Safe to repeat, and it cleans up after an interrupted visit. */
export async function exitHome(crawler, { userId }) {
  const saved = crawler.getFlag(ID, "return") ?? null, scene = game.scenes.get(saved?.sceneId);
  const token = scene?.tokens.get(saved.tokenId);
  if (token && !saved.wasHidden) await token.update({ hidden: false });
  const ids = homeTokens(crawler).map((t) => t.id);
  if (ids.length) await homeScene().deleteEmbeddedDocuments("Token", ids);
  await setPresence(crawler, "outside");
  await crawler.unsetFlag(ID, "return");

  const to = exitTarget({ saved, sceneExists: !!scene, activeSceneId: game.scenes.active?.id ?? null });
  if (!userId) return;
  if (to.notice) await tell(userId, { op: "notify", text: "Where you came in is gone, so you're back at the current scene." });
  if (to.sceneId) await tell(userId, { op: "view", sceneId: to.sceneId });
}
