/**
 * Vlna 24, kolo 2, stopa m2 – skutečné jádro, textový skript jako CLI (neutrální geometrie):
 *  * QA3-B114 – otisk s omezenou hloubkou, který obrobek zasáhne až při návratu zespodu: hloubka i objem podle limitu (1,2 mm,
 *    π·10²·1,2 = 376,991 mm³) a nezávisle na počtu kroků (dřív 5,557 mm / 8,667 mm podle kroků – směr záběru z prvního pohybu dolů);
 *  * QA3-B109 – pružina mezi dvěma rovinami vybranými ze seznamu ploch stojí pod menší plochou (čelo kolíku), ne ve středu desky.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatFull } from "./engine/protocol";
import { runScript } from "./engine/run";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");

const RIG = ["nový díl Deska", "kvádr 100 80 10", "nový díl Kolík", "válec 20 40", "nová sestava S", 'vložit "Deska" ukotvit', 'vložit "Kolík" v 80 40 50'];

describe("sestava – vlna 24 kolo 2 (skutečné jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("./kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("QA3-B114: otisk 1,2 mm zasažený zespodu při návratu – hloubka a objem podle limitu při 20 i 60 krocích", async () => {
    for (const steps of [20, 60]) {
      const script = [
        ...RIG,
        'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "Z"',
        `pohyb motor lineární vazba "Z" 40..-160 čas 2 kroky ${steps} tam a zpět`,
        'pohyb proces ražení "Kolík" "Deska" hloubka 1,2 od 0,65 s',
        "pohyb",
      ].join("\n");
      const out = formatFull(await runScript(new MemoryWorkspace(), script, host()));
      const line = out.split("\n").find((l) => /otisk 1 „Kolík“ → „Deska“: záběr/.test(l)) ?? "";
      expect(line, out).toMatch(/odebráno 376,991 mm³ · hloubka 1,2 mm/);
    }
  }, 300_000);

  it("QA3-B112: otisk hlubší než deska = ⚠ motion.process-pierced (průchozí otvor), mělký otisk bez něj", async () => {
    const out = async (depth: number) => {
      const script = [...RIG, 'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "Z"', 'pohyb motor lineární vazba "Z" 40..-20 kroky 12', `pohyb proces ražení "Kolík" "Deska" hloubka ${depth}`, "pohyb"].join("\n");
      return formatFull(await runScript(new MemoryWorkspace(), script, host()));
    };
    const deep = await out(20);
    expect(deep).toMatch(/motion\.process-pierced .*otisk proděravěl obrobek „Deska“ – nástroj prošel celou tloušťkou 10 mm/);
    expect(await out(2)).not.toMatch(/process-pierced/);
  }, 300_000);

  it("QA3-B109: pružina mezi horní rovinou desky a spodním čelem kolíku stojí pod kolíkem (X80 Y40)", async () => {
    const script = [...RIG, 'sestava vazba zámek "Kolík" "Deska"', 'sestava pružina nová materiál 1.4310 mezi "Deska" horní "Kolík" spodní', "sestava"].join("\n");
    const out = formatFull(await runScript(new MemoryWorkspace(), script, host()));
    expect(out).toMatch(/Pružina 2×20×46 · díl · poloha \[80; 40; 10\]/);
  }, 300_000);
});
