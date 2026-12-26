import { ID, guestsOf, partyCrawlers } from "./homes.js";
import { FLOORS, ITEMS, artPath } from "./catalog.js";
import { makeHistory, makeItem } from "./decor.js";
import { mayEdit, ownerIdOf, roomActor, roomDecor, saveEdit, setGuest } from "./access.js";
import { homeScene, roomAt } from "./sync.js";
import { redraw, startTool, stopTool } from "./canvas-tool.js";

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const TABS = { furniture: ["fa-couch", "Furniture"], floors: ["fa-table-cells", "Floors"], walls: ["fa-block-brick", "Walls"], room: ["fa-house", "Room"] };
const btn = (action, icon, label, { arg = "", on = false, off = false } = {}) =>
  `<button type="button" data-action="${action}" data-arg="${esc(arg)}" class="${on ? "ps-on" : ""}" ${off ? "disabled" : ""}><i class="fa-solid ${icon}"></i> ${label}</button>`;

export const uploadFolder = () => `${ID}/${game.world.id}`;
const Picker = () => foundry.applications.apps.FilePicker.implementation;

/** GM side: players can upload, but only a GM can make the folder. */
export async function makeUploadFolder() {
  for (const path of [ID, uploadFolder()]) await Picker().createDirectory("data", path).catch(() => {});
}

let app = null;

/** What the map tool talks to. */
const session = {
  room: null, tab: "furniture", tool: null, selected: null, selectedWall: null, history: makeHistory(),
  decor() { return roomDecor(this.room); },
  update() { app?.render(); redraw(); },
  async edit(path, value) {
    const inverse = await saveEdit(this.room, { path, value });
    if (inverse) this.history.push({ undo: inverse, redo: { path, value } });
    this.update();
    return !!inverse;
  },
  select(id) { this.selected = id; this.update(); },
  selectWall(id) { this.selectedWall = id; this.update(); },
  async place(item) {
    const id = foundry.utils.randomID(8);
    this.tool = null; this.selected = id;
    await this.edit(`items.${id}`, item);
  },
  moveTo(id, item) { return this.edit(`items.${id}`, item); },
  change(more) {
    const item = this.decor().items[this.selected];
    if (item) return this.edit(`items.${this.selected}`, { ...item, ...more });
  },
  addWall(c, door) { return this.edit(`walls.${foundry.utils.randomID(8)}`, { c, door }); },
  turn() {
    if (this.tool?.type === "place") { this.tool.item.rot = (this.tool.item.rot + 45) % 360; return redraw(); }
    const item = this.decor().items[this.selected];
    if (item) return this.change({ rot: (item.rot + 45) % 360 });
  },
  remove() {
    if (this.tab === "walls") {
      const id = this.selectedWall;
      this.selectedWall = null;
      if (id) return this.edit(`walls.${id}`, false);
    } else if (this.selected) {
      const id = this.selected;
      this.selected = null;
      return this.edit(`items.${id}`, false);
    }
  },
  async undo() { const e = this.history.undo(); if (e) await saveEdit(this.room, e.undo); this.update(); },
  async redo() { const e = this.history.redo(); if (e) await saveEdit(this.room, e.redo); this.update(); },
  cancel() {
    if (this.tool || this.selected || this.selectedWall) { this.tool = this.selected = this.selectedWall = null; this.update(); } else closeEditor();
  },
};

function furnitureTab(decor) {
  const groups = Object.groupBy ? Object.groupBy(Object.keys(ITEMS), (id) => ITEMS[id].group)
    : Object.keys(ITEMS).reduce((g, id) => { (g[ITEMS[id].group] ??= []).push(id); return g; }, {});
  const placing = session.tool?.type === "place" ? session.tool.item : null;
  const list = Object.entries(groups).map(([name, ids]) => `<h4>${name}</h4><div class="ps-grid">${ids.map((id) =>
    `<button type="button" data-action="pick" data-arg="${id}" class="${placing?.art === id ? "ps-on" : ""}" data-tooltip="${ITEMS[id].name}"><img src="${artPath(id)}" alt="${ITEMS[id].name}"></button>`).join("")}</div>`).join("");
  const item = decor.items[session.selected];
  const tools = item ? `<div class="ps-selected"><strong>${esc(item.name)}</strong>
      <div class="ps-row">${btn("turn", "fa-rotate-right", "Turn")}${btn("scale", "fa-up-right-and-down-left-from-center", "Bigger", { arg: 1.25 })}${btn("scale", "fa-down-left-and-up-right-to-center", "Smaller", { arg: 0.8 })}</div>
      <div class="ps-row">${btn("order", "fa-arrow-up", "Front", { arg: 1 })}${btn("order", "fa-arrow-down", "Back", { arg: -1 })}${btn("copy", "fa-copy", "Copy")}${btn("remove", "fa-trash", "Remove")}</div>
      <label class="ps-row">Color <input type="color" data-field="tint" value="${esc(item.tint)}">${btn("plain", "fa-eraser", "Clear color")}</label></div>`
    : `<p class="ps-hint">${placing ? `Click the floor to place: <strong>${esc(placing.name)}</strong>. R turns it.` : "Pick something, or click furniture in the room to change it."}</p>`;
  return `${tools}<div class="ps-row">${btn("upload", "fa-upload", "Upload picture", { arg: "item" })}${btn("browse", "fa-folder-open", "Browse", { arg: "item" })}</div><div class="ps-scroll">${list}</div>`;
}

function floorsTab(decor) {
  return Object.entries(decor.floors).map(([part, f]) => `<h4>${part === "bath" ? "Bathroom" : "Main room"}</h4>
    <div class="ps-grid">${Object.entries(FLOORS).map(([id, name]) => `<button type="button" data-action="floor" data-part="${part}" data-arg="${id}" class="${f.art === id && !f.src ? "ps-on" : ""}" data-tooltip="${name}"><img src="${artPath(id)}" alt="${name}"></button>`).join("")}</div>
    <div class="ps-row"><label>Color <input type="color" data-field="floor-tint" data-part="${part}" value="${esc(f.tint)}"></label>${btn("upload", "fa-upload", "Upload", { arg: `floor.${part}` })}${btn("browse", "fa-folder-open", "Browse", { arg: `floor.${part}` })}</div>`).join("");
}

function wallsTab() {
  const t = session.tool?.type;
  return `<div class="ps-row">${btn("tool", "fa-block-brick", "Draw wall", { arg: "wall", on: t === "wall" })}${btn("tool", "fa-door-closed", "Draw door", { arg: "door", on: t === "door" })}${btn("remove", "fa-trash", "Remove", { off: !session.selectedWall })}</div>
    <p class="ps-hint">${t ? `Drag in the room to draw a ${t}.` : "Click an inside wall to select it. Outer walls can't be changed."}</p>`;
}

function roomTab(decor) {
  const actor = roomActor(session.room), ownerId = ownerIdOf(session.room), guests = guestsOf(actor);
  const people = ownerId && actor.isOwner && (game.user.isGM || game.actors.get(ownerId)?.isOwner) ? partyCrawlers().filter((c) => c.id !== ownerId) : [];
  const level = (id) => guests[id] || "";
  return `<label class="ps-row">Name <input type="text" data-field="name" value="${esc(actor.name)}"></label>
    <h4>Mood light</h4><div class="ps-row"><input type="color" data-field="light-color" value="${esc(decor.light.color)}"><input type="range" data-field="light-level" min="0" max="1" step="0.1" value="${decor.light.level}"></div>
    <h4>Background sound</h4><p class="ps-hint">${decor.sound?.src ? esc(decor.sound.src.split("/").pop()) : "None"}</p>
    <div class="ps-row">${btn("browse", "fa-music", "Choose sound", { arg: "sound" })}${btn("silence", "fa-volume-xmark", "Stop", { off: !decor.sound?.src })}<input type="range" data-field="volume" min="0" max="1" step="0.05" value="${decor.sound?.volume ?? 0.4}" ${decor.sound?.src ? "" : "disabled"}></div>
    ${people.length ? `<h4>Guests</h4>${people.map((c) => `<label class="ps-row"><strong>${esc(c.name)}</strong><select data-field="guest" data-part="${c.id}">
      ${[["", "Not invited"], ["enter", "Can enter when locked"], ["decorate", "Can enter and decorate"]].map(([v, t]) => `<option value="${v}" ${level(c.id) === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`).join("")}` : ""}`;
}

/** Use a picture or sound that's already on the server. */
async function useFile(target, path) {
  if (!path) return;
  if (target === "sound") return session.edit("sound", { src: path, volume: session.decor().sound?.volume ?? 0.4 });
  if (target.startsWith("floor.")) return session.edit(`floors.${target.slice(6)}`, { art: null, src: path, tint: "#ffffff" });
  const ratio = await new Promise((done) => { const i = new Image(); i.onload = () => done(i.width / i.height || 1); i.onerror = () => done(1); i.src = path; });
  const big = 2, half = (n) => Math.max(0.5, Math.round(n * 4) / 4);
  session.tool = { type: "place", item: makeItem(null, { src: path, name: decodeURIComponent(path.split("/").pop()).replace(/\.[^.]+$/, ""), w: half(ratio >= 1 ? big : big * ratio), h: half(ratio >= 1 ? big / ratio : big) }) };
  session.selected = null;
  session.update();
}

function upload(target) {
  const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif" });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    const name = `${foundry.utils.randomID(6)}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const done = await Picker().upload("data", uploadFolder(), new File([file], name, { type: file.type }), {}, { notify: false }).catch(() => null);
    if (done?.path) await useFile(target, done.path);
    else ui.notifications.error("That picture couldn't be uploaded. A GM may need to log in once to set up the folder.");
  });
  input.click();
}

const ACTIONS = {
  show: (a) => { session.tab = a; session.tool = null; session.update(); },
  pick: (a) => { session.tool = { type: "place", item: makeItem(a) }; session.selected = null; session.update(); },
  tool: (a) => { session.tool = session.tool?.type === a ? null : { type: a }; session.selectedWall = null; session.update(); },
  turn: () => session.turn(), remove: () => session.remove(), undo: () => session.undo(), redo: () => session.redo(),
  scale: (a) => {
    const i = session.decor().items[session.selected], f = Number(a), size = (n) => Math.round(n * f * 100) / 100;
    if (!i || Math.min(size(i.w), size(i.h)) < 0.2 || Math.max(size(i.w), size(i.h)) > 12) return;
    return session.change({ w: size(i.w), h: size(i.h), x: i.x - (size(i.w) - i.w) / 2, y: i.y - (size(i.h) - i.h) / 2 });
  },
  order: (a) => {
    const all = session.decor().items, zs = Object.values(all).map((i) => i.z), up = Number(a) > 0;
    return session.change({ z: Math.max(-40, Math.min(900, up ? Math.max(...zs) + 1 : Math.min(...zs) - 1)) });
  },
  copy: () => {
    const i = session.decor().items[session.selected];
    if (i) { session.tool = { type: "place", item: { ...i } }; session.selected = null; session.update(); }
  },
  plain: () => session.change({ tint: "#ffffff" }),
  floor: (a, part) => session.edit(`floors.${part}`, { art: a, src: null, tint: session.decor().floors[part].tint }),
  upload: (a) => upload(a),
  browse: (a) => new (Picker())({ type: a === "sound" ? "audio" : "image", current: a === "sound" ? "" : uploadFolder(), callback: (path) => useFile(a, path) }).render({ force: true }),
  silence: () => session.edit("sound", false),
  reset: async () => {
    const yes = await foundry.applications.api.DialogV2.confirm({ window: { title: "Reset room" }, content: "<p>Put this room back to how it started? Stashes keep everything in them, and you can undo this.</p>" });
    if (yes) { session.selected = session.selectedWall = null; await session.edit("", null); }
  },
  done: () => closeEditor(),
};

const FIELDS = {
  tint: (v) => session.change({ tint: v }),
  "floor-tint": (v, part) => session.edit(`floors.${part}`, { ...session.decor().floors[part], tint: v }),
  name: (v) => v.trim() && roomActor(session.room).update({ name: v.trim() }),
  "light-color": (v) => session.edit("light", { ...session.decor().light, color: v }),
  "light-level": (v) => session.edit("light", { ...session.decor().light, level: Number(v) }),
  volume: (v) => session.edit("sound", { ...session.decor().sound, volume: Number(v) }),
  guest: (v, id) => setGuest(game.actors.get(ownerIdOf(session.room)), id, v || false),
};

function makeEditor() {
  return class HomeEditor extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "personal-space-editor", classes: ["personal-space", "ps-editor"], position: { width: 380, height: 640 },
      window: { title: "Home Editor", icon: "fa-solid fa-paint-roller", resizable: true },
      actions: Object.fromEntries(Object.entries(ACTIONS).map(([name, fn]) => [name, (_e, t) => fn(t.dataset.arg, t.dataset.part)])),
    };

    get title() { return `Home Editor: ${roomActor(session.room)?.name ?? ""}`; }

    async _renderHTML() {
      const decor = session.decor(), body = { furniture: furnitureTab, floors: floorsTab, walls: wallsTab, room: roomTab }[session.tab](decor);
      return `<div class="ps-row ps-tabs">${Object.entries(TABS).map(([id, [icon, label]]) => btn("show", icon, label, { arg: id, on: session.tab === id })).join("")}</div>
        <div class="ps-body">${body}</div>
        <div class="ps-row ps-foot">${btn("undo", "fa-rotate-left", "Undo", { off: !session.history.canUndo })}${btn("redo", "fa-rotate-right", "Redo", { off: !session.history.canRedo })}${btn("reset", "fa-broom", "Reset")}${btn("done", "fa-check", "Done")}</div>`;
    }

    _replaceHTML(html, content) {
      const top = content.querySelector(".ps-scroll")?.scrollTop ?? 0;
      content.innerHTML = html;
      const list = content.querySelector(".ps-scroll");
      if (list) list.scrollTop = top;
      for (const el of content.querySelectorAll("[data-field]")) el.addEventListener("change", () => FIELDS[el.dataset.field](el.value, el.dataset.part));
    }

    _onClose(options) { super._onClose(options); stopTool(); session.room = null; app = null; }
  };
}

export async function openEditor(roomKey) {
  if (!mayEdit(roomKey)) return ui.notifications.warn("You can't decorate this room.");
  if (session.room !== roomKey) Object.assign(session, { room: roomKey, tool: null, selected: null, selectedWall: null, history: makeHistory() });
  const scene = homeScene();
  if (canvas.scene?.id !== scene?.id) await scene.view();
  app ??= new (makeEditor())();
  await app.render({ force: true });
  startTool(session);
}

export const closeEditor = () => app?.close();

/** Keep up with changes: close if this room is no longer ours, otherwise show the latest. */
export function refreshEditor() {
  if (!app?.rendered || !session.room) return;
  if (!mayEdit(session.room)) { closeEditor(); return; }
  if (app.element?.contains(document.activeElement) && document.activeElement.matches("input[type='text']")) return;
  session.update();
}

/** A player's crawler walked into another room, so the editor goes with them. */
export function followToken(token) {
  if (game.user.isGM || !app?.rendered || !token.isOwner) return;
  const room = roomAt(homeScene(), token);
  if (!room || room === session.room) return;
  if (mayEdit(room)) openEditor(room); else closeEditor();
}
