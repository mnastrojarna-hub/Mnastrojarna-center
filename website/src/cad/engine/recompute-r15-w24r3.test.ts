/**
 * Vlna 24, kolo 3, stopa r – R15 (balík K14): přepočet výkresu po změně modelu v enginu se skutečným jádrem in-process
 * (stejná cesta jako CLI / `mncad serve` / konzole). Neutrální deska s dírou:
 *  * změna modelu zneplatní list (razítko přepočtu ≠ nynější model): ⚠ drawing.outdated ve `výkres stav` i na konci běhu,
 *    export listu agenta ✗ odmítnut (R15a / R15-agent);
 *  * `výkres přepočítat`: kóta má novou hodnotu, tolerance H7 a odsazení zůstanou; znovu kontrola úplnosti kót (R15b / R15e);
 *  * prvek smazán → kóta se nesmaže, je osiřelá (výpis, export agenta ✗), `výkres kóta … místo aN` ji připojí jinam se
 *    zachovanou tolerancí (R15b);
 *  * přepis hodnoty kóty na výkrese model nemění (R15c); vydaný list se přepočtem nepřepisuje (R15d);
 *  * nový prvek po přepočtu je hned v kontrole kót jako chybějící (R15e); `přepočítat vše` přepočítá i listy.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { modelId } from "../doc-outputs";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import type { RunReport } from "./protocol-types";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));
type Dim = { id: string; r?: number; suffix?: string; tolerance?: unknown; offset: number; ang?: number };

/** deska s dírou, dokótovaná ručně (Ø díry = a4 s H7) – úplná kontrola kót, export agenta projde */
const BASE = [
  'nový díl "Deska R"',
  "kvádr 100 60 20",
  "díra 8 skrz v 15 15 20",
  "výkres nepředepsané ISO 2768-mK",
  "výkres A3 na šířku pohledy přední,horní",
  "kótovat nic",
  "výkres kóta vodorovně pohled horní 0 0 100 0",
  "výkres kóta svisle pohled horní 0 0 0 60",
  "výkres kóta svisle pohled přední 0 0 0 20",
  "výkres kóta průměr pohled horní střed 15 15 r 4 odsazení 12",
  "výkres kóta vodorovně pohled horní 0 15 15 15",
  "výkres kóta svisle pohled horní 15 0 15 15",
  "výkres tolerance a4 H7",
];

describe("R15 – přepočet výkresu po změně modelu (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const doc = (ws: MemoryWorkspace): CadDoc => ws.findPart("Deska R")!;
  const dimA4 = (ws: MemoryWorkspace) => doc(ws).drawings![0].annotations[3] as unknown as Dim;

  it("R15a/b/e + agent: změna Ø díry → ⚠ outdated, export ✗; výkres přepočítat → Ø12 H7 (tolerance a odsazení zůstaly), export projde", async () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    const r1 = await runScript(ws, [...BASE, "výkres export pdf"].join("\n"), host);
    expect(pdfs(host.files), formatConsole(r1)).toHaveLength(1);
    const b1 = doc(ws).drawings![0].basis;
    expect(b1?.sig).toBe(modelId(doc(ws)).sig);
    const a4 = dimA4(ws);
    expect(a4.r).toBe(4);

    // změna modelu – list je zastaralý: stav ⚠, export agenta ✗ (žádný soubor)
    const r2 = await runScript(ws, ['upravit "Díra 1" diameter=12', "výkres stav", "výkres export pdf"].join("\n"), host);
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/⚠ Přepočet: model se změnil – list „List 1“ je spočítaný z modelu r·[0-9a-f]+, model je teď r·[0-9a-f]+/);
    expect(codes(r2, "drawing.outdated").some((x) => x.level === "warn")).toBe(true);
    expect(codes(r2, "drawing.outdated").some((x) => x.level === "error" && /export odmítnut/.test(x.text))).toBe(true);
    expect(pdfs(host.files)).toHaveLength(1);
    expect(doc(ws).drawings![0].basis?.sig).toBe(b1!.sig); // úprava modelu razítko přepočtu nemění

    // přepočet: nová hodnota, tolerance H7 a odsazení zůstanou; kontrola kót znovu (R15e); export projde
    const r3 = await runScript(ws, ["výkres přepočítat", "výkres stav", "výkres export pdf"].join("\n"), host);
    const t3 = formatConsole(r3);
    expect(t3).toMatch(/výkres přepočítán: list „List 1“ z modelu r·\w+ → r·\w+ · kóty s novou hodnotou 1: a4 Ø8 ?H7 → Ø12 ?H7/);
    expect(t3).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(t3).not.toMatch(/Přepočet: model se změnil/);
    expect(codes(r3, "drawing.outdated")).toEqual([]);
    const n4 = dimA4(ws);
    expect(n4.r).toBe(6);
    expect(n4.id).toBe(a4.id);
    expect(n4.offset).toBe(a4.offset);
    expect(n4.ang).toBe(a4.ang);
    expect(JSON.stringify([n4.suffix ?? null, n4.tolerance ?? null])).toBe(JSON.stringify([a4.suffix ?? null, a4.tolerance ?? null]));
    expect(JSON.stringify([a4.suffix, a4.tolerance])).toMatch(/H7/);
    expect(doc(ws).drawings![0].basis?.sig).toBe(modelId(doc(ws)).sig);
    expect(pdfs(host.files), t3).toHaveLength(2);
  }, 300_000);

  it("R15b: smazaný prvek → osiřelá kóta (nesmaže se, výpis, export agenta ✗); výkres kóta … místo a4 ji připojí jinam s H7", async () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    await runScript(ws, BASE.join("\n"), host);
    const before = dimA4(ws);
    const r = await runScript(ws, ['smazat "Díra 1"', "díra 10 skrz v 85 45 20", "výkres přepočítat", "výkres export pdf"].join("\n"), host);
    const t = formatConsole(r);
    // kolo 4 (REG-2-1): i polohové kóty a5 / a6 ke středu smazané díry (vazba bodu) jsou osiřelé – ne „přichycené“ k ničemu
    expect(t).toMatch(/osiřelé kóty \(3\): a4 Ø8 ?H7 \(horní\), a5 15 \(horní\), a6 15 \(horní\)/);
    expect(codes(r, "drawing.dim-detached").some((x) => x.level === "error" && /export odmítnut – osiřelé kóty/.test(x.text))).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
    expect(dimA4(ws).id).toBe(before.id); // kóta zůstala (nesmazána tiše)
    // R15e: nový prvek (díra 10) po přepočtu chybí v kontrole kót
    expect(t).toMatch(/Kontrola kót: [^\n]*chybí/);
    const r2 = await runScript(ws, ["výkres kóta průměr pohled horní střed 85 45 místo a4", "výkres kóta vodorovně pohled horní 0 45 85 45 místo a5", "výkres kóta svisle pohled horní 85 0 85 45 místo a6", "výkres stav"].join("\n"), host);
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/kóta a4 připojena k nové geometrii: Ø8 ?H7 → Ø10 ?H7/);
    const after = dimA4(ws);
    expect(after.id).toBe(before.id);
    expect(after.r).toBe(5);
    expect(JSON.stringify([after.suffix ?? null, after.tolerance ?? null])).toBe(JSON.stringify([before.suffix ?? null, before.tolerance ?? null]));
    expect(t2).not.toMatch(/osiřelé/);
  }, 300_000);

  it("R15c: přepis hodnoty kóty na výkrese model nemění (agent ✗ podle R13); R15d: vydaný list se přepočtem nepřepisuje", async () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    await runScript(ws, [...BASE, "výkres vydat A"].join("\n"), host);
    const sig0 = modelId(doc(ws)).sig;
    const f0 = JSON.stringify(doc(ws).features);
    const ann0 = JSON.stringify(doc(ws).drawings![0].annotations);
    const r = await runScript(ws, ['výkres upravit a4 text="Ø99"', "výkres kontrola kót"].join("\n"), host);
    // přepis hodnoty kóty agentem = ✗ (R13: text kóty nahrazuje měřenou hodnotu) – list ani model se nezmění
    expect(formatConsole(r)).toMatch(/✗[^\n]*a4 text kóty „Ø99“ nahrazuje měřenou hodnotu 8/);
    expect(modelId(doc(ws)).sig).toBe(sig0);
    expect(JSON.stringify(doc(ws).features)).toBe(f0);
    expect(JSON.stringify(doc(ws).drawings![0].annotations)).toBe(ann0);
    // vydaný list: přepočet vydání nemění, list zůstane zastaralý (drawing.stale) do nového vydání
    const issued = doc(ws).drawings![0].issued;
    const r2 = await runScript(ws, ['upravit "Díra 1" diameter=10', "výkres přepočítat", "výkres stav"].join("\n"), host);
    const t2 = formatConsole(r2);
    expect(doc(ws).drawings![0].issued).toEqual(issued);
    expect(t2).toMatch(/vydání: rev\. A z modelu r·\w+ se přepočtem nepřepisuje/);
    expect(codes(r2, "drawing.stale").length).toBeGreaterThan(0);
    expect(codes(r2, "drawing.outdated")).toEqual([]);
  }, 300_000);

  it("konec běhu: model změněn, list nepřepočítán → ⚠ drawing.outdated; přepočítat vše list přepočítá (razítko, nová hodnota)", async () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    await runScript(ws, BASE.join("\n"), host);
    const r = await runScript(ws, ['upravit "Díra 1" diameter=12', "výkres stav"].join("\n"), host);
    expect(codes(r, "drawing.outdated").length).toBeGreaterThan(0);
    const r2 = await runScript(ws, ["přepočítat vše"].join("\n"), host);
    expect(formatConsole(r2)).toMatch(/list „List 1“ přepočten z modelu/);
    expect(dimA4(ws).r).toBe(6);
    expect(doc(ws).drawings![0].basis?.sig).toBe(modelId(doc(ws)).sig);
  }, 300_000);
});
