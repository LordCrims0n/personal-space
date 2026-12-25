import { ID, grantPod, partyCrawlers, spaceFor } from "./homes.js";
import { rebuildHome, syncHome } from "./sync.js";
import { inHome } from "./travel.js";
import { request } from "./relay.js";
import { setLocked } from "./doors.js";

const esc = (s) => foundry.utils.escapeHTML(String(s));
const mine = () => partyCrawlers().filter((c) => c.isOwner);
const isOpen = () => game.settings.get(ID, "open");
const button = (action, icon, label, id = "") => `<button type="button" data-action="${action}" data-id="${id}"><i class="fa-solid ${icon}"></i> ${label}</button>`;
const crawlerOf = (target) => game.actors.get(target.dataset.id);

let app = null;

function makePanel() {
  return class PersonalSpacePanel extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "personal-space-panel", classes: ["personal-space"], position: { width: 420 },
      window: { title: "Personal Space", icon: "fa-solid fa-house" },
      actions: {
        toggle: () => game.settings.set(ID, "open", !isOpen()),
        rebuild: async () => { await rebuildHome(); ui.notifications.info("Personal Space rebuilt."); },
        grant: async (_e, t) => { await grantPod(crawlerOf(t)); await syncHome(); refresh(); },
        sheet: (_e, t) => spaceFor(crawlerOf(t))?.sheet.render(true),
        enter: (_e, t) => request("enter", t.dataset.id),
        exit: (_e, t) => request("exit", t.dataset.id),
        lock: async (_e, t) => {
          const c = crawlerOf(t);
          await setLocked(c, !spaceFor(c).getFlag(ID, "locked"));
          refresh();
        },
      },
    };

    async _renderHTML() {
      const gm = game.user.isGM, crawlers = gm ? partyCrawlers() : mine();
      const top = gm
        ? `<div class="ps-row">${button("toggle", isOpen() ? "fa-door-closed" : "fa-door-open", isOpen() ? "Close Personal Space" : "Open Personal Space")}${button("rebuild", "fa-hammer", "Rebuild")}</div>
           <p>${isOpen() ? "Open. Players can enter." : "Closed. Open it when the party reaches a saferoom."}</p>`
        : isOpen() ? "" : "<p>You can only get home from a saferoom.</p>";
      const rows = crawlers.map((c) => {
        const pod = spaceFor(c), locked = pod?.getFlag(ID, "locked"), buttons = [];
        if (!pod) buttons.push(gm ? button("grant", "fa-key", "Give Apartment", c.id) : "<em>No apartment yet</em>");
        else {
          if (inHome(c)) buttons.push(button("exit", "fa-right-from-bracket", "Exit", c.id));
          else if (gm || isOpen()) buttons.push(button("enter", "fa-right-to-bracket", "Enter", c.id));
          buttons.push(button("lock", locked ? "fa-lock" : "fa-lock-open", locked ? "Unlock" : "Lock", c.id));
          buttons.push(button("sheet", "fa-scroll", "Sheet", c.id));
        }
        return `<div class="ps-row ps-crawler"><strong>${esc(c.name)}</strong>${buttons.join("")}</div>`;
      });
      return `${top}${rows.join("") || (gm ? "<p>No crawlers in the party. Add them to the party in CrawlSpace and they'll show up here.</p>" : "<p>Your crawler isn't in the party.</p>")}`;
    }

    _replaceHTML(html, content) { content.innerHTML = html; }
  };
}

export function openPanel() {
  app ??= new (makePanel())();
  return app.render({ force: true });
}

export function refresh() {
  if (app?.rendered) app.render();
}

export function addControl(controls) {
  if (!controls.tokens?.tools) return;
  controls.tokens.tools[ID] = {
    name: ID, title: game.user.isGM ? "Personal Space" : "Enter Personal Space", icon: "fa-solid fa-house",
    order: 100, button: true, visible: game.user.isGM || mine().length > 0, onChange: () => openPanel(),
  };
}
