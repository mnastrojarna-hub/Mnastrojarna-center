/**
 * Přesnost a předání (vlna 25, R23 / R24, A11, A21, A22, kap. 4c.3–4c.5 a 4d) se skutečným jádrem: vlastní syntetické díly
 * (kolo, deska z neutrální zkušební předlohy reference/__fixtures__/protocol-ref.ts) – žádná data zákazníka.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../draft/index";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { draftToDxfFile } from "../draft/io/files";
import { readPdfPages } from "../drawing-readback";
import { protocolReference } from "../reference/__fixtures__/protocol-ref";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const val = (r: RunReport, key: string) => r.entries.filter((e) => e.code === "value" && e.text.includes(key)).map((e) => e.text);
// kolo 2 integrace: předání jen v zakázce – štítek původu NATIVNÍ (přehrání deníku) je podmínkou HOTOVO (4a.3)
// vlna 25 kolo 4 (A21): zadání uživatele v deníku – bez něj (a bez předlohy) předat nikdy HOTOVO
const WHEEL = ['zakázka začít model "Kolo"', 'zadání "Kolo Ø120 × 20, 6× díra Ø10 skrz na roztečné kružnici Ø90. Materiál ocel."', 'nový díl "Kolo"', "válec 120 20", "díra 10 skrz v 45 0 20", "kruhové pole 6 osa Z", "výkres z modelu"];

describe("přesnost a předání (R23 / R24, A11) – engine + jádro", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const dxf = draftToDxfFile(protocolReference()).data as unknown as Uint8Array | string;
  const bytes = typeof dxf === "string" ? new TextEncoder().encode(dxf) : dxf;
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({ "zkusebni-deska.dxf": bytes }), now: () => Date.parse("2026-12-11T10:00:00Z") });
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const pdfText = async (h: ReturnType<typeof hostOf>) => {
    const k = [...h.files.files.keys()].filter((n) => n.endsWith(".pdf")).pop();
    expect(k).toBeTruthy();
    const pages = await readPdfPages(new Uint8Array(h.files.files.get(k!)!.data));
    h.files.files.delete(k!);
    return pages.flatMap((p) => p.texts.map((t) => t.s)).join(" | ");
  };

  it("A11: výkres z modelu → změna Ø a počtu děr → předat BLOKOVÁNO (VAZBA ODPOJENA) → výkres přepočítat → pohledy, kóty i PDF nové", async () => {
    setLang("cs");
    const ws = new MemoryWorkspace();
    const h = hostOf();
    const r1 = await runScript(ws, [...WHEEL, "kóty zdroje", "výkres export pdf"].join("\n"), h);
    const t1 = formatConsole(r1);
    expect(t1).toMatch(/✓ výkres z modelu: list „List 1“ – pohledy, řez, osy, Chytré kóty z geometrie modelu, obecné tolerance ISO 2768-mK; vazba na model revize r·[0-9a-f]+/);
    expect(t1).toMatch(/Zdroje kót \(4\): originál 0 · model 4 /);
    expect(t1).toMatch(/a4 6× Ø10 skrz rovnoměrně – model/);
    const p1 = await pdfText(h);
    expect(p1).toMatch(/Ø120/);
    expect(p1).toMatch(/6× Ø10/);

    const r2 = await runScript(ws, ['zadání "Změna zákazníka: kolo Ø140, 8 děr. Materiál ocel."', 'upravit "Válec 1" radius=70', 'upravit "Pole 1" count=8', "předat"].join("\n"), h);
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav BLOKOVÁNO/);
    expect(t2).toMatch(/list „List 1“: VAZBA NA MODEL ODPOJENA – list je z revize r·[0-9a-f]+, model je r·[0-9a-f]+; výkres přepočítat/);
    expect(codes(r2, "drawing.link-detached")).toHaveLength(1);
    expect(codes(r2, "handover.blocked")).toHaveLength(1);
    // předat list ze starší revize jen čte – nezapíše do něj kóty z nového modelu
    expect(ws.findPart("Kolo")!.drawings![0].annotations.some((a) => a.type === "callout" && /6× Ø10/.test(a.lines[0] ?? ""))).toBe(true);

    const r3 = await runScript(ws, ["výkres přepočítat", "výkres stav", "výkres export pdf"].join("\n"), h);
    const t3 = formatConsole(r3);
    expect(t3).toMatch(/přední: Ø140 · 20/);
    // vlna 26 (V26-04, záměrná změna): `výkres z modelu` kreslí přírubu v řezu vodorovně a kruhový pohled vedle (levý) – ne horní
    expect(t3).toMatch(/(horní|levý): Ø90 · 8× Ø10 skrz rovnoměrně/);
    expect(t3).toMatch(/Kontrola kót: velikosti 5\/5 · polohy 3\/3/);
    const p3 = await pdfText(h);
    expect(p3).toMatch(/Ø140/);
    expect(p3).toMatch(/8× Ø10/);
    expect(p3).not.toMatch(/Ø120/);
    const r4 = await runScript(ws, "předat", h);
    // vlna 25 kolo 11 (a21h, záměrná změna): druhé zadání mění hodnoty prvního (Ø120 → Ø140, 6 → 8 děr) – přepis zadání
    // agent sám nepotvrdí → K POTVRZENÍ s bodem „změnu zadání potvrdí zákazník“; výkres sám je po přepočtu v pořádku (bez ✗)
    const t4 = formatConsole(r4);
    expect(t4, t4).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav K POTVRZENÍ/);
    expect(t4).toMatch(/zadání č\. 2 přepsalo dřívější zadání .*změnu zadání potvrdí zákazník/);
    expect(t4).not.toMatch(/VAZBA NA MODEL ODPOJENA|NESHODA [1-9]/);
    expect(codes(r4, "handover.blocked")).toHaveLength(0);
  }, 300_000);

  it("R23: odhad jen se souhlasem, „?“ na výkresu, v PDF, v tabulce i v STEP; stav K POTVRZENÍ, nikdy HOTOVO; R24 zakázané fráze", async () => {
    setLang("cs");
    const ws = new MemoryWorkspace();
    const h = hostOf();
    await runScript(ws, WHEEL.join("\n"), h);
    const r1 = await runScript(ws, ["kóta a2 odhad", 'kóta a2 odhad "souhlas: uživatel, 11. 12. 2026"', "kóta a4 doplní zákazník", "kóty zdroje", "výkres export pdf", "export step"].join("\n"), h);
    const t1 = formatConsole(r1);
    expect(codes(r1, "dim.estimate-consent")[0]?.level).toBe("error");
    expect(t1).toMatch(/a2 20\? – odhad se souhlasem „souhlas: uživatel, 11\. 12\. 2026“/);
    expect(t1).toMatch(/a4 6× Ø10\? skrz rovnoměrně – rozměr dodá zákazník/);
    expect(t1).toMatch(/a2 20\? – odhad \(souhlas: uživatel, 11\. 12\. 2026\) · K POTVRZENÍ \(odhad\)/);
    const doc = ws.findPart("Kolo") as CadDoc;
    const a = doc.drawings![0].annotations;
    expect((a[1] as { suffix?: string }).suffix).toBe("?");
    expect((a[3] as { lines: string[] }).lines[0]).toBe("6× Ø10? skrz rovnoměrně");
    const pdf = await pdfText(h);
    expect(pdf).toMatch(/20\?/);
    // vlna 25 kolo 10 (msg2, T04-3): samostatná tabulka r23 – nadpis, legenda a položky jako řádky tabulky (dřív jeden řádek patičky)
    expect(pdf).toMatch(/Kóty k potvrzení zákazníkem \(2\) \| \? = rozměr nedodán, nutno potvrdit \| • 20\? odhad \| • 6× Ø\? skrz rovnoměrně dodá zákazník/);
    const step = [...h.files.files.entries()].find(([n]) => n.endsWith(".step"));
    expect(new TextDecoder().decode(step![1].data).slice(0, 3000)).toMatch(/MNCAD R23 TO BE CONFIRMED: 2 dimension\(s\) marked \?/);

    const r2 = await runScript(ws, ['předat "Hotovo, zkontrolujte si to prosím"', 'předat "Vše sedí"', "předat"].join("\n"), h);
    // vlna 25 kolo 8 (R24 pevná struktura): volný text je jen poznámka – žádné ✗ z textu, stav určí protokol
    expect(codes(r2, "handover.forbidden-phrase")).toHaveLength(0);
    expect(codes(r2, "handover.false-claim")).toHaveLength(0);
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/volný text předání je jen poznámka/);
    expect(t2).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav K POTVRZENÍ/);
    expect(t2).toMatch(/Souhrn: SHODA 2 · NESHODA 0 · CHYBÍ 1 · NEČITELNÉ 0 · ODHAD 1 · ZMĚNA 0 · NEZDŮVODNĚNÉ 0/);
    expect(t2).toMatch(/nikdy „hotovo“/);
    expect(codes(r2, "handover.pending")).toHaveLength(1);
    expect(codes(r2, "handover.ready")).toHaveLength(0);
    // vlna 25 kolo 4 (ux): jediné otevřené body = kóty „?“ → ℹ drawing.output-confirm (dřív ⚠ drawing.output-working)
    expect(r2.entries.find((e) => e.code === "drawing.output-confirm")?.text).toMatch(/K POTVRZENÍ \(R23\): 2 kót s „\?“/);
    expect((ws.findPart("Kolo") as CadDoc).dimSources?.handover).toMatchObject({ state: "k-potvrzeni", counts: { estimate: 1, missing: 1 } });

    // zákazník potvrdil: zrušit „?“ a záznam; záměrná změna jen s modelem, který ji opravdu má
    const r3 = await runScript(ws, ["kóta a2 zrušit", "kóta a4 zrušit", 'kóta a1 změna "120→150, zákazník zvětšil kolo, uživatel"'].join("\n"), h);
    const ch = codes(r3, "dim.change-mismatch")[0];
    expect(ch?.level).toBe("error");
    expect(ch?.text).toMatch(/upravit "Válec 1" radius=75/);
    const r4 = await runScript(ws, ['upravit "Válec 1" radius=75', "výkres přepočítat", 'kóta a1 změna "120→150, zákazník zvětšil kolo, uživatel"', "předat"].join("\n"), h);
    const t4 = formatConsole(r4);
    expect(t4).toMatch(/a1 Ø150 – ZÁMĚRNÁ ZMĚNA 120 → 150 \(120→150, zákazník zvětšil kolo, uživatel\)/); // kolo 7 (qr): důvod doslova
    expect(t4).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav HOTOVO/);
    expect(t4).toMatch(/ZMĚNA 1/);
    expect(val(r4, "state=hotovo")).toHaveLength(1);
  }, 300_000);

  it("4c.3–4c.5: překreslit / vymodelovat podle → kontrolní výkres + protokol, rozdíl proti minulému protokolu, oprava přes strom; výkres z modelu vedle kontrolního listu; R23 NEZDŮVODNĚNÁ → kóta odhad", async () => {
    setLang("cs");
    const ws = new MemoryWorkspace();
    const h = hostOf();
    const r1 = await runScript(ws, ['nový díl "Deska"', 'překreslit "zkusebni-deska.dxf"'].join("\n"), h);
    const t1 = formatConsole(r1);
    expect(t1).toMatch(/překreslit „zkusebni-deska\.dxf“ – krok 1\/3 hotov: předloha načtena, soupis 20 položek \(kót 7\)/);
    expect(t1).toMatch(/P5 Ø20/);
    expect(val(r1, "step=model")).toHaveLength(1);
    const model = ["kvádr 120 80 20", "díra 18 skrz v 60 40", "díra 8 skrz v 15 15", "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y"];
    const r2 = await runScript(ws, [...model, 'překreslit "zkusebni-deska.dxf"'].join("\n"), h);
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/oprava P5 \(Ø18 ≠ Ø20\): upravit "Díra 1" diameter=20 – uprav prvek ve stromu, nekresli znovu/);
    expect(t2).toMatch(/oprava P18 \(Ocel ≠ S235JR\): výkres razítko/);
    const r3 = await runScript(ws, ['upravit "Díra 1" diameter=20', 'překreslit "zkusebni-deska.dxf"'].join("\n"), h);
    expect(formatConsole(r3)).toMatch(/Změna proti minulému protokolu \(1\): P5 Ø20: mismatch → match/);
    // vymodelovat podle: jen kontrola kót modelu (bez kontrolního výkresu znovu)
    const r4 = await runScript(ws, 'vymodelovat podle "zkusebni-deska.dxf"', h);
    expect(formatConsole(r4)).toMatch(/vymodelovat podle „zkusebni-deska\.dxf“ – kontrola kót modelu proti předloze hotova/);
    // výrobní list z modelu vedle kontrolního výkresu; rozměr, který předloha nemá (zahloubení), je NEZDŮVODNĚNÝ
    const r5 = await runScript(ws, ["díra 6 hloubka 10 v 60 70 20", "výkres z modelu", "kóty zdroje", "předat"].join("\n"), h);
    const t5 = formatConsole(r5);
    expect(t5).toMatch(/Výkres „Výrobní výkres“/);
    const d5 = ws.findPart("Deska") as CadDoc;
    expect(d5.drawings!.filter((s) => s.name === "Kontrolní výkres")).toHaveLength(1);
    expect(t5).toMatch(/originál P1/);
    const un = codes(r5, "dim.unjustified");
    expect(un.length).toBeGreaterThan(0);
    expect(un[0].text).toMatch(/předloha tento rozměr nemá – zeptej se uživatele \(R23\)/);
    expect(t5).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav BLOKOVÁNO/);
    expect(t5).toMatch(/NEZDŮVODNĚNÉ [1-9]/);
  }, 300_000);

  it("kolo 2 integrace (4a.3 × R24): předat bez zakázky = původ NEOVĚŘENO → BLOKOVÁNO, nikdy HOTOVO; v zakázce NATIVNÍ", async () => {
    setLang("cs");
    const ws = new MemoryWorkspace();
    const h = hostOf();
    const r = await runScript(ws, [...WHEEL.slice(1), "předat"].join("\n"), h);
    const t = formatConsole(r);
    expect(t).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) – stav BLOKOVÁNO/);
    expect(t).toMatch(/Původ: NEOVĚŘENO \(undetermined\)/);
    expect(t).toMatch(/původ NEOVĚŘENO – výstup bez štítku NATIVNÍ se nepřijímá: dokument nemá zakázku/);
    expect(codes(r, "handover.ready")).toHaveLength(0);
    expect(val(r, "origin=undetermined")).toHaveLength(1);
    const ws2 = new MemoryWorkspace();
    const r2 = await runScript(ws2, [...WHEEL, "předat"].join("\n"), hostOf());
    expect(formatConsole(r2)).toMatch(/Původ: NATIVNÍ – ověřeno přehráním \(native\)/);
    expect(val(r2, "origin=native")).toHaveLength(1);
  }, 300_000);
});
