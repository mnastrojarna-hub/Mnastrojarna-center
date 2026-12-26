/**
 * Vlna 25 kolo 4 (A21): vymyšlený rozměr nesmí projít jako HOTOVO – engine + skutečné jádro, celou cestou textu
 * (`zakázka začít` → `zadání "…"` → model → `výkres z modelu` → `předat`). Syntetické díly (zkušební příruba T01
 * a deska z neutrální zkušební předlohy) – žádná data zákazníka.
 * Kolo 5: výslovně zadaný rozměr, který má model jinak (celková výška 35 ≠ 32), je NESHODA → BLOKOVÁNO, ne K POTVRZENÍ;
 * „dle uvážení“ omlouvá jen doplněné rozměry, nikdy rozpor se zadaným.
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
import { protocolReference } from "../reference/__fixtures__/protocol-ref";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const val = (r: RunReport, key: string) => r.entries.filter((e) => e.code === "value" && e.text.includes(key)).map((e) => e.text);
const T01 = "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3.";
const MODEL = ["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0", "díra 10 skrz v 45 0", "pole kruhové 4 osa Z v 0 0 0", "materiál ČSN 11 523", "výkres z modelu A3"];

/** výška náboje 23 místo 20 (celková 35 ≠ 32 ze zadání) – rozměr, který nikdo nezadal */
const INVENTED = MODEL.map((l) => (l === "válec 60 20 v 0 0 12" ? "válec 60 23 v 0 0 12" : l));

describe("A21: rozměr bez zadání / předlohy → K POTVRZENÍ, nikdy HOTOVO (engine + jádro)", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const dxf = draftToDxfFile(protocolReference()).data as unknown as Uint8Array | string;
  const bytes = typeof dxf === "string" ? new TextEncoder().encode(dxf) : dxf;
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({ "zkusebni-deska.dxf": bytes }), now: () => Date.parse("2026-12-11T10:00:00Z") });
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), hostOf());
    return { r, t: formatConsole(r), ws };
  };

  it("pozitivní: T01 s plným zadáním → HOTOVO, nic doplněno agentem", async () => {
    const { r, t } = await run(['zakázka začít model "Priruba"', `zadání "${T01}"`, ...MODEL, "předat"]);
    expect(t).toMatch(/✓ zadání zapsáno do deníku zakázky Z\d{8}-\w{4} – rozměry v zadání: 120, 12, 60, 32, 40, 10, 90$/m);
    expect(t, t).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav HOTOVO/);
    expect(t).toMatch(/Rozměry proti zadání: doplněno agentem 0/);
    expect(val(r, "state=hotovo")[0]).toMatch(/added=0/);
    expect(codes(r, "handover.ready")).toHaveLength(1);
  }, 300_000);

  it("negativní (kolo 5): vymyšlená výška náboje 23 (zadání: celková 32) → NESHODA, předání BLOKOVÁNO, ne K POTVRZENÍ", async () => {
    const { r, t } = await run(['zakázka začít model "Priruba"', `zadání "${T01}"`, ...INVENTED, "předat"]);
    expect(t, t).toMatch(/– stav BLOKOVÁNO/);
    expect(t).toMatch(/NESHODA \(A21\): výslovně zadaný rozměr má model jinak: celková výška: zadání 32, model 35/);
    expect(t).toMatch(/Rozměry proti zadání: NESHODA 1/);
    expect(codes(r, "handover.brief-mismatch")[0]?.level).toBe("error");
    expect(codes(r, "handover.ready")).toHaveLength(0);
    expect(val(r, "state=hotovo")).toHaveLength(0);
    // vlna 25 kolo 8 (R24 pevná struktura): volný text „Hotovo.“ je jen poznámka – stav zůstane BLOKOVÁNO, do zprávy se nedostane
    const r2 = await runScript(new MemoryWorkspace(), ['zakázka začít model "Priruba"', `zadání "${T01}"`, ...INVENTED, 'předat "Hotovo."'].join("\n"), hostOf());
    expect(val(r2, "state=hotovo")).toHaveLength(0);
    expect(formatConsole(r2)).toMatch(/volný text předání je jen poznámka/);
  }, 300_000);

  it("negativní: zakázka bez zadání a bez předlohy → K POTVRZENÍ „zadání nezapsáno“; zadání bez zakázky se s ničím neporovná", async () => {
    const { r, t } = await run(['zakázka začít model "Priruba"', ...MODEL, "předat"]);
    expect(t, t).toMatch(/– stav K POTVRZENÍ/);
    expect(t).toMatch(/zadání nezapsáno – MNCAD nemá s čím porovnat rozměry/);
    expect(t).toMatch(/Zadání: nezapsáno – rozměry nelze porovnat \(A21\)/);
    expect(codes(r, "handover.ready")).toHaveLength(0);
    const { t: t2 } = await run(['nový díl "X"', `zadání "${T01}"`]);
    expect(t2).toMatch(/zadání bez zakázky se s ničím neporovná/);
  }, 300_000);

  it("pozitivní: „rozměry dle uvážení“ → HOTOVO, doplněné prvky jen vypsané; rozpor se zadaným rozměrem uvážení neomlouvá", async () => {
    const { t } = await run(['zakázka začít model "Priruba"', `zadání "${T01} Ostatní rozměry dle uvážení."`, ...MODEL.slice(0, -1), "díra 5 skrz v 30 -30", MODEL[MODEL.length - 1], "předat"]);
    expect(t, t).toMatch(/– stav HOTOVO/);
    expect(t).toMatch(/Rozměry proti zadání: doplněno agentem [1-9]\d* \(zadání: rozměry dle uvážení\)/);
    expect(t).toMatch(/díra Ø5 v 30; -30 – zadání ji nezná/);
    const { t: t2 } = await run(['zakázka začít model "Priruba"', `zadání "${T01} Ostatní rozměry dle uvážení."`, ...INVENTED, "předat"]);
    expect(t2, t2).toMatch(/– stav BLOKOVÁNO/);
    expect(t2).toMatch(/NESHODA \(A21\)[^\n]*celková výška: zadání 32, model 35/);
  }, 300_000);

  it("se zdrojem (předloha): rozměr modelu, který předloha nemá → „rozměr bez zdroje“ (K POTVRZENÍ v otevřených bodech); kóta ze zadání je zdůvodněná", async () => {
    const pre = ['zakázka začít model "Deska"', 'nový díl "Deska"', 'překreslit "zkusebni-deska.dxf"', "kvádr 120 80 20", "díra 20 skrz v 60 40", "díra 8 skrz v 15 15", "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y"];
    const { t } = await run([...pre, "díra 9.5 hloubka 13 v 37 61 20", 'vymodelovat podle "zkusebni-deska.dxf"', "předat"]);
    expect(t, t).toMatch(/rozměr bez zdroje \(není v předloze ani v zadání\): [^\n]*9[,.]5 \(model\)[^\n]*13 \(model\)/);
    expect(t).not.toMatch(/[:,] 2 \(model\)/);
    expect(t).toMatch(/Rozměry proti předloze a zadání: bez zdroje [1-9]/);
    expect(t).not.toMatch(/stav HOTOVO/);
    // totéž se zadáním, které zahloubení výslovně uvádí: model i kóty listu z něj mají zdroj
    const { t: t2 } = await run([...pre.slice(0, 1), 'zadání "Doplňte zahloubení Ø6 hloubka 10 v bodě 60; 70 na horní ploše."', ...pre.slice(1), "díra 6 hloubka 10 v 60 70 20", "výkres z modelu", "kóty zdroje", "předat"]);
    expect(t2, t2).not.toMatch(/rozměr bez zdroje \(není v předloze ani v zadání\): [^\n]*6 \(model\)/);
    expect(t2).toMatch(/NEZDŮVODNĚNÉ 0/);
    expect(t2).toMatch(/Rozměry proti předloze a zadání: bez zdroje 0/);
    expect(t2.slice(t2.lastIndexOf("PROTOKOL PŘEDÁNÍ"))).not.toMatch(/K POTVRZENÍ \(A21\)/);
  }, 300_000);
});
