/** Who lives here: crawlers, their apartments and the Commons (CrawlSpace "personalSpace" actors). */
export const ID = "personal-space";

export const activeGM = () => game.users.activeGM ?? null;
const spaces = () => game.actors.filter((a) => a.type === "personalSpace");

/** CrawlSpace's own party rule: crawlers added by hand, or else players' crawlers, or else all not removed. */
export function partyCrawlers() {
  const all = game.actors.filter((a) => a.type === "crawler"), flag = (a) => a.getFlag("crawlspace", "inParty");
  const added = all.filter((a) => flag(a) === true);
  if (added.length) return added;
  const rest = all.filter((a) => flag(a) !== false), players = rest.filter((a) => a.hasPlayerOwner);
  return players.length ? players : rest;
}
export const inParty = (a) => partyCrawlers().includes(a);
export const spaceFor = (crawler) => spaces().find((a) => a.getFlag(ID, "ownerId") === crawler?.id) ?? null;
export const findCommons = () => spaces().find((a) => a.getFlag(ID, "commons")) ?? null;
export const residents = () => partyCrawlers().filter(spaceFor);

/** Every plot ever handed out, including those of crawlers who have left. */
export function knownPlots() {
  const plots = {};
  for (const a of spaces()) {
    const owner = a.getFlag(ID, "ownerId"), plot = a.getFlag(ID, "plot");
    if (owner && Number.isInteger(plot)) plots[owner] = plot;
  }
  return plots;
}

export async function grantPod(crawler) {
  return spaceFor(crawler) ?? Actor.create({
    name: `${crawler.name}'s Apartment`,
    type: "personalSpace",
    ownership: { ...crawler.ownership },
    system: { level: 1, members: [{ uuid: crawler.uuid, role: "owner", spaceLevel: 0 }] },
    flags: { [ID]: { ownerId: crawler.id, bare: true, locked: false, guests: [] } },
  });
}

/** The party's shared space. Residents are kept as members. Anyone the GM added by hand stays. */
export async function commonsActor() {
  const commons = findCommons() ?? await Actor.create({
    name: "The Commons",
    type: "personalSpace",
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
    system: { level: 1, members: [] },
    flags: { [ID]: { commons: true } },
  });
  const now = commons.system.members, ids = residents().map((c) => c.uuid);
  const ours = new Set(game.actors.filter((a) => a.type === "crawler").map((a) => a.uuid));
  const kept = now.filter((m) => ids.includes(m.uuid) || !ours.has(m.uuid)).map((m) => ({ ...m }));
  const added = ids.filter((uuid) => !kept.some((m) => m.uuid === uuid)).map((uuid) => ({ uuid, role: "member", spaceLevel: 0 }));
  if (added.length || kept.length !== now.length) await commons.update({ "system.members": [...kept, ...added] });
  return commons;
}
