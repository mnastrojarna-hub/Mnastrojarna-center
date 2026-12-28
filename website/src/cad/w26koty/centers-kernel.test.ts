/**
 * Vlna 26 (Q26-03): co `výkres dokótovat` sám nakótuje, nesmí kontrola listu vzápětí odmítnout jako
 * `drawing.dia-concentric` (průměry na soustředných kružnicích) nebo `drawing.arc-center` (střed oblouku neurčen).
 * Kontroly se nemění – opravený je generátor kót.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const TAIL = ["materiál S235", "výkres A4 pohledy přední,horní,pravý", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"];

describe("Q26-03: dokótovat × průměry na soustředných kružnicích a středy oblouků", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines: string[]) => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    return formatConsole(await runScript(new MemoryWorkspace(), [...lines, ...TAIL].join("\n"), h));
  };

  it("osazený vývrt vysoustružený do desky (rotovat odebrat): Ø21 a Ø11 na společné ose bez drawing.dia-concentric, kóty úplné", async () => {
    const t = await run(['nový díl "Vyvrt"', "kvádr 60 40 20 v -30 -20 0", "skica XZ: čára 0 0 5,5 0 5,5 12 10,5 12 10,5 20 0 20 0 0", "rotovat 360 osa Z odebrat", "díra 6 skrz v 20 10"]);
    expect(t, t).not.toMatch(/soustředných kružnicích/);
    expect(t).toMatch(/Úplnost kót: velikosti 6\/6 · polohy 5\/5/);
    // oba průměry na listu jsou (jeden kótou, druhý popisem s odkazem)
    expect(t).toMatch(/horní: .*Ø21 \+/);
    expect(t).toMatch(/horní: .*Ø11 \+/);
  }, 600_000);

  it("tenká podložka jen v pohledu shora: vnější Ø a otvor bez drawing.dia-concentric", async () => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    const t = formatConsole(await runScript(new MemoryWorkspace(), ['nový díl "Podlozka"', "válec 98 2", "skica XY: kružnice 33 v 0 0", "vysunout 4 symetricky odebrat", "materiál S235", "výkres A4 měřítko 1:2 pohledy horní", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"].join("\n"), h));
    expect(t, t).not.toMatch(/soustředných kružnicích/);
    // vlna 27: tloušťka 2 v pohledu shora okótovat nejde – přidá se přední pohled a vnější Ø patří do něj
    expect(t).toMatch(/přidán pohled přední – .*2 \(výška Z\)/);
    expect(t).toMatch(/přední: Ø98/);
    expect(t).toMatch(/horní: Ø33/);
  }, 600_000);

  it("ucho na hraně desky a výkroj rohu: dokótovat doplní polohu středu oblouku, žádné drawing.arc-center ani neúplné kóty", async () => {
    const t = await run(['nový díl "Ucho"', "kvádr 60 40 8", "válec 30 8 v 60 20 0", "skica XY: kružnice 16 v 12 -3", "vysunout 8 odebrat"]);
    expect(t, t).not.toMatch(/střed oblouku neurčen|kóty neúplné|navržená kóta by byla duplicitní/);
    expect(t).toMatch(/střed oblouku R15 – poloha svisle/);
    expect(t).toMatch(/Úplnost kót: velikosti 6\/6 · polohy 2\/2/);
  }, 600_000);

  it.each([
    ["půlkruhový výkroj na hraně", ["kvádr 60 40 8", "skica XY: kružnice 20 v 60 20", "vysunout 8 odebrat"], "R10 ↧8"],
    ["výkroj rohu přerušený dírou (dva oblouky téhož poloměru)", ["kvádr 114 37 7", "díra 2 skrz v 101,4 34,7", "skica XY: kružnice 29 v 114 28,1", "vysunout 14 symetricky odebrat"], "2× R14,5 ↧14"],
    ["výkroj přes horní hranu se zaoblenými rohy", ["kvádr 60 40 8", "skica XY: kružnice 30 v 30 46", "vysunout 8 odebrat", "zaoblit 5 hrany svislé"], "R15 ↧8"],
  ])("%s: Chytré kóty píší poloměr oblouku, kontrola úplnosti bez ✗", async (_n, lines, label) => {
    const t = await run(['nový díl "Vykroj"', ...lines]);
    expect(t, t).not.toMatch(/kóty neúplné|navržená kóta by byla duplicitní/);
    expect(t).toContain(label);
  }, 600_000);
});
