/**
 * Vlna 24 – integrace (e2e cad-drawing-smart, příklad C z návodu pro AI): hloubka odebrání „↧8“, kterou Chytré kóty dají
 * u kapsy ze skici, určuje polohu dna kapsy (dno o 8 pod horní plochou dílu). Kontrola úplnosti kót z výsledného tělesa (R8)
 * ji dřív nepočítala → list agenta podle návodu dostal ✗ drawing.dims-incomplete („poloha plochy … – Z 12“), export se
 * odmítl a `výkres doplnit kóty` přidal kótu 12, která s 20 a ↧8 uzavřela řetězec. Navíc SVG téhož listu zpětné čtení
 * odmítlo (kružnice vrtáku Ø6,8 s rozsahem 2π − 6e-8 se zapsala obloukem se shodným počátkem a koncem – nenakreslí se).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import type { RunReport } from "./protocol-types";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const checkLine = (r: RunReport) => formatConsole(r).split("\n").filter((l) => l.includes("Kontrola kót:")).pop() ?? "";
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

/** deska s kapsou ze skici (vysunutí odebrat 8 od horní plochy), slepými závity a průchozími dírami – jako příklad C návodu */
const PLATE = [
  "nový díl Deska",
  "kvádr 120 80 20",
  "skica XY odsazení 20: obdélník 50 30 v 60 40 zaoblení-rohů 5",
  "vysunout 8 odebrat obráceně",
  "díra 6,8 závit M8 hloubka 14 hloubka-závitu 10 v 15 15",
  "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y",
  "díra 8,5 skrz v 60 10",
  "pole 2 rozteč 60 směr Y",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "kótovat",
];

describe("R8 – hloubka odebrání ↧ u kapsy určuje polohu dna (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());

  it("Chytré kóty s ↧8 u kapsy → polohy n/n, žádné ✗, export PDF agenta projde", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres kontrola kót", "výkres stav", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/horní: .*↧8/);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    // dno kapsy je položka kontroly (z tělesa) – splněná popisem ↧8, ne chybějící
    expect(txt).toMatch(/→ \d+\. poloha plochy F\d+ – Z 12 \(výsledné těleso\)/);
    expect(txt).not.toMatch(/chybí: [^\n]*Z 12/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("výkres doplnit kóty nepřidá kótu dna kapsy (20 a ↧8 ji už určují – žádný uzavřený řetězec)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres doplnit kóty", "výkres stav"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).not.toMatch(/doplněno kót: [1-9]/);
    expect(txt).toMatch(/přední: 20$/m);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
  }, 240_000);

  it("export SVG / DXF / PDF agenta projde zpětným čtením (kružnice děr se závitem jsou v SVG celé – drawing-arcs)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres export svg", "výkres export dxf", "výkres export pdf"].join("\n"), host);
    expect(codes(r, "drawing.output-mismatch")).toEqual([]);
    const names = [...host.files.files.keys()];
    expect(names.filter((n) => /\.(svg|dxf|pdf)$/.test(n)).length).toBeGreaterThanOrEqual(3);
    expect(formatConsole(r)).toMatch(/SVG ověřeno zpětným čtením: .*čáry (\d+)\/\1/);
  }, 240_000);

  it("kapsa z odebraného kvádru (Chytré kóty bez popisu ↧) dál chce polohu dna Z 12 – beze změny", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Kapsa"', "kvádr 100 60 20", "kvádr 40 20 8 v 30 20 12 odebrat", "výkres A3 na šířku pohledy přední,horní", "výkres nepředepsané ISO 2768-mK", "kótovat", "výkres kontrola kót"].join("\n"), host);
    expect(formatConsole(r)).toMatch(/poloha plochy F\d+ – Z 12/);
  }, 240_000);
});
