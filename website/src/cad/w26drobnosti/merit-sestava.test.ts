/** Fronta 24. 12.: `měřit těleso` v sestavě – chyba radí přesný platný příkaz se skutečným názvem komponenty. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal, texts } from "./real-run";

describe("měřit těleso v sestavě", () => {
  it('hláška jmenuje příkaz měřit "<komponenta>":těleso a ten projde', async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Zkušební deska"\nkvádr 40 30 10\nnová sestava "Celek"\nvložit "Zkušební deska" ukotvit\nměřit těleso', {}, ws);
    const e = r.entries.find((x) => x.level === "error");
    expect(e?.text, texts(r).join("\n")).toMatch(/měřit "Zkušební deska":těleso – komponenty: Zkušební deska; .*stav/);
    const cmd = /(měřit "[^"]+":těleso)/.exec(e!.text)![1];
    const ok = await runReal(cmd, {}, ws);
    expect(ok.entries.filter((x) => x.level === "error"), texts(ok).join("\n")).toEqual([]);
    expect(texts(ok).join("\n") + ok.entries.map((x) => x.detail ?? "").join("\n")).toMatch(/40|12000|12 000/);
  }, 180_000);
});
