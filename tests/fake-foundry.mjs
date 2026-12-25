/** A small stand-in for the parts of Foundry the module uses. */
let n = 0;
const get = (o, p) => p.split(".").reduce((v, k) => v?.[k], o);
function set(o, p, v) {
  const ks = p.split("."), last = ks.pop();
  for (const k of ks) o = o[k] ??= {};
  if (last.startsWith("-=")) delete o[last.slice(2)]; else o[last] = v;
}
export class Doc {
  constructor(data, parent, name) {
    Object.assign(this, structuredClone(data)); this.id = data._id ?? `id${++n}`; this.flags ??= {}; this.parent = parent; this.documentName = name;
  }
  get uuid() { return `${this.documentName}.${this.id}`; }
  getFlag(s, k) { return get(this.flags, `${s}.${k}`); }
  async setFlag(s, k, v) { set(this.flags, `${s}.${k}`, v); return this; }
  async unsetFlag(s, k) { delete this.flags[s]?.[k]; return this; }
  async update(d) { for (const [k, v] of Object.entries(d)) set(this, k, v); return this; }
  async move(to) { Object.assign(this, { x: to.x, y: to.y }); return true; }
  testUserPermission(u) { return u.isGM || (this.ownership?.[u.id] ?? 0) >= 3; }
  get isOwner() { return this.testUserPermission(game.user); }
}
const coll = (items = []) => Object.assign(items, { get: (id) => items.find((i) => i.id === id) });
const KINDS = { Wall: "walls", Tile: "tiles", AmbientLight: "lights", Region: "regions", Drawing: "drawings", AmbientSound: "sounds", Token: "tokens" };
export class FakeScene extends Doc {
  constructor(d) { super(d, null, "Scene"); for (const k of Object.values(KINDS)) this[k] = coll(); }
  async createEmbeddedDocuments(t, ds) { this.writes = (this.writes ?? 0) + ds.length; const made = ds.map((d) => new Doc(d, this, t)); this[KINDS[t]].push(...made); return made; }
  async updateEmbeddedDocuments(t, ds) { this.writes = (this.writes ?? 0) + ds.length; for (const { _id, ...d } of ds) await this[KINDS[t]].get(_id).update(d); }
  async deleteEmbeddedDocuments(t, ids) { this.writes = (this.writes ?? 0) + ids.length; this[KINDS[t]] = coll(this[KINDS[t]].filter((d) => !ids.includes(d.id))); }
  async view() { game.viewed = this.id; }
}
export function setup({ gmOnline = true, as = "gm" } = {}) {
  const users = coll([{ id: "gm", isGM: true, active: gmOnline }, { id: "p1", isGM: false, active: true }, { id: "p2", isGM: false, active: true }]);
  users.activeGM = gmOnline ? users[0] : null;
  const settings = { open: true };
  globalThis.game = {
    user: users.get(as), users, actors: coll(), scenes: coll(), sent: [], notices: [],
    settings: { get: (_s, k) => settings[k], set: async (_s, k, v) => { settings[k] = v; } },
    socket: { emit: (_c, m) => game.sent.push(m), on() {} },
  };
  const note = (m) => game.notices.push(m);
  globalThis.ui = { notifications: { info: note, warn: note, error: note } };
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER: 2, OWNER: 3 } };
  globalThis.Actor = { create: async (d) => { const a = new Doc(d, null, "Actor"); game.actors.push(a); return a; } };
  globalThis.Scene = { create: async (d) => { const s = new FakeScene(d); game.scenes.push(s); return s; } };
}
export function crawler(id, name, owner) {
  const a = new Doc({ _id: id, name, type: "crawler", ownership: { default: 0, [owner]: 3 }, flags: { crawlspace: { inParty: true } } }, null, "Actor");
  a.getTokenDocument = async (d) => ({ toObject: () => ({ name, actorId: id, ...d }) });
  game.actors.push(a); return a;
}
export async function townWith(actor) {
  const s = await Scene.create({ _id: "town", name: "Town", active: true });
  game.scenes.active = s;
  const [t] = await s.createEmbeddedDocuments("Token", [{ actorId: actor.id, x: 700, y: 800, hidden: false }]);
  return { s, t };
}
