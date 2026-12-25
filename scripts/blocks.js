/** Room shapes, in grid squares, measured from each room's top left corner. */

const box = (w, h) => [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]].map((c) => ({ c }));

export function apartmentBlock() {
  const w = 9, h = 7;
  return {
    w, h,
    walls: [
      ...box(w, h),
      { c: [6, 3, 9, 3] }, { c: [6, 0, 6, 1] }, { c: [6, 2, 6, 3] },
      { c: [6, 1, 6, 2], door: true },
    ],
    tiles: [
      { key: "floor", img: "floor-carpet", x: 0, y: 0, w, h, floor: 0 },
      { key: "bath-floor", img: "floor-tile", x: 6, y: 0, w: 3, h: 3, floor: 1 },
      { key: "bed", img: "bed", x: 0, y: 0, w: 2, h: 3 },
      { key: "couch", img: "couch", x: 0, y: 5, w: 3, h: 1 },
      { key: "stash", img: "stash", x: 8, y: 5, w: 1, h: 1 },
      { key: "toilet", img: "toilet", x: 8, y: 0, w: 1, h: 1 },
      { key: "tub", img: "tub", x: 7, y: 2, w: 2, h: 1 },
    ],
    lights: [{ x: 3.5, y: 3.5, dim: 6, bright: 3 }, { x: 7.5, y: 1.5, dim: 3, bright: 1.5 }],
    doors: [{ key: "front", x: 4, y: 6, w: 1, h: 1, arrive: { x: 4, y: 5 } }],
  };
}

/** Doors for apartments run along the top wall. The exit is in the middle of the bottom wall. */
export function commonsBlock(doorCount) {
  const w = 12 + 3 * Math.max(0, doorCount - 4), h = 10, mid = Math.floor(w / 2);
  return {
    w, h,
    walls: box(w, h),
    tiles: [
      { key: "floor", img: "floor-wood", x: 0, y: 0, w, h, floor: 0 },
      { key: "tv", img: "tv", x: 1, y: 8, w: 2, h: 1 },
      { key: "couch", img: "couch", x: 1, y: 6, w: 3, h: 1 },
    ],
    lights: [],
    doors: [
      ...Array.from({ length: doorCount }, (_, i) => ({ key: `slot${i}`, x: 1 + 3 * i, y: 0, w: 1, h: 1, arrive: { x: 1 + 3 * i, y: 1 } })),
      { key: "exit", x: mid, y: 9, w: 1, h: 1, arrive: { x: mid, y: 8 } },
    ],
    spawn: { x: 2, y: 4, w: w - 4 },
  };
}
