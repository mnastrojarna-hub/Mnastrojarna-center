import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import type { Entry } from "../engine/protocol-types";
import type { CadDoc } from "../types";
import { briefMaterials } from "../w25a21f/brief-material";
import { briefRepeats } from "../w26m1/pocet-prvku";
import { sheetRepairs } from "../w28agenti/repair";
import { byFit, faceFit, ownFitKey } from "./fit-of-face";

describe("uložení patří ploše", () => {
  const cyl = (face: number) => ({ face, r: 10, ext: true });
  const mark = (index: number, tol: string) => ({ id: `t${index}`, kind: "functional", tol, face: { index }, geom: { t: "cyl", r: 10 }, rev: "r1" });
  const doc = { functional: [mark(1, "k6"), mark(5, "h6")] } as unknown as Pick<CadDoc, "functional">;
  it("stejný průměr s různým uložením = dvě kóty, stejné uložení = jedna", () => {
    expect(byFit(doc, [cyl(1), cyl(5)], "r1").map((g) => g.fit)).toEqual(["k6", "h6"]);
    expect(byFit({ functional: undefined } as never, [cyl(1), cyl(5)])).toHaveLength(1);
  });
  it("značka z jiné revize modelu neplatí", () => expect(faceFit(doc, cyl(1), "r2")).toBeUndefined());
  it("klíč vlastní kóty úseku", () => expect([ownFitKey("dia:20#2!"), ownFitKey("dia:20"), ownFitKey(undefined)]).toEqual(["dia:20#2!", "", ""]));
});

describe("kontroly kolem věty", () => {
  it("„délka 120 s drážkou“ není 120 drážek", () => {
    expect(briefRepeats(["Hřídel Ø30 délka 120 s drážkou pro pero"])).toEqual([]);
    expect(briefRepeats(["Kolo se 6 drážkami"]).map((x) => x.n)).toEqual([6]);
  });
  it("označení materiálu: ložisková ocel, litina, plast", () => expect(briefMaterials(["kolík 100Cr6", "těleso EN-GJL-250", "deska z POM"])).toEqual(["100Cr6", "EN-GJL-250", "POM"]));
  it("výkres smazat návrhy ve třech jazycích", () => {
    for (const t of ["výkres smazat návrhy", "drawing delete proposals", "zeichnung löschen vorschläge"]) {
      const p = parseAgentText(t);
      expect(p.errors, t).toEqual([]);
      expect(p.ops[0], t).toMatchObject({ cmd: { k: "del", targets: "proposals" } });
    }
  });
  it("chybějící tolerance polohy kolíků se jen označí „?“, hodnota se nevymyslí", () => {
    const e = { line: 1, level: "warn", code: "drawing.dim-untoleranced-functional", text: "x", data: { ask: ["a5", "a7; nový"] } } as unknown as Entry;
    expect(sheetRepairs([e], new Set()).map((r) => r.command)).toEqual(["kóta a5 doplní zákazník poloha"]);
    expect(sheetRepairs([{ ...e, data: {} } as Entry], new Set())).toEqual([]);
  });
});
