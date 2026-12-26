/**
 * Vlna 25 kolo 5 (stopa job, nález ver4 R24 × A13 × deník): text předávací zprávy `předat "…"` nesmí otrávit zakázku.
 * Dřív přehrání deníku znovu vyhodnotilo zprávu (✗ handover.false-claim → původ NEOVĚŘENO) a jména souborů ve zprávě
 * četlo jako importy (S IMPORTEM). Teď se předání při přehrání nevykonává (je to výstup, ne krok modelu) a text zpráv,
 * zadání, zdrojů kót a hlášení se nikdy nečte jako import. Syntetická geometrie, neutrální názvy, bez sítě.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";
import { clearProofs, lineImports, replayScript } from "../provenance";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const RUN1 = ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"].join("\n");
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";

/** formulace z ověření kola 4 (r24/min-a, b, c) a další, které cizí agenti píší */
const MESSAGES = [
  "Hotovo: deska 80 × 50 × 10 s dírou Ø8.",
  "Soubory: Deska.step",
  "Model je hotový.",
  "Hotovo v MNCADu, výstupy Deska.step a Deska výkres.pdf.",
  "Done. Files: Deska.step, Deska.pdf, Deska.mncad",
  "Fertig – alles geprüft und korrekt. Dateien: Deska.stp",
  "Vše sedí, ověřeno. Viz \"Deska.step\".",
  "Zkontrolujte si to prosím po mně, soubor Deska.step.",
];

describe("předávací zpráva neotráví deník zakázky", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  beforeEach(() => clearProofs());

  it("deník: předat se nepřehrává, text zprávy / zadání / zdroje kóty / hlášení není import", () => {
    const s = replayScript([
      { line: 1, at: "a", cmd: 'zadání "Deska podle Deska.pdf, viz Deska.step"', result: "ok" },
      { line: 2, at: "a", cmd: "kvádr 80 50 10", result: "ok" },
      { line: 3, at: "a", cmd: 'předat "Soubory: Deska.step"', result: "ok" },
      { line: 4, at: "a", cmd: 'předat pdf step "Hotovo: Deska.step"', result: "ok" },
      { line: 5, at: "a", cmd: 'kóta a1 zadal uživatel "podle Deska.pdf"', result: "ok" },
      { line: 6, at: "a", cmd: 'nahlásit "chyba při Deska.step"', result: "ok" },
      { line: 7, at: "b", cmd: 'deliver "Files: Deska.step"', result: "ok" },
      { line: 8, at: "b", cmd: 'übergeben "Dateien: Deska.stp"', result: "ok" },
    ]);
    expect(s.imports).toEqual([]);
    expect(s.runs.flatMap((r) => r.lines)).toEqual(['zadání "Deska podle Deska.pdf, viz Deska.step"', "kvádr 80 50 10", 'kóta a1 zadal uživatel "podle Deska.pdf"']);
    // import se dál pozná
    expect(lineImports('import "cizi.step"')).toEqual(["cizi.step"]);
    expect(replayScript([{ line: 1, at: "a", cmd: 'import "cizi.step"', result: "ok" }]).imports).toEqual(["cizi.step"]);
  });

  for (const msg of MESSAGES) {
    it(`předat "${msg}" → další předat zůstane HOTOVO a NATIVNÍ`, async () => {
      const ws = new MemoryWorkspace();
      const h = hostOf();
      await runReport(ws, 'zakázka začít model "Deska"', h);
      const r1 = formatRun(await runReport(ws, RUN1, h), { protocol: "short" });
      expect(r1, r1).not.toMatch(/^[✗⚠] /m);
      const r2 = formatRun(await runReport(ws, `předat "${msg.replace(/"/g, "'")}"`, h), { protocol: "short" });
      // zpráva sama může být odmítnuta (tvrzení bez zeleného protokolu, žádost o kontrolu) – zakázku ale nepoškodí
      const r3 = formatRun(await runReport(ws, "předat", h), { protocol: "short" });
      expect(handover(r3)?.slice(1), `${r2}\n----\n${r3}`).toEqual(["hotovo", "native"]);
      expect(jLine(r3)).toMatch(/verified=1 .*origin=native /);
      expect(r3).not.toMatch(/imports=|S IMPORTEM|false-claim/);
      const r4 = formatRun(await runReport(ws, "předat step", h), { protocol: "short" });
      expect(handover(r4)?.slice(1), r4).toEqual(["hotovo", "native"]);
    }, 240_000);
  }
});
