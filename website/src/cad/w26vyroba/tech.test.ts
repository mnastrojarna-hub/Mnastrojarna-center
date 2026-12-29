/** Technické podmínky na výkresu (vlna 26, N19-19a): víc položek s vazbou na plochu nebo operaci, tabulka, kontrolní list, skript. */
import { beforeAll, describe, expect, it } from "vitest";
import type { DrawingDoc } from "../types";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { docToScript } from "../doc-script";
import { testKit } from "../w26vykres/testkit";
import { parseTechLine, techCommand } from "./tech-parse";
import { techMarks, techRowsOf, wrapText } from "./tech-table";
import { textWidth } from "../drawing-symbols";

const PART = ["nový díl \"Kryt\"", "kvádr 80 50 20", "díra 12 skrz v 20 25"];
/** požadavky, které se do pěti řádků nad razítkem nevešly (hlášení z fronty, bod 2) */
const TERMS = [
  "podmínka F3 \"Povrch bez rysek, vrubů a otlaků, Ra 0,4\" operace \"broušení\" kontrola \"vizuálně, drsnoměr\"",
  "podmínka F1 \"Povrch bez stop po upnutí\" kontrola \"vizuálně\"",
  "podmínka \"Vyvážit G2,5 dle ISO 21940-11 při 12 345 ot/min\" kontrola \"protokol o vyvážení\"",
  "podmínka \"Kapilární zkouška povrchu dle ISO 3452-1, 100 %\" operace \"po broušení\" kontrola \"NDT\"",
  "podmínka \"Díra 1\" \"Poloha a průměr změřit na souřadnicovém stroji\" kontrola \"CMM, protokol\"",
  "podmínka \"S dílem předat měřicí protokol a atest materiálu\"",
  "podmínka \"Montáž dle výkresu sestavy V-100\" místo \"dosedací plochy\"",
];
let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 180_000);

const sheetOf = (doc: NonNullable<Awaited<ReturnType<typeof run>>["doc"]>, i: number) => {
  const s = doc.drawings![i] as DrawingDoc;
  return run.kernel.drawing(doc, sheetMeta(doc, s, i), sheetOptions(s));
};

describe("rozbor příkazu", () => {
  it("plocha, prvek, operace, místo a kontrola česky, anglicky a německy", () => {
    expect(parseTechLine("podmínka F3 \"Bez rysek\" operace \"broušení\" kontrola \"vizuálně\"")).toEqual({ kind: "cond", face: 2, text: "Bez rysek", operation: "broušení", check: "vizuálně" });
    expect(parseTechLine("condition 2 \"Hole 1\" \"Measure\" place \"left\"")).toEqual({ kind: "cond", n: 2, feature: "Hole 1", text: "Measure", place: "left" });
    expect(parseTechLine("vorschrift F3 „Ohne Riefen“ arbeitsgang \"Schleifen\" prüfung \"Sicht\"")).toEqual({ kind: "cond", face: 2, text: "Ohne Riefen", operation: "Schleifen", check: "Sicht" });
    expect(parseTechLine("podmínka smazat 2")).toEqual({ kind: "condClear", n: 2 });
    expect(parseTechLine("podmínky")).toEqual({ kind: "condList" });
    expect(parseTechLine("bedingung fest e1")).toBeNull();
  });
  it("víc ploch najednou (vlna 27) a zpět do příkazu", () => {
    const c = { kind: "cond", face: 2, also: [4, 7], text: "Bez rysek" };
    for (const l of ["podmínka F3, F5, F8 \"Bez rysek\"", "podmínka F3,F5 F8 F3 \"Bez rysek\"", "condition f3,f5,f8 \"Bez rysek\""]) expect(parseTechLine(l), l).toEqual(c);
    expect(parseTechLine(techCommand(c as never))).toEqual(c);
  });
  it("neúplný příkaz je srozumitelná chyba s návodem", () => {
    for (const l of ["podmínka F3", "podmínka bez uvozovek", "podmínka \"a\" kontrola", "podmínka smazat", "podmínka smazat 0"]) expect(() => parseTechLine(l), l).toThrow(/podmínka/);
  });
  it("zalomení textu se vejde do šířky a nic neztratí", () => {
    const s = "Povrch bez rysek, vrubů a otlaků NejdelšíMožnéSlovoKteréSeDoSloupceNikdyNevejdeAMusíSeRozdělit konec";
    const l = wrapText(s, 30);
    expect(Math.max(...l.map((x) => textWidth(x, 2.5)))).toBeLessThanOrEqual(30);
    expect(l.join("").replace(/\s/g, "")).toBe(s.replace(/\s/g, ""));
  });
});

describe("podmínky v modelu a na výkresu", () => {
  it("sedm požadavků projde, tabulka je na prvním listu a plochy mají odkazy TP n", async () => {
    const { doc, errors, txt } = await run([...PART, ...TERMS, "výkres A3", "výkres pohledy přední horní levý", "podmínky"]);
    expect(errors.filter((e) => /podm/i.test(e.text)), txt).toEqual([]);
    expect(techMarks(doc!)).toHaveLength(7);
    const res = await sheetOf(doc!, 0);
    expect(res.techTable).toEqual({ rows: 7, mode: "above" });
    const t = res.texts.map((x) => x.s);
    for (const w of ["Technické podmínky", "TP 1", "TP 2", "protokol o vyvážení", "Díra 1", "celý díl"]) expect(t, w).toContain(w);
    // tabulka nad razítkem, uvnitř rámu a mimo pohledy
    const tab = res.tables!.find((x) => x.kind === "tech")!;
    const title = res.tables!.find((x) => x.kind === "title")!;
    expect(tab.y + tab.h).toBeLessThanOrEqual(title.y);
    expect(res.issues?.filter((i) => i.kind === "tech-table-overlap") ?? []).toEqual([]);
    // text v buňkách nepřesahuje tabulku
    for (const x of res.texts.filter((q) => q.y > tab.y && q.y < tab.y + tab.h && q.x >= tab.x)) expect(x.x + textWidth(x.s, x.size)).toBeLessThanOrEqual(tab.x + tab.w + 0.1);
  }, 240_000);

  it("do limitu pěti řádků a místních popisů se nepočítají; změna, smazání a přečíslování", async () => {
    const { doc, errors, txt } = await run([...PART, ...TERMS, "podmínka 2 F1 \"Bez otlaků\"", "podmínka smazat 3", "výkres A3", "výkres poznámka \"Hrany bez otřepů\""]);
    expect(errors.filter((e) => /note|leader|podm/i.test(`${e.code} ${e.text}`)), txt).toEqual([]);
    const rows = techRowsOf(doc!);
    expect(rows).toHaveLength(6);
    expect(rows[1]).toMatchObject({ n: 2, text: "Bez otlaků" });
    expect(rows[2].check).toBe("NDT");
  }, 240_000);

  it("údaj celého dílu patří do razítka, stejná podmínka dvakrát ne, výkres bez tabulky", async () => {
    const { r, doc, txt } = await run([...PART, "podmínka \"Kalit 58 HRC\"", "podmínka \"Bez otlaků\""]);
    expect(txt).toMatch(/patří do razítka/);
    expect(r.entries.some((e) => e.code === "drawing.note-title-data")).toBe(true);
    expect(techMarks(doc!)).toHaveLength(1);
    const b = await run([...PART, "podmínka \"Bez otlaků\"", "podmínka \"bez otlaků\""]);
    expect(b.txt).toMatch(/stejná už je zapsaná jako č\. 1/);
    const c = await run([...PART, "podmínka F3 \"Bez otlaků\"", "výkres A3 podmínky ne"]);
    const res = await sheetOf(c.doc!, 0);
    expect(res.techTable).toBeUndefined();
    expect(res.texts.some((x) => x.s === "TP 1")).toBe(false);
  }, 240_000);

  it("jedna podmínka na dvou plochách: odkaz TP u každé, jeden řádek tabulky, skript a změna modelu vazbu zachovají", async () => {
    const L = [...PART, "podmínka F1, F3 \"Bez rysek\" operace \"broušení\"", "podmínka F3 \"Změřit rovinnost\"", "výkres A3", "výkres pohledy přední horní levý"];
    const { doc, errors, txt } = await run(L);
    expect(errors.filter((e) => /podm/i.test(e.text)), txt).toEqual([]);
    expect(techRowsOf(doc!)[0].place).toBe("plochy s odkazem TP 1 (2×) · operace broušení");
    const t = (await sheetOf(doc!, 0)).texts.map((x) => x.s);
    expect(t).toEqual(expect.arrayContaining(["TP 1", "TP 1, 2"]));
    const again = await run([docToScript(doc!, { lang: "cs" }).text]);
    expect(techMarks(again.doc!)[0].also?.map((x) => x.face?.index)).toEqual([2]);
    expect((await run([...L, "podmínka F3, F1 \"Bez rysek\" operace \"broušení\""])).txt).toMatch(/stejná už je zapsaná/);
    // po změně modelu se dohledá každá plocha zvlášť
    const c = await run([...L, "díra 6 skrz v 60 25", "výkres stav"]);
    expect(techMarks(c.doc!)[0].also).toHaveLength(1);
    expect((await sheetOf(c.doc!, 0)).texts.filter((x) => /^TP 1/.test(x.s)).length, c.txt).toBeGreaterThanOrEqual(2);
  }, 240_000);

  it("kontrolní tabulka na samostatném listu se sloupci k vyplnění", async () => {
    const { doc, errors, txt } = await run([...PART, ...TERMS, "výkres A4", "výkres podmínky list"]);
    expect(errors.filter((e) => /podm/i.test(e.text)), txt).toEqual([]);
    expect(doc!.drawings).toHaveLength(2);
    const [a, b] = [await sheetOf(doc!, 0), await sheetOf(doc!, 1)];
    expect(a.techTable).toEqual({ rows: 7, mode: "sheet" });
    expect(a.texts.some((x) => x.s === "Technické podmínky (7): samostatný list")).toBe(true);
    expect(a.texts.some((x) => x.s === "TP 1")).toBe(true);
    expect(b.techTable).toEqual({ rows: 7, mode: "only" });
    expect(b.texts.map((x) => x.s)).toEqual(expect.arrayContaining(["Výsledek", "Podpis", "Kontrola"]));
    expect(b.views).toEqual([]);
    const tab = b.tables!.find((x) => x.kind === "tech")!;
    expect(tab.y + tab.h).toBeLessThan(b.tables!.find((x) => x.kind === "title")!.y);
  }, 240_000);

  it("zápis dokumentu do skriptu a zpět podmínky i listy zachová", async () => {
    const { doc } = await run([...PART, ...TERMS, "výkres A4", "výkres podmínky list"]);
    for (const lang of ["cs", "en", "de"] as const) {
      const s = docToScript(doc!, { lang });
      const again = await run([s.text]);
      const strip = (d: typeof doc) => techMarks(d!).map(({ text, operation, place, check, face, feature }) => ({ text, operation, place, check, face: face?.index, feature: feature ? d!.features.find((f) => f.id === feature)?.type : undefined }));
      expect(strip(again.doc), s.text).toEqual(strip(doc));
      expect(again.doc!.drawings!.map((x) => [x.name, (x.options as { techPlace?: string }).techPlace, (x.options as { techOnly?: boolean }).techOnly])).toEqual(doc!.drawings!.map((x) => [x.name, (x.options as { techPlace?: string }).techPlace, (x.options as { techOnly?: boolean }).techOnly]));
    }
  }, 300_000);

  it("sestava: podmínky ke komponentě i celku, plocha F… srozumitelně odmítnutá", async () => {
    const { doc, txt } = await run(["nový díl \"Deska\"", "kvádr 40 40 10", "nová sestava \"Celek\"", "vložit \"Deska\" ukotvit", "podmínka \"Deska\" \"Bez otlaků\"", "podmínka \"Vyvážit G6,3\" kontrola \"protokol\"", "podmínka F1 \"Bez rysek\""]);
    expect(techRowsOf(doc!)[1], txt).toMatchObject({ text: "Vyvážit G6,3", place: "celá sestava" });
    expect(techRowsOf(doc!)[0].place).toMatch(/^Deska/);
    expect(txt).toMatch(/plocha F… patří dílu/);
    const t = await run([...PART, "podmínka \"Ověřit tvrdost po kalení\"", "podmínka \"Atest materiálu 3.1\""]);
    expect(techMarks(t.doc!), t.txt).toHaveLength(2);
  }, 240_000);
});
