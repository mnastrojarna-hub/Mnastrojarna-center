/** Fronta 24. 12.: `měřit těleso` v sestavě – chyba radí přesný platný příkaz se skutečným názvem komponenty. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal, texts } from "./real-run";

describe("měřit těleso v sestavě", () => {
  it('hláška jmenuje příkaz měřit "<komponenta>":těleso a ten projde', async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Druhá"\nkvádr 9 9 9\nnový díl "Zkušební deska"\nkvádr 40 30 10\nnová sestava "Celek"\nvložit "Zkušební deska" ukotvit\nvložit "Druhá" v 0 0 50\nměřit těleso', {}, ws);
    const e = r.entries.find((x) => x.level === "error");
    expect(e?.text, texts(r).join("\n")).toMatch(/měřit "Zkušební deska":těleso – komponenty: Zkušební deska, Druhá; .*stav/);
    const cmd = /(měřit "[^"]+":těleso)/.exec(e!.text)![1];
    const ok = await runReal(cmd, {}, ws);
    expect(ok.entries.filter((x) => x.level === "error"), texts(ok).join("\n")).toEqual([]);
    expect(texts(ok).join("\n") + ok.entries.map((x) => x.detail ?? "").join("\n")).toMatch(/40|12000|12 000/);
  }, 180_000);
  it("stejně pojmenované komponenty: rada dá jednoznačný odkaz #1, ne příkaz, který vzápětí selže", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Deska"\nkvádr 40 30 10\nnová sestava "Celek"\nvložit "Deska" ukotvit\nvložit "Deska" v 0 0 50\nměřit těleso', {}, ws);
    const cmd = /(měřit #1:těleso)/.exec(r.entries.find((x) => x.level === "error")!.text)?.[1];
    expect(cmd, texts(r).join("\n")).toBeTruthy();
    expect((await runReal(cmd!, {}, ws)).entries.filter((x) => x.level === "error")).toEqual([]);
  }, 180_000);
  it("jediná komponenta: měří se rovnou, popisek ji jmenuje (vlna 27)", async () => {
    const r = await runReal('nový díl "Zkušební deska"\nkvádr 40 30 10\nnová sestava "Celek"\nvložit "Zkušební deska" ukotvit\nměřit těleso\nměřit F1');
    expect(r.entries.filter((x) => x.level === "error"), texts(r).join("\n")).toEqual([]);
    const all = texts(r).join("\n") + r.entries.map((x) => x.detail ?? "").join("\n");
    expect(all).toMatch(/Zkušební deska/);
    expect(all).toMatch(/Zkušební deska:F1/);
  }, 180_000);
});
