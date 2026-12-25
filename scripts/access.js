import { ID, activeGM, findCommons, guestsOf, partyCrawlers, spaceFor } from "./homes.js";
import { applyEdit, effective, kindOf } from "./decor.js";

export function canEdit({ isGM, room, ownerId, crawlerIds, partyIds, guests }) {
  if (isGM) return true;
  if (room === "commons") return crawlerIds.some((id) => partyIds.includes(id));
  return crawlerIds.some((id) => id === ownerId || (partyIds.includes(id) && guests[id] === "decorate"));
}

export const ownerIdOf = (roomKey) => (roomKey.startsWith("apt:") ? roomKey.slice(4) : null);
export const roomActor = (roomKey) => (roomKey === "commons" ? findCommons() : spaceFor(game.actors.get(ownerIdOf(roomKey))));
export const savedDecor = (actor) => actor?.getFlag(ID, "decor") ?? {};
export const roomDecor = (roomKey) => effective(kindOf(roomKey), savedDecor(roomActor(roomKey)));

export function mayEdit(roomKey) {
  const actor = roomActor(roomKey);
  return !!actor && actor.isOwner && canEdit({
    isGM: game.user.isGM, room: roomKey, ownerId: ownerIdOf(roomKey),
    crawlerIds: game.actors.filter((a) => a.type === "crawler" && a.isOwner).map((a) => a.id),
    partyIds: partyCrawlers().map((a) => a.id), guests: guestsOf(actor),
  });
}

/** Saves one change and returns the change that undoes it, or null if it was refused. */
export async function saveEdit(roomKey, edit) {
  const actor = roomActor(roomKey);
  if (!mayEdit(roomKey)) {
    ui.notifications.warn("You can't decorate this room.");
    return null;
  }
  const { inverse } = applyEdit(kindOf(roomKey), savedDecor(actor), edit);
  if (edit.path) await actor.update({ [`flags.${ID}.decor.${edit.path}`]: edit.value });
  else {
    await actor.unsetFlag(ID, "decor");
    if (edit.value && Object.keys(edit.value).length) await actor.setFlag(ID, "decor", edit.value);
  }
  if (!activeGM()) ui.notifications.info("Saved. It'll appear when a GM is online.");
  return inverse;
}

/** level is "enter", "decorate", or false to uninvite. */
export function setGuest(owner, crawlerId, level) {
  const pod = spaceFor(owner);
  return pod.setFlag(ID, "guests", { ...guestsOf(pod), [crawlerId]: level });
}
