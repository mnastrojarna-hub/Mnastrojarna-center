/** Vlna 26 N21-03: limity poznámek a odkazů 2D dokumentu platí pro list – 7 rozvržení po 3 poznámkách projde, 6 na jednom ne. */
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../draft/agent";
import { draftNotesAudit, draftNotesLine } from "../draft/agent-notes";
import type { CadDoc } from "../types";

const PART = { app: "mnastrojarna-cad" as const, version: 2 as const, name: "Díl", material: "ocel", features: [] } as CadDoc;
const run = async (lines: string[]) => {
  const r = await applyDraftText(PART, lines.map((l) => l.replace(/^2d /, "")).join("; "));
  return { doc: r.newDoc ?? r.doc ?? PART, log: r.log.join("\n") };
};
const NOTES = ["Brousit čela", "Leštit dutinu", "Pár s víkem"];
const layout = (i: number) => [`2d rozvržení nové "List ${i}" ${["A4", "A3", "A2"][i % 3]}`, ...NOTES.map((n, k) => `2d text 40,${120 + 8 * k} 3 0 "${n} ${i}"`)];

describe("N21-03 limity po listech", () => {
  it("7 rozvržení po 3 poznámkách (21 řádků v projektu) → bez limitu", async () => {
    const { doc, log } = await run(['2d nový "Sada"', "2d obdélník 0,0 100,60", ...Array.from({ length: 7 }, (_, i) => layout(i + 1)).flat()]);
    expect(log).not.toMatch(/✗/);
    expect(doc.draft!.layouts).toHaveLength(7);
    expect(draftNotesAudit(doc.draft!).filter((f) => f.count)).toEqual([]);
    expect(draftNotesLine(doc.draft!)).toMatch(/3\/5 řádků \(nejvíc list „List \d“, limit platí pro každý list\)/);
  });
  it("6 řádků na jednom listu se dál odmítne a hláška list pojmenuje", async () => {
    const { log } = await run(['2d nový "Jeden"', "2d obdélník 0,0 100,60", ...layout(1), ...["Lapovat", "Brousit pár", "Bez děr"].map((n, k) => `2d text 40,${160 + 8 * k} 3 0 "${n}"`)]);
    expect(log).toMatch(/✗.*list „List 1“ by měl 6 řádků volného textu \(nejvýš 5 na listu\)/);
  });
  it("text modelu se počítá na každém listu, který ho ve výřezu ukazuje – limit nejde obejít prostorem modelu", async () => {
    const model = ["Lapovat", "Brousit pár", "Bez děr"].map((n, k) => `2d text 10,${10 + 8 * k} 3 0 "${n}"`);
    const { log } = await run(['2d nový "Model"', "2d obdélník 0,0 100,60", ...model, ...layout(1)]);
    expect(log).toMatch(/✗.*list „List 1“ by měl 6 řádků/);
    const six = [...NOTES, "Lapovat", "Brousit pár", "Bez děr"].map((n, k) => `2d text 10,${10 + 8 * k} 3 0 "${n}"`);
    expect((await run(['2d nový "Bez listu"', ...six])).log).toMatch(/✗.*2D výkres by měl 6 řádků/);
  });
});
