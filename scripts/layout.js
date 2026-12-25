import { apartmentBlock, commonsBlock } from "./blocks.js";

export const GRID = 100;
const ASSETS = "modules/personal-space/assets/";
const PLOT = { w: 20, h: 15, perRow: 4, top: 20 };
const px = (n) => Math.round(n * GRID);

/** Existing plots are never given away, so a crawler who comes back finds their apartment where it was. */
export function assignPlots(ids, existing) {
  const plots = { ...existing };
  let next = Math.max(-1, ...Object.values(plots)) + 1;
  for (const id of ids) plots[id] ??= next++;
  return plots;
}

/** Turn a block into scene pieces. Door pieces are named by doorKey(door.key). */
function place(prefix, block, at, doorInfo) {
  const pieces = [];
  const add = (key, kind, data) => pieces.push({ key: `${prefix}:${key}`, kind, data });
  block.walls.forEach((w, i) => add(`wall:${i}`, "wall", {
    c: [at.x + w.c[0], at.y + w.c[1], at.x + w.c[2], at.y + w.c[3]].map(px), door: w.door ? 1 : 0,
  }));
  for (const t of block.tiles) add(`tile:${t.key}`, "tile", {
    x: px(at.x + t.x), y: px(at.y + t.y), width: px(t.w), height: px(t.h),
    sort: t.floor ?? 10, texture: { src: `${ASSETS}${t.img}.svg`, anchorX: 0, anchorY: 0 },
  });
  block.lights.forEach((l, i) => add(`light:${i}`, "light", {
    x: px(at.x + l.x), y: px(at.y + l.y), config: { dim: l.dim * 5, bright: l.bright * 5, color: "#ffd9a0", alpha: 0.2 },
  }));
  for (const d of block.doors) {
    const info = doorInfo(d);
    const pos = { x: px(at.x + d.x), y: px(at.y + d.y), width: px(d.w), height: px(d.h) };
    pieces.push({ key: info.key, kind: "door", data: { ...pos, label: info.label, link: info.key, ownerId: info.ownerId ?? null } });
    pieces.push({ key: `${info.key}:art`, kind: "tile", data: { ...pos, sort: 5, texture: { src: `${ASSETS}door.svg`, anchorX: 0, anchorY: 0 } } });
    if (info.plate) pieces.push({ key: `${info.key}:plate`, kind: "label", data: {
      x: pos.x - GRID * 0.9, y: d.y === 0 ? pos.y + GRID * 1.02 : pos.y - GRID * 0.45, width: GRID * 2.8, height: GRID * 0.4, text: info.plate,
    } });
  }
  return pieces;
}

export function buildHome({ residents, plots }) {
  const people = [...residents].sort((a, b) => plots[a.id] - plots[b.id]);
  const commons = commonsBlock(people.length), apt = apartmentBlock();
  const at = { x: 2, y: 3 };
  const pieces = [], links = {}, rooms = { commons: { ...at, w: commons.w, h: commons.h } };
  const arrive = (o, d) => ({ x: px(o.x + d.arrive.x), y: px(o.y + d.arrive.y) });

  pieces.push(...place("commons", commons, at, (d) => {
    const r = d.key === "exit" ? null : people[Number(d.key.slice(4))];
    return r ? { key: `commons:${r.id}`, label: r.name, plate: r.name, ownerId: r.id }
      : { key: "commons:exit", label: "Exit", plate: "EXIT" };
  }));
  links["commons:exit"] = { to: "outside", room: "outside" };

  const front = apt.doors[0];
  for (const [i, r] of people.entries()) {
    const plot = plots[r.id];
    const spot = { x: (plot % PLOT.perRow) * PLOT.w + 5, y: PLOT.top + Math.floor(plot / PLOT.perRow) * PLOT.h + 4 };
    const room = `apt:${r.id}`;
    rooms[room] = { ...spot, w: apt.w, h: apt.h };
    pieces.push(...place(room, apt, spot, () => ({ key: `${room}:front`, label: "To the Commons" })));
    links[`commons:${r.id}`] = { to: `${room}:front`, room, arrive: arrive(spot, front) };
    links[`${room}:front`] = { to: `commons:${r.id}`, room: "commons", arrive: arrive(at, commons.doors[i]) };
  }

  const lastPlot = Math.max(0, ...people.map((r) => plots[r.id]));
  return {
    width: px(Math.max(PLOT.w * PLOT.perRow, commons.w + 4)),
    height: px(PLOT.top + PLOT.h * (Math.floor(lastPlot / PLOT.perRow) + 1)),
    pieces, links, rooms,
    spawn: { x: px(at.x + commons.spawn.x), y: px(at.y + commons.spawn.y), squares: commons.spawn.w },
  };
}
