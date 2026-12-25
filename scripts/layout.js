import { apartmentBlock, commonsBlock } from "./blocks.js";
import { artPath } from "./catalog.js";
import { clampItem, effective } from "./decor.js";

export const GRID = 100;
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
  block.walls.forEach((w, i) => {
    const [x1, y1, x2, y2] = [at.x + w.c[0], at.y + w.c[1], at.x + w.c[2], at.y + w.c[3]].map(px), thick = 14;
    add(`wall:${i}`, "wall", { c: [x1, y1, x2, y2], door: w.door ? 1 : 0 });
    // Foundry doesn't draw walls for players, so each one gets a strip of art.
    add(`wall:${i}:art`, "tile", {
      x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: Math.round(Math.hypot(x2 - x1, y2 - y1)) + thick, height: thick,
      rotation: Math.round((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 360) % 180, sort: 40,
      texture: { src: artPath(w.door ? "wall-door" : "wall"), anchorX: 0.5, anchorY: 0.5 },
    });
  });
  for (const [name, area] of Object.entries(block.floors)) {
    const f = block.decor.floors[name];
    if (!f) continue;
    // Built-in floors repeat about every 3 squares. A player's own picture is stretched over the whole floor.
    const nx = f.src ? 1 : Math.round(area.w / 3) || 1, ny = f.src ? 1 : Math.round(area.h / 3) || 1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = px(at.x + area.x + (area.w * i) / nx), y = px(at.y + area.y + (area.h * j) / ny);
      add(`floor:${name}:${i}:${j}`, "tile", {
        x, y, width: px(at.x + area.x + (area.w * (i + 1)) / nx) - x, height: px(at.y + area.y + (area.h * (j + 1)) / ny) - y,
        rotation: 0, sort: name === "main" ? 0 : 1, texture: { src: f.src || artPath(f.art), tint: f.tint, anchorX: 0, anchorY: 0 },
      });
    }
  }
  const glow = (key, x, y, g) => add(key, "light", { x: px(x), y: px(y), config: { dim: g.dim * 5, bright: g.bright * 5, color: g.color, alpha: g.alpha ?? 0.35 } });
  for (const [id, saved] of Object.entries(block.decor.items)) {
    const t = clampItem(saved, block), x = at.x + t.x + t.w / 2, y = at.y + t.y + t.h / 2;
    add(`item:${id}`, "tile", {
      x: px(x), y: px(y), width: px(t.w), height: px(t.h), rotation: t.rot, sort: 50 + t.z,
      texture: { src: t.src || artPath(t.art), tint: t.tint, anchorX: 0.5, anchorY: 0.5 },
    });
    if (t.glow) glow(`item:${id}:glow`, x, y, t.glow);
  }
  const mid = { x: at.x + block.w / 2, y: at.y + block.h / 2 }, { light, sound } = block.decor;
  if (light.level > 0) glow("glow", mid.x, mid.y, { dim: block.w, bright: block.w / 2, color: light.color, alpha: light.level });
  if (sound?.src) add("sound", "sound", { x: px(mid.x), y: px(mid.y), path: sound.src, volume: sound.volume, radius: (block.w / 2 + 1) * 5, repeat: true, walls: false, easing: false });
  block.lights.forEach((l, i) => add(`light:${i}`, "light", {
    x: px(at.x + l.x), y: px(at.y + l.y), config: { dim: l.dim * 5, bright: l.bright * 5, color: "#ffd9a0", alpha: 0.2 },
  }));
  for (const d of block.doors) {
    const info = doorInfo(d);
    const pos = { x: px(at.x + d.x), y: px(at.y + d.y), width: px(d.w), height: px(d.h) };
    pieces.push({ key: info.key, kind: "door", data: { ...pos, label: info.label, link: info.key, ownerId: info.ownerId ?? null } });
    pieces.push({ key: `${info.key}:art`, kind: "tile", data: { ...pos, rotation: 0, sort: 5, texture: { src: artPath(info.art ?? "door"), anchorX: 0, anchorY: 0 } } });
    if (info.plate) pieces.push({ key: `${info.key}:plate`, kind: "label", data: {
      x: pos.x - GRID * 0.9, y: d.y === 0 ? pos.y + GRID * 1.02 : pos.y - GRID * 0.45, width: GRID * 2.8, height: GRID * 0.4, text: info.plate,
    } });
  }
  return pieces;
}

export function buildHome({ residents, plots, decor = {} }) {
  const people = [...residents].sort((a, b) => plots[a.id] - plots[b.id]);
  const commons = commonsBlock(people.length, effective("commons", decor.commons));
  const at = { x: 2, y: 3 };
  const pieces = [], links = {}, rooms = { commons: { ...at, w: commons.w, h: commons.h } };
  const arrive = (o, d) => ({ x: px(o.x + d.arrive.x), y: px(o.y + d.arrive.y) });

  pieces.push(...place("commons", commons, at, (d) => {
    const r = d.key === "exit" ? null : people[Number(d.key.slice(4))];
    return r ? { key: `commons:${r.id}`, label: r.name, plate: r.name, ownerId: r.id }
      : { key: "commons:exit", label: "Exit", plate: "EXIT", art: "door-exit" };
  }));
  links["commons:exit"] = { to: "outside", room: "outside" };

  for (const [i, r] of people.entries()) {
    const plot = plots[r.id];
    const spot = { x: (plot % PLOT.perRow) * PLOT.w + 5, y: PLOT.top + Math.floor(plot / PLOT.perRow) * PLOT.h + 4 };
    const room = `apt:${r.id}`, apt = apartmentBlock(effective("apt", decor[room])), front = apt.doors[0];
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
