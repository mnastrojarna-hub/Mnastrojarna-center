/** Q26-14a/b: `výkres … řez ano` (řez osou / středem dílu) a jednoznačný zápis souřadnicí `řez XZ Y=-7`. */
import { describe, expect, it } from "vitest";
import { coded, runReal, texts } from "./real-run";

// hranol Y −60…0 (rovina Y = 0 leží na ploše – řez „XZ odsazení 0“ by těleso minul)
const HRANOL = "nový díl Hranol\nskica XZ: obdélník 40 30 v 0 15\nvysunout 60";

describe("Q26-14a výkres … řez ano", () => {
  it("díl mimo počátek: řez středem dílu, žádná chyba zápisu, v přísném režimu bez STOP", async () => {
    const r = await runReal(`${HRANOL}\npřísně kromě drawing.warning,drawing.overlap\nvýkres A3 pohledy přední,horní řez ano skryté ne osy ano promítání E\nvýkres stav`);
    expect(coded(r).filter((c) => /parse\.error|section/.test(c)), texts(r).join("\n")).toEqual([]);
    expect(r.stopped).toBeUndefined();
    const all = texts(r).join("\n");
    expect(all).toMatch(/řez XZ odsazení 30 \(rovina Y = -30\) – středem dílu \(řez ano\)/);
  }, 120_000);
  it("rotační díl: řez osou válce", async () => {
    const r = await runReal("nový díl Cep\nválec 20 40 v 50 12 0\nvýkres A3 pohledy přední,horní řez ano poloviční\nvýkres stav");
    expect(coded(r).filter((c) => /parse\.error|section/.test(c)), texts(r).join("\n")).toEqual([]);
    expect(texts(r).join("\n")).toMatch(/řez XZ odsazení -12 \(rovina Y = 12\) – osou dílu \(řez ano\) \(poloviční\)/);
  }, 120_000);
});

describe("Q26-14b řez souřadnicí roviny", () => {
  it("`řez XZ Y=-20` = rovina Y = −20 bez varování i v přísném režimu; starší zápis radí oba platné tvary", async () => {
    const r = await runReal(`${HRANOL}\npřísně kromě drawing.warning,drawing.overlap\nvýkres A3 pohledy přední,horní řez XZ Y=-20\nvýkres stav`);
    expect(coded(r).filter((c) => /parse\.error|section/.test(c)), texts(r).join("\n")).toEqual([]);
    expect(r.stopped).toBeUndefined();
    expect(texts(r).join("\n")).toMatch(/řez XZ odsazení 20 \(rovina Y = -20\)/);
    // výslovná souřadnice mimo těleso se nikdy nevykládá postaru – je to řez mimo těleso
    const miss = await runReal(`${HRANOL}\nvýkres A3 pohledy přední,horní řez XZ Y=20`);
    expect(coded(miss).filter((c) => /section/.test(c))).toEqual(["L4 error drawing.section-miss"]);
    const old = await runReal(`${HRANOL}\nvýkres A3 pohledy přední,horní řez XZ odsazení -20`);
    const w = old.entries.find((e) => e.code === "drawing.section-legacy");
    expect(w?.text).toMatch(/výkres řez XZ odsazení 20 \(nebo souřadnicí: výkres řez XZ Y=-20\)/);
  }, 120_000);
  it("souřadnice na jiné ose než kolmé k rovině = chyba zápisu s platným tvarem", async () => {
    const r = await runReal(`${HRANOL}\nvýkres A3 pohledy přední řez XZ X=5`);
    const e = r.entries.find((x) => x.code === "parse.error");
    expect(e?.text).toMatch(/řez XZ Y=10/);
  }, 120_000);
});
