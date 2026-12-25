import test from "node:test";
import assert from "node:assert/strict";
import { setup, crawler } from "./fake-foundry.mjs";
import { partyCrawlers } from "../scripts/homes.js";

/** Same rules as CrawlSpace's own party list (0.9.9.59). */
function party(...rows) {
  setup();
  for (const [id, flag, owned] of rows) {
    const a = crawler(id, id, "p1"); a.hasPlayerOwner = owned;
    if (flag === undefined) delete a.flags.crawlspace.inParty; else a.flags.crawlspace.inParty = flag;
  }
  return partyCrawlers().map((a) => a.id);
}
test("crawlers added by hand are the party", () => assert.deepEqual(party(["a", true, false], ["b", undefined, true]), ["a"]));
test("with nobody added, players' crawlers are the party", () => assert.deepEqual(party(["a", undefined, true], ["b", undefined, false]), ["a"]));
test("with no players' crawlers either, it's everyone not removed", () => assert.deepEqual(party(["a", undefined, false], ["b", false, false]), ["a"]));
test("removed crawlers are never in the party", () => assert.deepEqual(party(["a", false, true]), []));
