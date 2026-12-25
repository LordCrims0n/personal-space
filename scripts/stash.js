import { ID, inParty, stashes } from "./homes.js";
import { inHome } from "./travel.js";

/** Stashes are CrawlSpace loot chests. key is a crawler's id, or "party" for the one in the Commons. */
export const stashFor = (key) => stashes().find((a) => a.getFlag(ID, "stash") === key) ?? null;

/** GM side. */
export async function ensureStash(key) {
  const name = key === "party" ? "Party Stash" : `${game.actors.get(key)?.name ?? "Crawler"}'s Stash`;
  return stashFor(key) ?? Actor.create({
    name, type: "lootChest", ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
    prototypeToken: { actorLink: true }, flags: { [ID]: { stash: key } },
  });
}

export function openStash(key) {
  const stash = stashFor(key);
  const say = (text) => { ui.notifications.warn(text); return false; };
  if (!stash) return say("That stash isn't ready yet. A GM needs to be online once to set it up.");
  if (!stash.isOwner) return say(`That's ${stash.name}. Hands off.`);
  const mine = game.actors.filter((a) => a.type === "crawler" && a.isOwner && (key === "party" ? inParty(a) : a.id === key));
  if (!game.user.isGM && !mine.some(inHome)) return say("You need to be home to open a stash.");
  stash.sheet.render(true);
  return true;
}
