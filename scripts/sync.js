import { GRID, assignPlots, buildHome } from "./layout.js";
import { ID, activeGM, commonsActor, knownPlots, residents, spaceFor } from "./homes.js";
import { setPresence } from "./travel.js";

const DOCS = {
  wall: ["Wall", "walls"], tile: ["Tile", "tiles"], light: ["AmbientLight", "lights"],
  door: ["Region", "regions"], label: ["Drawing", "drawings"],
};

export const homeScene = () => game.scenes.find((s) => s.getFlag(ID, "home")) ?? null;
export const homeLinks = (scene) => JSON.parse(scene?.getFlag(ID, "links") ?? "{}");

export function diffPieces(current, wanted) {
  const have = new Map(), remove = [], create = [], update = [];
  const want = new Map(wanted.map((p) => [p.key, p]));
  for (const p of current) {
    if (!want.has(p.key) || have.has(p.key)) remove.push(p);
    else have.set(p.key, p);
  }
  for (const p of wanted) {
    const old = have.get(p.key);
    if (!old) create.push(p);
    else if (JSON.stringify(old.data) !== JSON.stringify(p.data)) update.push({ ...p, id: old.id });
  }
  return { create, update, remove };
}

/** What the module last built. Compared by our own record, so hand edits survive until a Rebuild. */
const currentPieces = (scene) => Object.entries(DOCS).flatMap(([kind, [, list]]) => [...scene[list]]
  .filter((d) => d.getFlag(ID, "key"))
  .map((d) => ({ id: d.id, kind, key: d.getFlag(ID, "key"), data: JSON.parse(d.getFlag(ID, "data") ?? "null") })));

function toDocument({ key, kind, data }) {
  const flags = { [ID]: { key, data: JSON.stringify(data) } };
  if (kind === "door") {
    const { x, y, width, height, label, link, ownerId } = data;
    return {
      name: `Door: ${label}`, color: "#e0a040", flags,
      shapes: [{ type: "rectangle", x, y, width, height }],
      behaviors: [{ name: "Personal Space door", type: `${ID}.door`, system: { link, ownerId } }],
    };
  }
  if (kind === "label") {
    const { x, y, width, height, text } = data;
    return {
      x, y, text, flags, fontSize: 28, textColor: "#ffffff", strokeWidth: 0, strokeAlpha: 0,
      fillType: 1, fillColor: "#1a1a1a", fillAlpha: 0.75, shape: { type: "r", width, height },
    };
  }
  return { ...data, flags };
}

async function apply(scene, { create, update, remove }) {
  // Regions and drawings hold nested data, so a changed one is replaced instead of edited.
  const replaced = update.filter((p) => p.kind === "door" || p.kind === "label");
  for (const [kind, [name]] of Object.entries(DOCS)) {
    const gone = [...remove, ...replaced].filter((p) => p.kind === kind).map((p) => p.id);
    const made = [...create, ...replaced].filter((p) => p.kind === kind).map(toDocument);
    const changed = update.filter((p) => p.kind === kind && !replaced.includes(p)).map((p) => ({ _id: p.id, ...toDocument(p) }));
    if (gone.length) await scene.deleteEmbeddedDocuments(name, gone);
    if (changed.length) await scene.updateEmbeddedDocuments(name, changed);
    if (made.length) await scene.createEmbeddedDocuments(name, made);
  }
}

async function build({ fresh }) {
  const people = residents();
  let scene = homeScene();
  if (!scene && !people.length) return null;

  const plots = assignPlots(people.map((c) => c.id), knownPlots());
  for (const c of people) {
    const pod = spaceFor(c);
    if (pod.getFlag(ID, "plot") !== plots[c.id]) await pod.setFlag(ID, "plot", plots[c.id]);
  }
  const commons = await commonsActor();

  const home = buildHome({ residents: people.map((c) => ({ id: c.id, name: c.name })), plots });
  scene ??= await Scene.create({
    name: "Personal Space", navigation: false, padding: 0, width: home.width, height: home.height,
    grid: { type: 1, size: GRID, distance: 5, units: "ft" },
    tokenVision: true, environment: { globalLight: { enabled: true } },
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
    flags: { [ID]: { home: true } },
  });
  if (scene.width !== home.width || scene.height !== home.height) await scene.update({ width: home.width, height: home.height });
  const current = currentPieces(scene);
  await apply(scene, fresh ? { create: home.pieces, update: [], remove: current } : diffPieces(current, home.pieces));

  const links = JSON.stringify(home.links), spawn = JSON.stringify(home.spawn);
  if (scene.getFlag(ID, "links") !== links) await scene.setFlag(ID, "links", links);
  if (scene.getFlag(ID, "spawn") !== spawn) await scene.setFlag(ID, "spawn", spawn);
  await bringStrandedBack(scene, home, commons);
  return scene;
}

/** If a crawler's room is gone (its owner left the party), put them in the Commons. */
async function bringStrandedBack(scene, { rooms, spawn }, commons) {
  const inside = (t) => Object.values(rooms).some((r) => t.x >= r.x * GRID && t.x < (r.x + r.w) * GRID && t.y >= r.y * GRID && t.y < (r.y + r.h) * GRID);
  for (const token of [...scene.tokens]) {
    const crawler = game.actors.get(token.actorId);
    if (crawler?.type !== "crawler" || inside(token)) continue;
    await token.move({ x: spawn.x, y: spawn.y, action: "displace" }, { animate: false });
    await setPresence(crawler, "commons", { commonsId: commons.id });
  }
}

let queue = Promise.resolve();
function run(options) {
  if (game.user !== activeGM()) return Promise.resolve(null);
  const job = queue.then(() => build(options));
  queue = job.catch(() => {});
  return job;
}

export const syncHome = () => run({ fresh: false });
export const rebuildHome = () => run({ fresh: true });
