import { ID, findCommons, guestsOf, spaceFor } from "./homes.js";
import { homeLinks } from "./sync.js";
import { setPresence } from "./travel.js";
import { request } from "./relay.js";

export function canUseDoor({ isGM, crawlerId, ownerId, locked, guests }) {
  return isGM || !ownerId || !locked || crawlerId === ownerId || guests.includes(crawlerId);
}

export const setLocked = (crawler, locked) => spaceFor(crawler)?.setFlag(ID, "locked", locked);

/** Runs for the person who moved the token, so walking between rooms never needs a GM. */
export async function useDoor(token, { link, ownerId }) {
  const crawlerId = token.actorId;
  const to = homeLinks(token.parent)[link];
  if (!to) return;
  if (to.room === "outside") return request("exit", crawlerId);

  const owner = ownerId ? game.actors.get(ownerId) : null, pod = spaceFor(owner);
  const open = canUseDoor({
    isGM: game.user.isGM, crawlerId, ownerId,
    locked: !!pod?.getFlag(ID, "locked"), guests: Object.entries(guestsOf(pod)).filter(([, level]) => level).map(([id]) => id),
  });
  if (!open) return ui.notifications.warn(`${owner?.name ?? "This crawler"}'s door is locked.`);

  await token.move({ x: to.arrive.x, y: to.arrive.y, action: "displace" }, { animate: false });
  const crawler = game.actors.get(crawlerId);
  if (crawler) await setPresence(crawler, to.room, { commonsId: findCommons()?.id ?? null });
}

export function registerDoors() {
  const { RegionBehaviorType } = foundry.data.regionBehaviors;
  const fields = foundry.data.fields;
  class DoorBehavior extends RegionBehaviorType {
    static defineSchema() {
      return {
        link: new fields.StringField({ required: true, label: "Door" }),
        ownerId: new fields.StringField({ required: false, nullable: true, initial: null, label: "Apartment owner" }),
      };
    }

    static async #onMoveIn(event) {
      if (!event.user.isSelf) return;
      const { token, movement } = event.data;
      if (movement?.passed?.waypoints?.at(-1)?.action === "displace") return;
      token.stopMovement?.();
      const animation = token.rendered && token.object?.movementAnimationPromise;
      if (animation) await animation;
      await useDoor(token, this);
    }

    static events = { [CONST.REGION_EVENTS.TOKEN_MOVE_IN]: this.#onMoveIn };
  }
  CONFIG.RegionBehavior.dataModels[`${ID}.door`] = DoorBehavior;
  CONFIG.RegionBehavior.typeIcons[`${ID}.door`] = "fa-solid fa-door-open";
}
