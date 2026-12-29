/** Vlna 27 (starší hlášení): chyba kóty u soustředných kružnic dá hotový příkaz s poloměrem a ten projde. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReal, texts } from "../w26drobnosti/real-run";

describe("kóta průměru v bodě s více kružnicemi", () => {
  it("rada obsahuje celý příkaz pro každý poloměr", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Kruh"\nkvádr 100 50 12\nválec 10 5 v 55 25 0 odebrat\nválec 5,1 20 v 55 25 0 odebrat\nvýkres A4 pohledy přední,spodní\nvýkres kóta průměr pohled spodní střed 55 -25', {}, ws);
    const e = r.entries.find((x) => x.level === "error");
    const cmds = [...(e?.text ?? "").matchAll(/výkres kóta průměr pohled spodní střed 55 [−-]25 r [\d,]+/g)].map((m) => m[0]);
    expect(cmds, texts(r).join("\n")).toHaveLength(2);
    const ok = await runReal(cmds[0], {}, ws);
    expect(ok.entries.filter((x) => x.level === "error"), texts(ok).join("\n")).toEqual([]);
    expect(texts(ok).join("\n")).toMatch(/Ø5,1/);
  }, 180_000);
});
