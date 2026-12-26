/**
 * Vlna 26 N21-01: pohled, řez a detail 2:1 z vlastního PDF se spárují s modelem po jednom; nespárovaný pohled je NESPÁROVÁNO
 * s nabídkou ručního přiřazení (`předloha pohled 1.2 = řez XZ`), ne „CHYBÍ“.
 */
import { describe, expect, it } from "vitest";
import { texts } from "../w26drobnosti/real-run";
import { parseReferenceLine } from "../reference/parse";
import { labelName, stdScale, VIEW_LABEL } from "./ref-views";
import { runPdf } from "./pdf-run";

const PART = `nový díl "Kostka"
kvádr 100 60 30 v 0 0 0
díra průchozí 8 v 25 30
díra 30 hloubka 12 v 25 30
díra 20 hloubka 18 v 70 30
materiál 1.0503`;
const SHEET = `${PART}
výkres A2 měřítko 1:1 pohledy přední,horní řez XZ odsazení -30
výkres dokótovat
výkres detail řez v 25 20 poloměr 16 měřítko 2:1
výkres kóta svisle pohled řez 10 18 10 30
výkres kóta vodorovně pohled řez 60 12 80 12
výkres kóta vodorovně pohled detail B 21 18 29 18
výkres export pdf`;
let pdf: Uint8Array | undefined;
const sheetPdf = async () => (pdf ??= Object.entries((await runPdf(SHEET)).out).find(([n]) => /\.pdf$/.test(n))![1]);

describe("N21-01 párování pohledů předlohy", () => {
  it("popisky a měřítka pohledů", () => {
    for (const s of ["A-A", "A–A (1:2)", "A (2:1)", "DETAIL B M 2:1", "ŘEZ A-A M 2:1", "ŘEZ A-A", "NÁRYS"]) expect(VIEW_LABEL.test(s), s).toBe(true);
    for (const s of ["A", "12", "MATERIÁL", "DETAILNÍ POPIS", "1:2"]) expect(VIEW_LABEL.test(s), s).toBe(false);
    expect(labelName("A–A (1:2)")).toBe("A-A");
    expect(stdScale(2.002)).toBe(2);
    expect(stdScale(1.37)).toBeUndefined();
  });
  it("příkaz ručního přiřazení (cs / en / de)", () => {
    const p = (s: string) => parseReferenceLine(s) as never as Record<string, unknown>;
    expect(p("předloha pohled 1.2 = řez A-A")).toMatchObject({ kind: "assign", refView: "1.2", docSection: "A-A" });
    expect(p("reference view 1.2 = section XZ Y=-7,5")).toMatchObject({ kind: "assign", to: { section: { plane: "XZ", coord: -7.5 } } });
    expect(p("předloha pohled 1.2 = řez XZ odsazení 7")).toMatchObject({ to: { section: { plane: "XZ", coord: -7 } } });
    expect(p("předloha pohled 1.3 = detail horní 2:1")).toMatchObject({ to: { view: "top", detail: true, scale: 2 } });
    expect(p("předloha pohled 1.3 = nic")).toMatchObject({ to: { none: true } });
    expect(() => p("předloha pohled 1.3 =")).toThrow(/řez XZ/);
    expect(() => p("předloha pohled 1.3 = řez XZ X=3")).toThrow();
  });
  it("pohledy, řez A-A a detail B (2:1) se spárují všechny, 9 kót ✓ a protokol bez NESPÁROVÁNO", async () => {
    const b = await runPdf(`${PART}\npředloha "p.pdf"\npředloha výtah pohledy\npředloha kontrola kót\npředloha soupis\npředloha kontrolní výkres\npředloha protokol`, { "p.pdf": await sheetPdf() });
    const all = texts(b.r).join("\n");
    expect(all).toMatch(/pohled 1\.3 B: .*2:1 vlastní měřítko pohledu/);
    // obrys desky se značkami řezu a popisem díry vedle něj není tabulka – dřív z pohledu zbyly jen kružnice (30 × 30)
    expect(all).toMatch(/pohled 1\.4: 1\d\d × 60 mm/);
    expect(all).toMatch(/1\.2 A-A × model \(pohled řez XZ \(Y = 30\)\): 2 ✓, 0 ✗/);
    expect(all).toMatch(/1\.3 B × model \(pohled detail z řez XZ \(Y = 30\)\): 1 ✓, 0 ✗/);
    expect(all).toMatch(/celkem: 9 ✓, 0 ✗, 0 bez bodu v modelu, 4 nekontrolováno \(4 pohledů\)/);
    expect(all).toMatch(/kontrolní výkres „Kontrolní výkres“: 9 z 13 kót/);
    expect(all).not.toMatch(/NESPÁROVÁNO|reference\.source-conflict/);
  }, 300_000);
  it("jiný model: kóty nespárovaného pohledu jsou NESPÁROVÁNO (ne CHYBÍ), ruční přiřazení je změří", async () => {
    // model bez děr, jiný tvar – žádný pohled předlohy mu neodpovídá
    const M = 'nový díl "Jiný"\nválec 24 200 v 0 0 0\npředloha "p.pdf"\npředloha soupis';
    const b = await runPdf(`${M}\npředloha protokol\npředloha kontrolní výkres`, { "p.pdf": await sheetPdf() });
    const all = texts(b.r).join("\n");
    expect(all).toMatch(/NESPÁROVÁNO 1\d/);
    expect(all).not.toMatch(/P\d+ kóta .* – CHYBÍ/);
    expect(all).toMatch(/nespárované pohledy předlohy: .*1\.2 A-A.*předloha pohled 1\.\d = přední/);
    const c = await runPdf(`${PART.replace("100 60 30", "120 60 30")}\npředloha "p.pdf"\npředloha soupis\npředloha pohled 1.1 = přední\npředloha pohled 1.3 = detail řez XZ Y=30\npředloha kontrola kót 1.1\npředloha pohled 1.4 = nic\npředloha protokol`, { "p.pdf": await sheetPdf() });
    const t = texts(c.r).join("\n");
    expect(t).toMatch(/✓ pohled předlohy 1\.1 = přední: předloha pokryta modelem|pohled předlohy 1\.1 = přední: předloha pokryta/);
    expect(t).toMatch(/pohled předlohy 1\.3 = detail z řez XZ \(Y = 30\): předloha pokryta modelem (?:100|9\d[\d.,]*) %/);
    expect(t).toMatch(/pohled předlohy 1\.4 se s modelem neporovnává/);
  }, 300_000);
});
