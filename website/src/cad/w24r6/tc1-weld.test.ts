/**
 * Vlna 24, kolo 6, stopa tc1 – značka svaru: jedna pravidla pro všechny cesty (cad/asm-weld-check.ts).
 *  - R4O2-4: `sestava svar` odmítne metodu mimo ISO 4063, velikost 0 a úhel ≥ 180° stejným textem jako `svar` v dílu;
 *  - R4O2-5: dokument z JSON / souboru se značkou, kterou by text odmítl, dá ⚠ asm.weld-invalid u každé značky a výstup
 *    výkresu je PRACOVNÍ (ne HOTOVO);
 *  - R4O2-6: po přesunu komponenty se dotyk hlídá ve výpisu `sestava svary`, v `kontrola sestava` i ve výstupu výkresu.
 * Neutrální geometrie: deska 60×40×10 a sloupek 10×10×40 postavený na ní.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { asmWeldIssues, asmWeldTouchIssues, weldSymProblems } from "../asm-weld-check";
import { WELD_DEFAULT } from "../asm-weld";
import { docOpenPoints } from "../drawing-openpoints";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { entryLines, formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import type { AsmWeld, CadDoc } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const err = (t: string) => parseAgentText(t).errors[0]?.message ?? "";
const ok = (t: string) => expect(parseAgentText(t).errors, t).toEqual([]);

const SETUP = ['nový díl "Deska"', "kvádr 60 40 10", 'nový díl "Sloupek"', "kvádr 10 10 40", 'nová sestava "Svarek"', 'vložit "Deska" ukotvit', 'vložit "Sloupek" v 25 15 10', 'sestava svar "Deska" "Sloupek" koutový a5 délka 20'];
// list sestavy agenta potřebuje výkres každého vyráběného dílu (R22, int3 – jinak ✗ drawing.asm-incomplete a export odmítnut):
// souhra kola 6 (int4) – výstup výkresu sestavy se tu posuzuje až s výkresy dílů, aby PRACOVNÍ způsobila značka svaru
const PART_DRAWINGS = ["výkresy dílů", 'záložka "Svarek"', "sestava obnovit vše"];

describe("R4O2-4 – zápis textem: sestava svar a svar v dílu, stejná pravidla a stejný text", () => {
  it("metoda mimo ISO 4063, velikost 0 a úhel ≥ 180° = ✗ (nová značka i úprava)", () => {
    const proc = "svar: metoda je číslo ISO 4063 (111, 131, 135, 136, 141, 21)";
    expect(err("sestava svar 1 metoda 99999")).toBe(proc);
    expect(err("sestava svar 1 metoda abc")).toBe(proc);
    expect(err('sestava svar "Deska" "Sloupek" koutový a5 metoda 1a')).toBe(proc);
    expect(err("assembly weld 1 process 99999")).toBe(proc);
    // díl: týž text
    expect(err("svar koutový a5 hrany E1 metoda abc")).toBe(proc);
    expect(err("svar koutový a5 hrany E1 metoda 99999")).toBe(proc);
    expect(err("sestava svar 1 a0")).toMatch(/^svar: velikost musí být větší než 0, ne a0/);
    expect(err('sestava svar "Deska" "Sloupek" V s0')).toMatch(/velikost musí být větší než 0, ne s0/);
    expect(err("sestava svar 1 velikost 0")).toMatch(/velikost musí být větší než 0, ne 0/);
    expect(err("svar koutový a0 hrany E1")).toMatch(/koutový svar potřebuje velikost/);
    // vlna 24, kolo 10 (VER6-SVAR-UHEL): mez úhlu = mez jádra podle úpravy (α V/Y/X ≤ 150°, β ½V… ≤ 75°), ne „méně než 180°“;
    // úprava značky bez typu v příkazu dostane obecnou mez hned, typ uložené značky ověří applyAsmWeld
    expect(err("sestava svar 1 úhel 400")).toBe("svar: úhel úpravy je 0 (bez údaje) až 150° (úkos β u ½V, ½Y, K, U, 2U, J, 2J nejvýš 75°), ne 400");
    expect(err("svar tupý V úhel 400 hrana E1")).toBe("svar: úhel úpravy V (rozevření α) je větší než 0 a nejvýš 150°, ne 400");
    expect(err("sestava svar 1 úhel 180")).toMatch(/nejvýš 75°\), ne 180$/);
    expect(err("sestava svar 1 počet 0")).toMatch(/počet musí být celé číslo ≥ 1, ne 0/);
    // platné hodnoty dál projdou
    ok("sestava svar 1 metoda 135");
    ok("sestava svar 1 úhel 60");
    ok('sestava svar "Deska" "Sloupek" V s8 úhel 60 metoda 141');
    ok("svar tupý V úhel 60 hrana E1");
    ok("svar koutový a5 hrany E1 metoda 135");
  });
});

describe("R4O2-5 – uložená data značky se přepočtou (bez tiché normalizace)", () => {
  it("weldSymProblems: výchozí a platné značky bez nálezu; podvržené hodnoty každá zvlášť", () => {
    expect(weldSymProblems(WELD_DEFAULT())).toEqual([]);
    expect(weldSymProblems({ kind: "V", size: 8, prefix: "s", angle: 60, gap: 2, rootFace: 1, process: "135", count: 3 })).toEqual([]);
    expect(weldSymProblems({ kind: "spot", size: 6, prefix: "Ø", process: 21 })).toEqual([]);
    const p = weldSymProblems({ kind: "fillet", size: -4, prefix: "s", angle: 400, count: 0, process: "abc", length: -1 });
    expect(p.join("\n")).toMatch(/velikost -4 – musí být větší než 0/);
    expect(p.join("\n")).toMatch(/nepatří k typu Koutový/);
    expect(p.join("\n")).toMatch(/úhel 400/);
    expect(p.join("\n")).toMatch(/počet 0 – celé číslo ≥ 1/);
    expect(p.join("\n")).toMatch(/metoda „abc“ – metoda je číslo ISO 4063/);
    expect(p.join("\n")).toMatch(/délka -1 – nesmí být záporná/);
    expect(weldSymProblems({ kind: "kruhový" }).join()).toMatch(/typ „kruhový“ není typ svaru/);
  });

  it("asmWeldIssues: chybějící komponenta, týž spoj dvakrát, tatáž komponenta, duplicitní id", () => {
    const w = (o: Partial<AsmWeld>): AsmWeld => ({ id: "w1", a: "A", b: "B", sym: WELD_DEFAULT(), ...o });
    const doc = { kind: "assembly", name: "S", components: [{ id: "A", name: "Deska" }, { id: "B", name: "Sloupek" }], asmWelds: [w({}), w({ id: "w2", a: "B", b: "A" }), w({ id: "w1", a: "A", b: "A" }), w({ id: "w4", b: "X" })] } as unknown as CadDoc;
    const t = asmWeldIssues(doc).map((x) => `${x.i}: ${x.problems.join("; ")}`);
    expect(t).toEqual([expect.stringMatching(/^1: týž spoj „Sloupek“ × „Deska“ jako značka 1$/), expect.stringMatching(/^2: obě strany spoje jsou komponenta „Deska“.*id „w1“ má i značka 1$/), expect.stringMatching(/^3: komponenta B „X“ v sestavě není$/)]);
  });
});

describe("R4O2-5, R4O2-6 – engine: výpis, kontrola sestava, načtení JSON a výstup výkresu", () => {
  it("po přesunu komponenty: sestava svary / kontrola sestava ⚠ bez dotyku, výkres PRACOVNÍ (ne HOTOVO)", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...SETUP, "sestava svary", 'sestava komponenta "Sloupek" v 200 0 0', "sestava svary", "kontrola sestava", ...PART_DRAWINGS, "výkres export pdf"].join("\n"), host());
    const full = formatFull(r);
    // před přesunem bez nálezu
    expect(r.entries.filter((e) => entryLines(e).includes(9) && e.code === "asm.weld-invalid")).toEqual([]);
    const at = (line: number) => r.entries.filter((e) => entryLines(e).includes(line) && e.code === "asm.weld-invalid").map((e) => `${e.level} ${e.text}`);
    expect(at(11)).toEqual([expect.stringMatching(/^warn značka svaru 1 „Svar 1“: komponenty „Deska“ a „Sloupek“ se nedotýkají – vzdálenost (≥ )?\d+(,\d+)? mm \(nejvýš 3 mm\)/)]);
    expect(at(12)).toEqual(at(11));
    expect(full).toMatch(/= L12 check "Svarek" asm .*welds\.bad=1/);
    expect(full).not.toMatch(/drawing\.asm-incomplete/);
    expect(full).toMatch(/⚠ L16 drawing\.output-working .*značka svaru 1 „Svar 1“: komponenty „Deska“ a „Sloupek“ se nedotýkají/);
    expect(full).not.toMatch(/drawing\.output-ready/);
  }, 240_000);

  it("podvržený JSON dokument: ⚠ u každé značky při načtení, výpis i výstup výkresu PRACOVNÍ", async () => {
    const ws = new MemoryWorkspace();
    await runScript(ws, [...SETUP, ...PART_DRAWINGS].join("\n"), host());
    const good = ws.present();
    expect(good.asmWelds?.length).toBe(1);
    const bad = { kind: "fillet", size: -4, prefix: "s", angle: 400, count: 0, process: "abc", length: 20 };
    const forged: CadDoc = { ...good, name: "SvarekX", asmWelds: [{ ...good.asmWelds![0], sym: bad }, { ...good.asmWelds![0], id: "dup1", sym: bad }] };
    const r = await runScript(new MemoryWorkspace(), [JSON.stringify(forged), "sestava svary", "výkres export pdf"].join("\n"), host());
    const full = formatFull(r);
    const l1 = r.entries.filter((e) => entryLines(e).includes(1) && e.code === "asm.weld-invalid");
    expect(l1).toHaveLength(2);
    expect(l1[0].text).toMatch(/značka svaru 1 „Svar 1“: velikost -4 – musí být větší než 0; .*metoda „abc“/);
    expect(l1[1].text).toMatch(/značka svaru 2 „Svar 2“: .*týž spoj „Deska“ × „Sloupek“ jako značka 1/);
    expect(r.entries.filter((e) => entryLines(e).includes(2) && e.code === "asm.weld-invalid").map((e) => e.text)).toEqual(l1.map((e) => e.text));
    expect(full).not.toMatch(/drawing\.asm-incomplete/);
    expect(full).toMatch(/⚠ L3 drawing\.output-working .*značka svaru 1 „Svar 1“: velikost -4/);
    expect(full).not.toMatch(/drawing\.output-ready/);
  }, 240_000);
});

describe("GUI – otevřené body výstupu výkresu (docOpenPoints) bez enginu", () => {
  // vyráběný díl s výkresem a číslem (jinak je otevřeným bodem i bom.make-incomplete – vk2, R21; souhra kola 6 int4)
  const src = (name: string) => ({ kind: "part", doc: { app: "mnastrojarna-cad", version: 2, kind: "part", name, material: "ocel", features: [], props: { number: `N-${name}` }, drawings: [{ id: `d-${name}`, name: "List 1", options: {}, meta: {}, annotations: [] }] } });
  const doc = { kind: "assembly", name: "S", features: [], components: [{ id: "A", name: "Deska", source: src("Deska") }, { id: "B", name: "Sloupek", source: src("Sloupek") }], asmWelds: [{ id: "w1", a: "A", b: "B", sym: WELD_DEFAULT() }] } as unknown as CadDoc;
  it("data značky bez jádra; dotyk přes clearance aplikace (cad.clearance)", async () => {
    expect(await docOpenPoints(doc)).toEqual([]);
    const forged = { ...doc, asmWelds: [{ ...doc.asmWelds![0], sym: { ...WELD_DEFAULT(), process: "abc" } }] } as CadDoc;
    expect((await docOpenPoints(forged)).join("\n")).toMatch(/značka svaru 1 „Svar 1“: metoda „abc“/);
    const far = async () => ({ dist: [{ d: 140, exact: true }] });
    expect((await docOpenPoints(doc, undefined, { clearance: far })).join("\n")).toMatch(/komponenty „Deska“ a „Sloupek“ se nedotýkají – vzdálenost 140 mm/);
    expect(await asmWeldTouchIssues(doc, async () => ({ dist: [{ d: 0.5, exact: true }] }))).toEqual([]);
  });
  it("window.mncad.exportDrawing / drawingStatus: jádro okna přijde v extras (weldClearance), ne jen v enginu", async () => {
    const far = async () => ({ dist: [{ d: 140, exact: true }] });
    const compute = (async () => ({})) as never;
    expect((await docOpenPoints(doc, { compute, extras: { weldClearance: far as never } })).join("\n")).toMatch(/se nedotýkají – vzdálenost 140 mm/);
    // spočtené nálezy (engine – drawExtras) mají přednost a jádro se znovu neptá
    expect(await docOpenPoints(doc, { compute, extras: { weldIssues: [], weldClearance: far as never } })).toEqual([]);
  });
});
