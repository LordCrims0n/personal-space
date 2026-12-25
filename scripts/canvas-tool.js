import { GRID } from "./layout.js";
import { homeScene, roomRect } from "./sync.js";
import { artPath } from "./catalog.js";
import { clampItem, hitTest, nearestWall, snap } from "./decor.js";

/**
 * Mouse and keyboard on the map while the editor is open. `editor` provides room, tab, tool, selected, selectedWall,
 * decor(), select(), selectWall(), place(), moveTo(), addWall(), turn(), remove(), undo(), redo() and cancel().
 */
let editor = null, layer = null, drag = null, off = [];

const board = () => canvas.app?.view ?? canvas.app?.canvas;
const onHome = () => canvas.ready && canvas.scene?.id === homeScene()?.id;
const isTyping = (e) => e.target?.closest?.("input, textarea, select, [contenteditable='true']");

/** Mouse position in squares from the room's corner. */
function toRoom(event) {
  const rect = roomRect(homeScene(), editor.room), p = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  const at = { x: p.x / GRID - rect.x, y: p.y / GRID - rect.y };
  return { ...at, inside: at.x >= -0.3 && at.y >= -0.3 && at.x <= rect.w + 0.3 && at.y <= rect.h + 0.3, rect };
}
const claim = (event) => { event.preventDefault(); event.stopImmediatePropagation(); };
const snapPoint = (p, free) => ({ x: snap(p.x, free), y: snap(p.y, free) });

function down(event) {
  if (!editor || event.button !== 0 || event.target !== board() || !onHome()) return;
  const p = toRoom(event);
  if (!p.inside) return;
  claim(event);
  const { tab, tool } = editor;
  if (tool?.type === "place") {
    const t = tool.item;
    return editor.place(clampItem({ ...t, x: snap(p.x - t.w / 2, event.shiftKey), y: snap(p.y - t.h / 2, event.shiftKey) }, p.rect));
  }
  if (tool?.type === "wall" || tool?.type === "door") {
    drag = { wall: true, from: snapPoint(p, false), to: snapPoint(p, false) };
  } else if (tab === "walls") editor.selectWall(nearestWall(editor.decor().walls, p));
  else {
    const id = hitTest(editor.decor().items, p);
    editor.select(id);
    if (id) { const item = editor.decor().items[id]; drag = { id, item, dx: p.x - item.x, dy: p.y - item.y, at: null }; }
  }
  draw();
}

function move(event) {
  if (!editor || !onHome()) return;
  if (!drag) {
    if (editor.tool?.type === "place" && event.target === board()) { hover = { ...toRoom(event), free: event.shiftKey }; draw(); }
    return;
  }
  claim(event);
  const p = toRoom(event);
  if (drag.wall) {
    const to = snapPoint(p, false), { from } = drag;
    drag.to = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  } else drag.at = clampItem({ ...drag.item, x: snap(p.x - drag.dx, event.shiftKey), y: snap(p.y - drag.dy, event.shiftKey) }, p.rect);
  draw();
}
let hover = null;

function up(event) {
  if (!editor || !drag) return;
  claim(event);
  const done = drag;
  drag = null;
  if (done.wall) {
    const keep = (v, max) => Math.min(max, Math.max(0, v)), { w, h } = roomRect(homeScene(), editor.room);
    const c = [keep(done.from.x, w), keep(done.from.y, h), keep(done.to.x, w), keep(done.to.y, h)];
    if (c[0] !== c[2] || c[1] !== c[3]) editor.addWall(c, editor.tool.type === "door");
  } else if (done.at && (done.at.x !== done.item.x || done.at.y !== done.item.y)) editor.moveTo(done.id, done.at);
  draw();
}

function key(event) {
  if (!editor || !onHome() || isTyping(event)) return;
  const k = event.key.toLowerCase(), ctrl = event.ctrlKey || event.metaKey;
  const action = ctrl ? (k === "z" ? (event.shiftKey ? "redo" : "undo") : k === "y" ? "redo" : null)
    : k === "r" ? "turn" : k === "delete" || k === "backspace" ? "remove" : k === "escape" ? "cancel" : null;
  if (!action) return;
  claim(event);
  editor[action]();
}

/** Outlines, and a see-through copy of whatever is being placed or dragged. */
function draw() {
  layer?.destroy({ children: true });
  layer = null;
  if (!editor || !onHome()) return;
  const rect = roomRect(homeScene(), editor.room);
  if (!rect) return;
  layer = canvas.stage.addChild(new PIXI.Container());
  layer.eventMode = "none";
  layer.position.set(rect.x * GRID, rect.y * GRID);
  const lines = layer.addChild(new PIXI.Graphics());
  lines.lineStyle(4, 0xe0a040, 0.8).drawRect(0, 0, rect.w * GRID, rect.h * GRID);

  const decor = editor.decor();
  const outline = (i, color) => {
    const box = layer.addChild(new PIXI.Graphics());
    box.lineStyle(4, color, 1).drawRect((-i.w * GRID) / 2, (-i.h * GRID) / 2, i.w * GRID, i.h * GRID);
    box.position.set((i.x + i.w / 2) * GRID, (i.y + i.h / 2) * GRID);
    box.angle = i.rot;
  };
  const ghost = (i) => {
    const s = layer.addChild(PIXI.Sprite.from(i.src || artPath(i.art)));
    s.anchor.set(0.5); s.width = i.w * GRID; s.height = i.h * GRID; s.alpha = 0.6; s.angle = i.rot; s.tint = i.tint;
    s.position.set((i.x + i.w / 2) * GRID, (i.y + i.h / 2) * GRID);
    outline(i, 0x66ddff);
  };
  if (editor.tab === "walls") for (const [id, wall] of Object.entries(decor.walls)) {
    const [a, b, c, d] = wall.c.map((n) => n * GRID);
    lines.lineStyle(10, id === editor.selectedWall ? 0x66ddff : wall.door ? 0xb07ae0 : 0xffffff, 0.8).moveTo(a, b).lineTo(c, d);
  }
  if (drag?.wall) lines.lineStyle(10, 0x66ddff, 1).moveTo(drag.from.x * GRID, drag.from.y * GRID).lineTo(drag.to.x * GRID, drag.to.y * GRID);
  else if (drag?.at) ghost(drag.at);
  else if (editor.tool?.type === "place" && hover?.inside) {
    const t = editor.tool.item;
    ghost(clampItem({ ...t, x: snap(hover.x - t.w / 2, hover.free), y: snap(hover.y - t.h / 2, hover.free) }, rect));
  } else if (decor.items[editor.selected]) outline(decor.items[editor.selected], 0x66ddff);
}

export function startTool(session) {
  stopTool();
  editor = session;
  for (const [type, fn] of [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["keydown", key]]) {
    window.addEventListener(type, fn, true);
    off.push(() => window.removeEventListener(type, fn, true));
  }
  draw();
}

export function stopTool() {
  off.forEach((fn) => fn());
  off = []; editor = null; drag = null; hover = null;
  draw();
}

export const redraw = draw;
