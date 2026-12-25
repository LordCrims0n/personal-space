import { effective } from "./decor.js";

/** Room shapes, in grid squares, measured from each room's top left corner. Decor fills in the rest. */
const box = (w, h) => [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]].map((c) => ({ c }));

export function apartmentBlock(decor = effective("apt")) {
  const w = 9, h = 7;
  return {
    w, h, decor,
    walls: [...box(w, h), ...Object.values(decor.walls)],
    lights: [{ x: 3.5, y: 3.5, dim: 6, bright: 3 }, { x: 7.5, y: 1.5, dim: 3, bright: 1.5 }],
    floors: { main: { x: 0, y: 0, w, h }, bath: { x: 6, y: 0, w: 3, h: 3 } },
    doors: [{ key: "front", x: 4, y: 6, w: 1, h: 1, arrive: { x: 4, y: 5 } }],
  };
}

/** Doors for apartments run along the top wall. The exit is in the middle of the bottom wall. */
export function commonsBlock(doorCount, decor = effective("commons")) {
  const w = 12 + 3 * Math.max(0, doorCount - 4), h = 10, mid = Math.floor(w / 2);
  return {
    w, h, decor,
    walls: [...box(w, h), ...Object.values(decor.walls)],
    lights: [],
    floors: { main: { x: 0, y: 0, w, h } },
    doors: [
      ...Array.from({ length: doorCount }, (_, i) => ({ key: `slot${i}`, x: 1 + 3 * i, y: 0, w: 1, h: 1, arrive: { x: 1 + 3 * i, y: 1 } })),
      { key: "exit", x: mid, y: 9, w: 1, h: 1, arrive: { x: mid, y: 8 } },
    ],
    spawn: { x: 2, y: 4, w: w - 4 },
  };
}
