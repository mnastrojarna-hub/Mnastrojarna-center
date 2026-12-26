/** Fronta 24. 12.: `2d tisk … png` bez prohlížeče – chyba říká platnou náhradu (tisk pdf / tisk svg) a ta projde. */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";

describe("2d tisk png bez prohlížeče", () => {
  it("hláška radí tisk svg / pdf; poradený příkaz soubor vyrobí", async () => {
    const d = await applyDraftText(emptyDraftDoc("Tisk"), "obdélník 0,0 @100,50");
    const png = await applyDraftText(d.doc, "tisk mono png dpi 65 název Zkouska");
    const e = png.log.find((l) => l.startsWith("✗"));
    expect(e, png.log.join("\n")).toMatch(/bez prohlížeče tiskněte vektorově: tisk pdf nebo tisk svg/);
    const svg = await applyDraftText(d.doc, "tisk svg mono název Zkouska");
    expect(svg.log.filter((l) => l.startsWith("✗")), svg.log.join("\n")).toEqual([]);
    expect((svg.results.at(-1)?.data?.file as { name?: string } | undefined)?.name).toBe("Zkouska.svg");
  });
  it("rozvržení nastavit X bez rozvržení: hláška radí založení a poradený příkaz projde", async () => {
    const d = await applyDraftText(emptyDraftDoc("List"), "obdélník 0,0 @100,50");
    const a = await applyDraftText(d.doc, "rozvržení nastavit K01");
    const e = a.log.find((l) => l.startsWith("✗"));
    expect(e, a.log.join("\n")).toMatch(/založte je: rozvržení nové K01 A3/);
    const b = await applyDraftText(d.doc, "rozvržení nové K01 A3; rozvržení nastavit K01");
    expect(b.log.filter((l) => l.startsWith("✗")), b.log.join("\n")).toEqual([]);
  });
});
