/**
 * Vlna 24, kolo 3, stopa f – R8 / K1-1 / E2 / Q-U09 / R13 / K1-kódy v enginu se skutečným jádrem in-process
 * (stejná cesta jako CLI / `mncad serve` / konzole). Korpus neutrálních dílů:
 *  deska s dírami, hřídel s osazením a drážkou, blok se sražením a zaoblením, kapsa, čep se zápichem, skříň z testdata/qa1.
 *  * kontrola úplnosti kót vychází z výsledného tělesa (B-rep): chybějící položka je vypsaná s plochou (F…) a pohledem;
 *  * list agenta s neúplnými kótami = ✗ drawing.dims-incomplete a export (výkres export pdf, --formats) se odmítne;
 *  * ručně přepsaný text kóty se nepočítá; stejné číslo na jiném prvku (R5 díry ≠ R5 zaoblení) neprojde;
 *  * načtený list (člověk) = ⚠, nic se neodmítá.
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
const QA1 = path.resolve(__dirname, "../../../testdata/qa1/modely/MN-QA-01_SKRIN_GUI_S_VYKRESEM.mncad");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const checkLine = (r: RunReport) => formatConsole(r).split("\n").filter((l) => l.includes("Kontrola kót:")).pop() ?? "";
const HEAD = ["výkres nepředepsané ISO 2768-mK"];
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

/** korpus: díly, které Chytré kóty dokótují celé (export projde) */
const PLATE = ['nový díl "Deska"', "kvádr 100 60 20", "díra 8 skrz v 15 15 20", "díra 8 skrz v 85 45 20", "díra 10 skrz v 50 30 20", "výkres A3 na šířku pohledy přední,horní", ...HEAD];
const BLOCK = ['nový díl "Blok"', "kvádr 80 50 20", "zaoblit 5 hrany svislé", "srazit 1 hrany horní", "výkres A3 na šířku pohledy přední,horní", ...HEAD];
const PIN = ['nový díl "Cep"', "skica XY: čára 0 0 0 20 30 20 30 17 34 17 34 20 60 20 60 0", "rotovat osa X", "výkres A3 na šířku pohledy přední,pravý", ...HEAD];
/** korpus: díly, u kterých Chytré kóty nestačí (drážka pera, kapsa) */
const SHAFT = ['nový díl "Hridel"', "skica XY: čára 0 0 0 15 40 15 40 10 100 10 100 0", "rotovat osa X", "kvádr 20 6 4,5 v 60 -3 6,5 odebrat", "výkres A3 na šířku pohledy přední,horní,pravý", ...HEAD];
/** kolo 10: smazat hloubku kapsy ↧8 (a5), jinak jsou kóty po `kótovat` úplné */
const POCKET_CUT = ["výkres smazat a5"];
const POCKET = ['nový díl "Kapsa"', "kvádr 100 60 20", "kvádr 40 20 8 v 30 20 12 odebrat", "výkres A3 na šířku pohledy přední,horní", ...HEAD];

describe("R8 / K1 – kontrola úplnosti kót z výsledného tělesa (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());

  it.each([
    ["deska s dírami", PLATE],
    ["blok se sražením a zaoblením", BLOCK],
    ["čep se zápichem", PIN],
  ])("%s: Chytré kóty → velikosti i polohy n/n, export PDF agenta projde", async (_n, lines) => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...lines, "kótovat", "výkres kontrola kót", "výkres export pdf"].join("\n"), host);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(formatConsole(r)).toContain("Kontrola vychází z výsledného tělesa");
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("blok: zaoblení a sražení jsou položky z tělesa (4× R5, 1×45°) – ne z historie prvků", async () => {
    const r = await runScript(new MemoryWorkspace(), [...BLOCK, "kótovat", "výkres kontrola kót"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/→ \d+\. 4× R5 \(.*F\d+/);
    expect(txt).toMatch(/→ \d+\. \d+× 1×45°/);
  }, 240_000);

  // vlna 25 kolo 10 (msg2): `kótovat` kapsy shora dá hloubku ↧8 v horním pohledu (pohled, ke kterému se kapsa otevírá) –
  // kóty kapsy jsou tím úplné; neúplnost se proto zkouší smazáním té kóty (a5 = ↧8; test ověří, že chybí právě poloha dna kapsy Z 12)
  it.each([
    ["hřídel s osazením a drážkou pera", SHAFT, [] as string[]],
    ["kapsa", POCKET, POCKET_CUT],
  ])("%s: neúplné kóty → ✗ drawing.dims-incomplete, export odmítnut, chybějící s plochou F… a pohledem", async (_n, lines, cut) => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...lines, "kótovat", ...cut, "výkres kontrola kót", "výkres export pdf"].join("\n"), host);
    if (cut.length) expect(formatConsole(r)).toMatch(/chybí: .*poloha plochy F\d+ – Z 12/); // smazaná a5 byla hloubka kapsy
    const e = codes(r, "drawing.dims-incomplete");
    expect(e.some((x) => x.level === "error" && /export odmítnut/.test(x.text))).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
    const txt = formatConsole(r);
    expect(txt).toMatch(/chybí: .*\bF\d+/);
    expect(txt).toMatch(/\[pohled [^\]]+\]/);
    expect(checkLine(r)).not.toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! )/);
  }, 240_000);

  it.each([
    ["hřídel", SHAFT, /poloha plochy F\d+ – Z 6,5/, [] as string[]],
    ["kapsa", POCKET, /poloha plochy F\d+ – Z 12/, POCKET_CUT],
  ])("%s: výkres doplnit kóty doplní polohy rovin tělesa → n/n a export projde", async (_n, lines, re, cut) => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...lines, "kótovat", ...cut, "výkres doplnit kóty", "výkres kontrola kót", "výkres export pdf"].join("\n"), host);
    expect(formatConsole(r)).toMatch(/doplněno kót: \d+ – /);
    expect(formatConsole(r)).toMatch(re as RegExp);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("deska bez kót poloh děr: agent ✗ a export odmítnut i přes --formats (finishRun)", async () => {
    const { engineRun, finishRun } = await import("../cli/job");
    const { ReportBuilder } = await import("./protocol");
    const script = [...PLATE, "výkres smazat vše", "výkres kóta vodorovně pohled horní 0 0 100 0", "výkres kóta svisle pohled horní 0 0 0 60", "výkres kóta svisle pohled přední 0 0 0 20"].join("\n");
    const host = hostOf();
    const rb = new ReportBuilder({ lang: "cs", lines: script.split("\n").length, strict: false });
    const hooks = { opStart: () => undefined, opEnd: () => undefined };
    const ws = new MemoryWorkspace();
    await engineRun(ws, script, host, rb, { strict: false, open: [] }, hooks);
    await finishRun(ws, host, rb, { formats: ["pdf"], allDocs: false, noOutputOnError: false, share: false, strict: false }, hooks);
    const r = rb.finish();
    expect(codes(r, "drawing.dims-incomplete").some((x) => x.level === "error" && /export odmítnut/.test(x.text))).toBe(true);
    expect(formatConsole(r)).toMatch(/poloha Díra \d – X 15/);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("R13: ručně přepsaný text kóty („60“) se nepočítá – ✗ a export odmítnut, výpis přepsaných kót", async () => {
    const host = hostOf();
    const base = [
      'nový díl "Deska"',
      "kvádr 100 60 20",
      "díra 8 skrz v 15 15 20",
      ...HEAD,
      "výkres A3 na šířku pohledy přední,horní",
      "výkres smazat vše",
      "výkres kóta vodorovně pohled horní 0 0 100 0",
      "výkres kóta svisle pohled horní 0 0 0 60",
      "výkres kóta svisle pohled přední 0 0 0 20",
      "výkres kóta průměr pohled horní střed 15 15 r 4",
      "výkres kóta vodorovně pohled horní 0 15 15 15",
      "výkres kóta svisle pohled horní 15 0 15 15",
      "výkres kontrola kót",
    ];
    const ok = await runScript(new MemoryWorkspace(), base.join("\n"), hostOf());
    expect(checkLine(ok)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    const r = await runScript(new MemoryWorkspace(), [...base, 'výkres upravit a2 text="60"', "výkres kontrola kót", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(checkLine(r)).toMatch(/chybí/);
    expect(txt).toMatch(/přepsan/);
    expect(codes(r, "drawing.dims-incomplete").some((x) => x.level === "error")).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("K1-1: stejné číslo na jiném prvku neprojde – R5 díry nesplní 4× R5 zaoblení; výkres doplnit kóty doplní poloměr", async () => {
    const host = hostOf();
    const base = [
      'nový díl "Blok"',
      "kvádr 80 50 20",
      "zaoblit 5 hrany svislé",
      "díra 10 skrz v 40 25 20",
      ...HEAD,
      "výkres A3 na šířku pohledy přední,horní",
      "výkres smazat vše",
      "výkres kóta vodorovně pohled horní 0 0 80 0",
      "výkres kóta svisle pohled horní 0 0 0 50",
      "výkres kóta svisle pohled přední 0 0 0 20",
      "výkres kóta průměr pohled horní střed 40 25 r 5",
      "výkres kóta vodorovně pohled horní 0 25 40 25",
      "výkres kóta svisle pohled horní 40 0 40 25",
      "výkres kóta poloměr pohled horní střed 40 25 r 5",
      "výkres kontrola kót",
    ];
    const r = await runScript(new MemoryWorkspace(), [...base, "výkres export pdf"].join("\n"), host);
    expect(checkLine(r)).toMatch(/chybí: .*4× R5/);
    expect(codes(r, "drawing.dims-incomplete").some((x) => x.level === "error")).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
    const fixed = await runScript(new MemoryWorkspace(), [...base, "výkres doplnit kóty", "výkres kontrola kót"].join("\n"), hostOf());
    expect(checkLine(fixed)).not.toMatch(/R5/);
    expect(formatConsole(fixed)).toMatch(/→ \d+\. 4× R5 \(Zaoblení 1/);
  }, 240_000);

  it("Q-U09: skříň z qa1 (načtený list člověka) – pravdivý výsledek: chybí šířka 80 / R8, ⚠ ne ✗, nic se neodmítá", async () => {
    const data = new Uint8Array(fs.readFileSync(QA1));
    const r = await runScript(new MemoryWorkspace(), 'otevřít "skrin.mncad"\nvýkres kontrola kót', hostOf({ "skrin.mncad": data }));
    const line = checkLine(r);
    expect(line).toMatch(/chybí/);
    expect(line).not.toMatch(/velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(line).toMatch(/R8/);
    expect(line).toMatch(/\bF\d+/);
    const e = codes(r, "drawing.dims-incomplete");
    expect(e.length).toBeGreaterThanOrEqual(1);
    expect(e.every((x) => !/export odmítnut/.test(x.text))).toBe(true);
  }, 240_000);
});
