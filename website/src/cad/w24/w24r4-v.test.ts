/**
 * Vlna 24, kolo 4, stopa v – výkres z protokolů TEXT/GUI (4. 12.) se skutečným jádrem in-process (cesta CLI / HTTP / konzole;
 * GUI „Doplnit“ / „Doplnit vše“ volá tutéž funkci fillDims – e2e cad-w24r4-v):
 *  * TG2-VYK-48 / VYK-ROZ-08: ukázková příruba (165 × 165 × 48, sražení 1,5 všech hran), list A4 horní + pravý bez kót →
 *    dokótování vloží výšku 48 (ne 46,5 z vrcholu sražení), polohu horní plochy desky Z 18, bez duplicity; opakování nic nepřidá;
 *  * VYK-ROZ-07: doplnění jediné položky Ø88 (náboj) ji skutečně přidá a kontrola ji započte;
 *  * ruční kóta s konci přesně na dně a na vrcholu (−82,5 0 → −82,5 48) se nepřichytí k vrcholu sražení (48, ne 46,5);
 *  * TXT-07: dva výkresy dílu po jednom listu – strojový výpis `drawing=i/n sheet=1/1` (ne sheet=1/2 a 2/2);
 *  * TXT-11: Ø12 a R6 na téže kružnici = duplicita; pomocná (informativní) kóta v závorce se nepočítá;
 *  * NAB-71 / VY-037: čtyři díry Ø10 v tabulce děr – Ks 1× v každém řádku (součet 4), i v exportovaném SVG;
 *  * TXT-08: výrobní DXF zapíše kóty jako entity DIMENSION (blok *Dn s geometrií), zpětné čtení R19 projde a po dalším
 *    otevření (import DXF) jsou to kóty s hodnotou;
 *  * TG2-TABULKA-2X: kolo jako polotovar + řezání zubů se stejnými údaji = JEDNA tabulka ozubení na listu (zubů), jiné kolo
 *    dílu zůstane;
 *  * VYK-V13: vydání revize s tabulkou revizí přes pohled – rada k překryvu podle tabulky, která koliduje (ne „kusovník“);
 *  * VY-010: `výkres zavřít` (drawing close / zeichnung schließen) = tlačítko „Zavřít výkres“ – háček aplikace closeDrawing,
 *    list ani dokument se nemění;
 *  * VY-038 (duplicita QA3-B129 / U157): tažná pružina s očky boční + poloviční – v tabulce listu obě očka, titulek s n 12,38;
 *  * VY-059 (duplicita QA3-B135): strukturovaný kusovník s jednou podsestavou (1 ks) – CSV má u podsestavy Druh „vyráběný“
 *    jako tabulka panelu (tatáž funkce bomCsv jako tlačítko Export CSV).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole, formatShort } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { exampleFlange } from "../defaults";
import type { CadDoc, DrawingAnnotation } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const SHEET = ["výkres A4 na výšku pohledy horní,pravý", "kótovat nic"];
const dimsOf = (ws: MemoryWorkspace) => (ws.present().drawings?.[0]?.annotations ?? []).filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim");
/** svislá kóta v pohledu (souřadnice pohledu, y dolů): hodnota = |Δy| */
const vval = (a: Extract<DrawingAnnotation, { type: "dim" }>) => ("a" in a && "b" in a ? Math.abs((a.b as number[])[1] - (a.a as number[])[1]) : NaN);

describe("stopa v kolo 4 – výkres z protokolů (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const flange = () => {
    const ws = new MemoryWorkspace();
    ws.commit(exampleFlange());
    return ws;
  };
  afterEach(() => clearDrawingMemo());
  let files = memoryFileSink();
  const hostF = (): EngineHost => ({ kernel, files: (files = memoryFileSink()), inputs: memoryFileSource({}), now: () => Date.now() });

  it("TG2-VYK-48 / VYK-ROZ-08: dokótování příruby vloží výšku 48 (ne 46,5), polohu Z 18, bez duplicit; opakování nic nepřidá", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kontrola kót", "výkres dokótovat", "výkres dokótovat", "výkres stav"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/chybí: 165 \(délka X\).*48 \(výška Z\)/);
    expect(txt).toMatch(/doplněno kót: \d+ – .*a\d+ 48 \(48 \(výška Z\)\)/);
    expect(txt).toMatch(/a\d+ 18 \(poloha plochy F\d+ – Z 18\)/);
    expect(txt).not.toMatch(/46,5/);
    expect(txt).toMatch(/Úplnost kót po dokótování: velikosti 8\/8 · polohy 5\/5/);
    expect(txt).toMatch(/ℹ žádná kóta nedoplněna/);
    expect(txt).toMatch(/Duplicity: žádné/);
    expect(txt).not.toMatch(/nejde doplnit automaticky/);
    const d = dimsOf(ws);
    const h = d.filter((a) => a.view === "right" && a.kind === "vertical");
    expect(h.map(vval).sort((x, y) => x - y)).toEqual([18, 48]);
    // konce výšky 48 leží na vrcholech pohledu (dno a horní hrana náboje), ne ve volném rohu obálky
    const h48 = h.find((a) => vval(a) === 48)!;
    expect(h48).toBeTruthy();
    // opakování: stejný počet kót (žádná druhá chybná kóta)
    const n1 = d.length;
    const r2 = await runScript(ws, ["výkres dokótovat", "výkres doplnit kóty"].join("\n"), hostOf());
    expect(formatConsole(r2)).not.toMatch(/doplněno kót: [1-9]/);
    expect(dimsOf(ws).length).toBe(n1);
  }, 240_000);

  it("VYK-ROZ-07: doplnit jedinou položku Ø88 (náboj) – kóta přibude a kontrola ji započte", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kontrola kót"].join("\n"), hostOf());
    const txt = formatConsole(r);
    const n = /(\d+)\. Ø88 \(/.exec(txt)?.[1];
    expect(n).toBeTruthy();
    const before = /Kontrola kót: velikosti (\d+)\/(\d+)/.exec(txt)!;
    const r2 = await runScript(ws, [`výkres doplnit kóty ${n}`, "výkres kontrola kót"].join("\n"), hostOf());
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/doplněno kót: 1 – a\d+ Ø88 \(Ø88\)/);
    const after = /Kontrola kót: velikosti (\d+)\/(\d+)/.exec(t2.split("doplněno kót")[1] ?? "")!;
    expect(Number(after[1])).toBe(Number(before[1]) + 1);
    // Ø88 už mezi chybějícími není (ani v souhrnu, ani v seznamu ✗)
    expect((t2.split("doplněno kót")[1] ?? "").match(/✗ \d+\. Ø88/)).toBeNull();
    expect(dimsOf(ws).filter((a) => /Ø/.test(a.prefix ?? "") || a.kind === "diameter")).toHaveLength(1);
  }, 240_000);

  it("TG2-VYK-48: ruční kóta svisle s konci přesně na dně a ve výšce 48 se nepřichytí k vrcholu sražení", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kóta svisle pohled pravý -82,5 0 -82,5 48", "výkres kóta svisle pohled pravý 82,5 0 42,5 48"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/kóta 48 \(pravý, svisle/);
    expect(txt).not.toMatch(/kóta 46,5/);
    expect(dimsOf(ws).map(vval)).toEqual([48, 48]);
  }, 240_000);

  it("TXT-07: dva výkresy po jednom listu – drawing=1/2 · 2/2 a sheet=1/1 u obou (jako „List 1/1“ v razítku)", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      'nový díl Deska_Poradi', "kvádr 40 30 8", "výkres A4 pohledy přední,horní", "výkres stav",
      'výkres nový "Montážní"', "výkres A3 pohledy přední,horní", "výkres stav", "výkres výkresy 1", "výkres stav",
    ].join("\n"), hostOf());
    const kv = formatShort(r, { budget: Infinity }).split("\n").filter((l) => /^= L\d+ drawing /.test(l) && /format=/.test(l));
    const sheetsOf = kv.map((l) => /sheet=(\S+)/.exec(l)?.[1]);
    expect(sheetsOf.length).toBeGreaterThanOrEqual(3);
    expect(sheetsOf.every((x) => x === "1/1")).toBe(true);
    const st = kv.filter((l) => /format=A[34]/.test(l));
    expect(st.some((l) => /drawing=2\/2 .*format=A3/.test(l))).toBe(true);
    expect(st.some((l) => /drawing=1\/2 .*format=A4/.test(l))).toBe(true);
    // jediný výkres: žádný údaj drawing= (beze změny dřívějšího výpisu)
    const one = await runScript(new MemoryWorkspace(), ['nový díl Deska_Sam', "kvádr 40 30 8", "výkres A4 pohledy přední,horní", "výkres stav"].join("\n"), hostOf());
    const l1 = formatShort(one, { budget: Infinity }).split("\n").filter((l) => /^= L\d+ drawing .*format=/.test(l));
    expect(l1.length).toBeGreaterThan(0);
    expect(l1.every((l) => /sheet=1\/1/.test(l) && !/drawing=\d/.test(l))).toBe(true);
  }, 240_000);

  it("TXT-11: Ø12 a R6 na téže kružnici jsou duplicita; pomocná kóta (v závorce) se nepočítá", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      "nový díl Deska_Kruh", "kvádr 80 60 12 v -40 -30 0", "díra 12 skrz v 0 0 12",
      "výkres A3 na šířku pohledy horní,přední měřítko 1:1", "kótovat nic",
      "výkres kóta průměr pohled horní střed 0 0 r 6 úhel 30", "výkres kóta poloměr pohled horní střed 0 0 r 6 úhel 130", "výkres stav",
    ].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/Duplicity \(1\)/);
    expect(txt).not.toMatch(/Duplicity: žádné/);
    const rid = /a(\d+) R6 \(horní\)/.exec(txt)?.[1];
    expect(rid).toBeTruthy();
    const r2 = await runScript(ws, [`výkres upravit a${rid} pomocná=ano`, "výkres stav"].join("\n"), hostOf());
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/Duplicity: žádné/);
  }, 240_000);

  it("NAB-71 / VY-037: tabulka děr 4× Ø10 – Ks 1× v každém řádku, součet 4 (stav i exportované SVG)", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      "nový díl Deska_Dery", "kvádr 100 70 15", "díra 10 skrz v 20 15 15 v 80 15 15 v 20 55 15 v 80 55 15",
      "výkres A3 na šířku pohledy horní,přední,levý měřítko 1:1 tabulka děr ano", "kótovat chytře díry tabulka",
      "výkres export svg list 1 Tabulka_Der", "výkres export pdf list 1 Tabulka_Der",
    ].join("\n"), hostF());
    expect(formatConsole(r)).not.toMatch(/^✗/m);
    // VY-037 / QA3-B05: PDF – značky tabulky děr zpětným čtením souboru shodné s listem
    expect(formatConsole(r)).toMatch(/PDF ověřeno zpětným čtením: .*Ø (\d+)\/\1/);
    const svg = [...files.files.values()].map((f) => new TextDecoder().decode(f.data)).find((s) => s.includes("<svg"));
    expect(svg).toBeTruthy();
    const texts = [...svg!.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].replace(/&#?\w+;/g, (e) => (e === "&amp;" ? "&" : e)));
    const ks = texts.filter((t) => /^\d+×$/.test(t.trim()));
    // čtyři řádky A1–A4, každý 1×; nikde 4× (dřívější chyba: 4× v každém řádku = součet 16)
    expect(ks.filter((t) => t.trim() === "1×").length).toBeGreaterThanOrEqual(4);
    expect(ks.some((t) => t.trim() === "4×")).toBe(false);
    for (const tag of ["A1", "A2", "A3", "A4"]) expect(texts.some((t) => t.trim() === tag), tag).toBe(true);
  }, 240_000);

  it("TXT-08: výrobní DXF – kóty jako DIMENSION (80, 40, 10, Ø10), zpětné čtení projde, po otevření importem jsou to kóty", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      "nový díl Deska_Dxf", "kvádr 80 40 10", "díra 10 skrz v 20 20 10",
      "výkres A3 na šířku pohledy přední,horní měřítko 1:1", "výkres nepředepsané ISO 2768-mK", "kótovat celkově", "výkres dokótovat",
      "výkres export dxf list 1 Deska_Dxf",
    ].join("\n"), hostF());
    const txt = formatConsole(r);
    expect(txt).toMatch(/DXF ověřeno zpětným čtením: kóty (\d+)\/\1/);
    expect(txt).not.toMatch(/output-mismatch|neodpovídá listu/);
    const f = [...files.files.values()].find((x) => x.file.format === "dxf" || x.file.name.endsWith(".dxf"));
    expect(f).toBeTruthy();
    const dxf = new TextDecoder().decode(f!.data);
    const ents = dxf.slice(dxf.indexOf("\nENTITIES\n"));
    const dims = ents.split(/\n0\nDIMENSION\n/).slice(1).map((g) => {
      const L = g.split("\n");
      const v = (c: string) => L[L.findIndex((x, i) => i % 2 === 0 && x.trim() === c) + 1];
      return { block: v("2"), type: Number(v("70")), text: v("1") };
    });
    // (souhra v × vr, kolo 4: kóty zapečené „kótovat celkově“ polohu díry neurčují (OPP1-1) – dokótovat doplní polohy 20 a 20)
    expect(dims.map((d) => d.text).sort()).toEqual(["10", "20", "20", "40", "80", "\\U+00D810"].sort());
    expect(dims.find((d) => d.text === "80")!.type).toBe(0);
    expect(dims.find((d) => d.text.endsWith("10") && d.text.length > 2)!.type).toBe(3);
    // geometrie kóty jen v bloku (ne podruhé v ENTITIES): text „80“ na hladině KOTY v ENTITIES není
    expect(/\nTEXT\n8\nKOTY\n[^]*?\n1\n80\n/.test(ents.split("\nDIMENSION\n")[0])).toBe(false);
    for (const d of dims) expect(dxf).toContain(`\n2\n${d.block}\n70\n1\n`);
    // další otevření: import DXF (2D) vrátí kóty s hodnotou
    await import("../draft/index");
    const { draftImport } = await import("../draft/io/index");
    const back = (await draftImport("Deska_Dxf.dxf", f!.data)).model;
    const bd = back.entities.filter((e) => e.type === "dimension") as unknown as { kind: string; text?: string; rot?: number }[];
    expect(bd).toHaveLength(6);
    expect(bd.filter((d) => d.kind === "linear")).toHaveLength(5);
    expect(bd.filter((d) => d.kind === "diameter")).toHaveLength(1);
    expect(bd.map((d) => d.text).filter(Boolean).sort()).toEqual(["10", "20", "20", "40", "80", "Ø10"].sort());
  }, 240_000);

  it("TG2-TABULKA-2X: polotovar kola + řezání zubů se stejnými údaji – na listu jedna tabulka ozubení (zubů)", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      "nový díl Kolo_Tabulka", 'kolo čelní m 2 z 12 b 10 x 0,3 polotovar název "Kolo polotovar"', 'kolo čelní m 2 z 12 b 10 x 0,3 zuby název "Kolo zuby"',
      "výkres A3 na šířku pohledy přední,horní měřítko 1:1", "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "výkres stav", "výkres export svg list 1 Kolo_Tabulka",
    ].join("\n"), hostF());
    const txt = formatConsole(r);
    expect(txt.match(/^Tabulka ozubení: /gm) ?? []).toHaveLength(1);
    expect(txt).toMatch(/^Tabulka ozubení: Kolo zuby – /m);
    const svg = [...files.files.values()].map((f) => new TextDecoder().decode(f.data)).find((x) => x.includes("<svg"))!;
    expect(svg.match(/Tabulka ozubení – /g) ?? []).toHaveLength(1);
    expect(svg).toContain("Tabulka ozubení – Kolo zuby");
    // jiné kolo v dílu (jiné údaje) má vlastní tabulku dál
    const { drawingGearTables, gearTablesOf } = await import("../gears/data");
    const doc = ws.present();
    expect(gearTablesOf(doc)).toHaveLength(2); // `kolo tabulka vše` vypíše oba prvky
    expect(drawingGearTables(doc).map((t) => t.name)).toEqual(["Kolo zuby"]);
    const other = { ...doc.features.find((f) => f.name === "Kolo zuby")!, id: "jine", name: "Jiné kolo" } as typeof doc.features[number];
    (other as { data: Record<string, unknown> }).data = { ...(other as { data: Record<string, unknown> }).data, z: 18 };
    expect(drawingGearTables({ features: [...doc.features, other] }).map((t) => t.name)).toEqual(["Kolo zuby", "Jiné kolo"]);
  }, 240_000);

  it("VYK-V13: vydání revize, tabulka revizí přes pohled – rada míří na tabulku revizí, ne na rozdělení kusovníku", async () => {
    const r = await runScript(new MemoryWorkspace(), [
      "nový díl Deska_Rev", "kvádr 250 150 20", "výkres A4 na šířku pohledy horní měřítko 1:1",
      'výkres revize A "změna: doplněna díra Ø9"', 'výkres revize B "Ø20 → Ø22"', "výkres vydat C", "výkres stav",
    ].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/vydán jako rev\. C/);
    const line = txt.split("\n").find((l) => l.startsWith("Překryvy na listu: ") && !l.startsWith("Překryvy na listu: 0"))!;
    expect(line).toBeTruthy();
    // vlna 25 kolo 17a (w25k17z/overlap-layout-fix.ts): obecné „menší měřítko nebo větší formát“ pryč – formát / měřítko jen ověřené zkouškou
    expect(line).toMatch(/tabulka revizí \(vpravo nahoře\) přes pohled: starší revize lze z tabulky smazat/);
    expect(line).not.toMatch(/kusovník/);
    const { overlapAdvice, overlapIssueText } = await import("../drawing-overlaps");
    const ov = (what: string) => ({ total: 1, byKind: { "table-geometry": 1 }, hits: [{ kind: "table-geometry" as const, at: [0, 0, 1, 1] as [number, number, number, number], what }], crossings: 0, balloons: 0 });
    expect(overlapAdvice(ov("bom"))).toMatch(/^kusovník ve sloupcích/); // kusovník přes pohled dál radí kusovník
    expect(overlapAdvice(ov("holes"))).toBe("tabulka děr přes pohled");
    expect(overlapIssueText(ov("revisions"))).toMatch(/např\. tabulka revizí – tabulka revizí \(vpravo nahoře\)/);
  }, 240_000);

  it("VY-010: výkres zavřít / drawing close / zeichnung schließen – zavře výkresové prostředí, výkres zůstane", async () => {
    const { parseAgentText } = await import("../agent");
    for (const t of ["výkres zavřít", "drawing close", "zeichnung schließen"]) {
      const p = parseAgentText(t);
      expect(p.errors, t).toEqual([]);
      expect(p.ops[0], t).toMatchObject({ k: "drawingCmd", cmd: { k: "close" } });
    }
    const ws = new MemoryWorkspace();
    const calls: string[] = [];
    const host = (): EngineHost => ({ ...hostOf(), ui: { openDrawing: () => calls.push("open"), closeDrawing: () => calls.push("close") } });
    await runScript(ws, ["nový díl Deska_Zavrit", "kvádr 40 30 8", "výkres A4 pohledy přední,horní"].join("\n"), host());
    expect(calls).toEqual(["open"]);
    const before = JSON.stringify(ws.present().drawings);
    const r = await runScript(ws, "výkres zavřít", host());
    expect(formatConsole(r)).toMatch(/výkres zavřen – zpět v modelu/);
    expect(calls).toEqual(["open", "close"]);
    expect(JSON.stringify(ws.present().drawings)).toBe(before);
    // otevření v témže běhu po zavření má přednost (poslední slovo běhu)
    await runScript(ws, ["výkres zavřít", "výkres A4 pohledy přední,horní"].join("\n"), host());
    expect(calls.slice(2)).toEqual(["open"]);
    // vlna 28: výkres dílu a pak nová sestava – okno výkresu by sestavě samo založilo nechtěný list
    await runScript(ws, ["nový díl Deska_B", "kvádr 40 30 8", "výkres A4 pohledy přední,horní", "nová sestava Celek_B", "vložit Deska_B"].join("\n"), host());
    expect(calls.slice(3)).toEqual([]);
  }, 240_000);

  it("VY-038 (QA3-B129/U157): tažná pružina boční + poloviční očko – tabulka údajů listu s oběma očky, titulek n 12,38", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [
      "nový díl Pruzina_Tazna", "pružina tažná d 1,6 De 12 n 12,375 F0 5 očka boční očko2 poloviční",
      "výkres A3 na šířku pohledy přední,levý měřítko 2:1", "výkres tabulka pružiny ano", "výkres stav",
    ].join("\n"), hostOf());
    expect(formatConsole(r)).toMatch(/Tabulka pružiny: 1× nad razítkem \(EN ISO 2162-2\)/);
    const f = ws.present().features.find((x) => x.type === "ext") as { data?: { loop?: string; loop2?: string; n?: number } } | undefined;
    expect([f?.data?.loop, f?.data?.loop2, f?.data?.n]).toEqual(["side", "half", 12.375]);
    // tatáž data, která list kreslí do tabulky (kernel-ops → meta.springData → drawing.ts)
    const { springDrawTables } = await import("../drawing-springtable");
    const t = springDrawTables(ws.present())[0];
    expect(t.rows.find((x) => x[0] === "očka")![1]).toBe("celé očko boční / poloviční očko");
    expect(t.title).toContain("12,38");
    expect(t.title).not.toContain("12,25");
  }, 240_000);

  it("VY-059 (QA3-B135): strukturovaný kusovník – podsestava 1 ks má v CSV Druh „vyráběný“ jako v tabulce panelu", async () => {
    const { asmComponent, bomCsv, computeBom, emptyAssembly, partComponent } = await import("../assembly");
    const { emptyDoc } = await import("../types");
    const part = (name: string): CadDoc => ({ ...emptyDoc(name), features: [{ id: "b", name: "Kvádr", type: "box", size: [10, 10, 10], position: [0, 0, 0], centered: true, mode: "new" }] } as CadDoc);
    const sub: CadDoc = { ...emptyAssembly("Podsestava 1"), components: [partComponent(part("Díl A")), partComponent(part("Díl B"), { position: [20, 0, 0] })] };
    const top: CadDoc = { ...emptyAssembly("Sestava"), components: [asmComponent(sub)] };
    const info = () => ({ material: "Ocel", massKg: 0.3635 });
    const st = computeBom(top, info, { structured: true });
    const subRow = st.find((x) => x.assembly)!;
    expect(subRow.qty).toBe(1);
    const csv = bomCsv(st).split("\r\n");
    const head = csv[0].replace(/^\uFEFF/, "").split(";");
    const druh = head.indexOf("Druh");
    expect(druh).toBeGreaterThanOrEqual(0);
    const subLine = csv.find((l) => l.includes("Podsestava 1"))!.split(";");
    expect(subLine[druh]).toBe("vyráběný");
    // díly podsestavy i plochý kusovník druh mají dál
    for (const n of ["Díl A", "Díl B"]) expect(csv.find((l) => l.includes(n))!.split(";")[druh]).toBe("vyráběný");
    const flat = bomCsv(computeBom(top, info)).split("\r\n");
    // plochý kusovník nemá sloupce Úroveň / Nadřazená pozice strukturovaného (vlna 24, kolo 6, RPL-N-BOM-STRUKT) – vlastní index
    const druhFlat = flat[0].replace(/^\uFEFF/, "").split(";").indexOf("Druh");
    expect(flat.filter((l) => /Díl [AB]/.test(l)).every((l) => l.split(";")[druhFlat] === "vyráběný")).toBe(true);
  });
  it("GUI-B08 / K1-7: připojovací rozměry listu sestavy – volné díry ukotvené základny (Ø, rozteč), díra s čepem se nepočítá", async () => {
    const ws = new MemoryWorkspace();
    const asm = [
      "nový díl Základna",
      "kvádr 200 100 10",
      "díra 9 skrz v 20 20",
      "díra 9 skrz v 180 20",
      "díra 9 skrz v 20 80",
      "díra 9 skrz v 180 80",
      "díra 10,5 skrz v 100 50",
      "nový díl Čep",
      "válec 10 30",
      "nová sestava Rám",
      'vložit "Základna" ukotvit',
      'vložit "Čep" v 100 50 10',
      "výkres A3 na šířku pohledy přední,horní",
      "výkres kusovník ano",
      "výkres balónky ano",
      "výkres stav",
    ];
    const r = await runScript(ws, asm.join("\n"), hostOf());
    const txt = formatConsole(r);
    const line = txt.split("\n").find((l) => l.startsWith("Kontrola listu sestavy"))!;
    expect(line).toContain("připojovací rozměry 0/3 (volné díry ukotvené komponenty Základna)");
    expect(line).not.toContain("nezkontrolovány");
    expect(txt).toMatch(/chybí: .*připojovací rozměry \(0\/3: 4× Ø9 \(Základna\), rozteč děr 160 \(X, Základna\), rozteč děr 60 \(Y, Základna\)\)/);
    // díra Ø10,5 s čepem v ose = vnitřní uložení, ne připojovací rozměr
    expect(line).not.toContain("10,5");
    expect(txt).not.toMatch(/připojovací rozměry \([^)]*10,5/);
    // konstruktér okótuje průměr a rozteče děr základny v pohledu shora → 3/3, chybí jen výkresy dílů
    const r2 = await runScript(ws, ["výkres kóta průměr pohled horní střed 20 20", "výkres kóta vodorovně pohled horní 20 20 180 20", "výkres kóta svisle pohled horní 180 20 180 80", "výkres stav"].join("\n"), hostOf());
    const t2 = formatConsole(r2);
    expect(t2.split("\n").find((l) => l.startsWith("Kontrola listu sestavy"))).toContain("připojovací rozměry 3/3");
    expect(t2).not.toMatch(/chybí: [^\n]*připojovací rozměry/);
  });

  it("GUI-B08 / K1-7: sestava bez volných děr základu – výpis beze změny „nezkontrolovány (určí konstruktér)“", async () => {
    const { asmConnectionDims, connDimCheck } = await import("../drawing-sheetcheck");
    const { emptyDoc } = await import("../types");
    const { emptyAssembly, partComponent } = await import("../assembly");
    const plate = (holes: [number, number][], d = 9): CadDoc => ({ ...emptyDoc("Deska"), features: [{ id: "b", name: "Kvádr 1", type: "box", size: [100, 60, 10], position: [0, 0, 0], centered: false, mode: "new" }, ...holes.map(([x, y], i) => ({ id: `h${i}`, name: `Díra ${i + 1}`, type: "hole", position: [x, y, 10], axis: "Z", flip: false, diameter: d, depth: 0, cbDiameter: 0, cbDepth: 0 }))] } as CadDoc);
    const box: [[number, number, number], [number, number, number]] = [[0, 0, 0], [100, 60, 10]];
    // bez ukotvené komponenty / bez děr: null
    expect(asmConnectionDims({ ...emptyAssembly("S"), components: [partComponent(plate([[10, 10]]))] }, box)).toBeNull();
    expect(asmConnectionDims({ ...emptyAssembly("S"), components: [{ ...partComponent(plate([])), fixed: true }] }, box)).toBeNull();
    // díry na kružnici → roztečná kružnice Ø; jediná díra → poloha od kraje (kterýkoli kraj)
    const ring = plate([0, 90, 180, 270].map((a) => [50 + 20 * Math.cos((a * Math.PI) / 180), 30 + 20 * Math.sin((a * Math.PI) / 180)] as [number, number]));
    const c1 = asmConnectionDims({ ...emptyAssembly("S"), components: [{ ...partComponent(ring), fixed: true }] }, box)!;
    expect(c1.dims.map((x) => x.label)).toEqual(["4× Ø9 (Deska)", "roztečná kružnice Ø40 (Deska)"]);
    const c2 = asmConnectionDims({ ...emptyAssembly("S"), components: [{ ...partComponent(plate([[15, 40]])), fixed: true }] }, box)!;
    expect(c2.dims.map((x) => [x.label, x.values])).toEqual([["Ø9 (Deska)", [9]], ["poloha díry 15 od kraje (X, Deska)", [15, 85]], ["poloha díry 20 od kraje (Y, Deska)", [40, 20]]]);
    // LT28-19: šrouby uvnitř vložené podsestavy obsazují díry základu
    const screw = (p: [number, number]) => partComponent({ ...emptyDoc("Šroub"), features: [{ id: "s", name: "Válec 1", type: "cylinder", radius: 4, height: 10, axis: "Z", position: [p[0], p[1], 0], op: "new" }] } as unknown as CadDoc);
    const four = [0, 90, 180, 270].map((a) => [20 * Math.cos((a * Math.PI) / 180), 20 * Math.sin((a * Math.PI) / 180)] as [number, number]);
    const sub = { ...emptyAssembly("Příložka se šrouby"), components: four.map(screw) };
    const inSub = { ...partComponent(emptyDoc("x")), source: { kind: "asm", doc: sub }, placement: { position: [50, 30, 10], rotation: [0, 0, 0] } } as unknown as ReturnType<typeof partComponent>;
    expect(asmConnectionDims({ ...emptyAssembly("S"), components: [{ ...partComponent(ring), fixed: true }, inSub] }, box)).toBeNull();
    const chk = connDimCheck(c2.dims, [{ s: "Ø9", layer: "dim" }, { s: "85", layer: "dim" }, { s: "40" }]);
    expect(chk.map((x) => x.present)).toEqual([true, true, true]);
    // souosá vazba s poloměrem díry = obsazená díra (šroub / čep), nic ke kontrole
    const base = { ...partComponent(plate([[15, 40]])), fixed: true };
    const pin = partComponent(emptyDoc("Kolík"));
    expect(asmConnectionDims({ ...emptyAssembly("S"), components: [base, pin], mates: [{ id: "m", type: "concentric", a: { compId: pin.id, face: 0 }, b: { compId: base.id, face: 5, radius: 4.5 } }] }, box)).toBeNull();
    // souosá vazba na základ bez poloměru s komponentou bez osy – obsazenost nelze posoudit → nezkontrolováno
    expect(asmConnectionDims({ ...emptyAssembly("S"), components: [base, pin], mates: [{ id: "m", type: "concentric", a: { compId: pin.id, face: 0 }, b: { compId: base.id, face: 5 } }] }, box)).toBeNull();
  });
  it("B07b: kóta v detailu má vazbu na model – po změně měřítka detailu zůstane na geometrii detailu a hodnota je 4", async () => {
    const { bindDetailDims, dimDetailRef, withAnnotations, withDetailRef } = await import("../drawing");
    const { sheetMeta, sheetOptions } = await import("../drawing-agent");
    const { drawExtras } = await import("../engine/asm-status");
    const ws = new MemoryWorkspace();
    const pin = ['nový díl "Čep"', "skica XY: čára 0 0 0 20 30 20 30 17 34 17 34 20 60 20 60 0", "rotovat osa X", "výkres A3 na šířku pohledy přední,pravý", "kótovat nic"];
    const r = await runScript(ws, [...pin, "výkres detail přední v 32 18 poloměr 6 měřítko 4:1", "výkres kóta vodorovně pohled detail A 30 20 34 20", "výkres stav"].join("\n"), hostOf());
    expect(formatConsole(r)).toMatch(/kóta 4 \(detail A \(4:1\), vodorovně, přichyceno ke geometrii\)/);
    const dim = dimsOf(ws).find((a) => dimDetailRef(a))!;
    // body kóty v souřadnicích pohledu, ze kterého je detail (osa zápichu šířky 4 na povrchu čepu)
    expect(dimDetailRef(dim)).toEqual({ label: "A", view: "front", p1: [30, -20], p2: [34, -20] });
    const sheetRes = async () => {
      const d = ws.present();
      const sh = d.drawings![0];
      return { res: await kernel.drawing(d, sheetMeta(d, sh, 0, await drawExtras(ws, kernel, d)), sheetOptions(sh)), anns: sh.annotations ?? [] };
    };
    /** kóta 4 na listu: body a text leží v kruhu detailu */
    const inDetail = async () => {
      const { res, anns } = await sheetRes();
      const det = res.details!.find((x) => x.label === "A")!;
      const C = [det.x + det.w / 2, det.y + det.h / 2];
      const bound = bindDetailDims(res, anns).find((a) => a.id === dim.id) as unknown as { a: [number, number]; b: [number, number] };
      const pts = [bound.a, bound.b];
      const txt = withAnnotations(res, anns).texts.find((t) => t.layer === "dim" && t.s === "4");
      return { det, pts, inside: pts.every((p) => Math.hypot(p[0] - C[0], p[1] - C[1]) <= det.w / 2 + 0.01), txt };
    };
    const at4 = await inDetail();
    expect(at4.det.scale).toBe(4);
    expect(at4.inside).toBe(true);
    expect(at4.txt).toBeTruthy();
    // měřítko detailu 6:1 – detail se zvětší a posune; kóta jde s ním (dřív zůstala na místě listu a hodnota byla 16/6)
    const r2 = await runScript(ws, ["výkres detail A měřítko 6:1", "výkres stav"].join("\n"), hostOf());
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/Kóty a popisy \(1, z toho vygenerovaných 0\):\n {2}list: 4 \*/);
    expect(t2).not.toMatch(/detail A nemá jedinou kótu/);
    const at6 = await inDetail();
    expect(at6.det.scale).toBe(6);
    expect(at6.inside).toBe(true);
    expect(at6.txt).toBeTruthy();
    // vzdálenost bodů na listu = 4 × měřítko detailu (24 mm), body na geometrii: 30 a 34 v pohledu → x detailu
    expect(Math.abs(at6.pts[1][0] - at6.pts[0][0])).toBeCloseTo(24, 6);
    const src = at6.det.src!;
    expect(at6.pts[0][0]).toBeCloseTo(at6.det.x + (30 - (src.cx - src.r)) * 6, 6);
    // GUI: kóta naklikaná v kruhu detailu dostane tutéž vazbu (zpětný převod listu → pohled)
    const { res } = await sheetRes();
    const gui = withDetailRef(res, { id: "g", view: "sheet", type: "dim", kind: "horizontal", a: at6.pts[0], b: at6.pts[1], offset: 8 } as typeof dim);
    expect(dimDetailRef(gui)!.label).toBe("A");
    expect(dimDetailRef(gui)!.p1[0]).toBeCloseTo(30, 6);
    expect(dimDetailRef(gui)!.p2[0]).toBeCloseTo(34, 6);
    // kóta mimo detail zůstane s vazbou jen na list
    expect(dimDetailRef(withDetailRef(res, { id: "h", view: "sheet", type: "dim", kind: "horizontal", a: [20, 20], b: [40, 20], offset: 8 } as typeof dim))).toBeUndefined();
  }, 240_000);
  it("B07c / Q-U12c: dvě hrany – nabídka variant (úhel, hloubka, délky hran; rovnoběžné vzdálenost), u skryté stěny díry výchozí hloubka", async () => {
    const { defaultEdgeVariant, twoEdgeDim, twoEdgeVariants } = await import("../drawing-dim-variants");
    const { dimValue } = await import("../drawing-marks");
    // řez slepou dírou se zahloubením (souřadnice pohledu, y dolů): čelo y 0, stěna díry skrytá od zahloubení (y 4) ke dnu (y 12)
    const face = { a: [0, 0] as [number, number], b: [40, 0] as [number, number] };
    const wall = { a: [15, 4] as [number, number], b: [15, 12] as [number, number] };
    const bottom = { a: [15, 12] as [number, number], b: [25, 12] as [number, number] };
    const views = [{ key: "front", px: 50, py: 50, x0: 0, y0: 0, w: 40, h: 20, s: 2, ents: [{ t: "line", ...face }, { t: "line", ...wall, hidden: true }, { t: "line", ...bottom, hidden: true }] }] as never;
    const sel = (...ls: { a: [number, number]; b: [number, number] }[]) => ls.map((l) => ({ view: "front", pick: { kind: "line" as const, ...l } }));
    const M = { linear: "auto" as const, circle: "auto" as const };
    const v = twoEdgeVariants(sel(face, wall));
    expect(v.map((x) => x.label)).toEqual(["úhel 90°", "hloubka 25 (hrana 1 od hrany 2)", "hloubka 12 (hrana 2 od hrany 1)", "délka hrany 1 40", "délka hrany 2 8"]);
    // dosud: dvě kolmé hrany = jen úhel 90°; teď u skryté stěny díry výchozí hloubka 12 (od čela ke dnu, ne délka stěny 8)
    expect(defaultEdgeVariant({ views } as never, sel(face, wall))).toBe("depth2");
    const at: [number, number] = [120, 60];
    const depth = twoEdgeDim({ views } as never, sel(face, wall), at, M, "depth2")!;
    expect(depth).toMatchObject({ type: "dim", kind: "vertical", view: "front" });
    expect(dimValue(views, depth as never)).toBeCloseTo(12, 9);
    expect(dimValue(views, twoEdgeDim({ views } as never, sel(face, wall), at, M, "edge2")! as never)).toBeCloseTo(8, 9);
    expect(twoEdgeDim({ views } as never, sel(face, wall), at, M, "angle")).toMatchObject({ kind: "angle" });
    // stěna, která začíná na čele: délka hrany = hloubka – nabídne se jednou (hloubka)
    const wall2 = { a: [15, 0] as [number, number], b: [15, 12] as [number, number] };
    expect(twoEdgeVariants(sel(face, wall2)).map((x) => x.key)).toEqual(["angle", "depth1", "depth2", "edge1"]);
    // rovnoběžné hrany (čelo a dno): vzdálenost 12 výchozí, délky hran v nabídce
    const par = twoEdgeVariants(sel(face, bottom));
    expect(par.map((x) => x.label)).toEqual(["vzdálenost 12", "délka hrany 1 40", "délka hrany 2 10"]);
    expect(defaultEdgeVariant({ views } as never, sel(face, bottom))).toBe("dist");
    // obě hrany viditelné a kolmé (roh kvádru): výchozí zůstává úhel jako dosud
    const side = { a: [40, 0] as [number, number], b: [40, 20] as [number, number] };
    expect(defaultEdgeVariant({ views: [{ key: "front", px: 0, py: 0, x0: 0, y0: 0, w: 40, h: 20, s: 1, ents: [{ t: "line", ...face }, { t: "line", ...side }] }] } as never, sel(face, side))).toBe("angle");
    // řez (stěna viditelná): stěna začíná uvnitř čela (T) → výchozí hloubka podél stěny
    const viewsSec = [{ key: "front", px: 0, py: 0, x0: 0, y0: 0, w: 40, h: 20, s: 1, ents: [{ t: "line", ...face }, { t: "line", ...wall2 }] }] as never;
    expect(defaultEdgeVariant({ views: viewsSec } as never, sel(face, wall2))).toBe("depth2");
    expect(defaultEdgeVariant({ views: viewsSec } as never, sel(wall2, face))).toBe("depth1");
    // jiný výběr než dvě hrany: žádná nabídka
    expect(twoEdgeVariants([{ view: "front", pick: { kind: "point", p: [0, 0] } }])).toEqual([]);
  });
});
