import { ID, activeGM } from "./homes.js";
import { enterHome, exitHome, tell } from "./travel.js";

/** Ask the GM's client to move a crawler in or out. Resolves false if nobody can do it. */
export async function request(op, crawlerId) {
  if (!activeGM()) {
    ui.notifications.warn("A GM needs to be online for that.");
    return false;
  }
  const message = { op, crawlerId, userId: game.user.id, sceneId: globalThis.canvas?.scene?.id ?? null };
  if (game.user === activeGM()) await handle(message, game.user.id);
  else game.socket.emit(`module.${ID}`, message);
  return true;
}

let queue = Promise.resolve();

/** Runs on the active GM's client, one request at a time. senderId comes from the server when it provides one. */
export function handle(message, senderId) {
  const job = queue.then(() => run(message, senderId));
  queue = job.catch((error) => console.error(`${ID} |`, error));
  return job;
}

async function run(message, senderId) {
  const user = game.users.get(senderId ?? message.userId), crawler = game.actors.get(message.crawlerId);
  if (!user || !crawler || user.id !== message.userId || !crawler.testUserPermission(user, "OWNER")) return;
  if (message.op === "exit") return exitHome(crawler, { userId: user.id });
  if (message.op !== "enter") return;
  if (!user.isGM && !game.settings.get(ID, "open")) return tell(user.id, { op: "notify", text: "You can only get home from a saferoom." });
  return enterHome(crawler, { userId: user.id, sceneId: message.sceneId });
}

export function registerRelay() {
  game.socket.on(`module.${ID}`, (message, senderId) => {
    if (message?.op === "view" || message?.op === "notify") {
      const sender = senderId ? game.users.get(senderId) : null;
      if (message.userId === game.user.id && (!sender || sender.isGM)) tell(message.userId, message);
    } else if (game.user === activeGM()) handle(message, typeof senderId === "string" ? senderId : undefined);
  });
}
