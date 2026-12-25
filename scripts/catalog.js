/** Built-in furniture and floors. Sizes are in grid squares. */
const LAMP = { dim: 4, bright: 2, color: "#ffd9a0" };
const it = (name, group, w, h, more = {}) => ({ name, group, w, h, ...more });

export const ITEMS = {
  bed: it("Bed", "Beds & Seats", 2, 3),
  "bed-double": it("Double Bed", "Beds & Seats", 3, 3),
  mattress: it("Bare Mattress", "Beds & Seats", 2, 3),
  couch: it("Couch", "Beds & Seats", 3, 1),
  armchair: it("Recliner", "Beds & Seats", 1, 1),
  chair: it("Chair", "Beds & Seats", 1, 1),
  beanbag: it("Beanbag", "Beds & Seats", 1, 1),
  stash: it("Stash", "Tables & Storage", 1, 1, { stash: true }),
  "stash-party": it("Party Stash", "Tables & Storage", 2, 1, { stash: true }),
  "coffee-table": it("Coffee Table", "Tables & Storage", 2, 1),
  "dining-table": it("Dining Table", "Tables & Storage", 3, 2),
  desk: it("Desk", "Tables & Storage", 2, 1, { glow: { dim: 2, bright: 1, color: "#ffe2b0" } }),
  dresser: it("Dresser", "Tables & Storage", 2, 1),
  bookshelf: it("Bookshelf", "Tables & Storage", 2, 1),
  stove: it("Stove", "Kitchen & Bath", 1, 1),
  fridge: it("Fridge", "Kitchen & Bath", 1, 1),
  sink: it("Kitchen Sink", "Kitchen & Bath", 1, 1),
  counter: it("Counter", "Kitchen & Bath", 2, 1),
  toilet: it("Toilet", "Kitchen & Bath", 1, 1),
  tub: it("Bathtub", "Kitchen & Bath", 2, 1),
  "bath-sink": it("Bathroom Sink", "Kitchen & Bath", 1, 1),
  tv: it("TV", "Lights & Fun", 2, 1, { glow: { dim: 3, bright: 1, color: "#7fc4e8" } }),
  lamp: it("Floor Lamp", "Lights & Fun", 1, 1, { glow: LAMP }),
  jukebox: it("Jukebox", "Lights & Fun", 1, 1, { glow: { dim: 3, bright: 1, color: "#ff7fd0" } }),
  plant: it("Sad Plant", "Rugs & Junk", 1, 1),
  "rug-round": it("Round Rug", "Rugs & Junk", 3, 3, { z: -5 }),
  "rug-runner": it("Ugly Rug", "Rugs & Junk", 4, 2, { z: -5 }),
  "pizza-boxes": it("Pizza Boxes", "Rugs & Junk", 1, 1),
  laundry: it("Laundry", "Rugs & Junk", 1, 1),
  "trash-bag": it("Trash Bags", "Rugs & Junk", 1, 1),
  boxes: it("Moving Boxes", "Rugs & Junk", 1, 1),
};

export const FLOORS = {
  "floor-carpet": "Shag Carpet", "floor-wood": "Wood", "floor-tile": "Bathroom Tile", "floor-linoleum": "Linoleum",
  "floor-concrete": "Concrete", "floor-parquet": "Parquet", "floor-stone": "Dungeon Stone", "floor-casino": "Casino Carpet",
};

/** Pictures listed here have replaced the simple drawings. */
const PAINTED = new Set(["armchair", "bath-sink", "beanbag", "bed-double", "bed", "bookshelf", "boxes", "chair", "coffee-table", "couch", "counter", "desk", "dining-table", "door-exit", "door", "dresser", "fridge", "jukebox", "lamp", "laundry", "mattress", "pizza-boxes", "plant", "rug-round", "rug-runner", "sink", "stash-party", "stash", "stove", "toilet", "trash-bag", "tub", "tv"]);
export const artPath = (id) => `modules/personal-space/assets/${id}.${PAINTED.has(id) ? "webp" : "svg"}`;
