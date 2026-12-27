/** Vlna 27 (hlášení z fronty): technické podmínky a kontrolní tabulka samostatného 2D výkresu; tabulky mimo limit poznámek. */
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../agent";
import { emptyDraftDoc } from "../doc";
import type { CadDoc } from "../../types";

const run = async (text: string, doc: CadDoc = emptyDraftDoc("deska")) => {
  const r = await applyDraftText(doc, text);
  const d = (r.newDoc ?? r.doc) as CadDoc;
  return { d, log: r.log.join("\n"), tables: (d.draft!.blocks ?? []).filter((b) => b.table).map((b) => b.table!), texts: (d.draft!.blocks ?? []).filter((b) => b.table).map((b) => b.entities.filter((e) => e.type === "text").map((e) => (e as { s: string }).s)) };
};
const LIST = "obdélník 0,0 100,60\nrozvržení nové Vyroba A3 CISLO_VYKRESU=P-001 REVIZE=A\n";

describe("podmínky a kontrolní tabulka 2D výkresu", () => {
  it("očíslovaná tabulka podmínek s kontrolou; dlouhý text se zalomí a nic nenarazí na limit pěti řádků", async () => {
    const { log, tables, texts, d } = await run(LIST + 'podmínky "1. Vyvážit G2,5 před zkouškou;protokol|NDT 100 % ploch, bez trhlin;atest|Měřit na souřadnicovém stroji, protokol odevzdat s dodávkou, viz výkres V-100;CMM|Povrch bez vad|Díly balit jednotlivě|Konzervovat olejem" 30,280\nstav');
    expect(log).not.toContain("✗");
    expect(tables[0].rows.slice(1).map((r) => r[0])).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(tables[0].rows[1]).toEqual(["1", "Vyvážit G2,5 před zkouškou", "protokol"]);
    expect(texts[0].filter((s) => /Měřit|odevzdat|V-100/.test(s)).length).toBeGreaterThan(1);
    expect(log).toMatch(/Poznámky nad razítkem: 0\/5/);
    // úprava tabulky zachová zalomení i druh
    const e = d.draft!.layouts![0].entities.find((x) => x.type === "insert" && (x as { block: string }).block.startsWith("TABULKA"))!;
    const n = await run(`upravit-tabulku ${e.id} "Č.;Technické podmínky|1;Vyvážit G1"`, d);
    expect(n.tables[0]).toMatchObject({ kind: "conditions", rows: [["Č.", "Technické podmínky"], ["1", "Vyvážit G1"]] });
  });
  it("údaj celého dílu patří do razítka; prázdné zadání se odmítne", async () => {
    expect((await run(LIST + 'podmínky "Kalit 58 HRC" 30,280')).log).toMatch(/✗.*patří do razítka/);
    expect((await run(LIST + 'podmínky "|" 30,280')).log).toContain("✗");
  });
  it("kontrolní tabulka má prázdné sloupce a nadpis s číslem výkresu a revizí, který jde za razítkem", async () => {
    const a = await run(LIST + 'kontrolní-tabulka "Ø20 h6;mikrometr|30 ±0,1" 230,280');
    expect(a.log).not.toContain("✗");
    expect(a.tables[0].rows).toEqual([["Č.", "Rozměr", "Měřidlo", "Naměřeno", "Vyhovuje"], ["1", "Ø20 h6", "mikrometr", "", ""], ["2", "30 ±0,1", "–", "", ""]]);
    expect(a.texts[0]).toContain("Kontrolní tabulka – výkres P-001 rev. A");
    const t = a.d.draft!.layouts![0].entities.find((x) => x.type === "insert" && (x as { block: string }).block === "ISO7200_TITLE")!;
    const b = await run(`upravit-atributy ${t.id} REVIZE=B`, a.d);
    expect(b.texts[0]).toContain("Kontrolní tabulka – výkres P-001 rev. B");
  });
  it("kusovník a tabulka s více řádky nejsou volný text; věta v tabulce ano", async () => {
    const k = await run('tabulka "Poz;Název;Ks|1;Deska horní;2|2;Šroub M8;4|3;Čep;1|4;Matice;5" 0,-20\nstav');
    expect(k.log).not.toMatch(/✗|notes-limit/);
    const v = await run(`tabulka "A;B|${"velmi dlouhá věta s požadavkem na provedení dílu, ".repeat(3)};1" 0,-20`);
    expect(v.log).toMatch(/✗/);
  });
  it("text buňky se vejde mezi svislé čáry i bez měření písma", async () => {
    const { d } = await run('tabulka "Naměřeno;Vyhovuje|;" 0,0');
    const b = d.draft!.blocks!.find((x) => x.table)!;
    const xs = [...new Set(b.entities.filter((e) => e.type === "line").flatMap((e) => [(e as unknown as { a: number[] }).a[0], (e as unknown as { b: number[] }).b[0]]))].sort((p, q) => p - q);
    // Roboto 1000 dílů: „Naměřeno“ 4 443, výška verzálek 711
    expect(xs[1] - xs[0]).toBeGreaterThan((4443 / 711) * b.table!.h);
  });
});
