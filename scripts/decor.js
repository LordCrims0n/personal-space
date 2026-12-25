import { ITEMS } from "./catalog.js";

/**
 * Room decor. What's saved is only the changes from the default room, and `false` means "removed".
 * That way two people editing different things in one room never overwrite each other.
 */
const NAMES = /^(items|walls)\.(.+)$/;
const floor = (art) => ({ art, src: null, tint: "#ffffff" });

export function makeItem(art, more = {}) {
  const base = ITEMS[art] ?? {};
  return {
    art: ITEMS[art] ? art : null, src: null, name: base.name ?? "Picture", x: 0, y: 0, w: base.w ?? 1, h: base.h ?? 1,
    rot: 0, tint: "#ffffff", z: base.z ?? 0, stash: !!base.stash, glow: base.glow ? { ...base.glow } : null, ...more,
  };
}

const DEFAULTS = {
  apt: () => ({
    floors: { main: floor("floor-carpet"), bath: floor("floor-tile") },
    items: {
      bed: makeItem("bed", { x: 0, y: 0 }), couch: makeItem("couch", { x: 0, y: 5 }), stash: makeItem("stash", { x: 8, y: 5 }),
      toilet: makeItem("toilet", { x: 8, y: 0 }), tub: makeItem("tub", { x: 7, y: 2 }),
    },
    walls: {
      b1: { c: [6, 3, 9, 3], door: false }, b2: { c: [6, 0, 6, 1], door: false }, b3: { c: [6, 2, 6, 3], door: false },
      b4: { c: [6, 1, 6, 2], door: true },
    },
    light: { level: 0, color: "#ffd9a0" }, sound: null,
  }),
  commons: () => ({
    floors: { main: floor("floor-wood") },
    items: { tv: makeItem("tv", { x: 1, y: 8 }), couch: makeItem("couch", { x: 1, y: 6 }), stash: makeItem("stash-party", { x: 9, y: 8 }) },
    walls: {}, light: { level: 0, color: "#ffd9a0" }, sound: null,
  }),
};
export const kindOf = (roomKey) => (roomKey === "commons" ? "commons" : "apt");

/** The room as it should look: the default with the saved changes on top. */
export function effective(kind, saved) {
  const room = DEFAULTS[kind](), changes = saved ?? {};
  for (const part of ["items", "walls", "floors"]) for (const [id, value] of Object.entries(changes[part] ?? {})) {
    if (value === false) delete room[part][id]; else room[part][id] = value;
  }
  if (changes.light) room.light = changes.light;
  if (changes.sound) room.sound = changes.sound;
  return room;
}

/** path is "items.<id>", "walls.<id>", "floors.<name>", "light", "sound", or "" for the whole room (null resets it). */
export function applyEdit(kind, saved, { path, value }) {
  const before = structuredClone(saved ?? {});
  if (!path) return { saved: structuredClone(value ?? {}), inverse: { path: "", value: before } };
  const [part, id] = path.split("."), now = effective(kind, before), next = structuredClone(before);
  if (id === undefined) {
    next[part] = value;
    return { saved: next, inverse: { path, value: now[part] ?? false } };
  }
  (next[part] ??= {})[id] = value;
  return { saved: next, inverse: { path, value: now[part][id] ?? false } };
}
export const isThing = (path) => NAMES.test(path);

const round = (n, step) => Math.round(n / step) * step;
export const snap = (n, free = false) => (free ? Math.round(n * 100) / 100 : round(n, 0.5));

/** At least half of an item always stays inside its room, so it can't be lost. */
export function clampItem(item, room) {
  const keep = (v, size, max) => Math.min(max - size / 2, Math.max(-size / 2, v));
  return { ...item, x: keep(item.x, item.w, room.w), y: keep(item.y, item.h, room.h) };
}

export function hitTest(items, point) {
  let best = null;
  for (const [id, i] of Object.entries(items)) {
    const a = (-i.rot * Math.PI) / 180, dx = point.x - (i.x + i.w / 2), dy = point.y - (i.y + i.h / 2);
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(x) <= i.w / 2 && Math.abs(y) <= i.h / 2 && (!best || i.z >= items[best].z)) best = id;
  }
  return best;
}

export function nearestWall(walls, p, reach = 0.35) {
  let best = null, least = reach;
  for (const [id, { c: [x1, y1, x2, y2] }] of Object.entries(walls)) {
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / len)) : 0;
    const d = Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy));
    if (d <= least) { best = id; least = d; }
  }
  return best;
}

export function makeHistory(limit = 30) {
  let done = [], undone = [];
  const step = (from, to) => { const e = from.pop() ?? null; if (e) to.push(e); return e; };
  return {
    push(e) { done = [...done, e].slice(-limit); undone = []; },
    undo: () => step(done, undone), redo: () => step(undone, done),
    get canUndo() { return done.length > 0; }, get canRedo() { return undone.length > 0; },
  };
}
