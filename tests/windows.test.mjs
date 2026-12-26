import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("no button uses an action name Foundry keeps for itself", () => {
  // Foundry's windows handle these before looking at our own actions, so a button with one of these names does nothing.
  const reserved = ["close", "tab", "toggleControls", "minimize", "maximize", "attach", "detach"];
  for (const file of ["editor.js", "panel.js"]) {
    const code = readFileSync(new URL(`../scripts/${file}`, import.meta.url), "utf8");
    const used = [...code.matchAll(/(?:btn|button)\("(\w+)"|data-action="(\w+)"/g)].map((m) => m[1] ?? m[2]);
    assert.ok(used.length > 3);
    assert.deepEqual(used.filter((a) => reserved.includes(a)), [], file);
  }
});
