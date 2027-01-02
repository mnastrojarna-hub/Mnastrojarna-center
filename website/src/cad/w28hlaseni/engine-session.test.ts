/** Nálezy z hlášení agenta, který 1. 1. 2027 kreslil motor s převodovkou (zápis čísel, poznámky návrhu, poloviční díry, nápověda). */
import { beforeAll, describe, expect, it } from "vitest";
import { parseAgentText, type AgentOp } from "../agent";
import { parseArgs } from "../cli/args";
import { classifyNote, draftStatus } from "../drawing-notes-rules";
import { holeTable } from "../engine/check";
import type { DText } from "../drawing";
import { drawTitleBlock } from "../title-block";
import { drillsOutward } from "./hole-side";
import { plainNumber, plainNumbers } from "./plain-number";

const errs = (t: string) => parseAgentText(t).errors.map((e) => e.message).join(" | ");

describe("zápis", () => {
  it("číslo s exponentem se čte jako desetinné", () => {
    expect(plainNumber("1.2613862031217738e-14")).toBe("0");
    expect(plainNumber("-1,5E+3")).toBe("-1500");
    expect(plainNumber("Ø2.5e-1")).toBe("Ø0.25");
    expect(plainNumber("1E5")).toBe("1E5");
    expect(plainNumbers('díra 5 v 1e-15,2e+1 název "A 1e-3"')).toBe('díra 5 v 1e-15,2e+1 název "A 1e-3"');
    const p = parseAgentText('nový díl "A"\nkvádr 100 60 12\ndíra 14 hloubka 6 v 20 20 1.2613862031217738e-14 směr 0 0 1');
    expect(p.errors).toEqual([]);
    expect(p.warnings ?? []).toEqual([]);
    const hole = p.ops.find((o: AgentOp) => o.k === "feature" && o.feature.type === "hole");
    expect(JSON.stringify(hole)).toContain('"position":[20,20,0]');
  });
  it("řemenice se slovem b poradí šířku řemene, cizí slovo b1 u soukolí se jmenuje", () => {
    expect(errs('nový díl "R"\nkolo řemenice 8M z 48 b 24 díra 34')).toMatch(/šířkou řemene: w 24/);
    expect(errs('nový díl "R"\nsoukolí kuželové m 2 z1 24 z2 24 b 8 b1 8 díra1 25 díra2 12')).toMatch(/neznámé slovo „b1“/);
  });
  it("mcad run --help je nápověda, ne chyba použití", () => {
    expect(parseArgs(["run", "--help"]).cmd).toBe("help");
    expect(parseArgs(["run", "x.txt", "-h", "--lang", "en"])).toMatchObject({ cmd: "help", lang: "en" });
  });
});

describe("poznámka se stavem návrhu", () => {
  it("přiznaný odhad není údaj razítka, předpis s hodnotou ano", () => {
    for (const t of ["PRACOVNÍ NÁVRH - ROZMĚRY A TOLERANCE ODHAD", "Tepelné zpracování dosud neověřeno", "DRAFT – material and tolerances estimated", "Entwurf – Toleranzen geschätzt"]) expect(classifyNote(t), t).toBeNull();
    for (const t of ["Nepředepsané tolerance ISO 2768-mK, odhad", "Kalit na 58 HRC – předběžně", "Tepelné zpracování: kalit"]) expect(classifyNote(t), t).not.toBeNull();
    expect(draftStatus("Kalit")).toBe(false);
    expect(classifyNote("PRACOVNÍ NÁVRH – tolerance odhad\nKalit 58 HRC")?.parts.map((p) => p.key)).toContain("hardness");
    expect(classifyNote("GEOMETRIE 1:1")).toBeNull();
  });
  it("víc poznámek stojí v patičce po řádcích, žádný text listu nemá zalomení", () => {
    const texts: DText[] = [];
    const { footer } = drawTitleBlock({ W: 297, H: 210, margin: 10, ctx: { sheet: "A4", scaleLabel: "1:1", projection: "E" }, meta: { name: "D", material: "", note: "PRACOVNÍ NÁVRH – rozměry odhad\nVůle dosud neověřeny" }, polys: [], texts, above: 12.5 });
    expect(footer.some((l) => l === "PRACOVNÍ NÁVRH – rozměry odhad")).toBe(true);
    expect(footer.at(-1)).toMatch(/^Vůle dosud neověřeny · List 1\/1/);
    expect(texts.every((t) => !/\n/.test(t.s))).toBe(true);
  });
});

describe("otevřená díra", () => {
  let doc: Parameters<typeof holeTable>[0];
  beforeAll(() => {
    doc = { features: parseAgentText('nový díl "A"\nkvádr 100 60 12\ndíra 10 skrz v 50 0 12').ops.flatMap((o) => (o.k === "feature" ? [o.feature] : [])) } as unknown as typeof doc;
  });
  it("půlkruhové vybrání na okraji dílu není chybějící díra", () => {
    expect(holeTable(doc, []).missing).toHaveLength(1);
    expect(holeTable(doc, [], undefined, [{ radius: 5, axis: [0, 0, 1], from: [50, 0, 0], span: 180 }]).missing).toEqual([]);
    expect(holeTable(doc, [], undefined, [{ radius: 5, axis: [0, 0, 1], from: [20, 0, 0], span: 180 }]).missing).toHaveLength(1);
  });
});

describe("díra od spodní strany bez směru", () => {
  const doc = (t: string) => ({ features: parseAgentText(t).ops.flatMap((o) => (o.k === "feature" ? [o.feature] : [])) }) as unknown as Parameters<typeof drillsOutward>[0];
  const box: [[number, number, number], [number, number, number]] = [[0, 0, 0], [80, 40, 40]];
  const out = async (line: string, b: typeof box | null = box) => {
    const d = doc(`kvádr 80 40 40\n${line}`);
    return drillsOutward({ ...d, features: d.features.slice(0, 1) }, d.features[1] as Parameters<typeof drillsOutward>[1], async () => b);
  };
  it("otočí se jen tam, kde by opačný směr nic neodebral, a zadaný směr zůstane", async () => {
    expect(await out("díra 12 skrz v 0 20 20 osa X")).toBe(true);
    expect(await out("díra 8 hloubka 10 v 20 10 0")).toBe(true);
    expect(await out("díra 12 skrz v 80 20 20 osa X")).toBe(false);
    expect(await out("díra 12 skrz v 0 20 20 směr -1 0 0")).toBe(false);
    // LT28-19: těleso, které nezačíná na nule – čelo válce na Z 700, díra zespodu míří dovnitř; vršek a díra uprostřed zůstanou
    const ring = async (line: string, body = "válec 300 1600 v 0 0 700\nválec 180 1000 v 0 -500 2200 osa Y přidat\nválec 260 1381 v 0 0 699 odebrat") => {
      const d = doc(`${body}\n${line}`);
      return drillsOutward({ ...d, features: d.features.slice(0, -1) }, d.features.at(-1) as Parameters<typeof drillsOutward>[1], async () => [[-150, -500, 700], [150, 500, 2300]]);
    };
    expect(await ring("díra závit M8 hloubka 20 v 140 0 700 osa Z")).toBe(true);
    // zaoblení nebo sražení jinde na dílu na tom nic nemění (díra dřív mířila ven a nic neodebrala)
    const round = "válec 300 1600 v 0 0 700\nválec 180 1000 v 0 -500 2200 osa Y přidat\nzaoblit 10 hrany vše\nsrazit 1 hrany vše";
    expect(await ring("díra závit M8 hloubka 20 v 140 0 700 osa Z", round)).toBe(true);
    expect(await ring("díra závit M8 hloubka 20 v 140 0 2300 osa Z", round)).toBe(false);
    expect(await ring("díra závit M8 hloubka 20 v 140 0 2300 osa Z")).toBe(false);
    expect(await ring("díra závit M8 hloubka 20 v 0 0 900 osa Z")).toBe(false);
    expect(await out("díra 12 skrz v 0 20 20 osa X", [[-40, 0, 0], [40, 40, 40]])).toBe(false);
  });
});
