/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-07: legitimní vstup nesmí nutit agenta měnit data.
 * Znaky čtyřhranu □ (U+25A1) a ⌑ (U+2311) písmo PDF (Roboto) nemá – dřív ✗ drawing.output-mismatch „znaky, které vložené
 * písmo nemá“ a export odmítnut, agent značku přepsal. Teď se kreslí čarami jako ⌀ nebo ⚠ (FALLBACK_GLYPHS) a zpětné
 * čtení je počítá jako značku. Typografické pomlčky (C01–C03, C11—C13) a plná přesnost souřadnic (14 desetinných míst,
 * desetinná tečka i čárka) projdou beze změny.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const bad = (r: RunReport) => r.entries.filter((e) => e.level === "error").map((e) => `${e.code} ${e.text}`);
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

describe("N19-07 vstupní validace – legitimní data projdou", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[]) => {
    const host = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, host, ws, txt: formatConsole(r) };
  };
  const PLATE = ['nový díl "Deska N7"', "kvádr 120 80 20", "díra 10 skrz v 60 40", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat"];

  it("□ a ⌑ v razítku a poznámce: PDF se zapíše (značka čarami), žádné ✗ output-mismatch", async () => {
    const { r, host, txt } = await run([...PLATE, 'výkres razítko název="Deska □20 ⌑14" číslo="P-C01–C03"', 'výkres značka poznámka "□20 ⌑14 C11—C13" pohled přední v 60 20', "výkres export pdf"]);
    expect(bad(r).filter((x) => /output-mismatch/.test(x)), txt).toEqual([]);
    expect(pdfs(host.files), txt).toHaveLength(1);
  }, 300_000);

  it("plná přesnost souřadnic (tečka i čárka, 14 desetinných míst) a pomlčky v číslech komponent zůstanou beze změny", async () => {
    const { r, ws, txt } = await run([
      'nový díl "Deska N7b"', "kvádr 120 80 20", "díra 10 skrz v 72,66520526774366 31.66520526774366",
      'nový díl "Čep N7"', "válec 5 30",
      'nová sestava "Celek N7"', 'vložit "Deska N7b" ukotvit', 'vložit "Čep N7" v 72.66520526774366 -231.66520526774366 0 jako "C01–C03"',
      'sestava komponenta "C01–C03" číslo "C11—C13"',
    ]);
    expect(bad(r), txt).toEqual([]);
    const asm = ws.present() as CadDoc;
    const pin = asm.components!.find((c) => c.name === "Čep N7")!;
    expect(pin.placement.position[1]).toBe(-231.66520526774366);
    expect(pin.placement.position[0]).toBe(72.66520526774366);
    expect((pin as { number?: string }).number).toBe("C11—C13");
    const plate = asm.components!.find((c) => c.name === "Deska N7b")!.source as { doc: CadDoc };
    const hole = plate.doc.features.find((f) => f.type === "hole") as unknown as { position: number[] };
    expect(hole.position[0]).toBe(72.66520526774366);
    expect(hole.position[1]).toBe(31.66520526774366);
  }, 300_000);
});
